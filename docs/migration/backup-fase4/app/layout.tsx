/**
 * ============================================================================
 * CNIAP ENTERPRISE - ROOT ARCHITECTURE LAYER
 * Version: 2.3.1-PRODUCTION
 * Standard: Enterprise Modern (April 2026)
 * 
 * [CORE ASSETS]
 * - Primary Typeface: Inter (Optimized for readability & security dashboards)
 * - Technical Typeface: JetBrains Mono (Mission-critical data clarity)
 * ============================================================================
 */

import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import React from "react";
import ClientRootLayout from "./ClientRootLayout";
import "./compiled-globals.css";

// Force all pages to be dynamically rendered (no static pre-rendering)
export const dynamic = "force-dynamic";

// === TYPOGRAPHY ENGINE ===
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
  preload: false,
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});
export const viewport: Viewport = {
  themeColor: "#050B14",
};

const manifestPath = process.env.NODE_ENV === "production" ? "/cniap/manifest.json" : undefined;

export const metadata: Metadata = {
  title: "CNIAP - Campus Network Intelligence & Automation Platform",
  description: "CNIAP — Intelligent Campus Network Orchestrator",
  icons: {
    icon: "/cniap/logo-cniap-icon.svg",
    apple: "/cniap/cniap_icon.png"
  },
  ...(manifestPath ? { manifest: manifestPath } : {}),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`midnight ${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        {/* [2026-05-17] engineer@sistem.id
            CHANGE  : Removed dangerous WebSocket monkeypatch. Added global error tracker.
            REASON  : Clean native WebSocket restoration to prevent hydration crashes. Global tracker catches and logs any client runtime errors.
            IMPACT  : Client script stability and observability.
            REF     : none */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                window.addEventListener("error", function(e) {
                  console.error("[RUNTIME-ERROR]", e.message, "at", e.filename, ":", e.lineno);
                });
                window.addEventListener("unhandledrejection", function(e) {
                  console.error("[RUNTIME-REJECTION]", e.reason);
                });
              })();
            `
          }}
        />
      </head>
      <body className="custom-scrollbar" suppressHydrationWarning>
        <ClientRootLayout>{children}</ClientRootLayout>
      </body>
    </html>
  );
}
