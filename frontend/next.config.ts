import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Addresses from the first version of the app.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/", permanent: true },
      { source: "/profile", destination: "/settings", permanent: true },
    ];
  },
};

export default nextConfig;
