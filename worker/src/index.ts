// deploy: 2026-11-30
// DARL Fighter relay: one Durable Object per 4-digit room code. It forwards messages between the host and
// the guest over WebSockets, so players connect on any network (WiFi, mobile data) without peer-to-peer/TURN.
import { DurableObject } from "cloudflare:workers";
import { Accounts, AccEnv } from "./accounts";
export { Accounts };

interface Env extends AccEnv { ROOMS: DurableObjectNamespace<Room>; ACCOUNTS: DurableObjectNamespace<Accounts> }
type Role = "host" | "guest";
const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(langkahsuka\.art|vercel\.app)$/i;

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
    const m = url.pathname.match(/^\/room\/(\d{4}|r[a-z0-9]{6})$/);
    if (!m) return new Response("DARL Fighter relay OK", { headers: { "content-type": "text/plain" } });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket expected", { status: 426 });
    const origin = req.headers.get("Origin") || "";
    if (!ALLOWED.test(origin)) return new Response("Forbidden", { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};
