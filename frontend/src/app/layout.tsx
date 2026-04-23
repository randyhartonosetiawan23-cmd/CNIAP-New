// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2025 CNIAP Enterprise Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Frontend                            ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import ClientRootLayout from "./ClientRootLayout";
import "./globals.css";

// Force all pages to be dynamically rendered (no static pre-rendering)
// Required because all pages use client-side hooks (useState, useEffect, etc.)
export const dynamic = "force-dynamic";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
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
    <html lang="en" className={`midnight antialiased ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="antialiased custom-scrollbar" suppressHydrationWarning>
        <ClientRootLayout>{children}</ClientRootLayout>
      </body>
    </html>
  );
}
