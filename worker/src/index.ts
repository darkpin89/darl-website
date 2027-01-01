// deploy: 2026-11-30
// DARL Fighter relay: one Durable Object per 4-digit room code. It forwards messages between the host and
// the guest over WebSockets, so players connect on any network (WiFi, mobile data) without peer-to-peer/TURN.
import { DurableObject } from "cloudflare:workers";
import { Accounts, AccEnv } from "./accounts";
import { WolRoom } from "./wol";
export { Accounts, WolRoom };

interface Env extends AccEnv { ROOMS: DurableObjectNamespace<Room>; ACCOUNTS: DurableObjectNamespace<Accounts>; SONGS?: R2Bucket; SONG_SECRET?: string; WOL: DurableObjectNamespace<WolRoom>; WOL_OK: string; WOL_DEV?: string }
type Role = "host" | "guest";
const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(langkahsuka\.art|vercel\.app)$/i;

// ---- LIVE Stage song cloud (R2): private, only for stages that are logged in on darl.langkahsuka.art ----
// The website hands a logged-in stage a short-lived token: base64url({o:"darl"|"jane",exp}) + "." + hex HMAC-SHA256(SONG_SECRET).
// Each stage may upload / delete only its own folder ("darl" or "jane"); both may read both (for collab).
const enc = new TextEncoder();
async function songAuth(req: Request, env: Env): Promise<{ o: string } | null> {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const [p, sig] = t.split(".");
  if (!p || !sig || !env.SONG_SECRET) return null;
  const key = await crypto.subtle.importKey("raw", enc.encode(env.SONG_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const mac = new Uint8Array((sig.match(/../g) || []).map((h) => parseInt(h, 16)));
  if (mac.length !== 32 || !(await crypto.subtle.verify("HMAC", key, mac, enc.encode(p)))) return null;
  try {
    const j = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
    if (!/^(darl|jane)$/.test(j.o) || !(j.exp > Date.now() / 1000)) return null;
    return { o: j.o };
  } catch { return null; }
}
async function songs(req: Request, env: Env, o: string, id: string | undefined, ext: string | undefined, cors: Record<string, string>): Promise<Response> {
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...cors, "content-type": "application/json" } });
  if (!env.SONGS || !env.SONG_SECRET) return json({ error: "song cloud not set up" }, 503);
  const who = await songAuth(req, env);
  if (!who) return json({ error: "unauthorized" }, 401);
  if (!id) {   // list my / their songs
    const out: { id: string; t: string; size: number; at: number }[] = [];
    let cursor: string | undefined;
    do {
      const r = await env.SONGS.list({ prefix: o + "/", cursor, include: ["customMetadata"] });
      for (const ob of r.objects) if (ob.key.endsWith(".mp3")) out.push({ id: ob.key.slice(o.length + 1, -4), t: ob.customMetadata?.t || "", size: ob.size, at: ob.uploaded.getTime() });
      cursor = r.truncated ? r.cursor : undefined;
    } while (cursor);
    return json({ songs: out });
  }
  const key = `${o}/${id}.${ext}`;
  if (req.method === "GET") {
    const obj = await env.SONGS.get(key);
    if (!obj) return json({ error: "not found" }, 404);
    return new Response(obj.body, { headers: { ...cors, "content-type": ext === "mp3" ? "audio/mpeg" : "application/json", "cache-control": "private, max-age=3600" } });
  }
  if (who.o !== o) return json({ error: "forbidden" }, 403);
  if (req.method === "PUT") {
    const body = await req.arrayBuffer();
    if (!body.byteLength || body.byteLength > 60e6) return json({ error: "bad size" }, 413);
    let t = "";
    try { t = decodeURIComponent(req.headers.get("x-title") || "").slice(0, 120); } catch { /* */ }
    await env.SONGS.put(key, body, { httpMetadata: { contentType: ext === "mp3" ? "audio/mpeg" : "application/json" }, customMetadata: { t } });
    return json({ ok: true, size: body.byteLength });
  }
  if (req.method === "DELETE") { await env.SONGS.delete([`${o}/${id}.mp3`, `${o}/${id}.json`]); return json({ ok: true }); }
  return json({ error: "method" }, 405);
}

export class Room extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const role = new URL(req.url).searchParams.get("role") as Role;
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const hosts = this.ctx.getWebSockets("host"), guests = this.ctx.getWebSockets("guest");
    let error = "";
    if (role !== "host" && role !== "guest") error = "bad-role";
    else if (role === "host" && hosts.length) error = "unavailable-id";
    else if (role === "guest" && !hosts.length) error = "peer-unavailable";
    else if (role === "guest" && guests.length) error = "room-full";
    if (error) {
      // a browser can't read HTTP errors on a WebSocket upgrade, so accept, report, close
      server.accept();
      server.send(JSON.stringify({ __sys: "error", type: error }));
      server.close(1008, error);
      return new Response(null, { status: 101, webSocket: client });
    }
    this.ctx.acceptWebSocket(server, [role]);
    server.send(JSON.stringify({ __sys: "ok", role }));
    if (role === "guest") for (const h of hosts) h.send(JSON.stringify({ __sys: "peer-join" }));
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    const [role] = this.ctx.getTags(ws);
    if (typeof msg === "string" && msg === "ping") return; // keep-alive
    for (const o of this.ctx.getWebSockets(role === "host" ? "guest" : "host")) {
      try { o.send(msg); } catch { /* peer gone */ }
    }
  }
  async webSocketClose(ws: WebSocket) { this.left(ws); }
  async webSocketError(ws: WebSocket) { this.left(ws); }
  private left(ws: WebSocket) {
    const [role] = this.ctx.getTags(ws);
    for (const o of this.ctx.getWebSockets(role === "host" ? "guest" : "host")) {
      try { o.send(JSON.stringify({ __sys: "peer-left" })); if (role === "host") o.close(1000, "host-left"); } catch { /* */ }
    }
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/auth/google" || url.pathname === "/me" || url.pathname === "/leaderboard" || url.pathname.startsWith("/ranked/")) {
      const origin = req.headers.get("Origin") || "";
      const cors: Record<string, string> = ALLOWED.test(origin) ? { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-max-age": "86400", vary: "Origin" } : {};
      if (req.method === "OPTIONS") return new Response(null, { status: ALLOWED.test(origin) ? 204 : 403, headers: cors });
      if (!ALLOWED.test(origin)) return new Response("Forbidden", { status: 403 });
      const r = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName("main")).fetch(req);
      const out = new Response(r.body, r);
      for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    }
    const sm = url.pathname.match(/^\/songs\/(darl|jane)\/(?:([a-z0-9][a-z0-9_-]{0,79})\.(mp3|json))?$/);
    if (sm) {
      const origin = req.headers.get("Origin") || "";
      const cors: Record<string, string> = ALLOWED.test(origin) ? { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization,content-type,x-title", "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS", "access-control-max-age": "86400", vary: "Origin" } : {};
      if (req.method === "OPTIONS") return new Response(null, { status: ALLOWED.test(origin) ? 204 : 403, headers: cors });
      if (!ALLOWED.test(origin)) return new Response("Forbidden", { status: 403 });
      return songs(req, env, sm[1], sm[2], sm[3], cors);
    }
    const wm = url.pathname.match(/^\/wol\/([a-f0-9]{40})(\/m(?:\/[a-f0-9]{16})?)?$/);
    if (wm) {   // WOL RP: only people with the private link can work out the room id
      const origin = req.headers.get("Origin") || "";
      if (!ALLOWED.test(origin) && !(env.WOL_DEV && /^http:\/\/localhost:\d+$/.test(origin))) return new Response("Forbidden", { status: 403 });
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-headers": "x-wol,content-type", "access-control-allow-methods": "GET,POST", "access-control-max-age": "86400", vary: "Origin" } });
      const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(wm[1])))].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (h !== env.WOL_OK) return new Response("Not found", { status: 404, headers: { "access-control-allow-origin": origin } });
      const r = await env.WOL.get(env.WOL.idFromName("main")).fetch(req);
      if (r.webSocket) return r;
      const o = new Response(r.body, r); o.headers.set("access-control-allow-origin", origin); o.headers.set("vary", "Origin");
      return o;
    }
    const m = url.pathname.match(/^\/room\/(\d{4}|r[a-z0-9]{6})$/);
    if (!m) return new Response("DARL Fighter relay OK", { headers: { "content-type": "text/plain" } });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket expected", { status: 426 });
    const origin = req.headers.get("Origin") || "";
    if (!ALLOWED.test(origin)) return new Response("Forbidden", { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};
