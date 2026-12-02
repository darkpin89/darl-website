// SociaBuzz TRIBE webhook -> queue for the DARL LIVE Stage.
// Set SOCIABUZZ_TOKEN in Vercel to the "Webhook Token" shown in SociaBuzz. SociaBuzz sends it in the sb-webhook-token header.
import { timingSafeEqual } from "node:crypto";
import { redis, redisReady, SB_QUEUE } from "@/lib/redis";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const ok = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/plain", "cache-control": "no-store" } });

export async function POST(req: Request) {
  const want = process.env.SOCIABUZZ_TOKEN || "";
  if (!want) return ok("SOCIABUZZ_TOKEN not set", 503);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return ok("bad json", 400); }
  const got = req.headers.get("sb-webhook-token") || req.headers.get("x-webhook-token") || String(body.token || "");
  if (!got || !same(got, want)) return ok("unauthorized", 401);
  if (!redisReady()) return ok("storage not connected", 503);
  const str = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const item = {
    id: str(body.id, 80) || String(Date.now()),
    name: str(body.supporter || body.supporter_name || body.name, 40) || "Penyokong",
    amount: Number(body.amount_settled ?? body.amount ?? 0) || 0,
    currency: str(body.currency_settled || body.currency, 8) || "",
    message: str(body.message, 200),
    test: /test notifikasi|test notification/i.test(String(body.message || "")),
    t: Date.now(),
  };
  // ignore retries of the same support
  const fresh = await redis("SET", `${SB_QUEUE}:seen:${item.id}`, "1", "NX", "EX", 86400);
  if (fresh !== "OK") return ok("OK");
  await redis("RPUSH", SB_QUEUE, JSON.stringify(item));
  await redis("EXPIRE", SB_QUEUE, 7 * 86400);
  return ok("OK");
}

export async function GET() {
  return ok(redisReady() && process.env.SOCIABUZZ_TOKEN ? "DARL SociaBuzz webhook ready" : "DARL SociaBuzz webhook: setup incomplete");
}
