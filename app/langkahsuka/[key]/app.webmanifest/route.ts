// Home-screen app for Langkahsuka (DARL World): the start address must keep the private key that is part of the link.
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-z0-9-]{8,40}$/.test(key)) return new Response("Not found", { status: 404 });
  const start = `/langkahsuka/${key}`;
  return Response.json(
    {
      name: "Langkahsuka", short_name: "Langkahsuka", id: "/langkahsuka", start_url: start, scope: "/langkahsuka/",
      display: "fullscreen", display_override: ["fullscreen", "standalone"], orientation: "landscape",
      background_color: "#0b4fa0", theme_color: "#0b4fa0", lang: "ms", categories: ["games"],
      icons: [192, 512].map((s) => ({ src: `/world/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" })),
    },
    { headers: { "content-type": "application/manifest+json", "x-robots-tag": "noindex, nofollow", "cache-control": "private, max-age=3600" } }
  );
}
