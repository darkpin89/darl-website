// fal.ai calls for the public studio. The key never leaves the server.
export const QUEUE = process.env.FAL_QUEUE_BASE || "https://queue.fal.run/"; // override only for local testing
const REST = process.env.FAL_REST_BASE || "https://rest.fal.ai/"; // override only for local testing

export const MODELS: Record<string, string> = {
  t2v: "alibaba/happy-wan/text-to-video",
  i2v: "alibaba/happy-wan/image-to-video",
  ref: "alibaba/happy-wan/reference-to-video",
};

export const falReady = () => Boolean(process.env.FAL_KEY);

export async function fal(url: string, init: RequestInit = {}) {
  const key = process.env.FAL_KEY;
  if (!key) throw new Error("Studio belum aktif (FAL_KEY).");
  const r = await fetch(url, {
    ...init,
    headers: { authorization: `Key ${key}`, "content-type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
  const text = await r.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = { detail: text.slice(0, 300) }; }
  return { ok: r.ok, status: r.status, body };
}

export function errText(body: any): string {
  const d = body?.detail ?? body?.error ?? body?.message ?? body;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join("; ");
  return JSON.stringify(d).slice(0, 300);
}

export async function uploadLink(contentType: string, fileName: string) {
  const r = await fal(REST + "storage/upload/initiate?storage_type=fal-cdn-v3", {
    method: "POST",
    body: JSON.stringify({ content_type: contentType, file_name: fileName }),
  });
  if (!r.ok || !r.body?.upload_url) throw new Error(`Muat naik gagal (${r.status}): ${errText(r.body)}`);
  return { upload_url: r.body.upload_url as string, file_url: r.body.file_url as string };
}

// Read an MP4/MOV's length from its header with a few small range requests, so we can
// price reference videos ourselves instead of trusting the browser.
export async function mp4Seconds(url: string): Promise<number | null> {
  const get = async (start: number, len: number) => {
    const r = await fetch(url, { headers: { range: `bytes=${start}-${start + len - 1}` }, cache: "no-store" });
    if (!r.ok) return null;
    return new Uint8Array(await r.arrayBuffer());
  };
  const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const type = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  let pos = 0;
  for (let i = 0; i < 40; i++) {
    const h = await get(pos, 16);
    if (!h || h.length < 8) return null;
    let size = u32(h, 0);
    const t = type(h, 4);
    let hdr = 8;
    if (size === 1) { size = u32(h, 8) * 2 ** 32 + u32(h, 12); hdr = 16; }
    if (t === "moov") {
      const m = await get(pos + hdr, Math.min(size - hdr, 4096));
      if (!m) return null;
      for (let o = 0; o + 8 <= m.length; ) {
        const s = u32(m, o), bt = type(m, o + 4);
        if (bt === "mvhd") {
          const v = m[o + 8];
          if (v === 1) {
            const ts = u32(m, o + 28), dur = u32(m, o + 32) * 2 ** 32 + u32(m, o + 36);
            return ts ? dur / ts : null;
          }
          const ts = u32(m, o + 20), dur = u32(m, o + 24);
          return ts ? dur / ts : null;
        }
        if (s < 8) break;
        o += s;
      }
      return null;
    }
    if (size < 8) return null;
    pos += size;
  }
  return null;
}
