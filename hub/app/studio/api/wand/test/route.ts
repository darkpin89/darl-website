// Admin test page (/studio/ujian): one sample prompt through one text AI, with the live guide and settings.
import { currentUser, json } from "@/lib/studio/auth";
import { MODEL_LIST } from "@/lib/studio/models";
import { polish, wandModels, wandReady, type WandTry } from "@/lib/studio/wand";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const model = () => MODEL_LIST.find((m) => m.wand)!;

export async function GET(req: Request) {
  const u = await currentUser(req).catch(() => null);
  if (!u?.is_admin) return json({ error: "Admin sahaja." }, 403);
  return json({ ready: wandReady(true), models: wandModels() });
}

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u?.is_admin) return json({ error: "Admin sahaja." }, 403);
    if (!wandReady(true)) return json({ error: "WAND_SKILL atau FAL_KEY belum diisi dalam Vercel." }, 400);
    const b = await req.json();
    const prompt = String(b.prompt || "").trim().slice(0, 4000);
    if (prompt.length < 3 || !wandModels().includes(b.ai)) return json({ error: "Ujian tidak sah." }, 400);
    const m = model(), dur = Math.round(Number(b.duration));
    // The picture sample uses the public DARL photo on this site.
    const pic = b.picture ? [new URL("/artists/darl.jpg", process.env.STUDIO_BASE_URL || req.url).toString()] : [];
    const log: WandTry[] = [];
    const out = await polish({
      prompt, model: m.name, mode: pic.length ? "ref" : "t2v", duration: m.durs.includes(dur) ? dur : m.defDur, aspect: "9:16", audio: b.audio !== false, lang: "ms",
      images: pic, videos: 0, audios: 0, start: null, end: null,
    }, b.ai, log);
    return json({ out, ...(log[0] || { model: b.ai, ms: 0, usd: 0 }) });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
