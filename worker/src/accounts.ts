// DARL Fighter accounts: one Durable Object ("main") with SQLite holds every player.
// Google Sign-In ID token -> verified here -> player row (numeric ID, nickname, avatar) -> signed session token.
import { DurableObject } from "cloudflare:workers";

export interface AccEnv { GOOGLE_CLIENT_ID: string; JWKS_URL?: string }
export type Player = { id: number; nick: string; av: number; created: number; rating: number; wins: number; losses: number; draws: number; streak: number; best: number };
type QE = { r: number; t: number; last: number };
type MatchRow = { id: string; a: number; b: number; created: number; ra: string | null; rb: string | null; ta: number | null; tb: number | null; settled: number; winner: number | null; da: number | null; db: number | null };
const RESULTS = new Set(["win", "loss", "draw"]);
const GRACE = 60e3;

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
  private queue = new Map<number, QE>();
  private found = new Map<number, unknown>();
  private secret: CryptoKey | null = null;

  private init() {
    if (this.ready) return;
    const sql = this.ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT UNIQUE NOT NULL, nick TEXT, av INTEGER DEFAULT 0, created INTEGER, last INTEGER)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)`);
    const cols = new Set(sql.exec(`PRAGMA table_info(players)`).toArray().map(r => (r as { name: string }).name));
    for (const [c, d] of [["rating", "INTEGER DEFAULT 1000"], ["wins", "INTEGER DEFAULT 0"], ["losses", "INTEGER DEFAULT 0"], ["draws", "INTEGER DEFAULT 0"], ["streak", "INTEGER DEFAULT 0"], ["best", "INTEGER DEFAULT 0"]])
      if (!cols.has(c)) sql.exec(`ALTER TABLE players ADD COLUMN ${c} ${d}`);
    sql.exec(`CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, a INTEGER, b INTEGER, created INTEGER, ra TEXT, rb TEXT, ta INTEGER, tb INTEGER, settled INTEGER DEFAULT 0, winner INTEGER, da INTEGER, db INTEGER)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS players_rating ON players(rating DESC)`);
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
    return (this.ctx.storage.sql.exec(`SELECT id,nick,av,created,rating,wins,losses,draws,streak,best FROM players WHERE id=?`, id).toArray()[0] as Player) ?? null;
  }
  private pub(p: Player) { return { id: p.id, nick: p.nick, av: p.av, rating: p.rating }; }
  private match(id: string): MatchRow | null { return (this.ctx.storage.sql.exec(`SELECT * FROM matches WHERE id=?`, id).toArray()[0] as MatchRow) ?? null; }

  // pair players whose ratings are close; the allowed gap widens the longer they wait
  private poll(me: Player) {
    const now = Date.now();
    for (const [k, e] of this.queue) if (now - e.last > 8000) this.queue.delete(k);
    const done = this.found.get(me.id);
    if (done) { this.found.delete(me.id); this.queue.delete(me.id); return done; }
    const mine = this.queue.get(me.id) ?? { r: me.rating, t: now, last: now };
    mine.last = now; mine.r = me.rating; this.queue.set(me.id, mine);
    let best: number | null = null, bestGap = Infinity;
    for (const [k, e] of this.queue) {
      if (k === me.id) continue;
      const wait = (now - Math.min(e.t, mine.t)) / 1000, win = Math.min(800, 100 + 30 * wait), gap = Math.abs(e.r - mine.r);
      if (gap <= win && gap < bestGap) { best = k; bestGap = gap; }
    }
    if (best == null) return { status: "waiting", wait: Math.round((now - mine.t) / 1000), inQueue: this.queue.size };
    const opp = this.get(best)!;
    this.queue.delete(best); this.queue.delete(me.id);
    const id = b64u(crypto.getRandomValues(new Uint8Array(9)));
    const code = "r" + Array.from(crypto.getRandomValues(new Uint8Array(6)), v => "abcdefghjkmnpqrstuvwxyz23456789"[v % 31]).join("");
    const meHost = Math.random() < 0.5;
    this.ctx.storage.sql.exec(`INSERT INTO matches(id,a,b,created) VALUES(?,?,?,?)`, id, me.id, opp.id, now);
    this.found.set(opp.id, { status: "matched", match: { id, code, role: meHost ? "guest" : "host", opp: this.pub(me) } });
    return { status: "matched", match: { id, code, role: meHost ? "host" : "guest", opp: this.pub(opp) } };
  }

  // decide a match once both reports agree, or once a lone report has waited out the grace period
  private settle(m: MatchRow) {
    if (m.settled) return m;
    const now = Date.now(), sql = this.ctx.storage.sql;
    let winner: number | null | undefined, voided = false;
    const lone = (r: string, me: number, other: number) => (r === "win" ? me : r === "loss" ? other : null);
    if (m.ra && m.rb) {
      if (m.ra === "win" && m.rb === "loss") winner = m.a;
      else if (m.ra === "loss" && m.rb === "win") winner = m.b;
      else if (m.ra === "draw" && m.rb === "draw") winner = null;
      else voided = true;
    } else if (m.ra && now - (m.ta || 0) > GRACE) winner = lone(m.ra, m.a, m.b);
    else if (m.rb && now - (m.tb || 0) > GRACE) winner = lone(m.rb, m.b, m.a);
    else if (!m.ra && !m.rb && now - m.created > 30 * 60e3) voided = true;
    else return m;
    if (voided) { sql.exec(`UPDATE matches SET settled=2 WHERE id=?`, m.id); return this.match(m.id)!; }
    const A = this.get(m.a)!, B = this.get(m.b)!;
    const ea = 1 / (1 + 10 ** ((B.rating - A.rating) / 400));
    const sa = winner === m.a ? 1 : winner === m.b ? 0 : 0.5;
    const k = (p: Player) => (p.wins + p.losses + p.draws < 10 ? 40 : 32);
    let da = Math.round(k(A) * (sa - ea)), db = Math.round(k(B) * ((1 - sa) - (1 - ea)));
    if (sa === 1) { da = Math.max(1, da); db = Math.min(-1, db); } else if (sa === 0) { da = Math.min(-1, da); db = Math.max(1, db); }
    const apply = (p: Player, d: number, res: number) =>
      sql.exec(`UPDATE players SET rating=MAX(0,rating+?), wins=wins+?, losses=losses+?, draws=draws+?, streak=?, best=MAX(best,?) WHERE id=?`,
        d, res === 1 ? 1 : 0, res === 0 ? 1 : 0, res === 0.5 ? 1 : 0, res === 1 ? p.streak + 1 : res === 0.5 ? p.streak : 0, res === 1 ? p.streak + 1 : 0, p.id);
    apply(A, da, sa); apply(B, db, 1 - sa);
    sql.exec(`UPDATE matches SET settled=1, winner=?, da=?, db=? WHERE id=?`, winner ?? null, da, db, m.id);
    return this.match(m.id)!;
  }
  private sweep() {
    const now = Date.now();
    const rows = this.ctx.storage.sql.exec(`SELECT * FROM matches WHERE settled=0 AND ((ra IS NOT NULL AND ta<?) OR (rb IS NOT NULL AND tb<?) OR created<?) LIMIT 20`, now - GRACE, now - GRACE, now - 30 * 60e3).toArray() as MatchRow[];
    for (const m of rows) this.settle(m);
  }
  private view(m: MatchRow, me: number) {
    const side = m.a === me ? "a" : "b";
    const p = this.get(me)!;
    return { id: m.id, settled: m.settled, winner: m.winner === me ? "me" : m.winner == null ? (m.settled === 1 ? "draw" : null) : "opp",
      delta: m.settled === 1 ? (side === "a" ? m.da : m.db) : null, reported: !!(side === "a" ? m.ra : m.rb), player: p };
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
      if (url.pathname === "/leaderboard") {
        const top = sql.exec(`SELECT id,nick,av,rating,wins,losses,draws,best FROM players WHERE nick IS NOT NULL AND wins+losses+draws>0 ORDER BY rating DESC, wins DESC LIMIT 50`).toArray();
        let me = null;
        if (id) { const p = this.get(id); if (p) me = { ...p, rank: (sql.exec(`SELECT COUNT(*) AS n FROM players WHERE wins+losses+draws>0 AND rating>?`, p.rating).toArray()[0] as { n: number }).n + 1 }; }
        return j({ top, me });
      }
      if (url.pathname.startsWith("/ranked/")) {
        if (!id) return j({ error: "auth" }, 401);
        const me = this.get(id);
        if (!me || !me.nick) return j({ error: "auth" }, 401);
        this.sweep();
        if (url.pathname === "/ranked/queue" && req.method === "POST") return j(this.poll(me));
        if (url.pathname === "/ranked/cancel" && req.method === "POST") { this.queue.delete(id); this.found.delete(id); return j({ ok: true }); }
        const body = (req.method === "POST" ? await req.json().catch(() => ({})) : {}) as { id?: string; result?: string };
        const mid = String(body.id ?? url.searchParams.get("id") ?? "");
        let m = this.match(mid);
        if (!m || (m.a !== id && m.b !== id)) return j({ error: "match" }, 404);
        if (url.pathname === "/ranked/result" && req.method === "POST" && !m.settled) {
          const r = String(body.result ?? "");
          if (!RESULTS.has(r)) return j({ error: "result" }, 400);
          if (m.a === id && !m.ra) sql.exec(`UPDATE matches SET ra=?, ta=? WHERE id=?`, r, Date.now(), m.id);
          if (m.b === id && !m.rb) sql.exec(`UPDATE matches SET rb=?, tb=? WHERE id=?`, r, Date.now(), m.id);
          m = this.match(mid)!;
        }
        if (url.pathname === "/ranked/abort" && req.method === "POST" && !m.settled && !m.ra && !m.rb) {
          sql.exec(`UPDATE matches SET settled=2 WHERE id=?`, m.id);
          m = this.match(mid)!;
        }
        return j(this.view(this.settle(m), id));
      }
      return j({ error: "not-found" }, 404);
    } catch (e) { return j({ error: "server", detail: String(e) }, 500); }
  }
}
