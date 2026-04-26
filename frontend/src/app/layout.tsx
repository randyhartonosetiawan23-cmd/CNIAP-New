/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║ CNIAP ENTERPRISE - ROOT ARCHITECTURE LAYER                                   ║
 * ║ Version: 2.3.1                                                                 ║
 * ║ Standard: Enterprise Modern (April 2026)                                      ║
 * ║                                                                                ║
 * ║ [CORE ASSETS]                                                                  ║
 * ║ - Primary Typeface: Inter (Optimized for readability & security dashboards)    ║
 * ║ - Technical Typeface: JetBrains Mono (Mission-critical data clarity)           ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 */

import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import ClientRootLayout from "./ClientRootLayout";
import "./globals.css";

// Force all pages to be dynamically rendered (no static pre-rendering)
export const dynamic = "force-dynamic";

// === TYPOGRAPHY ENGINE ===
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

export const metadata: Metadata = {
  title: "CNIAP - Campus Network Intelligence & Automation Platform",
  description: "CNIAP — Intelligent Campus Network Orchestrator",
  icons: {
    icon: "/cniap/logo-cniap-icon.svg",
    apple: "/cniap/cniap_icon.png"
  },
  manifest: "/cniap/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`midnight ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="custom-scrollbar" suppressHydrationWarning>
        <ClientRootLayout>{children}</ClientRootLayout>
      </body>
    </html>
  );
}
