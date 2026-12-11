// AI video studio backend (behind the /stage password via proxy.ts).
// Talks to fal.ai's HappyWan model through fal's queue API, so each call is short
// (fits Vercel Hobby time limits). The fal key stays here on the server: set FAL_KEY in Vercel.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MODELS = {
  t2v: "alibaba/happy-wan/text-to-video",
  i2v: "alibaba/happy-wan/image-to-video",
  ref: "alibaba/happy-wan/reference-to-video",
} as const;
const REST = process.env.FAL_REST_BASE || "https://rest.fal.ai/"; // override only for local testing
const RES = ["480p", "720p", "1080p"];
const AR = ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
const QUEUE = process.env.FAL_QUEUE_BASE || "https://queue.fal.run/"; // override only for local testing

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

function key() {
  const k = process.env.FAL_KEY;
  if (!k) throw new Error("Kunci fal.ai belum dimasukkan lagi. Tambah FAL_KEY dalam Vercel, kemudian Redeploy.");
  return k;
}

async function fal(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { authorization: `Key ${key()}`, "content-type": "application/json", ...(init.headers || {}) }, cache: "no-store" });
  const text = await r.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = { detail: text.slice(0, 300) }; }
  return { ok: r.ok, status: r.status, body };
}

function errText(body: any) {
  const d = body?.detail ?? body?.error ?? body?.message ?? body;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join("; ");
  return JSON.stringify(d).slice(0, 300);
}

const isFalUrl = (s: unknown) => typeof s === "string" && /^https:\/\/[^\s]+$/.test(s) && s.length < 2000;
const urls = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(isFalUrl).slice(0, max) : []) as string[];

const isImage = (s: unknown) => typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(s) && s.length < 3_500_000;

// Start a new video.
export async function POST(req: Request) {
  try {
    const b = await req.json();
    // Upload step: get a one-time upload link from fal storage, so big files (video/audio)
    // go straight from the iPad to fal without passing through Vercel (4.5 MB limit).
    if (b.action === "upload") {
      const ct = String(b.content_type || "");
      if (!/^(image|video|audio)\/[\w.+-]+$/.test(ct)) return json({ error: "Jenis fail tidak disokong." }, 400);
      const name = String(b.file_name || "file").replace(/[^\w.-]/g, "_").slice(0, 80);
      const r = await fal(REST + "storage/upload/initiate?storage_type=fal-cdn-v3", { method: "POST", body: JSON.stringify({ content_type: ct, file_name: name }) });
      if (!r.ok || !r.body?.upload_url) return json({ error: `Muat naik gagal (${r.status}): ${errText(r.body)}` }, 502);
      return json({ upload_url: r.body.upload_url, file_url: r.body.file_url });
    }
    const mode = b.mode === "i2v" ? "i2v" : b.mode === "ref" ? "ref" : "t2v";
    const prompt = String(b.prompt || "").trim().slice(0, 4000);
    if (!prompt) return json({ error: "Tulis apa yang anda mahu dalam video." }, 400);
    const input: Record<string, unknown> = {
      prompt,
      resolution: RES.includes(b.resolution) ? b.resolution : "720p",
      aspect_ratio: AR.includes(b.aspect_ratio) ? b.aspect_ratio : "adaptive",
      duration: Math.min(45, Math.max(2, Math.round(Number(b.duration) || 5))),
      audio: b.audio !== false,
    };
    if (mode === "i2v") {
      if (!isImage(b.start_image) && !isImage(b.end_image)) return json({ error: "Pilih sekurang-kurangnya satu gambar." }, 400);
      if (isImage(b.start_image)) input.start_image_url = b.start_image;
      if (isImage(b.end_image)) input.end_image_url = b.end_image;
    }
    if (mode === "ref") {
      const im = urls(b.images, 50), vi = urls(b.videos, 10), au = urls(b.audios, 10);
      if (!im.length && !vi.length && !au.length) return json({ error: "Tambah sekurang-kurangnya satu rujukan." }, 400);
      if (im.length) input.reference_image_urls = im;
      if (vi.length) input.reference_video_urls = vi;
      if (au.length) input.reference_audio_urls = au;
    }
    const r = await fal(QUEUE + MODELS[mode], { method: "POST", body: JSON.stringify(input) });
    if (!r.ok) return json({ error: `fal.ai menolak (${r.status}): ${errText(r.body)}` }, 502);
    const { request_id, status_url, response_url } = r.body || {};
    if (!request_id || !status_url || !response_url) return json({ error: "Jawapan fal.ai pelik: " + errText(r.body) }, 502);
    return json({ id: request_id, status_url, response_url });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}

// Check a video: ?s=<status_url>&r=<response_url>
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    if (u.searchParams.has("check")) return json({ ready: !!process.env.FAL_KEY });
    const s = u.searchParams.get("s") || "";
    const rr = u.searchParams.get("r") || "";
    // Only ever send the key to fal's own queue host.
    if (!s.startsWith(QUEUE) || !rr.startsWith(QUEUE)) return json({ error: "Pautan tidak sah." }, 400);
    const st = await fal(s, { method: "GET" });
    if (!st.ok) return json({ state: "error", error: `Semakan gagal (${st.status}): ${errText(st.body)}` });
    const status = st.body?.status;
    if (status === "IN_QUEUE") return json({ state: "queue", position: st.body?.queue_position ?? null });
    if (status === "IN_PROGRESS") return json({ state: "running" });
    if (status !== "COMPLETED") return json({ state: "running", raw: status });
    const res = await fal(rr, { method: "GET" });
    if (!res.ok) return json({ state: "error", error: errText(res.body) });
    const url = res.body?.video?.url;
    if (!url) return json({ state: "error", error: "Tiada video dalam jawapan: " + errText(res.body) });
    return json({ state: "done", url, duration: res.body?.duration ?? null });
  } catch (e: any) {
    return json({ state: "error", error: e?.message || "Ralat" }, 500);
  }
}
