// [2026-04-30] engineer@sistem.id
// PERUBAHAN: Sinkronisasi konfigurasi build untuk Next.js 16.
// ALASAN   : Memastikan standarisasi output standalone dan pembersihan distDir.
// DAMPAK   : Pipeline CI/CD, output build.

import bundleAnalyzer from "@next/bundle-analyzer";
import withPWAInit from "@ducanh2912/next-pwa";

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

const isProd = process.env.NODE_ENV === "production";

const nextConfig = {
  serverExternalPackages: ["pino", "pino-pretty"],
  distDir: ".next-docker",
  output: "standalone",
  basePath: "/cniap",
  trailingSlash: true,
  poweredByHeader: false,

  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "@tabler/icons-react",
      "framer-motion",
      "echarts",
      "react-grid-layout",
      "@headlessui/react",
      "@radix-ui/react-slot",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-dialog",
      "recharts",
      "date-fns",
      "clsx",
      "tailwind-merge",
      "@carbon/icons-react"
    ],
    serverActions: {
      allowedOrigins: isProd
        ? [
          "campus-nms.politala.ac.id",
          "api.campus-nms.politala.ac.id",
        ]
        : [
          "localhost:3000",
          "127.0.0.1:3000",
          "frontend:3000",
          "172.20.16.1:3000",
          "172.20.20.95:3000",
          "10.20.0.229:3000",
          "10.20.1.26:3000",
          "10.200.0.254:3000",
          "10.20.0.14:3000",
          "0.0.0.0:3000",
          "10.0.0.3:3000",
          "acc.politala.ac.id",
          "campus-nms.politala.ac.id",
          "api.campus-nms.politala.ac.id",
        ],
    },
  },

  allowedDevOrigins: [
    "10.200.0.254",
    "localhost",
    "127.0.0.1",
    "acc.politala.ac.id",
    "campus-nms.politala.ac.id",
    "api.campus-nms.politala.ac.id",
    "*.politala.ac.id",
  ],

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: https: blob:",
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
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "worker-src 'self' blob:",
            ].join("; "),
          },
        ],
      },
    ];
  },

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
        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Redirect internal root path `/` to `/login/`.
        // REASON  : Ensures instant router-level redirection to the login gateway for unauthenticated users, while authenticated users will be handled by AuthGuard.
        // IMPACT  : Root landing page routing.
        // REF     : none
        source: "/",
        destination: "/login/",
        permanent: false,
      },
      {
        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Redirect SSO/institutional logout return path `/logout/` to `/login/`.
        // REASON  : University SSO or reverse proxies redirect users to `/cniap/logout/` upon session end. This prevents a 404 page by cleanly routing them to our login page.
        // IMPACT  : SSO / Logout routing flow.
        // REF     : none
        source: "/logout/",
        destination: "/login/",
        permanent: false,
      },
      {
        source: "/auth/login",
        destination: "/login",
        permanent: true,
      },
      {
        source: "/radius-users/:username",
        destination: "/radius/users/:username",
        permanent: true,
      },
      {
        source: "/zabbix",
        destination: "/infrastructure/zabbix",
        permanent: true,
      },
      {
        source: "/dashboard/sessions",
        destination: "/radius/sessions?view=explorer",
        permanent: true,
      },
      {
        source: "/ipam/subnets/new",
        destination: "/ipam",
        permanent: false,
      },
      {
        source: "/",
        destination: "/cniap",
        basePath: false,
        permanent: false,
      },
    ];
  },

  turbopack: {
    // Empty config to acknowledge Turbopack usage in Next.js 16
  },
  webpack: (config, { _dev, _isServer }) => {
    // [2026-04-30] engineer@sistem.id
    // PERUBAHAN: Menambah watchOptions dan ignore node_modules
    // ALASAN   : Mencegah PostCSS/Webpack loop pada Docker mounted volumes
    /* 
     * [2026-04-30] engineer@sistem.id
     * PERUBAHAN: Konfigurasi Watcher Hardening untuk Docker.
     * ALASAN   : Mencegah loop rekursif I/O pada bind-mount yang memiliki 80k+ file.
     * DAMPAK   : Stabilitas build dev dan efisiensi CPU.
     */
    if (config.mode === "development") {
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
        ignored: ["**/node_modules", "**/.next-*"],
      };
    }
    return config;
  },
};

console.warn('>>> LOADING NEXT CONFIG MJS (TURBOPACK READY) <<<');


export default withBundleAnalyzer(withPWA(nextConfig));
