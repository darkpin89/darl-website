// Home-screen app for WOL: World Of Langkahsuka: the start address must keep the private key that is part of the link.
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-z0-9-]{8,40}$/.test(key)) return new Response("Not found", { status: 404 });
  const start = `/langkahsuka/${key}`;
  return Response.json(
    {
      name: "WOL: World Of Langkahsuka", short_name: "WOL", id: "/langkahsuka", start_url: start, scope: "/langkahsuka/",
      display: "fullscreen", display_override: ["fullscreen", "standalone"], orientation: "landscape",
      background_color: "#070d20", theme_color: "#070d20", lang: "ms", categories: ["games"],
      icons: [192, 512].map((s) => ({ src: `/langkahsuka/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" })),
    },
    { headers: { "content-type": "application/manifest+json", "x-robots-tag": "noindex, nofollow", "cache-control": "private, max-age=3600" } }
  );
}
