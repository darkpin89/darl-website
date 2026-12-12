import { randomBytes } from "node:crypto";
import { db, changeBalance } from "@/lib/studio/db";
import { currentUser, hashPassword, json } from "@/lib/studio/auth";
export const dynamic = "force-dynamic";

async function admin(req: Request) {
  const u = await currentUser(req);
  return u && u.is_admin ? u : null;
}

export async function GET(req: Request) {
  try {
    if (!(await admin(req))) return json({ error: "Bukan admin." }, 403);
    const s = await db();
    const q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase();
    const like = `%${q}%`;
    const users = await s`select u.id, u.email, u.name, u.phone, u.balance_sen, u.disabled, u.created_at,
        (select count(*)::int from studio_jobs j where j.user_id = u.id and j.state = 'done') as videos,
        (select coalesce(sum(amount_sen),0)::int from studio_topups t where t.user_id = u.id and t.status = 'paid') as paid_sen
      from studio_users u where ${q ? s`(u.email like ${like} or lower(u.name) like ${like})` : s`true`}
      order by u.id desc limit 200`;
    const stat = async (days: number) => {
      const since = s`now() - make_interval(days => ${days})`;
      const [t] = await s`select coalesce(sum(amount_sen),0)::int as topup from studio_topups where status='paid' and paid_at > ${since}`;
      const [j] = await s`select count(*)::int as videos, coalesce(sum(cost_sen),0)::int as revenue, coalesce(sum(fal_usd),0)::float as fal_usd
        from studio_jobs where state='done' and created_at > ${since}`;
      return { topup_sen: t.topup, videos: j.videos, revenue_sen: j.revenue, fal_usd: j.fal_usd };
    };
    const [bal] = await s`select coalesce(sum(balance_sen),0)::int as owed, count(*)::int as users from studio_users`;
    const recent = await s`select j.id, u.email, j.mode, j.prompt, j.resolution, j.duration, j.cost_sen, j.state, j.video_url, j.created_at
      from studio_jobs j join studio_users u on u.id = j.user_id order by j.id desc limit 40`;
    return json({ users, today: await stat(1), week: await stat(7), month: await stat(30), owed_sen: bal.owed, user_count: bal.users, recent });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}

export async function POST(req: Request) {
  try {
    const me = await admin(req);
    if (!me) return json({ error: "Bukan admin." }, 403);
    const b = await req.json();
    const id = Number(b.user_id);
    const s = await db();
    if (b.action === "credit") {
      const sen = b.credits != null ? Math.round(Number(b.credits) * 10) : Math.round(Number(b.rm) * 100);
      if (!sen || Math.abs(sen) > 100000) return json({ error: "Jumlah tidak sah." }, 400);
      const bal = await changeBalance(id, sen, sen > 0 ? "admin_gift" : "admin_remove", `oleh ${me.email}: ${String(b.note || "").slice(0, 80)}`);
      if (bal === null) return json({ error: "Baki tidak boleh jadi negatif." }, 400);
      return json({ ok: true, balance_sen: bal });
    }
    if (b.action === "reset") {
      const temp = randomBytes(5).toString("hex");
      await s`update studio_users set pw = ${await hashPassword(temp)}, session_ver = session_ver + 1 where id = ${id}`;
      return json({ ok: true, temp });
    }
    if (b.action === "disable" || b.action === "enable") {
      await s`update studio_users set disabled = ${b.action === "disable"}, session_ver = session_ver + 1 where id = ${id}`;
      return json({ ok: true });
    }
    return json({ error: "?" }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
