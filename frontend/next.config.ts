import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";
import withPWAInit from "@ducanh2912/next-pwa";
import path from "path";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  workboxOptions: {
    disableDevLogs: true,
  },
});

/**
 * Next.js Configuration for CNIAP Enterprise Frontend
 *
 * [SECURITY] Server Actions allowedOrigins:
 * - DEV: Expanded list for local/LAN/Docker access
 * - PRODUCTION: Must restrict to actual domain only
 *
 * [OWASP] Host Header Security:
 * - These origins are allowed to invoke server actions
 * - Requests from unlisted origins will be rejected
 */
const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pino", "pino-pretty"],
  turbopack: {
    // [FIX] Explicitly set root to avoid workspace inference errors in Docker
    root: path.resolve(__dirname),
    // [STABILITY] Suppress noisy LightningCSS optimizer warnings that can be triggered
    // by Tailwind v4 arbitrary-value escapes. The build output remains correct, but
    // we keep the console clean for CI and ops workflows.
    ignoreIssue: [
      { path: "**/*.css", description: /Found \d+ warnings while optimizing generated CSS/ },
      { path: "**/*.css", description: /Unexpected token (Delim|Ident)\(/ },
    ],
  },
  // NOTE: In some dev environments `.next/` may become root-owned (e.g. after container builds),
  // which breaks local `next build`. Default to a user-writable dir; production can override via env.
  distDir: process.env.NEXT_DIST_DIR || ".next-docker",
  output: "standalone",
  basePath: "/cniap",
  productionBrowserSourceMaps: false, // Disabled to prevent 404 map errors in production console
  trailingSlash: true,
  poweredByHeader: false,

  experimental: {
    // [STABILITY] Temporarily disabled due to color-mix and :host parsing errors in older browsers
    // useLightningcss: true,

    // [STABILITY] Disable CSS optimization that emits warnings on Tailwind v4 arbitrary values
    // in some environments. We prefer deterministic builds over marginal CSS minification.
    optimizeCss: false,

    optimizePackageImports: [
      "@tabler/icons-react",
      "lodash",
      "framer-motion",
      "lucide-react",
      "@radix-ui/react-icons",
      "@radix-ui/react-accordion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-progress",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "recharts",
      "date-fns",
    ],
    serverActions: {
      // [SECURITY] Allowed origins for Server Actions
      // Format: "host:port" (no protocol)
      allowedOrigins: isProd
        ? [
          // Production: only real domains
          "campus-nms.politala.ac.id",
          "api.campus-nms.politala.ac.id",
        ]
        : [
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

          // User Provided IP
          "10.200.0.254:3000",
          "10.20.0.14:3000",

          // Additional common dev scenarios
          "0.0.0.0:3000",

          // VPN and Server IPs
          "10.200.0.254:3000",
          "10.0.0.3:3000", // Client VPN IP

          // Traefik Domains (Production)
          "acc.politala.ac.id",
          "campus-nms.politala.ac.id",
          "api.campus-nms.politala.ac.id",
        ],
    },
  },

  // [DEV] Allowed origins for HMR/dev resources (_next/*)
  allowedDevOrigins: [
    "10.200.0.254",
    "localhost",
    "127.0.0.1",
    "acc.politala.ac.id",
    "campus-nms.politala.ac.id",
    "api.campus-nms.politala.ac.id",
    "*.politala.ac.id",
  ],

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
              // Next.js 15 requires unsafe-inline for React hydration.
              // 'unsafe-eval' is needed by some charting libs (Recharts/D3).
              // In production, tighten by replacing with hash/nonce approach.
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: https: blob:",
              // connect-src: dev allows localhost/* and LAN; prod restricts to known endpoints
              isProd
                ? [
                  "connect-src 'self'",
                  "https://campus-nms.politala.ac.id",
                  "https://api.campus-nms.politala.ac.id",
                  "https://acc.politala.ac.id",
                  "wss://api.campus-nms.politala.ac.id",
                  "wss://acc.politala.ac.id",
                ].join(" ")
                : "connect-src 'self' http://localhost:* ws://localhost:* https://* wss://* http://10.200.0.254:* ws://10.200.0.254:* https://acc.politala.ac.id wss://acc.politala.ac.id",
              // [SECURITY] Prevent plugin-based attacks (Flash, Java, etc.)
              "object-src 'none'",
              // [SECURITY] Restrict base tag hijacking
              "base-uri 'self'",
              // [SECURITY] Prevent form exfiltration
              "form-action 'self'",
              // [SECURITY] Prevent iframe embedding from any origin
              "frame-ancestors 'none'",
              // [SECURITY] Allow service workers only from same origin
              "worker-src 'self' blob:",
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
      // [PROD] Redirect bare root to /cniap (basePath)
      {
        source: "/",
        destination: "/cniap",
        basePath: false,
        permanent: false,
      },
    ];
  },

  // [ZERO-WARNING] Suppress source map warnings from third-party libraries (e.g. framer-motion)
  webpack: (config: { ignoreWarnings?: Array<{ module?: RegExp; message?: RegExp }> }) => {
    config.ignoreWarnings = [
      ...(config.ignoreWarnings || []),
      { module: /node_modules\/framer-motion/ },
      { message: /Failed to parse source map/ },
    ];

    return config;
  },
};


export default withBundleAnalyzer(withPWA(nextConfig));
