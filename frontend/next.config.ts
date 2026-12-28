import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api";

// Every outside service the pages may talk to. A new one has to be added here,
// or the browser blocks it.
const services = [
  new URL(api).origin,
  "https://api.open-meteo.com",
  "https://geocoding-api.open-meteo.com",
  "https://ipapi.co",
  "https://api.bigdatacloud.net",
  "https://overpass-api.de",
  "https://overpass.private.coffee",
  "https://hiking.waymarkedtrails.org",
  "https://photon.komoot.io",
  "https://tiles.maps.eox.at",
  "https://s3.amazonaws.com/elevation-tiles-prod/",
];

const policy = [
  "default-src 'self'",
  // Next.js puts its own small scripts in the page
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Profile pictures can come from any site
  "img-src 'self' blob: data: https:",
  `connect-src 'self' ${services.join(" ")}${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: policy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(), microphone=()",
          },
        ],
      },
    ];
  },
  // Addresses from the first version of the app.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/", permanent: true },
      { source: "/profile", destination: "/settings", permanent: true },
    ];
  },
};

export default nextConfig;
