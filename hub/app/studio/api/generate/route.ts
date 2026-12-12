import { db, changeBalance } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { errText, fal, MODELS, mp4Seconds, QUEUE } from "@/lib/studio/fal";
import { ASPECTS, MAX_ACTIVE_JOBS, RESOLUTIONS, falUsd, priceSen } from "@/lib/studio/pricing";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const isUrl = (s: unknown) => typeof s === "string" && /^https:\/\/\S+$/.test(s) && s.length < 2000;
const urls = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(isUrl).slice(0, max) : []) as string[];

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const b = await req.json();
    const mode = ["t2v", "i2v", "ref"].includes(b.mode) ? (b.mode as string) : "t2v";
    const prompt = String(b.prompt || "").trim().slice(0, 4000);
    if (!prompt) return json({ error: "Tulis apa yang anda mahu dalam video." }, 400);
    const resolution = RESOLUTIONS.includes(b.resolution) ? b.resolution : "720p";
    const duration = Math.min(45, Math.max(2, Math.round(Number(b.duration) || 5)));
    const input: Record<string, unknown> = {
      prompt: String(b.model_prompt || prompt).slice(0, 4000),
      resolution,
      aspect_ratio: ASPECTS.includes(b.aspect_ratio) ? b.aspect_ratio : "adaptive",
      duration,
      audio: b.audio !== false,
      enable_safety_checker: true,
    };
    let refSeconds = 0;
    // Saved with the job so "Guna semula" can bring back the same settings and files later.
    const durs: Record<string, number> = {};
    const saved: Record<string, unknown> = { aspect_ratio: input.aspect_ratio, audio: input.audio };
    if (mode === "i2v") {
      if (isUrl(b.start_image)) input.start_image_url = b.start_image;
      if (isUrl(b.end_image)) input.end_image_url = b.end_image;
      if (!input.start_image_url && !input.end_image_url) return json({ error: "Pilih sekurang-kurangnya satu gambar." }, 400);
      saved.start_image = input.start_image_url || null; saved.end_image = input.end_image_url || null;
    }
    if (mode === "ref") {
      const im = urls(b.images, 50), vi = urls(b.videos, 10), au = urls(b.audios, 10);
      if (!im.length && !vi.length && !au.length) return json({ error: "Tambah sekurang-kurangnya satu rujukan." }, 400);
      for (const v of vi) {
        const sec = await mp4Seconds(v);
        if (sec == null) return json({ error: "Tidak dapat membaca panjang video rujukan. Guna fail MP4/MOV." }, 400);
        refSeconds += Math.max(2, sec);
        durs[v] = Math.round(sec * 10) / 10;
      }
      for (const a of au) { const d = Number(b.durs?.[a]); if (d > 0 && d < 600) durs[a] = Math.round(d * 10) / 10; }
      Object.assign(saved, { images: im, videos: vi, audios: au, durs });
      if (refSeconds > 45.5) return json({ error: `Jumlah video rujukan ${Math.round(refSeconds)} saat. Maksimum 45 saat.` }, 400);
      if (im.length) input.reference_image_urls = im;
      if (vi.length) input.reference_video_urls = vi;
      if (au.length) input.reference_audio_urls = au;
    }

    const billed = duration + Math.ceil(refSeconds);
    const cost = priceSen(resolution, billed);
    const s = await db();
    const active = await s`select count(*)::int as n from studio_jobs where user_id = ${u.id} and state in ('queue','running')`;
    if (active[0].n >= MAX_ACTIVE_JOBS) return json({ error: `Maksimum ${MAX_ACTIVE_JOBS} video serentak. Tunggu yang lain siap dulu.` }, 429);

    const job = await s`insert into studio_jobs (user_id, mode, prompt, resolution, duration, cost_sen, fal_usd, state, inputs)
      values (${u.id}, ${mode}, ${prompt}, ${resolution}, ${duration}, ${cost}, ${falUsd(resolution, billed)}, 'charging', ${s.json(saved as any)}) returning id`;
    const jobId = job[0].id as number;
    const bal = await changeBalance(u.id, -cost, "video", String(jobId));
    if (bal === null) {
      await s`delete from studio_jobs where id = ${jobId}`;
      return json({ error: `Baki tidak cukup. Video ini ${cost / 10} kredit. Sila top up.`, need_topup: true }, 402);
    }

    const r = await fal(QUEUE + MODELS[mode], { method: "POST", body: JSON.stringify(input) });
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
