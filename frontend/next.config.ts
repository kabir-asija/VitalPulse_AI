import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
   allowedDevOrigins: ['192.168.1.7'],
};

export default nextConfig;
