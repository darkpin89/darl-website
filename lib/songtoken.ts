// Short-lived token that lets a logged-in stage use the private song cloud (R2 behind the relay Worker).
// Same secret (SONG_SECRET) is set on Vercel and on the Worker (via the GitHub secret of the same name).
import { createHmac } from "crypto";

export const RELAY = "https://darl-fighter-relay.darkpin89.workers.dev";
export function songToken(o: "darl" | "jane") {
  const secret = process.env.SONG_SECRET;
  if (!secret) return Response.json({ error: "SONG_SECRET belum ditetapkan" }, { status: 503, headers: { "cache-control": "no-store" } });
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const p = Buffer.from(JSON.stringify({ o, exp })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const sig = createHmac("sha256", secret).update(p).digest("hex");
  return Response.json({ token: `${p}.${sig}`, o, exp, relay: RELAY }, { headers: { "cache-control": "no-store" } });
}
