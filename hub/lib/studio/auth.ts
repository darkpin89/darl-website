// Accounts for /studio: email + password (scrypt), signed session cookie.
import { createHmac, createPublicKey, randomBytes, scrypt as _scrypt, timingSafeEqual, verify as cryptoVerify } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const COOKIE = "ls_studio";
const DAYS = 60;

function secret() {
  const s = process.env.STUDIO_SECRET || "";
  if (s.length < 16) throw new Error("STUDIO_SECRET belum ditetapkan (sekurang-kurangnya 16 aksara).");
  return s;
}

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 32);
  return `s1$${salt.toString("base64")}$${h.toString("base64")}`;
}
export async function checkPassword(pw: string, stored: string) {
  const [v, salt, hash] = stored.split("$");
  if (v !== "s1" || !salt || !hash) return false;
  const h = await scrypt(pw, Buffer.from(salt, "base64"), 32);
  const want = Buffer.from(hash, "base64");
  return want.length === h.length && timingSafeEqual(want, h);
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function sessionCookie(userId: number, ver: number) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
  const data = `${userId}.${ver}.${exp}`;
  return {
    name: COOKIE,
    value: `${data}.${sign(data)}`,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/studio",
    maxAge: DAYS * 86400,
  };
}

export type StudioUser = {
  id: number; email: string; name: string; phone: string; balance_sen: number; is_admin: boolean; disabled: boolean; session_ver: number;
};

function cookieValue(req: Request) {
  const c = req.headers.get("cookie") || "";
  const m = c.split(/;\s*/).find((x) => x.startsWith(COOKIE + "="));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : "";
}

export async function currentUser(req: Request): Promise<StudioUser | null> {
  const v = cookieValue(req);
  const parts = v.split(".");
  if (parts.length !== 4) return null;
  const [id, ver, exp, sig] = parts;
  const want = sign(`${id}.${ver}.${exp}`);
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  const s = await db();
  const rows = await s<StudioUser[]>`select id, email, name, phone, balance_sen, is_admin, disabled, session_ver
    from studio_users where id = ${Number(id)}`;
  const u = rows[0];
  if (!u || u.disabled || u.session_ver !== Number(ver)) return null;
  const admins = (process.env.STUDIO_ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  if (admins.includes(u.email)) u.is_admin = true;
  return u;
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// "Sign in with Google": same Google client as DARL Fighter unless STUDIO_GOOGLE_CLIENT_ID is set.
// The domain (https://langkahsuka.art) must be listed under Authorized JavaScript origins for this client.
export const GOOGLE_CLIENT_ID =
  process.env.STUDIO_GOOGLE_CLIENT_ID || "487293846937-9a301j7e3ob7noi462juoepkr092kfdb.apps.googleusercontent.com";
let jwks: { keys: any[]; t: number } | null = null;
const b64 = (s: string) => Buffer.from(s, "base64url");

export async function verifyGoogle(cred: string) {
  const [h, p, sig] = String(cred).split(".");
  if (!h || !p || !sig) throw new Error("token");
  const head = JSON.parse(b64(h).toString());
  if (head.alg !== "RS256") throw new Error("alg");
  const load = async () => {
    const r = await fetch(process.env.GOOGLE_JWKS_URL || "https://www.googleapis.com/oauth2/v3/certs", { cache: "no-store" });
    jwks = { keys: ((await r.json()) as { keys: any[] }).keys, t: Date.now() };
  };
  if (!jwks || Date.now() - jwks.t > 3600e3) await load();
  let jwk = jwks!.keys.find((k) => k.kid === head.kid);
  if (!jwk && Date.now() - jwks!.t > 60e3) { await load(); jwk = jwks!.keys.find((k) => k.kid === head.kid); } // Google rotated keys
  if (!jwk) throw new Error("key");
  const ok = cryptoVerify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), b64(sig));
  if (!ok) throw new Error("sig");
  const c = JSON.parse(b64(p).toString());
  if (c.aud !== GOOGLE_CLIENT_ID) throw new Error("aud");
  if (c.iss !== "accounts.google.com" && c.iss !== "https://accounts.google.com") throw new Error("iss");
  if (c.exp * 1000 < Date.now() - 60e3) throw new Error("expired");
  if (!c.email || c.email_verified === false) throw new Error("email");
  return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: String(c.name || c.given_name || c.email.split("@")[0]).slice(0, 60) };
}
