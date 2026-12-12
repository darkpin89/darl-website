// Permanent storage for studio files (finished videos and uploaded references) in Vercel Blob.
// Needs BLOB_READ_WRITE_TOKEN, which Vercel adds when a Blob store is connected to the project.
import { put, del } from "@vercel/blob";

export const blobReady = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// Only copy from fal's own file hosts, so the server can't be pointed at other addresses.
export function isFalFile(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (u.hostname === "fal.media" || u.hostname.endsWith(".fal.media") || u.hostname.endsWith(".fal.ai") || u.hostname.endsWith(".fal.run")) return true;
    return Boolean(process.env.FAL_REST_BASE) && u.hostname === "127.0.0.1"; // local tests only
  } catch {
    return false;
  }
}

export const isBlobUrl = (url: string) => {
  try { return new URL(url).hostname.endsWith(".blob.vercel-storage.com"); } catch { return false; }
};

const EXT: Record<string, string> = {
  "video/mp4": "mp4", "video/quicktime": "mov", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav",
};

// Copy a fal file into Blob. Returns the permanent URL and size, or throws.
export async function keepFile(src: string, folder: string, contentType?: string) {
  if (!isFalFile(src)) throw new Error("Sumber fail tidak sah.");
  const r = await fetch(src, { cache: "no-store" });
  if (!r.ok || !r.body) throw new Error("Fail tidak dapat dimuat turun (" + r.status + ")");
  const type = contentType || r.headers.get("content-type") || "application/octet-stream";
  const size = Number(r.headers.get("content-length")) || 0;
  const ext = EXT[type.split(";")[0]] || "bin";
  const b = await put(`studio/${folder}/${Date.now()}.${ext}`, r.body, {
    access: "public",
    contentType: type,
    addRandomSuffix: true,
    multipart: size > 50 * 1024 * 1024,
  });
  return { url: b.url, size };
}

export async function dropFile(url: string | null | undefined) {
  if (!url || !isBlobUrl(url) || !blobReady()) return;
  try { await del(url); } catch {}
}
