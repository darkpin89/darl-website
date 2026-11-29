import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/fighter", destination: "/fighter/index.html" }];
  },
};
export default nextConfig;
