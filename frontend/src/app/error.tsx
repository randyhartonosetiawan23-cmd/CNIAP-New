"use client";

import { useEffect } from "react";
import { IconAlertCircle as AlertCircle, IconRotate2 as RotateCcw } from "@tabler/icons-react";
import { Button } from "@/components/ui/Button";

/**
 * Global Error Boundary (Next.js App Router)
 * Catches errors in server components and client pages.
 */
export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Log to console (or Sentry in prod)
        console.error("Global Error Caught:", error);
    }, [error]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#09090b] text-slate-200">
            <div className="text-center space-y-6 max-w-md p-6 bg-[rgba(255,255,255,0.05)] rounded-2xl border border-[rgba(255,255,255,0.1)] backdrop-blur-sm">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-red-500/10 rounded-full mb-2 ring-1 ring-red-500/20">
                    <AlertCircle className="w-8 h-8 text-red-500" />
                </div>

                <div className="space-y-2">
                    <h2 className="text-2xl font-bold tracking-tight text-white">Something went wrong!</h2>
                    <p className="text-slate-400 text-sm">
                        An unexpected error occurred. Our team has been notified.
                    </p>
                    {error.message && (
                        <div className="mt-4 p-3 bg-[rgba(0,0,0,0.4)] rounded-lg text-xs font-mono text-red-300 overflow-auto max-h-32 text-left">
                            {error.message}
                        </div>
                    )}
                </div>

                <div className="flex gap-4 justify-center">
                    <Button
                        onClick={() => reset()}
                        variant="default"
                        className="bg-red-600 hover:bg-red-700 text-white gap-2"
                    >
                        <RotateCcw className="w-4 h-4" />
                        Try Again
                    </Button>
                </div>
            </div>
        </div>
    );
}
