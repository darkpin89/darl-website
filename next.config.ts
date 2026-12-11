import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/fighter", destination: "/fighter/index.html" },
      { source: "/stage", destination: "/stage/index.html" },
      { source: "/stage/studio", destination: "/stage/studio/index.html" },
    ];
  },
};
export default nextConfig;
