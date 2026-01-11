// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2025 Campus NMS Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Frontend                            ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

import type { Metadata } from "next";
import ClientRootLayout from "./ClientRootLayout";
import "./globals.css";

export const metadata: Metadata = {
  title: "CNIAP - Campus Network Intelligence & Automation Platform",
  description: "CNIAP — Intelligent Campus Network Orchestrator",
  icons: {
    icon: "/logo-cniap-icon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="midnight antialiased">
      <body className="antialiased custom-scrollbar">
        <ClientRootLayout>{children}</ClientRootLayout>
      </body>
    </html>
  );
}
