import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { errText, fal, QUEUE } from "@/lib/studio/fal";
import { blobReady, keepFile } from "@/lib/studio/blob";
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
    if (!String(j.status_url || "").startsWith(QUEUE)) return json({ state: j.state });

    const st = await fal(j.status_url);
    if (!st.ok) return json({ state: j.state });
    const status = st.body?.status;
    if (status === "IN_QUEUE" || status === "IN_PROGRESS") {
      const state = status === "IN_QUEUE" ? "queue" : "running";
      if (state !== j.state) await s`update studio_jobs set state = ${state} where id = ${j.id}`;
      return json({ state, position: st.body?.queue_position ?? null });
    }
    if (status !== "COMPLETED") return json({ state: j.state });
    const res = await fal(j.response_url);
    const url = res.ok ? res.body?.video?.url : null;
    if (url) {
      // Keep a permanent copy in Blob; if that fails, the fal link still works for now and Aset retries later.
      let final = url, kept = false;
      if (blobReady()) {
        try { final = (await keepFile(url, `u${u.id}/video`, "video/mp4")).url; kept = true; } catch {}
      }
      await s`update studio_jobs set state = 'done', video_url = ${final}, fal_url = ${url}, kept = ${kept}, done_at = now() where id = ${j.id}`;
      return json({ state: "done", url: final });
    }
    // Failed at fal (e.g. blocked by the safety filter): give the credit back, once.
    const msg = errText(res.body) || "Gagal";
    let refunded = false;
    await s.begin(async (x) => {
      const r = await x`update studio_jobs set state = 'error', error = ${msg}, refunded = true, done_at = now()
        where id = ${j.id} and refunded = false returning cost_sen`;
      if (!r.length) return;
      refunded = true;
      await x`update studio_users set balance_sen = balance_sen + ${r[0].cost_sen} where id = ${u.id}`;
      await x`insert into studio_ledger (user_id, delta_sen, reason, ref) values (${u.id}, ${r[0].cost_sen}, 'refund', ${String(j.id)})`;
    });
    return json({ state: "error", error: msg, refunded: true, credited: refunded });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
