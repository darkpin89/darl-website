import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { blobReady, dropFile, isFalFile, keepFile } from "@/lib/studio/blob";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Tabs: video = finished videos; image / refvideo / audio = files the user uploaded as references.
// uploads = images + reference videos together (for the reference picker).
const FILE_KIND: Record<string, string> = { image: "image", refvideo: "video", audio: "audio", uploads: "uploads" };

export async function GET(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const p = new URL(req.url).searchParams;
    const tab = FILE_KIND[p.get("tab") || ""] ? (p.get("tab") as string) : "video";
    const q = String(p.get("q") || "").trim().slice(0, 100);
    const before = Number(p.get("before")) || 2147483647;
    const like = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    const limit = Math.min(60, Math.max(6, Number(p.get("limit")) || 24));
    const s = await db();
    let rows;
    if (tab === "video") {
      rows = await s`select id, mode, prompt, resolution, duration, cost_sen, video_url as url, kept, created_at, inputs
        from studio_jobs
        where user_id = ${u.id} and state = 'done' and video_url is not null and not hidden and id < ${before}
          and (${q} = '' or prompt ilike ${like})
        order by id desc limit ${limit + 1}`;
    } else {
      rows = await s`select id, kind, url, name, mime, size, dur, created_at from studio_files
        where user_id = ${u.id} and (kind = ${FILE_KIND[tab]} or (${FILE_KIND[tab]} = 'uploads' and kind in ('image','video'))) and not deleted and id < ${before}
          and (${q} = '' or name ilike ${like})
        order by id desc limit ${limit + 1}`;
    }
    const [c] = await s`select
        (select count(*)::int from studio_jobs where user_id = ${u.id} and state = 'done' and video_url is not null and not hidden) as video,
        (select count(*)::int from studio_files where user_id = ${u.id} and kind = 'image' and not deleted) as image,
        (select count(*)::int from studio_files where user_id = ${u.id} and kind = 'video' and not deleted) as refvideo,
        (select count(*)::int from studio_files where user_id = ${u.id} and kind = 'audio' and not deleted) as audio`;
    return json({ tab, items: rows.slice(0, limit), more: rows.length > limit, counts: c, balance_sen: u.balance_sen, storage: blobReady() });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const b = await req.json();
    const s = await db();

    // Save an uploaded reference file (already on fal storage) into the user's Aset permanently.
    if (b.action === "save") {
      const kind = ["image", "video", "audio"].includes(b.kind) ? b.kind : null;
      const url = String(b.url || "");
      if (!kind || !isFalFile(url)) return json({ error: "Fail tidak sah." }, 400);
      if (!blobReady()) return json({ id: null, url }); // storage not set up yet: keep using the fal link
      const mime = String(b.mime || "").slice(0, 60);
      const kept = await keepFile(url, `u${u.id}/${kind}`, mime || undefined);
      const name = String(b.name || "").slice(0, 120);
      const dur = Math.max(0, Math.min(600, Number(b.dur) || 0));
      const r = await s`insert into studio_files (user_id, kind, url, name, mime, size, dur)
        values (${u.id}, ${kind}, ${kept.url}, ${name}, ${mime}, ${kept.size}, ${dur}) returning id`;
      return json({ id: r[0].id, url: kept.url });
    }

    // Copy an older finished video (still on a fal link) into permanent storage.
    if (b.action === "keep") {
      const [j] = await s`select id, video_url, kept from studio_jobs where id = ${Number(b.id)} and user_id = ${u.id} and state = 'done'`;
      if (!j) return json({ error: "Tiada" }, 404);
      if (j.kept || !blobReady()) return json({ url: j.video_url, kept: j.kept });
      try {
        const kept = await keepFile(j.video_url, `u${u.id}/video`, "video/mp4");
        await s`update studio_jobs set fal_url = coalesce(fal_url, video_url), video_url = ${kept.url}, kept = true where id = ${j.id} and not kept`;
        return json({ url: kept.url, kept: true });
      } catch {
        return json({ url: j.video_url, kept: false, expired: true });
      }
    }

    if (b.action === "delete") {
      const id = Number(b.id);
      if (b.type === "video") {
        const [j] = await s`update studio_jobs set hidden = true where id = ${id} and user_id = ${u.id} returning video_url, kept`;
        if (!j) return json({ error: "Tiada" }, 404);
        if (j.kept) await dropFile(j.video_url);
        return json({ ok: true });
      }
      const [f] = await s`update studio_files set deleted = true where id = ${id} and user_id = ${u.id} and not deleted returning url`;
      if (!f) return json({ error: "Tiada" }, 404);
      await dropFile(f.url);
      return json({ ok: true });
    }
    return json({ error: "Tindakan tidak sah." }, 400);
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
