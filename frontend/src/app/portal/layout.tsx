/**
 * Captive Portal Layout - CNIAP
 * Public page for hotspot login (no auth required)
 */

import "@/app/globals.css";
import { Outfit } from "next/font/google";

const outfit = Outfit({ subsets: ["latin"], preload: false, display: "swap" });

export default function PortalLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div
            className={`min-h-screen ${outfit.className}`}
            style={{ backgroundColor: "var(--color-background)" }}
        >
            {/* Ambient Background */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div
                    className="absolute top-[-20%] left-[-10%] w-150 h-150 rounded-full blur-[120px] animate-pulse-slow"
                    style={{ background: "var(--gradient-glow)" }}
                />
                <div
                    className="absolute bottom-[-20%] right-[-10%] w-125 h-125 rounded-full blur-[100px] animate-pulse-slow"
                    style={{
                        background: "var(--gradient-glow)",
                        animationDelay: "1s",
                    }}
                />
            </div>

            {/* Content */}
            <div className="relative z-10 flex min-h-screen items-center justify-center p-4">
                {children}
            </div>
        </div>
    );
}
