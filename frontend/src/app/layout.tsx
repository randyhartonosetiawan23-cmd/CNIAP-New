// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2025 CNIAP Enterprise Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Frontend                            ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

import type { Metadata, Viewport } from "next";
import { Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import ClientRootLayout from "./ClientRootLayout";
import "./globals.css";

// Force all pages to be dynamically rendered (no static pre-rendering)
// Required because all pages use client-side hooks (useState, useEffect, etc.)
export const dynamic = "force-dynamic";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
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
    icon: "/logo-cniap-icon.svg",
    apple: "/cniap_icon.png"
  },
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`midnight antialiased ${spaceGrotesk.variable} ${ibmPlexMono.variable}`}>
      <body className="antialiased custom-scrollbar" suppressHydrationWarning>
        <ClientRootLayout>{children}</ClientRootLayout>
      </body>
    </html>
  );
}
