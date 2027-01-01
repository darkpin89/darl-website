// WOL RP room: up to 20 players share one island. The browser simulates its own player; this object relays
// position, look, parked vehicle, chat and voice (never stored). Money and items stay on the device for now.
// Only the phone keeps anything: see wol_phone.ts.
import { DurableObject } from "cloudflare:workers";
import { Phone, UID, bersih } from "./wol_phone";

export const WOL_MAX = 20, NEAR = 25, HPN = 10;   // metres: nearby chat and voice, sharing a contact
type P = { id: number; n: string; r: unknown; k: unknown; s: unknown[] | null; j: string; t: number; tok: number; at: number; chat: number; dengar: boolean; vt: number; va: number; u: string; hp: number; pt: number; cl: P | null; rg: P | null; rd: boolean; ms: number; nk: [P, number] | null; nkt: number };
const MODEL = /^(elma|buat)$/, NUM = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e5;
const name = (v: unknown) => String(v ?? "").replace(/[<>&"\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 18) || "Pemain";

// state: [kind, x, y, z, yaw, ...up to 6 small extras (numbers or short words)]
function state(a: unknown): unknown[] | null {
  if (!Array.isArray(a) || a.length < 5 || a.length > 11 || ![0, 1, 2, 3].includes(a[0]) || !a.slice(1, 5).every(NUM)) return null;
  return a.slice(5).every((v) => NUM(v) || (typeof v === "string" && /^[\w=-]{0,24}$/.test(v))) ? a : null;
}
function look(r: unknown): unknown | null {
  const o = r as { m?: string; r?: unknown };
  if (!o || typeof o !== "object" || !MODEL.test(String(o.m)) || JSON.stringify(o).length > 2500) return null;
  return { m: o.m, r: o.r && typeof o.r === "object" && !Array.isArray(o.r) ? o.r : null };
}
function vehicle(k: unknown): unknown | null {
  const o = k as { m?: string; c?: string; p?: unknown; l?: unknown };
  if (!o || typeof o !== "object" || !/^[a-z0-9]{2,12}$/.test(String(o.m))) return null;
  const p = Array.isArray(o.p) && o.p.length === 4 && o.p.every(NUM) ? o.p : null;
  return { m: o.m, c: /^#[0-9a-f]{6}$/i.test(String(o.c)) ? o.c : "#ffffff", p, l: o.l ? 1 : 0 };
}

export class WolRoom extends DurableObject {
  private ps = new Map<WebSocket, P>();
  private kotor = new Set<number>();
  private jauh = new Set<number>();
  private f: ReturnType<typeof setTimeout> | null = null;
  private iv: ReturnType<typeof setInterval> | null = null;
  private n = 0;
  private yt = new Map<string, { v: string; n: string; t: number }>();   // building -> song playing there
  private ytT = new Map<string, number>();
  private ph_: Phone | null = null;
  private get ph() { return (this.ph_ ??= new Phone(this.ctx.storage.sql)); }

  async fetch(req: Request): Promise<Response> {
    const md = new URL(req.url).pathname.match(/\/m(?:\/([a-f0-9]{16}))?$/);
    if (md) return this.media(req, md[1]);
    if (req.headers.get("Upgrade") !== "websocket") return new Response(JSON.stringify({ n: this.ps.size, max: WOL_MAX }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    const pair = new WebSocketPair(), ws = pair[1];
    ws.accept();
    try { ws.binaryType = "arraybuffer"; } catch { /* older runtime: already ArrayBuffer */ }
    const bye = (x: string) => { try { ws.send(JSON.stringify({ t: "x", x })); ws.close(1008, x); } catch { /* */ } };
    let joined = false;
    const late = setTimeout(() => { if (!joined) bye("lambat"); }, 10000);
    ws.addEventListener("message", (e) => {
      if (e.data instanceof ArrayBuffer) return this.suara(ws, e.data);
      if (typeof e.data !== "string" || e.data.length > 4000) return;
      let m: { t?: string; n?: unknown; r?: unknown; a?: unknown; k?: unknown; m?: unknown; d?: unknown; [k: string]: unknown };
      try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m !== "object") return;
      const p = this.ps.get(ws);
      if (!p) {
        if (m.t !== "masuk" || joined) return;
        if (this.ps.size >= WOL_MAX) { joined = true; clearTimeout(late); return bye("penuh"); }
        const r = look(m.r);
        if (!r) { clearTimeout(late); return bye("rosak"); }
        joined = true; clearTimeout(late);
        const ada = new Set([...this.ps.values()].map((q) => q.id));
        let id = 1; while (ada.has(id)) id++;
        const q: P = { id, n: name(m.n), r, k: vehicle(m.k), s: null, j: "", t: Date.now(), tok: 40, at: Date.now(), chat: 0, dengar: true, vt: 14, va: Date.now(), u: "", hp: 0, pt: 0, cl: null, rg: null, rd: false, ms: 0, nk: null, nkt: 0 };
        ws.send(JSON.stringify({ t: "hai", id, max: WOL_MAX, l: [...this.ps.values()].map((o) => ({ id: o.id, n: o.n, r: o.r, k: o.k, s: o.s })) }));
        this.semua(JSON.stringify({ t: "+", p: { id, n: q.n, r: q.r, k: q.k, s: null } }));
        this.ps.set(ws, q);
        this.iv ??= setInterval(() => this.sapu(), 15000);
        return;
      }
      const now = Date.now();
      p.tok = Math.min(40, p.tok + (now - p.at) * 0.02); p.at = p.t = now;   // 20 messages a second at most
      if ((p.tok -= 1) < 0) { if (p.tok < -200) { bye("laju"); this.keluar(ws); } return; }
      if (m.t === "s") { const s = state(m.a); if (s) { if (p.nk && s[0] !== 3 && now - p.nkt > 4000) this.turun(p); p.s = s; p.j = JSON.stringify([p.id, ...s]); this.kotor.add(p.id); this.f ??= setTimeout(() => this.siram(), 90); } }
      else if (m.t === "k") { const k = vehicle(m.k); p.k = k; if ((k as { l?: number } | null)?.l) this.kosongkan(p); this.semua(JSON.stringify({ t: "k", id: p.id, k }), ws); }
      else if (m.t === "r") { const r = look(m.r); if (r) { p.r = r; this.semua(JSON.stringify({ t: "r", id: p.id, r }), ws); } }
      else if (m.t === "nk") this.naik(ws, p, m);
      else if (m.t === "nx") this.turun(p);
      else if (m.t === "v") p.dengar = !!m.d;
      else if (m.t === "hp") p.hp = m.d ? 1 : 0;
      else if (m.t === "ph") void this.phone(ws, p, m);
      else if (p.u && typeof m.t === "string" && m.t.length === 3) this.sosial(ws, p, m);
      else if (m.t === "c") {
        const x = String(m.m ?? "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 120);
        if (x && now - p.chat > 700) {
          p.chat = now;
          const j = JSON.stringify({ t: "c", id: p.id, m: x, d: m.d ? 1 : 0 });
          if (!m.d) this.semua(j);
          else for (const [o, q] of this.ps) if (q === p || this.dekat(p, q)) try { o.send(j); } catch { /* */ }
        }
      }
    });
    const out = () => { clearTimeout(late); joined = true; this.keluar(ws); };
    ws.addEventListener("close", out);
    ws.addEventListener("error", out);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // pictures and clips: anyone in the link may read; only a player who is in the room right now may add
  private async media(req: Request, i?: string): Promise<Response> {
    if (req.method === "GET" && i) {
      const m = this.ph.media(i);
      return m ? new Response(m.b, { headers: { "content-type": m.k, "cache-control": "private, max-age=604800, immutable", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "cross-origin" } }) : new Response("Not found", { status: 404 });
    }
    if (req.method !== "POST" || i) return new Response("Method", { status: 405 });
    const u = await this.ph.uid(req.headers.get("x-wol")), p = u && [...this.ps.values()].find((q) => q.u === u), n = Date.now();
    if (!p) return new Response("Forbidden", { status: 403 });
    if (+(req.headers.get("content-length") || 0) > 1e6) return new Response("Too big", { status: 413 });
    if (n - p.ms < 1500) return new Response("Slow down", { status: 429 });
    p.ms = n;
    const id = this.ph.simpanM(u, await req.arrayBuffer());
    return id ? new Response(JSON.stringify({ i: id }), { headers: { "content-type": "application/json" } }) : new Response("Bad file", { status: 415 });
  }

  private siapa(u: unknown): [WebSocket, P] | null { const U = UID(u); if (U) for (const e of this.ps) if (e[1].u === U) return e; return null; }
  private ke(ws: WebSocket, v: unknown) { try { ws.send(JSON.stringify(v)); } catch { /* */ } }
  private soket(p: P): WebSocket | null { for (const [w, q] of this.ps) if (q === p) return w; return null; }

  // turn the phone on: who am I, my number, and messages that arrived while I was away
  private async phone(ws: WebSocket, p: P, m: { [k: string]: unknown }) {
    const u = await this.ph.uid(m.s);
    if (!u || this.ps.get(ws) !== p) return;
    for (const [w, q] of this.ps) if (q !== p && q.u === u) { q.u = ""; this.ke(w, { t: "ph", u: "" }); }
    p.u = u;
    const no = this.ph.daftar(u, p.n, m.no, m.av);
    this.ke(ws, { t: "ph", u, no, av: this.ph.kad(u)?.av ?? null, m: this.ph.ambil(u) });
  }

  private sosial(ws: WebSocket, p: P, m: { [k: string]: unknown }) {
    const H = this.ph, n = Date.now();
    switch (m.t) {
      case "hpd": {   // players close by whose phone is open
        const L = [...this.ps.values()].filter((q) => q !== p && q.hp && q.u && this.dekat(p, q, HPN)).map((q) => ({ i: q.id, n: q.n, av: H.kad(q.u)?.av ?? null }));
        return this.ke(ws, { t: "hpd", l: L });
      }
      case "hpk": {   // hand my card to one of them
        for (const [w, q] of this.ps) if (q.id === m.i && q !== p && q.hp && q.u && this.dekat(p, q, HPN)) { this.ke(w, { t: "hpk", k: H.kad(p.u) }); return this.ke(ws, { t: "hps", i: q.id, ok: 1 }); }
        return this.ke(ws, { t: "hps", i: m.i, ok: 0 });
      }
      case "hno": return this.ke(ws, { t: "hno", no: m.no, k: H.cariNo(m.no) });
      case "hkd": return this.ke(ws, { t: "hkd", l: (Array.isArray(m.l) ? m.l : []).slice(0, 60).map((u) => UID(u) && H.kad(UID(u))).filter(Boolean) });
      case "hdm": {
        const x = bersih(m.x, 300), l = H.lok(m.l), u = UID(m.u);
        if (!u || u === p.u || (!x && !l)) return;
        const q = this.siapa(u);
        if (q) { this.ke(q[0], { t: "hdm", k: H.kad(p.u), x, l, w: n }); return this.ke(ws, { t: "hda", u, ok: 2 }); }
        return this.ke(ws, { t: "hda", u, ok: H.tunggu(u, p.u, x, l) ? 1 : 0 });
      }
      case "hcl": return this.panggil(ws, p, m);
      case "hyq": {   // walked into a restaurant or club: what is playing?
        const y = this.yt.get(String(m.b));
        return y && this.ke(ws, { t: "hyt", b: m.b, v: y.v, n: y.n, d: (n - y.t) / 1000 });
      }
      case "hyt": {   // YouTube link for the jukebox or DJ of the building I am in
        const b = String(m.b), y = this.yt.get(b), v = /^[\w-]{11}$/.test(String(m.v)) ? String(m.v) : null;
        if (!b || !p.s || p.s[0] !== 0 || p.s[7] !== b || !/^[\w=-]{1,24}$/.test(b)) return;
        if (n - (this.ytT.get(b) || 0) < 4000) return this.ke(ws, { t: "hyt", x: "laju" });
        this.ytT.set(b, n);
        if (!v && !y) return;
        const d = Number.isInteger(m.s) ? Math.min(36000, Math.max(0, m.s as number)) : 0;
        if (v) { this.yt.delete(b); this.yt.set(b, { v, n: p.n, t: n - d * 1000 }); if (this.yt.size > 20) this.yt.delete(this.yt.keys().next().value as string); } else this.yt.delete(b);
        for (const [w, q] of this.ps) if (q.s && q.s[0] === 0 && q.s[7] === b) this.ke(w, { t: "hyt", b, v, n: p.n, d });
        return;
      }
      case "hkf": return this.ke(ws, { t: "hkf", k: m.k === "d" ? "d" : "k", r: m.r || 0, b: m.b || 0, ...H.suapan(p.u, m.k, m.r, m.b) });
      case "hkp": {
        if (n - p.pt < 3000) return this.ke(ws, { t: "hkp", ok: 0, w: "laju" });
        p.pt = n;
        const i = H.pos(p.u, m);
        this.ke(ws, { t: "hkp", ok: i, k: m.k === "d" ? "d" : "k", r: m.r || 0 });
        if (!i) return;
        if (m.r) { const o = H.pemilik(m.r), q = o !== p.u && this.siapa(o); if (q) this.ke(q[0], { t: "hkb", j: "b", i: m.r, n: p.n, x: bersih(m.x, 80) }); }
        else for (const [w, q] of this.ps) if (q !== p && q.u) this.ke(w, { t: "hkb", j: m.k === "d" ? "d" : "k", i, u: p.u, n: p.n });
        return;
      }
      case "hks": {
        const s = H.suka(p.u, m.i);
        if (!s) return;
        this.ke(ws, { t: "hks", i: s.i, n: s.n, a: s.a });
        const q = s.a && s.u !== p.u && this.siapa(s.u);
        if (q) this.ke(q[0], { t: "hkb", j: "s", i: s.i, n: p.n });
        return;
      }
      case "hkx": return this.ke(ws, { t: "hkx", i: m.i, ok: H.padam(p.u, m.i) ? 1 : 0 });
    }
  }

  // calls: r ring, y answer, x end. Voice then goes straight to the other person at any distance.
  private panggil(ws: WebSocket, p: P, m: { [k: string]: unknown }) {
    if (m.a === "x") return this.letak(p);
    if (m.a === "y") {
      const q = p.rg, w = q && this.soket(q);
      if (!q || !w || !p.rd || q.rg !== p || q.cl) return this.ke(ws, { t: "hcl", a: "x" });
      if (m.i !== q.id) return;
      p.cl = q; q.cl = p; p.rg = q.rg = null;
      this.ke(w, { t: "hcl", a: "y", i: p.id }); return this.ke(ws, { t: "hcl", a: "y", i: q.id });
    }
    if (m.a !== "r" || p.cl || p.rg) return;
    const q = this.siapa(m.u);
    if (!q || q[1] === p) return this.ke(ws, { t: "hcl", a: "x", w: "tiada" });
    if (q[1].cl || q[1].rg) return this.ke(ws, { t: "hcl", a: "x", w: "sibuk" });
    p.rg = q[1]; q[1].rg = p; p.rd = false; q[1].rd = true;
    this.ke(q[0], { t: "hcl", a: "r", i: p.id, k: this.ph.kad(p.u) });
  }
  private letak(p: P) {
    const q = p.cl || p.rg;
    p.cl = p.rg = null;
    if (q && (q.cl === p || q.rg === p)) { q.cl = q.rg = null; const w = this.soket(q); if (w) this.ke(w, { t: "hcl", a: "x" }); }
  }

  // riding in someone else's vehicle: the room hands out seat numbers so two people never share one
  private naik(ws: WebSocket, p: P, m: { [k: string]: unknown }) {
    const q = [...this.ps.values()].find((o) => o.id === m.i && o !== p), k = q?.k as { p: number[] | null; l?: number } | null;
    const no = (x: string) => this.ke(ws, { t: "nk", x });
    if (!q || !q.s || !k || !p.s || p.s[0] === 1) return no("tiada");
    if (k.l) return no("kunci");
    const at = q.s[0] === 1 ? [q.s[1], q.s[3]] as number[] : k.p ? [k.p[0], k.p[2]] : null;
    if (!at) return no("tiada");
    if (Math.hypot((p.s[1] as number) - at[0], (p.s[3] as number) - at[1]) > 14) return no("jauh");
    const n = Math.min(40, Math.max(0, Number(m.k) | 0)), ada = new Set([...this.ps.values()].filter((o) => o.nk?.[0] === q && o !== p).map((o) => o.nk![1]));
    let s = 0; while (s < n && ada.has(s)) s++;
    if (s >= n) return no("penuh");
    this.turun(p);
    p.nk = [q, s]; p.nkt = Date.now();
    this.ke(ws, { t: "nk", i: q.id, s });
    const w = this.soket(q); if (w) this.ke(w, { t: "nm", n: p.n, m: 1 });
  }
  private turun(p: P) { const k = p.nk; if (!k) return; p.nk = null; const w = this.soket(k[0]); if (w) this.ke(w, { t: "nm", n: p.n, m: 0 }); }
  private kosongkan(q: P) { for (const [w, o] of this.ps) if (o.nk?.[0] === q) { o.nk = null; this.ke(w, { t: "nx" }); } }

  // same building (or both outdoors) and within NEAR metres
  private dekat(a: P, b: P, had = NEAR): boolean {
    if (!a.s || !b.s) return false;
    const r = (p: P) => (p.s![0] === 0 ? String(p.s![7] ?? "") : "");
    return r(a) === r(b) && Math.hypot((a.s[1] as number) - (b.s[1] as number), (a.s[3] as number) - (b.s[3] as number)) <= had;
  }

  // voice: 100 ms packets, passed straight to nearby listeners. Never stored.
  private suara(ws: WebSocket, d: ArrayBuffer) {
    const p = this.ps.get(ws);
    if (!p || d.byteLength < 8 || d.byteLength > 1000) return;
    const now = Date.now();
    p.vt = Math.min(14, p.vt + (now - p.va) * 0.013); p.va = p.t = now;
    if (p.vt < 1) return;
    p.vt -= 1;
    if (p.cl) {   // on the phone: marked so the listener plays it at full volume
      const w = this.soket(p.cl), c = new Uint8Array(d.byteLength + 1);
      c[0] = p.id | 128; c.set(new Uint8Array(d), 1);
      if (w) try { w.send(c); } catch { /* */ }
    }
    let o: Uint8Array | null = null;
    for (const [w, q] of this.ps) {
      if (q === p || q === p.cl || !q.dengar || !this.dekat(p, q)) continue;
      if (!o) { o = new Uint8Array(d.byteLength + 1); o[0] = p.id; o.set(new Uint8Array(d), 1); }
      try { w.send(o); } catch { /* */ }
    }
  }

  private semua(j: string, kecuali?: WebSocket) { for (const ws of this.ps.keys()) if (ws !== kecuali) try { ws.send(j); } catch { /* */ } }

  // moves go out in batches: near players (400 m) every time, far ones about once a second
  private siram() {
    this.f = null;
    const penuh = ++this.n % 10 === 0, L = [...this.ps.values()];
    for (const id of this.kotor) this.jauh.add(id);
    const D = L.filter((p) => p.s && (penuh ? this.jauh : this.kotor).has(p.id));
    this.kotor.clear();
    if (penuh) this.jauh.clear();
    for (const [ws, me] of this.ps) {
      const a = D.filter((p) => p !== me && (penuh || !me.s || Math.hypot((p.s![1] as number) - (me.s[1] as number), (p.s![3] as number) - (me.s[3] as number)) < 400));
      if (a.length) try { ws.send(`{"t":"s","l":[${a.map((p) => p.j).join(",")}]}`); } catch { /* */ }
    }
    if (this.jauh.size) this.f = setTimeout(() => this.siram(), 90);
  }

  private sapu() {
    const had = Date.now() - 45000;
    for (const [ws, p] of this.ps) if (p.t < had) { try { ws.close(1001, "senyap"); } catch { /* */ } this.keluar(ws); }
  }

  private keluar(ws: WebSocket) {
    const p = this.ps.get(ws);
    if (!p) return;
    this.letak(p); this.turun(p);
    for (const o of this.ps.values()) if (o.nk?.[0] === p) o.nk = null;
    this.ps.delete(ws); this.kotor.delete(p.id); this.jauh.delete(p.id);
    this.semua(JSON.stringify({ t: "-", id: p.id }));
    if (!this.ps.size && this.iv) { clearInterval(this.iv); this.iv = null; }
  }
}
