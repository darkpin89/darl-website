import { currentUser, json } from "@/lib/studio/auth";
import { uploadLink } from "@/lib/studio/fal";
export const dynamic = "force-dynamic";

// Gives the browser a one-time link to upload a reference file straight to fal storage.
export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    if (u.balance_sen <= 0) return json({ error: "Baki kosong. Sila top up dahulu." }, 402);
    const b = await req.json();
    const ct = String(b.content_type || "");
    if (!/^(image\/(jpeg|png|webp)|video\/(mp4|quicktime)|audio\/(mpeg|mp3|wav|x-wav|wave))$/.test(ct))
      return json({ error: "Jenis fail tidak disokong. Video mesti MP4/MOV, audio MP3/WAV." }, 400);
    const name = String(b.file_name || "file").replace(/[^\w.-]/g, "_").slice(0, 80);
    return json(await uploadLink(ct, name));
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
