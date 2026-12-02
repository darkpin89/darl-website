// Tiny Upstash Redis REST client (no extra packages). Works with the Vercel Upstash/KV integration env vars.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const redisReady = () => Boolean(URL_ && TOKEN);
export async function redis(...cmd: (string | number)[]): Promise<unknown> {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd.map(String)),
    cache: "no-store",
  });
  const j = (await r.json()) as { result?: unknown; error?: string };
  if (j.error) throw new Error(j.error);
  return j.result;
}
export const SB_QUEUE = "darl:stage:sociabuzz";
