import type { NextConfig } from "next";

// The browser only talks to the frontend: API calls are proxied to the
// backend, so the session and CSRF cookies stay on a single origin.
const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8080";

// Whatever reached a page, the browser only runs and loads what comes from the application, and
// no other site can show it in a frame. Next.js writes its own inline scripts, hence 'unsafe-inline'.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // No image is resized by the server: its address, open without an account, is closed.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        // The answers of /api carry the headers of the backend.
        source: "/((?!api/).*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Ignored by the browsers until the application is served over HTTPS.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  experimental: {
    // The proxy buffers request bodies and truncates them above this size:
    // consultation files (DCE) are uploaded through it. Same limit as the backend.
    proxyClientMaxBodySize: "500mb",
    // A whole price schedule priced by the AI takes minutes: the proxy waits for it.
    proxyTimeout: 600_000,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
