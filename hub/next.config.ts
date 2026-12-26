import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/studio", destination: "/studio/index.html" },
      { source: "/studio/admin", destination: "/studio/admin.html" },
      { source: "/studio/ujian", destination: "/studio/ujian.html" },
      { source: "/studio/aset", destination: "/studio/aset.html" },
      { source: "/studio/terma", destination: "/studio/terma.html" },
      { source: "/studio/privasi", destination: "/studio/privasi.html" },
    ];
  },
};
export default nextConfig;
