import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { getModel } from "@/lib/studio/models";
import { ASPECTS } from "@/lib/studio/pricing";
import { polish, takeWand, wandReady } from "@/lib/studio/wand";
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
    // People who never topped up get a taste: half of the new prompt, and no reset because they can't make a video yet.
    const paid = u.is_admin || u.balance_sen > 0 || (await s`select 1 from studio_topups where user_id = ${u.id} and status = 'paid' limit 1`).length > 0;
    const use = await takeWand(u.id, b.auto === true && u.balance_sen > 0);
    if (!use) return json({ left: 0, error: paid ? "Anda sudah guna 5 kali kemas prompt. Buat satu video, dan anda dapat 5 kali lagi." : "Percubaan percuma sudah habis. Top up untuk terus guna kemas prompt." }, 429);
    const mode = ["t2v", "i2v", "ref"].includes(b.mode) ? (b.mode as "t2v" | "i2v" | "ref") : "t2v";
    const want = Math.round(Number(b.duration) || m.defDur);
    const count = (v: unknown, max: number) => Math.min(max, Array.isArray(v) ? v.filter(isUrl).length : 0);
    const out = await polish({
      prompt, model: m.name, mode,
      duration: m.durs.includes(want) ? want : m.defDur,
      aspect: ASPECTS.includes(b.aspect_ratio) ? b.aspect_ratio : "adaptive",
      keep: b.keep === true, audio: b.audio !== false, lang: b.lang === "ms" ? "ms" : "en",
      images: Array.isArray(b.images) ? b.images.filter(isUrl).slice(0, m.ref.image) : [],
      videos: count(b.videos, m.ref.video), audios: count(b.audios, m.ref.audio),
      start: isUrl(b.start_image) ? b.start_image : null, end: isUrl(b.end_image) ? b.end_image : null,
    });
    // Only a new prompt costs a use: questions, "already good" and failures are given back.
    const left = out?.prompt && !out.same ? use.left : await use.giveBack();
    if (!out) return json({ left, error: "Tidak dapat mengemas prompt sekarang. Cuba lagi sebentar." }, 502);
    if (out.prompt && !out.same && !paid) return json({ left, locked: true, prompt: out.prompt.slice(0, Math.floor(out.prompt.length / 2)).replace(/\s+\S*$/, ""), changes: out.changes });
    return json({ ...out, left });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
