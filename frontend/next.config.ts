import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

/**
 * Next.js Configuration for Campus NMS Frontend
 *
 * [SECURITY] Server Actions allowedOrigins:
 * - DEV: Expanded list for local/LAN/Docker access
 * - PRODUCTION: Must restrict to actual domain only
 *
 * [OWASP] Host Header Security:
 * - These origins are allowed to invoke server actions
 * - Requests from unlisted origins will be rejected
 */
const nextConfig: NextConfig = {
  serverExternalPackages: ["pino", "pino-pretty"],
  output: "standalone",

  // [PERF] Dev-only optimizations to reduce memory & CPU usage
  ...(process.env.NODE_ENV === "development" && {
    productionBrowserSourceMaps: false,  // No source maps in dev builds
  }),

  experimental: {
    serverActions: {
      // [SECURITY] Allowed origins for Server Actions
      // Format: "host:port" (no protocol)
      allowedOrigins: [
        // Localhost variants
        "localhost:3000",
        "127.0.0.1:3000",

        // Docker container names
        "frontend:3000",

        // WSL Bridge & Ubuntu IPs
        "172.20.16.1:3000",
        "172.20.20.95:3000",

        // LAN IPs (Windows host, common dev machines)
        "10.20.0.229:3000",
        "10.20.1.26:3000",
        "10.20.0.14:3000",

        // Additional common dev scenarios
        "0.0.0.0:3000",

        // TODO: In PRODUCTION, restrict this list to the actual domain (e.g., "nms.campus.ac.id")
        // and remove localhost/0.0.0.0 entries.
      ],
    },
  },

  // [Privacy] Disable Next.js telemetry
  // Also set via NEXT_TELEMETRY_DISABLED=1 in Dockerfile

  // [OWASP] Security Headers
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // [OWASP A5] Clickjacking Protection
          { key: "X-Frame-Options", value: "DENY" },
          // [OWASP A7] MIME Type Sniffing Prevention
          { key: "X-Content-Type-Options", value: "nosniff" },
          // [OWASP A7] XSS Filter (Legacy)
          { key: "X-XSS-Protection", value: "1; mode=block" },
          // [Privacy] Referrer Policy
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // [Privacy] Disable Tracking APIs
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          // [OWASP A10] HSTS - Force HTTPS (1 year)
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          // [OWASP A7] Content Security Policy
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Next.js requires unsafe-inline/eval
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: https: blob:",
              "connect-src 'self' http://localhost:* https://*",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },

  // [Networking] Proxy API requests to Backend Container
  // Solves CORS and "localhost" issues on external devices
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${process.env.BACKEND_INTERNAL_URL || "http://backend:8000"}/api/v1/:path*`,
      },
    ];
  },

  async redirects() {
    return [
      {
        source: "/auth/login",
        destination: "/login",
        permanent: true,
      },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);

