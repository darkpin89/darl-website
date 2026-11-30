// DARL Fighter accounts: one Durable Object ("main") with SQLite holds every player.
// Google Sign-In ID token -> verified here -> player row (numeric ID, nickname, avatar) -> signed session token.
import { DurableObject } from "cloudflare:workers";

export interface AccEnv { GOOGLE_CLIENT_ID: string; JWKS_URL?: string }
export type Player = { id: number; nick: string; av: number; created: number };

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const AVATARS = 10;
export const cleanNick = (n: unknown) => {
  const s = String(n ?? "").normalize("NFKC").replace(/[\u0000-\u001f<>"`\\]/g, "").replace(/\s+/g, " ").trim();
  return [...s].length >= 3 && [...s].length <= 16 ? s : null;
};

let jwks: { keys: JsonWebKey[]; t: number } | null = null;

export class Accounts extends DurableObject<AccEnv> {
  private ready = false;
  private secret: CryptoKey | null = null;

  private init() {
    if (this.ready) return;
    const sql = this.ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT UNIQUE NOT NULL, nick TEXT, av INTEGER DEFAULT 0, created INTEGER, last INTEGER)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)`);
    // player numbers start at 100001
    if (!sql.exec(`SELECT 1 FROM sqlite_sequence WHERE name='players'`).toArray().length && !sql.exec(`SELECT 1 FROM players LIMIT 1`).toArray().length)
      sql.exec(`INSERT INTO sqlite_sequence(name,seq) VALUES('players',100000)`);
    this.ready = true;
  }
  private async key() {
    if (this.secret) return this.secret;
    this.init();
    let row = this.ctx.storage.sql.exec(`SELECT v FROM meta WHERE k='secret'`).toArray()[0] as { v: string } | undefined;
    if (!row) { const v = b64u(crypto.getRandomValues(new Uint8Array(32))); this.ctx.storage.sql.exec(`INSERT INTO meta VALUES('secret',?)`, v); row = { v }; }
    this.secret = await crypto.subtle.importKey("raw", unb64u(row.v), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    return this.secret;
  }
  private async session(id: number) {
    const body = b64u(enc.encode(JSON.stringify({ id, exp: Date.now() + 180 * 864e5 })));
    return body + "." + b64u(await crypto.subtle.sign("HMAC", await this.key(), enc.encode(body)));
  }
  private async whoami(tok: string | null): Promise<number | null> {
    if (!tok) return null;
    const [body, sig] = tok.split(".");
    if (!body || !sig) return null;
    try {
      if (!(await crypto.subtle.verify("HMAC", await this.key(), unb64u(sig), enc.encode(body)))) return null;
      const p = JSON.parse(new TextDecoder().decode(unb64u(body)));
      return p.exp > Date.now() ? p.id : null;
    } catch { return null; }
  }
  private async verifyGoogle(cred: string) {
    const [h, p, s] = cred.split(".");
    const head = JSON.parse(new TextDecoder().decode(unb64u(h)));
    if (!jwks || Date.now() - jwks.t > 3600e3) jwks = { keys: ((await (await fetch(this.env.JWKS_URL || "https://www.googleapis.com/oauth2/v3/certs")).json()) as { keys: JsonWebKey[] }).keys, t: Date.now() };
    const jwk = jwks.keys.find(k => (k as { kid?: string }).kid === head.kid);
    if (!jwk || head.alg !== "RS256") throw new Error("bad-key");
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(s), enc.encode(h + "." + p)))) throw new Error("bad-sig");
    const c = JSON.parse(new TextDecoder().decode(unb64u(p)));
    if (c.aud !== this.env.GOOGLE_CLIENT_ID) throw new Error("bad-aud");
    if (c.iss !== "accounts.google.com" && c.iss !== "https://accounts.google.com") throw new Error("bad-iss");
    if (c.exp * 1000 < Date.now() - 60e3) throw new Error("expired");
    return { sub: String(c.sub), name: String(c.given_name || c.name || "") };
  }
  private get(id: number): Player | null {
    return (this.ctx.storage.sql.exec(`SELECT id,nick,av,created FROM players WHERE id=?`, id).toArray()[0] as Player) ?? null;
  }

  async fetch(req: Request): Promise<Response> {
    this.init();
    const url = new URL(req.url), sql = this.ctx.storage.sql;
    const j = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });
    try {
      if (url.pathname === "/auth/google" && req.method === "POST") {
        const { credential } = (await req.json()) as { credential?: string };
        if (!credential) return j({ error: "no-credential" }, 400);
        let g;
        try { g = await this.verifyGoogle(credential); } catch (e) { return j({ error: "google-" + (e as Error).message }, 401); }
        let row = sql.exec(`SELECT id FROM players WHERE sub=?`, g.sub).toArray()[0] as { id: number } | undefined;
        const isNew = !row;
        if (!row) row = sql.exec(`INSERT INTO players(sub,nick,av,created,last) VALUES(?,NULL,?,?,?) RETURNING id`, g.sub, Math.floor(Math.random() * AVATARS), Date.now(), Date.now()).toArray()[0] as { id: number };
        else sql.exec(`UPDATE players SET last=? WHERE id=?`, Date.now(), row.id);
        return j({ token: await this.session(row.id), player: this.get(row.id), isNew, suggest: cleanNick(g.name) });
      }
      const id = await this.whoami((req.headers.get("authorization") || "").replace(/^Bearer /, ""));
      if (url.pathname === "/me") {
        if (!id) return j({ error: "auth" }, 401);
        if (req.method === "POST") {
          const b = (await req.json()) as { nick?: string; av?: number };
          const nick = cleanNick(b.nick), av = Number(b.av);
          if (!nick) return j({ error: "nick" }, 400);
          if (!Number.isInteger(av) || av < 0 || av >= AVATARS) return j({ error: "avatar" }, 400);
          sql.exec(`UPDATE players SET nick=?,av=? WHERE id=?`, nick, av, id);
        }
        const p = this.get(id);
        return p ? j({ player: p }) : j({ error: "auth" }, 401);
      }
      return j({ error: "not-found" }, 404);
    } catch (e) { return j({ error: "server", detail: String(e) }, 500); }
  }
}
