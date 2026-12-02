// Text-to-speech for the DARL LIVE Stage (behind the /stage password via proxy.ts).
// With GOOGLE_TTS_KEY set it uses Google Cloud Text-to-Speech (official, Malay ms-MY voices);
// otherwise it falls back to the free Google Translate voice that most alert overlays use.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 190);
  const tl = (u.searchParams.get("tl") || "ms").replace(/[^a-zA-Z-]/g, "").slice(0, 8) || "ms";
  if (!q) return new Response("empty", { status: 400 });
  const audio = (buf: ArrayBuffer) => new Response(buf, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
  const key = process.env.GOOGLE_TTS_KEY;
  if (key) {
    try {
      const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          input: { text: q },
          voice: { languageCode: "ms-MY", name: process.env.GOOGLE_TTS_VOICE || "ms-MY-Standard-A" },
          audioConfig: { audioEncoding: "MP3", speakingRate: 1.0 },
        }),
      });
      if (r.ok) {
        const j = (await r.json()) as { audioContent?: string };
        if (j.audioContent) return audio(Uint8Array.from(Buffer.from(j.audioContent, "base64")).buffer);
      }
    } catch {}
  }
  try {
    const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}`, {
      headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36", referer: "https://translate.google.com/" },
    });
    if (!r.ok) return new Response("tts failed " + r.status, { status: 502 });
    return audio(await r.arrayBuffer());
  } catch (e) {
    return new Response("tts failed", { status: 502 });
  }
}
