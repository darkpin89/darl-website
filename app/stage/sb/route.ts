// Stage poll: hands queued SociaBuzz supports to the DARL LIVE Stage (behind the /stage password via proxy.ts).
import { redis, redisReady, SB_QUEUE } from "@/lib/redis";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const h = { "cache-control": "private, no-store" };
  if (!redisReady() || !process.env.SOCIABUZZ_TOKEN) return Response.json({ ready: false, items: [] }, { headers: h });
  if (new URL(req.url).searchParams.get("debug")) {
    const last = await redis("GET", `${SB_QUEUE}:last`).catch(() => null);
    const len = await redis("LLEN", SB_QUEUE).catch(() => null);
    return Response.json({ ready: true, queued: len, last: last ? JSON.parse(String(last)) : null }, { headers: h });
  }
  try {
    // read without removing: every open stage sees the supports and remembers (per device) which it already announced
    const raw = (await redis("LRANGE", SB_QUEUE, 0, -1)) as string[] | null;
    const items = (raw || []).map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
    return Response.json({ ready: true, items }, { headers: h });
  } catch (e) {
    return Response.json({ ready: false, error: String(e), items: [] }, { status: 500, headers: h });
  }
}
