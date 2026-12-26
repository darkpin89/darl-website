import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { getModel } from "@/lib/studio/models";
import { ASPECTS } from "@/lib/studio/pricing";
import { polish, wandReady, WAND_PER_DAY, WAND_PER_DAY_NO_CREDIT } from "@/lib/studio/wand";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const isUrl = (s: unknown): s is string => typeof s === "string" && /^https:\/\/\S+$/.test(s) && s.length < 2000;

// Free for users. Never touches their balance and never starts a video.
export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const b = await req.json();
    const m = getModel(b.model, !!u.is_admin);
    if (!wandReady(!!u.is_admin) || !m.wand) return json({ error: "Kemas prompt belum tersedia untuk model ini." }, 400);
    const prompt = String(b.prompt || "").trim().slice(0, 4000);
    if (prompt.length < 3) return json({ error: "Tulis dulu apa yang anda mahu dalam video." }, 400);
    const s = await db();
    if (!u.is_admin) {
      const n = await s`select count(*)::int as n from studio_wands where user_id = ${u.id} and created_at > now() - interval '24 hours'`;
      if (n[0].n >= (u.balance_sen > 0 ? WAND_PER_DAY : WAND_PER_DAY_NO_CREDIT)) return json({ error: "Had kemas prompt untuk hari ini sudah habis. Cuba esok." }, 429);
    }
    await s`insert into studio_wands (user_id) values (${u.id})`;
    const mode = ["t2v", "i2v", "ref"].includes(b.mode) ? (b.mode as "t2v" | "i2v" | "ref") : "t2v";
    const want = Math.round(Number(b.duration) || m.defDur);
    const count = (v: unknown, max: number) => Math.min(max, Array.isArray(v) ? v.filter(isUrl).length : 0);
    const out = await polish({
      prompt, model: m.name, mode,
      duration: m.durs.includes(want) ? want : m.defDur,
      aspect: ASPECTS.includes(b.aspect_ratio) ? b.aspect_ratio : "adaptive",
      audio: b.audio !== false, lang: b.lang === "ms" ? "ms" : "en",
      images: Array.isArray(b.images) ? b.images.filter(isUrl).slice(0, m.ref.image) : [],
      videos: count(b.videos, m.ref.video), audios: count(b.audios, m.ref.audio),
      start: isUrl(b.start_image) ? b.start_image : null, end: isUrl(b.end_image) ? b.end_image : null,
    });
    if (!out) return json({ error: "Tidak dapat mengemas prompt sekarang. Cuba lagi sebentar." }, 502);
    return json(out);
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
