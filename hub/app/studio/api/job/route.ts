import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { errText, fal, QUEUE } from "@/lib/studio/fal";
import { blobReady, keepFile } from "@/lib/studio/blob";
import { dsErr, dsTask, DS_PREFIX } from "@/lib/studio/dashscope";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const id = Number(new URL(req.url).searchParams.get("id"));
    const s = await db();
    const rows = await s`select * from studio_jobs where id = ${id} and user_id = ${u.id}`;
    const j = rows[0];
    if (!j) return json({ error: "Tiada" }, 404);
    if (j.state === "done" || j.state === "error") return json({ state: j.state, url: j.video_url, error: j.error, refunded: j.refunded });
    const su = String(j.status_url || "");
    if (su.startsWith(DS_PREFIX)) {
      const t = await dsTask(su.slice(DS_PREFIX.length));
      const st = t.body?.output?.task_status;
      if (!t.ok || !st) return json({ state: j.state });
      if (st === "PENDING" || st === "RUNNING") {
        const state = st === "PENDING" ? "queue" : "running";
        if (state !== j.state) await s`update studio_jobs set state = ${state} where id = ${j.id}`;
        return json({ state, position: null, ...(await estimate(s, j)) });
      }
      if (st === "SUCCEEDED" && t.body?.output?.video_url) return json(await finish(s, u, j, t.body.output.video_url));
      if (st === "SUCCEEDED") return json({ state: j.state });
      return json(await fail(s, u, j, dsErr(t.body)));
    }
    if (!su.startsWith(QUEUE)) return json({ state: j.state });

    const st = await fal(j.status_url);
    if (!st.ok) return json({ state: j.state });
    const status = st.body?.status;
    if (status === "IN_QUEUE" || status === "IN_PROGRESS") {
      const state = status === "IN_QUEUE" ? "queue" : "running";
      if (state !== j.state) await s`update studio_jobs set state = ${state} where id = ${j.id}`;
      return json({ state, position: st.body?.queue_position ?? null, ...(await estimate(s, j)) });
    }
    if (status !== "COMPLETED") return json({ state: j.state });
    const res = await fal(j.response_url);
    const url = res.ok ? res.body?.video?.url : null;
    if (url) return json(await finish(s, u, j, url));
    return json(await fail(s, u, j, errText(res.body) || "Gagal"));
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}

// fal gives no real percent, so guess: how long recent finished videos of the same model and quality
// took per second of video (from sending to done), times this video's length.
async function estimate(s: any, j: any) {
  const model = j.inputs?.model || "wan";
  const age = Math.max(0, (Date.now() - new Date(j.created_at).getTime()) / 1000);
  let perSec = 0;
  try {
    const [r] = await s`select percentile_cont(0.5) within group (order by extract(epoch from done_at - created_at) / duration) as p
      from (select done_at, created_at, duration from studio_jobs
        where state = 'done' and done_at is not null and duration > 0 and resolution = ${j.resolution}
          and coalesce(inputs->>'model', 'wan') = ${model}
        order by id desc limit 30) x`;
    perSec = Number(r?.p) || 0;
  } catch {}
  const k = j.resolution === "1080p" || j.resolution === "2K" ? 2.5 : j.resolution === "480p" ? 1 : 1.5;
  const est = perSec > 0 ? perSec * j.duration : 40 + j.duration * 5 * k;
  return { age: Math.round(age), est: Math.round(Math.min(1800, Math.max(20, est))) };
}

// Video ready: keep a permanent copy in Blob; if that fails, the provider link still works for now and Aset retries later.
async function finish(s: any, u: any, j: any, url: string) {
  let final = url, kept = false;
  if (blobReady()) {
    try { final = (await keepFile(url, `u${u.id}/video`, "video/mp4")).url; kept = true; } catch {}
  }
  await s`update studio_jobs set state = 'done', video_url = ${final}, fal_url = ${url}, kept = ${kept}, done_at = now() where id = ${j.id}`;
  return { state: "done", url: final };
}

// Failed at the provider (e.g. blocked by the safety filter): give the credit back, once.
async function fail(s: any, u: any, j: any, msg: string) {
  let refunded = false;
  await s.begin(async (x: any) => {
    const r = await x`update studio_jobs set state = 'error', error = ${msg}, refunded = true, done_at = now()
      where id = ${j.id} and refunded = false returning cost_sen`;
    if (!r.length) return;
    refunded = true;
    await x`update studio_users set balance_sen = balance_sen + ${r[0].cost_sen} where id = ${u.id}`;
    await x`insert into studio_ledger (user_id, delta_sen, reason, ref) values (${u.id}, ${r[0].cost_sen}, 'refund', ${String(j.id)})`;
  });
  return { state: "error", error: msg, refunded: true, credited: refunded };
}
