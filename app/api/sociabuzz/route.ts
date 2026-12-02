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
  if (!redisReady()) return ok("storage not connected", 503);
  // accept JSON or form bodies
  const raw = await req.text();
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(raw); } catch { try { body = Object.fromEntries(new URLSearchParams(raw)); } catch {} }
  // token: sb-webhook-token header, or any header / body field whose value equals the token
  const hdrs: [string, string][] = []; req.headers.forEach((v, k) => hdrs.push([k, v]));
  const cand = [req.headers.get("sb-webhook-token") || "", ...hdrs.map(([, v]) => v.replace(/^Bearer\s+/i, "")), ...Object.values(body).map((v) => String(v ?? ""))];
  const authed = cand.some((v) => v && same(v.trim(), want));
  // keep the last request for debugging (header names + body keys only, no values of secrets)
  try {
    await redis("SET", `${SB_QUEUE}:last`, JSON.stringify({ t: Date.now(), authed, headers: hdrs.map(([k]) => k), keys: Object.keys(body), supporter: body.supporter ?? null, ctype: req.headers.get("content-type") }), "EX", 86400);
  } catch {}
  if (!authed) return ok("unauthorized", 401);
  const str = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const item: { id: string; name: string; amount: number; currency: string; message: string; test: boolean; t: number } = {
    id: str(body.id, 80) || String(Date.now()),
    name: str(body.supporter || body.supporter_name || body.name, 40) || "Someone",
    amount: Number(body.amount_settled ?? body.amount ?? 0) || 0,
    currency: str(body.currency_settled || body.currency, 8) || "",
    message: str(body.message, 200),
    test: /test notifikasi|test notification/i.test(String(body.message || "")),
    t: Date.now(),
  };
  // ignore retries of the same support
  // test notifications reuse one id: give each its own so every test shows up
  // retries of the same delivery share id + created_at; a new Test Notification gets a new created_at (or we tag it)
  const created = str(body.created_at, 40);
  const key = `${item.id}|${created}`;
  const isTest = item.test || /@example\.com$/i.test(String(body.email_supporter || ""));
  if (!isTest) {
    const fresh = await redis("SET", `${SB_QUEUE}:seen:${key}`, "1", "NX", "EX", 600);
    if (fresh !== "OK") return ok("OK");
  }
  if (isTest) item.t = Date.now();
  item.id = isTest ? `${item.id}-test-${Date.now()}` : `${item.id}-${created || item.t}`;
  await redis("RPUSH", SB_QUEUE, JSON.stringify(item));
  await redis("LTRIM", SB_QUEUE, -100, -1);
  await redis("EXPIRE", SB_QUEUE, 7 * 86400);
  return ok("OK");
}

export async function GET() {
  return ok(redisReady() && process.env.SOCIABUZZ_TOKEN ? "DARL SociaBuzz webhook ready" : "DARL SociaBuzz webhook: setup incomplete");
}
