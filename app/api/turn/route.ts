// Short-lived TURN relay credentials for DARL Fighter online play (Cloudflare Realtime TURN).
// Needs CF_TURN_KEY_ID and CF_TURN_API_TOKEN in the Vercel environment; without them only STUN is returned.
const STUN = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
let cache: { at: number; body: unknown } | null = null;

export async function GET(req: Request) {
  const origin = req.headers.get("origin") || req.headers.get("referer") || "";
  const allowed = /^https:\/\/([a-z0-9-]+\.)*langkahsuka\.art(\/|$)/i.test(origin) || /\.vercel\.app(\/|$)/i.test(origin);
  const id = process.env.CF_TURN_KEY_ID, token = process.env.CF_TURN_API_TOKEN;
  const json = (body: unknown) => Response.json(body, { headers: { "cache-control": "private, no-store" } });
  if (!id || !token || !allowed) return json({ iceServers: STUN, turn: false });
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) return json(cache.body);
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 6 * 60 * 60 }),
    });
    if (!r.ok) throw new Error(String(r.status));
    const d = (await r.json()) as { iceServers: { urls: string | string[]; username?: string; credential?: string }[] };
    // port 53 URLs can stall in browsers; drop them
    const ice = d.iceServers.map((s) => ({ ...s, urls: ([] as string[]).concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) }));
    cache = { at: Date.now(), body: { iceServers: [...ice, { urls: "stun:stun.l.google.com:19302" }], turn: true } };
    return json(cache.body);
  } catch {
    return json({ iceServers: STUN, turn: false });
  }
}
