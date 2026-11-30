// Short-lived TURN relay credentials for DARL Fighter online play (Cloudflare Realtime TURN).
// Uses Cloudflare (CF_TURN_KEY_ID + CF_TURN_API_TOKEN) or Metered (METERED_DOMAIN + METERED_API_KEY) from the Vercel
// environment; without either, only STUN is returned.
const STUN = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
let cache: { at: number; body: unknown } | null = null;

export async function GET(req: Request) {
  const origin = req.headers.get("origin") || req.headers.get("referer") || "";
  const allowed = /^https:\/\/([a-z0-9-]+\.)*langkahsuka\.art(\/|$)/i.test(origin) || /\.vercel\.app(\/|$)/i.test(origin);
  const id = process.env.CF_TURN_KEY_ID, token = process.env.CF_TURN_API_TOKEN;
  const mDomain = process.env.METERED_DOMAIN, mKey = process.env.METERED_API_KEY;
  const json = (body: unknown) => Response.json(body, { headers: { "cache-control": "private, no-store" } });
  if (!allowed || (!(id && token) && !(mDomain && mKey))) return json({ iceServers: STUN, turn: false });
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) return json(cache.body);
  if (!(id && token)) {
    try {
      const host = String(mDomain).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      const r = await fetch(`https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(String(mKey))}`);
      if (!r.ok) throw new Error(String(r.status));
      const list = (await r.json()) as { urls: string | string[]; username?: string; credential?: string }[];
      cache = { at: Date.now(), body: { iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }, ...list], turn: true } };
      return json(cache.body);
    } catch {
      return json({ iceServers: STUN, turn: false });
    }
  }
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
