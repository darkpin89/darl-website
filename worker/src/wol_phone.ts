// WOL RP phone: profiles, saved-contact cards, direct messages, Kicau (short posts) and Detak (short clips).
// A player is known by a secret kept in their own save; the server only keeps its hash, so nobody can post as someone else.
// Kept: the newest posts and clips, profile pictures, and messages that have not been picked up yet (7 days at most).
export type Sender = (ws: WebSocket, v: unknown) => void;
export type Lok = [number, number, string] | null;
const DAY = 864e5, NUM = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e5;
export const bersih = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, n);
const lok = (v: unknown): Lok => Array.isArray(v) && NUM(v[0]) && NUM(v[1]) ? [Math.round(v[0] as number), Math.round(v[1] as number), bersih(v[2], 40)] : null;
export const UID = (v: unknown) => /^[a-f0-9]{12}$/.test(String(v)) ? String(v) : "";
const MID = (v: unknown) => /^[a-f0-9]{16}$/.test(String(v)) ? String(v) : "";
type Row = Record<string, string | number | null | ArrayBuffer>;

export class Phone {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS pf(u TEXT PRIMARY KEY, n TEXT, no TEXT UNIQUE, av TEXT, t INTEGER);
      CREATE TABLE IF NOT EXISTS md(i TEXT PRIMARY KEY, u TEXT, k TEXT, b BLOB, t INTEGER);
      CREATE TABLE IF NOT EXISTS ps(i INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT, u TEXT, x TEXT, g TEXT, l TEXT, r INTEGER, s TEXT, t INTEGER);
      CREATE TABLE IF NOT EXISTS sk(p INTEGER, u TEXT, PRIMARY KEY(p, u));
      CREATE TABLE IF NOT EXISTS dm(i INTEGER PRIMARY KEY AUTOINCREMENT, ke TEXT, dr TEXT, x TEXT, l TEXT, t INTEGER)`);
  }
  private q(s: string, ...a: (string | number | null | ArrayBuffer)[]): Row[] { return this.sql.exec(s, ...a).toArray() as Row[]; }

  async uid(s: unknown): Promise<string> {
    if (!/^[a-f0-9]{32}$/.test(String(s))) return "";
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("wol-phone-" + s)));
    return [...h].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
  }
  // number is first come, first served; a clash gets a new one
  daftar(u: string, n: string, no: unknown, av: unknown): string {
    let N = /^\d{7}$/.test(String(no)) ? String(no) : "";
    while (!N || this.q("SELECT 1 FROM pf WHERE no=? AND u<>?", N, u).length) N = "4" + String(100000 + Math.floor(Math.random() * 899999));
    const a = MID(av) && this.q("SELECT 1 FROM md WHERE i=? AND u=?", MID(av), u).length ? MID(av) : null;
    this.sql.exec("INSERT INTO pf(u,n,no,av,t) VALUES(?,?,?,?,?) ON CONFLICT(u) DO UPDATE SET n=excluded.n,no=excluded.no,av=excluded.av,t=excluded.t", u, n, N, a, Date.now());
    return N;
  }
  kad(u: string): { u: string; n: string; no: string; av: string | null } | null { return (this.q("SELECT u,n,no,av FROM pf WHERE u=?", u)[0] as never) || null; }
  cariNo(no: unknown) { const r = /^\d{7}$/.test(String(no)) ? this.q("SELECT u FROM pf WHERE no=?", String(no))[0] : null; return r ? this.kad(r.u as string) : null; }

  simpanM(u: string, b: ArrayBuffer): string {
    const h = new Uint8Array(b, 0, Math.min(16, b.byteLength)), s = String.fromCharCode(...h);
    const k = h[0] === 255 && h[1] === 216 && h[2] === 255 ? "image/jpeg" : s.slice(4, 8) === "ftyp" ? "video/mp4" : h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3 ? "video/webm" : "";
    if (!k || b.byteLength > (k === "image/jpeg" ? 160e3 : 950e3)) return "";
    const i = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("");
    this.sql.exec("INSERT INTO md(i,u,k,b,t) VALUES(?,?,?,?,?)", i, u, k, b, Date.now());
    return i;
  }
  media(i: string): { k: string; b: ArrayBuffer } | null { return (this.q("SELECT k,b FROM md WHERE i=?", i)[0] as never) || null; }

  pos(u: string, m: { k?: unknown; x?: unknown; g?: unknown; l?: unknown; r?: unknown; s?: unknown }): number {
    const k = m.k === "d" ? "d" : "k", x = bersih(m.x, k === "d" ? 120 : 220), r = Number.isInteger(m.r) ? (m.r as number) : 0;
    const g = MID(m.g), jenis = g ? (this.q("SELECT k FROM md WHERE i=? AND u=?", g, u)[0]?.k as string) || "" : "";
    if (k === "d" ? !jenis.startsWith("video/") : g && jenis !== "image/jpeg") return 0;
    if (!x && !g) return 0;
    if (r && !this.q("SELECT 1 FROM ps WHERE i=? AND r=0", r).length) return 0;
    const l = k === "k" ? lok(m.l) : null;
    this.sql.exec("INSERT INTO ps(k,u,x,g,l,r,s,t) VALUES(?,?,?,?,?,?,?,?)", k, u, x, g || null, l && JSON.stringify(l), r, /^[a-z]{1,12}$/.test(String(m.s)) ? String(m.s) : null, Date.now());
    const i = this.q("SELECT last_insert_rowid() i")[0].i as number;
    this.kemas();
    return i;
  }
  // newest first; replies oldest first
  suapan(u: string, k: unknown, r: unknown, b: unknown) {
    const R = Number.isInteger(r) ? (r as number) : 0, B = Number.isInteger(b) ? (b as number) : 9e15;
    const L = R ? this.q("SELECT * FROM ps WHERE i=? OR r=? ORDER BY i LIMIT 60", R, R) : this.q("SELECT * FROM ps WHERE k=? AND r=0 AND i<? ORDER BY i DESC LIMIT 20", k === "d" ? "d" : "k", B);
    const P: Record<string, unknown> = {};
    const l = L.map((p) => {
      const U = p.u as string;
      P[U] ??= ((c) => (c ? { n: c.n, no: c.no, av: c.av } : { n: "Pemain", no: "", av: null }))(this.kad(U));
      return { i: p.i, u: U, x: p.x, g: p.g, l: p.l ? JSON.parse(p.l as string) : null, r: p.r, s: p.s, t: p.t, sk: this.q("SELECT COUNT(*) c FROM sk WHERE p=?", p.i as number)[0].c, me: this.q("SELECT 1 FROM sk WHERE p=? AND u=?", p.i as number, u).length, bl: this.q("SELECT COUNT(*) c FROM ps WHERE r=?", p.i as number)[0].c };
    });
    return { l, p: P };
  }
  suka(u: string, i: unknown): { i: number; n: number; a: number; u: string } | null {
    const p = Number.isInteger(i) && this.q("SELECT i,u FROM ps WHERE i=?", i as number)[0];
    if (!p) return null;
    const a = this.q("SELECT 1 FROM sk WHERE p=? AND u=?", p.i as number, u).length;
    if (a) this.sql.exec("DELETE FROM sk WHERE p=? AND u=?", p.i as number, u); else this.sql.exec("INSERT INTO sk(p,u) VALUES(?,?)", p.i as number, u);
    return { i: p.i as number, n: this.q("SELECT COUNT(*) c FROM sk WHERE p=?", p.i as number)[0].c as number, a: a ? 0 : 1, u: p.u as string };
  }
  pemilik(i: unknown): string { return Number.isInteger(i) ? (this.q("SELECT u FROM ps WHERE i=?", i as number)[0]?.u as string) || "" : ""; }
  padam(u: string, i: unknown): boolean {
    if (!Number.isInteger(i) || this.pemilik(i) !== u) return false;
    this.buang(i as number);
    return true;
  }
  private buang(i: number) {
    for (const p of this.q("SELECT i,g FROM ps WHERE i=? OR r=?", i, i)) { this.sql.exec("DELETE FROM sk WHERE p=?", p.i as number); if (p.g) this.sql.exec("DELETE FROM md WHERE i=?", p.g as string); }
    this.sql.exec("DELETE FROM ps WHERE i=? OR r=?", i, i);
  }
  // waiting messages: 40 per person, 7 days
  tunggu(ke: string, dr: string, x: string, l: Lok) {
    if (!this.kad(ke)) return false;
    if ((this.q("SELECT COUNT(*) c FROM dm WHERE ke=?", ke)[0].c as number) >= 40) return false;
    this.sql.exec("INSERT INTO dm(ke,dr,x,l,t) VALUES(?,?,?,?,?)", ke, dr, x, l && JSON.stringify(l), Date.now());
    return true;
  }
  ambil(ke: string) {
    const L = this.q("SELECT dr,x,l,t FROM dm WHERE ke=? ORDER BY i", ke).map((m) => ({ k: this.kad(m.dr as string), x: m.x, l: m.l ? JSON.parse(m.l as string) : null, w: m.t })).filter((m) => m.k);
    this.sql.exec("DELETE FROM dm WHERE ke=?", ke);
    return L;
  }
  lok = lok;
  // newest 200 posts for 30 days, newest 40 clips for 30 days; pictures nobody uses go after an hour
  kemas() {
    const n = Date.now();
    for (const [k, c] of [["k", 200], ["d", 40]] as const)
      for (const p of this.q("SELECT i FROM ps WHERE k=? AND r=0 AND (t<? OR i NOT IN (SELECT i FROM ps WHERE k=? AND r=0 ORDER BY i DESC LIMIT ?))", k, n - 30 * DAY, k, c)) this.buang(p.i as number);
    this.sql.exec("DELETE FROM md WHERE t<? AND i NOT IN (SELECT g FROM ps WHERE g IS NOT NULL) AND i NOT IN (SELECT av FROM pf WHERE av IS NOT NULL)", n - 36e5);
    this.sql.exec("DELETE FROM dm WHERE t<?", n - 7 * DAY);
  }
}
