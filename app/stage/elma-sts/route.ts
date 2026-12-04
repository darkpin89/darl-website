// Speech-to-speech: Pa'din's recorded voice -> Elma's voice (ElevenLabs). Behind the /stage password via proxy.ts.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  const voice = process.env.ELMA_VOICE_ID || "cch6E0cB6cfhZ4XnfpBW";
  if (!key) return new Response("ELEVENLABS_API_KEY not set", { status: 503 });
  const type = req.headers.get("content-type") || "audio/webm";
  const audio = await req.arrayBuffer();
  if (!audio.byteLength) return new Response("empty", { status: 400 });
  if (audio.byteLength > 4_000_000) return new Response("too long", { status: 413 });
  const mode = new URL(req.url).searchParams.get("mode");
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : type.includes("wav") ? "wav" : "webm";
  if (mode === "text") {
    const sf = new FormData();
    sf.append("file", new Blob([audio], { type }), `pad.${type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm"}`);
    sf.append("model_id", process.env.ELMA_STT_MODEL_ID || "scribe_v2");
    sf.append("language_code", "msa");
    let t = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": key }, body: sf });
    if (!t.ok && !process.env.ELMA_STT_MODEL_ID) { sf.set("model_id", "scribe_v1"); t = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": key }, body: sf }); }
    if (!t.ok) return new Response("elevenlabs stt " + t.status + " " + (await t.text()).slice(0, 300), { status: 502 });
    const text = String(((await t.json()) as { text?: string }).text || "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (!text) return new Response("no speech", { status: 422 });
    const tts = (model: string) => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.85 } }),
    });
    let r = await tts(process.env.ELMA_MODEL_ID || "eleven_v4");
    if (!r.ok && !process.env.ELMA_MODEL_ID) r = await tts("eleven_multilingual_v2");
    if (!r.ok) return new Response("elevenlabs tts " + r.status + " " + (await r.text()).slice(0, 300), { status: 502 });
    return new Response(await r.arrayBuffer(), { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-elma-text": encodeURIComponent(text) } });
  }
  const fd = new FormData();
  fd.append("audio", new Blob([audio], { type }), `pad.${ext}`);
  fd.append("model_id", process.env.ELMA_STS_MODEL_ID || "eleven_multilingual_sts_v2");
  fd.append("voice_settings", JSON.stringify({ stability: 0.6, similarity_boost: 1.0 })); // lean hard on Elma's timbre
  fd.append("remove_background_noise", "true");
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/speech-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, accept: "audio/mpeg" },
      body: fd,
    });
    if (!r.ok) return new Response("elevenlabs " + r.status + " " + (await r.text()).slice(0, 300), { status: 502 });
    return new Response(await r.arrayBuffer(), { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  } catch {
    return new Response("elevenlabs failed", { status: 502 });
  }
}
