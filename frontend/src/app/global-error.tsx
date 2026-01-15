"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Inter } from "next/font/google"; // Use standard font
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

/**
 * Root Error Boundary (Next.js App Router)
 * Catches errors in the root layout itself (rare but critical).
 */
export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error("Critical Root Error:", error);
    }, [error]);

    return (
        <html lang="en">
            <body className={inter.className}>
                <div className="min-h-screen flex items-center justify-center bg-[#09090b] text-slate-200">
                    <div className="text-center space-y-6 max-w-md p-6 bg-red-950/20 rounded-2xl border border-red-500/20 backdrop-blur-sm">
                        <div className="inline-flex items-center justify-center w-16 h-16 bg-red-500/10 rounded-full mb-2 ring-1 ring-red-500/20">
                            <AlertCircle className="w-8 h-8 text-red-500" />
                        </div>

                        <div className="space-y-2">
                            <h2 className="text-2xl font-bold tracking-tight text-white">Critical System Error</h2>
                            <p className="text-slate-400 text-sm">
                                The application encountered a critical error and cannot recover layout.
                            </p>
                            <div className="mt-4 p-3 bg-black/40 rounded-lg text-xs font-mono text-red-300 overflow-auto max-h-32 text-left">
                                {error.message}
                            </div>
                        </div>

                        <button
                            onClick={() => window.location.reload()}
                            className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-medium rounded-lg transition-colors text-sm"
                        >
                            <RotateCcw className="w-4 h-4" />
                            Force Reload
                        </button>
                        <button
                            onClick={() => reset()}
                            className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-medium rounded-lg transition-colors text-sm"
                        >
                            Try Again
                        </button>
                    </div>
                </div>
            </body>
        </html>
    );
}
