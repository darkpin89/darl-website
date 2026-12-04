// Elma's voice (ElevenLabs) for the DARL LIVE Stage (behind the /stage password via proxy.ts).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  const voice = process.env.ELMA_VOICE_ID || "cch6E0cB6cfhZ4XnfpBW";
  const q = (new URL(req.url).searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!q) return new Response("empty", { status: 400 });
  if (!key) return new Response("ELEVENLABS_API_KEY not set", { status: 503 });
  // same as the ElevenLabs studio settings: Eleven v4, stability 50%, similarity 85%, language auto
  const call = (model: string) =>
    fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text: q, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.85 } }),
    });
  try {
    let r = await call(process.env.ELMA_MODEL_ID || "eleven_v4");
    if (!r.ok && !process.env.ELMA_MODEL_ID) r = await call("eleven_multilingual_v2"); // fallback if v4 is not available on the key
    if (!r.ok) return new Response("elevenlabs " + r.status + " " + (await r.text()).slice(0, 200), { status: 502 });
    return new Response(await r.arrayBuffer(), { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
  } catch {
    return new Response("elevenlabs failed", { status: 502 });
  }
}
