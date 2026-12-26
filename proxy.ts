import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";

// Private area: everything under /stage needs the password set in the
// Vercel environment variable STAGE_PASSWORD.
const COOKIE = "darl_stage";
const tokenFor = (pw: string) => createHmac("sha256", pw).update("darl-stage-v1").digest("hex");
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const page = (body: string, status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>DARL LIVE Stage</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#3a1f6b,#120822 60%,#05020a);color:#fff;font-family:system-ui,sans-serif}
.box{width:min(340px,86vw);text-align:center}h1{font-size:26px;letter-spacing:.12em;color:#ffd23f;margin:0 0 6px}p{opacity:.75;font-size:14px;margin:0 0 22px}
input{width:100%;box-sizing:border-box;padding:14px;border-radius:12px;border:2px solid #ffffff33;background:#ffffff12;color:#fff;font-size:17px;text-align:center}
button{margin-top:12px;width:100%;padding:14px;border:0;border-radius:12px;font-size:17px;font-weight:800;background:linear-gradient(#ffe680,#ff9d2e);color:#2a1300;cursor:pointer}.err{color:#ff8a7a;font-weight:700;margin-top:12px}</style></head>
<body><div class="box">${body}</div></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } }
  );

// ---- Jane's stage (/collab/jane): its own password, JANE_STAGE_PASSWORD ----
const JCOOKIE = "darl_jane";
const jTokenFor = (pw: string) => createHmac("sha256", pw).update("darl-jane-stage-v1").digest("hex");
// files of the DARL stage that Jane's stage also needs (sprites, crowd sounds, lo-fi radio)
const SHARED = /^\/stage\/(spr\/[\w.-]+\.(webp|json)|dl\/(DARL-Choreo-Maker|DARL-Lyric-Sync|JANE-Stage)\.zip|lame\.min\.js|music\/(applause|cheer|bgm-radio)\.mp3)$/;
const janeOk = (req: NextRequest) => {
  const jpw = process.env.JANE_STAGE_PASSWORD;
  return !!jpw && same(req.cookies.get(JCOOKIE)?.value || "", jTokenFor(jpw));
};
// Jane's own address: janeinheaven.langkahsuka.art (domain added to this Vercel project). There the stage is at "/stage",
// login at "/stage/login"; "/" sends to the stage for now. The old darl.langkahsuka.art/collab/jane address keeps working too.
const isJaneHost = (req: NextRequest) => (req.headers.get("host") || "").toLowerCase().split(":")[0].startsWith("janeinheaven.");
async function janeStage(req: NextRequest, path: string) {
  const B = isJaneHost(req) && !path.startsWith("/collab/") ? "/stage" : "/collab/jane";   // where Jane's pages live on this address
  if (B === "/stage") path = "/collab/jane" + path.slice(6);
  const jpw = process.env.JANE_STAGE_PASSWORD;
  if (!jpw) return page(`<h1>JANE LIVE STAGE</h1><p>Kata laluan belum ditetapkan. Tambah JANE_STAGE_PASSWORD dalam tetapan Vercel.</p>`, 503);
  if (path === "/collab/jane/logout") {
    const r = NextResponse.redirect(new URL(B + "/login", req.url));
    r.cookies.delete({ name: JCOOKIE, path: "/" });
    return r;
  }
  if (path === "/collab/jane/login") {
    if (req.method === "POST") {
      const tried = String((await req.formData()).get("password") || "");
      if (tried && same(jTokenFor(tried), jTokenFor(jpw))) {
        const r = NextResponse.redirect(new URL(B, req.url), 303);
        r.cookies.set({ name: JCOOKIE, value: jTokenFor(jpw), httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 180 });
        return r;
      }
      await new Promise((r) => setTimeout(r, 900));
      return NextResponse.redirect(new URL(B + "/login?e=1", req.url), 303);
    }
    const err = req.nextUrl.searchParams.get("e") ? `<div class="err">Kata laluan salah.</div>` : "";
    return page(`<h1>JANE LIVE STAGE</h1><p>Kawasan peribadi. Masukkan kata laluan.</p>
<form method="post" action="${B}/login"><input type="password" name="password" placeholder="Kata laluan" autofocus autocomplete="current-password"><button type="submit">MASUK</button></form>${err}`);
  }
  if (!janeOk(req)) return NextResponse.redirect(new URL(B + "/login", req.url));
  if (path === "/collab/jane/songtoken") return B === "/collab/jane" ? NextResponse.next() : NextResponse.rewrite(new URL("/collab/jane/songtoken", req.url));
  if (path !== "/collab/jane" && path !== "/collab/jane/") return new NextResponse("Not found", { status: 404 });
  const r = NextResponse.rewrite(new URL("/stage/index.html", req.url));
  r.headers.set("cache-control", "private, no-store");
  r.headers.set("x-robots-tag", "noindex, nofollow");
  return r;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path.startsWith("/collab/")) return janeStage(req, path);
  if (isJaneHost(req)) {   // janeinheaven.langkahsuka.art: only Jane's stage and the DARL files it shares
    if (path === "/" || path === "/login" || path === "/logout") return NextResponse.redirect(new URL(path === "/" ? "/stage" : "/stage" + path, req.url));
    if (/^\/stage(\/|\/(login|logout|songtoken))?$/.test(path)) return janeStage(req, path);
    if (SHARED.test(path) && janeOk(req)) return NextResponse.next();
    return new NextResponse("Not found", { status: 404 });
  }
  if (!path.startsWith("/stage")) return NextResponse.next();
  const pw = process.env.STAGE_PASSWORD;
  if (!pw) return page(`<h1>DARL LIVE STAGE</h1><p>Kata laluan belum ditetapkan. Tambah STAGE_PASSWORD dalam tetapan Vercel.</p>`, 503);
  const good = tokenFor(pw);

  if (path === "/stage/logout") {
    const r = NextResponse.redirect(new URL("/stage/login", req.url));
    r.cookies.delete({ name: COOKIE, path: "/stage" });
    return r;
  }
  if (path === "/stage/login") {
    if (req.method === "POST") {
      const form = await req.formData();
      const tried = String(form.get("password") || "");
      if (tried && same(tokenFor(tried), good)) {
        const next = String(form.get("next") || "");
        const r = NextResponse.redirect(new URL(next === "/stage/studio" ? next : "/stage", req.url), 303);
        r.cookies.set({ name: COOKIE, value: good, httpOnly: true, secure: true, sameSite: "lax", path: "/stage", maxAge: 60 * 60 * 24 * 180 });
        return r;
      }
      await new Promise((r) => setTimeout(r, 900)); // slow down guessing
      const n = String(form.get("next") || "") === "/stage/studio" ? "&n=studio" : "";
      return NextResponse.redirect(new URL("/stage/login?e=1" + n, req.url), 303);
    }
    const err = req.nextUrl.searchParams.get("e") ? `<div class="err">Kata laluan salah.</div>` : "";
    return page(`<h1>DARL LIVE STAGE</h1><p>Kawasan peribadi. Masukkan kata laluan.</p>
<form method="post" action="/stage/login">${req.nextUrl.searchParams.get("n") === "studio" ? `<input type="hidden" name="next" value="/stage/studio">` : ""}<input type="password" name="password" placeholder="Kata laluan" autofocus autocomplete="current-password"><button type="submit">MASUK</button></form>${err}`);
  }

  const c = req.cookies.get(COOKIE)?.value || "";
  if (!same(c, good) && SHARED.test(path) && janeOk(req)) return NextResponse.next();
  if (!same(c, good)) return NextResponse.redirect(new URL(path.startsWith("/stage/studio") ? "/stage/login?n=studio" : "/stage/login", req.url));
  const r = NextResponse.next();
  r.headers.set("cache-control", "private, no-store");
  r.headers.set("x-robots-tag", "noindex, nofollow");
  return r;
}

export const config = { matcher: ["/", "/login", "/logout", "/stage", "/stage/:path*", "/collab/:path*"] };
