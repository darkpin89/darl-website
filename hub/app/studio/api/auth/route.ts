import { db } from "@/lib/studio/db";
import { checkPassword, currentUser, hashPassword, json, sessionCookie, verifyGoogle, COOKIE } from "@/lib/studio/auth";
export const dynamic = "force-dynamic";

const setCookie = (c: ReturnType<typeof sessionCookie>) =>
  `${c.name}=${c.value}; Path=${c.path}; Max-Age=${c.maxAge}; HttpOnly; SameSite=Lax${c.secure ? "; Secure" : ""}`;
const slow = () => new Promise((r) => setTimeout(r, 700));
const normPhone = (p: string) => p.replace(/[^\d+]/g, "");

export async function POST(req: Request) {
  try {
    const b = await req.json().catch(() => ({}));
    const action = String(b.action || "");
    const s = await db();

    if (action === "logout") {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json", "set-cookie": `${COOKIE}=; Path=/studio; Max-Age=0; HttpOnly; SameSite=Lax` },
      });
    }

    if (action === "register") {
      const email = String(b.email || "").trim().toLowerCase();
      const name = String(b.name || "").trim().slice(0, 60);
      const phone = normPhone(String(b.phone || ""));
      const pw = String(b.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return json({ error: "Emel tidak sah." }, 400);
      if (!name) return json({ error: "Sila isi nama." }, 400);
      if (phone.replace(/\D/g, "").length < 9) return json({ error: "Nombor telefon tidak sah." }, 400);
      if (pw.length < 8) return json({ error: "Kata laluan sekurang-kurangnya 8 aksara." }, 400);
      if (!b.agree) return json({ error: "Sila setuju dengan Terma & Syarat." }, 400);
      const exists = await s`select 1 from studio_users where email = ${email}`;
      if (exists.length) return json({ error: "Emel ini sudah didaftarkan. Sila log masuk." }, 400);
      const rows = await s`insert into studio_users (email, name, phone, pw) values (${email}, ${name}, ${phone}, ${await hashPassword(pw)})
        returning id, session_ver`;
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json", "set-cookie": setCookie(sessionCookie(rows[0].id, rows[0].session_ver)) },
      });
    }

    if (action === "google") {
      let g;
      try { g = await verifyGoogle(String(b.credential || "")); } catch (e: any) { return json({ error: "Log masuk Google gagal (" + e.message + ")." }, 401); }
      let rows = await s`select id, disabled, session_ver from studio_users where google_sub = ${g.sub}`;
      if (!rows.length) {
        // Same email already registered with a password: link Google to that account (Google verified the email).
        rows = await s`update studio_users set google_sub = ${g.sub} where email = ${g.email} and google_sub is null returning id, disabled, session_ver`;
      }
      if (!rows.length) {
        rows = await s`insert into studio_users (email, name, pw, google_sub) values (${g.email}, ${g.name}, '', ${g.sub})
          returning id, disabled, session_ver`;
      }
      const u = rows[0];
      if (u.disabled) return json({ error: "Akaun ini telah digantung. Hubungi admin." }, 403);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json", "set-cookie": setCookie(sessionCookie(u.id, u.session_ver)) },
      });
    }

    if (action === "login") {
      const email = String(b.email || "").trim().toLowerCase();
      const rows = await s`select id, pw, disabled, session_ver from studio_users where email = ${email}`;
      const u = rows[0];
      if (!u || !(await checkPassword(String(b.password || ""), u.pw))) {
        await slow();
        return json({ error: "Emel atau kata laluan salah." }, 401);
      }
      if (u.disabled) return json({ error: "Akaun ini telah digantung. Hubungi admin." }, 403);
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json", "set-cookie": setCookie(sessionCookie(u.id, u.session_ver)) },
      });
    }

    if (action === "password") {
      const u = await currentUser(req);
      if (!u) return json({ error: "Sila log masuk." }, 401);
      const rows = await s`select pw from studio_users where id = ${u.id}`;
      if (rows[0].pw && !(await checkPassword(String(b.old || ""), rows[0].pw))) { await slow(); return json({ error: "Kata laluan lama salah." }, 400); }
      const pw = String(b.password || "");
      if (pw.length < 8) return json({ error: "Kata laluan baru sekurang-kurangnya 8 aksara." }, 400);
      const r = await s`update studio_users set pw = ${await hashPassword(pw)}, session_ver = session_ver + 1 where id = ${u.id} returning session_ver`;
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json", "set-cookie": setCookie(sessionCookie(u.id, r[0].session_ver)) },
      });
    }
    return json({ error: "?" }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
