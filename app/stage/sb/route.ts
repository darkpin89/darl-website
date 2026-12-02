// Stage poll: hands queued SociaBuzz supports to the DARL LIVE Stage (behind the /stage password via proxy.ts).
import { redis, redisReady, SB_QUEUE } from "@/lib/redis";

export const dynamic = "force-dynamic";
export async function GET() {
  const h = { "cache-control": "private, no-store" };
  if (!redisReady() || !process.env.SOCIABUZZ_TOKEN) return Response.json({ ready: false, items: [] }, { headers: h });
  try {
    const raw = (await redis("LPOP", SB_QUEUE, 50)) as string[] | null;
    const items = (raw || []).map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
    return Response.json({ ready: true, items }, { headers: h });
  } catch (e) {
    return Response.json({ ready: false, error: String(e), items: [] }, { status: 500, headers: h });
  }
}
