import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/fighter", destination: "/fighter/index.html" },
      { source: "/stage", destination: "/stage/index.html" },
      { source: "/stage/studio", destination: "/stage/studio/index.html" },
      // DARL World: private link /world/<key>. game.bin is encrypted; only the link holds the key.
      { source: "/world/:key", destination: "/world/index.html" },
      { source: "/langkahsuka/:key", destination: "/langkahsuka/index.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/world/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/langkahsuka/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};
export default nextConfig;
