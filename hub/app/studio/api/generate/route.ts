import { db, changeBalance } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { errText, fal, mp4Seconds, QUEUE } from "@/lib/studio/fal";
import { dsCreate, dsErr, dsReady, DS_PREFIX } from "@/lib/studio/dashscope";
import { getModel, getRes, modelPrompt } from "@/lib/studio/models";
import { ASPECTS, MAX_ACTIVE_JOBS, jobPriceSen } from "@/lib/studio/pricing";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const isUrl = (s: unknown) => typeof s === "string" && /^https:\/\/\S+$/.test(s) && s.length < 2000;
const urls = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(isUrl).slice(0, max) : []) as string[];

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const b = await req.json();
    const mode = ["t2v", "i2v", "ref"].includes(b.mode) ? (b.mode as "t2v" | "i2v" | "ref") : "t2v";
    const m = getModel(b.model, !!u.is_admin);
    const prompt = String(b.prompt || "").trim().slice(0, 4000);
    if (!prompt) return json({ error: "Tulis apa yang anda mahu dalam video." }, 400);
    const res = getRes(m, b.resolution);
    const resolution = res.key;
    const want = Math.round(Number(b.duration) || m.defDur);
    const duration = m.durs.includes(want) ? want : m.defDur;
    const ar = ASPECTS.includes(b.aspect_ratio) ? (b.aspect_ratio as string) : "adaptive";
    const audio = b.audio !== false;
    const input: Record<string, unknown> = { prompt: modelPrompt(m, prompt).slice(0, 4000), duration, enable_safety_checker: true };
    if (res.api) input.resolution = res.api;
    if (m.audio) input[m.audio] = audio;
    if (m.aspect[mode]) {
      if (ar !== "adaptive") input.aspect_ratio = ar;
      else if (m.auto) input.aspect_ratio = m.auto;
    }
    let refSeconds = 0;
    // Saved with the job so "Guna semula" can bring back the same settings and files later.
    const durs: Record<string, number> = {};
    const saved: Record<string, unknown> = { model: m.id, aspect_ratio: ar, audio };
    if (mode === "i2v") {
      const st = isUrl(b.start_image) ? b.start_image : null, en = isUrl(b.end_image) ? b.end_image : null;
      if (!st && !en) return json({ error: "Pilih sekurang-kurangnya satu gambar." }, 400);
      if (!st && m.needStart) return json({ error: `${m.name} perlukan gambar awal.` }, 400);
      if (st) input[m.startKey] = st;
      if (en && !m.noEnd) input.end_image_url = en;
      saved.start_image = st; saved.end_image = en;
    }
    if (mode === "ref") {
      const im = urls(b.images, m.ref.image), vi = urls(b.videos, m.ref.video), au = urls(b.audios, m.ref.audio);
      if (!im.length && !vi.length && !au.length) return json({ error: "Tambah sekurang-kurangnya satu rujukan." }, 400);
      if (m.ref.total && im.length + vi.length + au.length > m.ref.total) return json({ error: `${m.name}: maksimum ${m.ref.total} rujukan.` }, 400);
      for (const v of vi) {
        const sec = await mp4Seconds(v);
        if (sec == null) return json({ error: "Tidak dapat membaca panjang video rujukan. Guna fail MP4/MOV." }, 400);
        refSeconds += Math.max(2, sec);
        durs[v] = Math.round(sec * 10) / 10;
      }
      for (const a of au) { const d = Number(b.durs?.[a]); if (d > 0 && d < 600) durs[a] = Math.round(d * 10) / 10; }
      Object.assign(saved, { images: im, videos: vi, audios: au, durs });
      if (refSeconds > m.ref.secs + 0.5) return json({ error: `Jumlah video rujukan ${Math.round(refSeconds)} saat. Maksimum ${m.ref.secs} saat.` }, 400);
      if (im.length) input[m.refKeys.image] = im;
      if (vi.length) input[m.refKeys.video] = vi;
      if (au.length) input[m.refKeys.audio] = au;
    }

    const refBilled = m.freeRefs ? 0 : Math.ceil(refSeconds);
    const billed = duration + refBilled;
    const cost = jobPriceSen(res.sen, duration, refBilled);
    const s = await db();
    const active = await s`select count(*)::int as n from studio_jobs where user_id = ${u.id} and state in ('queue','running')`;
    if (active[0].n >= MAX_ACTIVE_JOBS) return json({ error: `Maksimum ${MAX_ACTIVE_JOBS} video serentak. Tunggu yang lain siap dulu.` }, 429);

    const job = await s`insert into studio_jobs (user_id, mode, prompt, resolution, duration, cost_sen, fal_usd, state, inputs)
      values (${u.id}, ${mode}, ${prompt}, ${resolution}, ${duration}, ${cost}, ${res.usd * billed}, 'charging', ${s.json(saved as any)}) returning id`;
    const jobId = job[0].id as number;
    const bal = await changeBalance(u.id, -cost, "video", String(jobId));
    if (bal === null) {
      await s`delete from studio_jobs where id = ${jobId}`;
      return json({ error: `Baki tidak cukup. Video ini ${cost / 10} kredit. Sila top up.`, need_topup: true }, 402);
    }

    if (m.ds && dsReady()) {
      // Alibaba direct: same settings, their field names.
      const media: { type: string; url: string }[] = [];
      if (mode === "i2v") {
        if (saved.start_image) media.push({ type: "first_frame", url: saved.start_image as string });
        if (saved.end_image) media.push({ type: "last_frame", url: saved.end_image as string });
      }
      if (mode === "ref") {
        for (const x of saved.images as string[]) media.push({ type: "reference_image", url: x });
        for (const x of saved.videos as string[]) media.push({ type: "reference_video", url: x });
        for (const x of saved.audios as string[]) media.push({ type: "reference_audio", url: x });
      }
      const body = {
        model: m.ds,
        input: { prompt: input.prompt, ...(media.length ? { media } : {}) },
        parameters: { resolution: String(res.api).toUpperCase(), ratio: ar, duration, audio, watermark: false },
      };
      const r = await dsCreate(body).catch((e) => ({ ok: false, status: 0, body: { message: String(e?.message || e) } }));
      const tid = r.body?.output?.task_id;
      if (r.ok && tid) {
        await s`update studio_jobs set fal_id = ${tid}, status_url = ${DS_PREFIX + tid}, state = 'queue' where id = ${jobId}`;
        return json({ id: jobId, balance_sen: bal });
      }
      // Alibaba said no (account not active, outage...): fall through to fal so the user still gets the video.
      console.error(`DashScope refused job ${jobId} (${r.status}): ${dsErr(r.body)}; using fal`);
    }

    const r = await fal(QUEUE + m.ep[mode], { method: "POST", body: JSON.stringify(input) });
    const { request_id, status_url, response_url } = r.body || {};
    if (!r.ok || !request_id || !status_url || !response_url) {
      const msg = `fal.ai menolak (${r.status}): ${errText(r.body)}`;
      await s`update studio_jobs set state = 'error', error = ${msg}, refunded = true, done_at = now() where id = ${jobId}`;
      await changeBalance(u.id, cost, "refund", String(jobId));
      return json({ error: msg + " Kredit dipulangkan." }, 502);
    }
    await s`update studio_jobs set fal_id = ${request_id}, status_url = ${status_url}, response_url = ${response_url}, state = 'queue'
      where id = ${jobId}`;
    return json({ id: jobId, balance_sen: bal });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
