import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
export const dynamic = "force-dynamic";

// The signed-in user's finished videos, newest first. ?q= searches the prompt, ?before= pages by id.
export async function GET(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const p = new URL(req.url).searchParams;
    const q = String(p.get("q") || "").trim().slice(0, 100);
    const before = Number(p.get("before")) || 2147483647;
    const like = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    const s = await db();
    const rows = await s`select id, mode, prompt, resolution, duration, cost_sen, video_url, created_at
      from studio_jobs
      where user_id = ${u.id} and state = 'done' and video_url is not null and id < ${before}
        and (${q} = '' or prompt ilike ${like})
      order by id desc limit 25`;
    const more = rows.length > 24;
    const [c] = await s`select count(*)::int as n from studio_jobs where user_id = ${u.id} and state = 'done' and video_url is not null`;
    return json({ items: rows.slice(0, 24), more, total: c.n, balance_sen: u.balance_sen });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
