"use client";

import { useEffect } from "react";

type PatchedPerformance = Performance & {
    __cniapMeasurePatched?: boolean;
    __cniapOriginalMeasure?: Performance["measure"];
};

/**
 * PerformancePatch
 * 
 * Patches the window.performance.measure method to suppress 
 * "Failed to execute 'measure' on 'Performance': The mark '...' cannot have a negative time stamp"
 * errors, which are currently occurring in the Next.js/React environment.
 */
export function PerformancePatch() {
    useEffect(() => {
        if (typeof window !== "undefined") {
            if (window.performance) {
                const perf = window.performance as PatchedPerformance;
                if (perf.__cniapMeasurePatched) return;

                const originalMeasure = perf.measure.bind(perf);
                perf.__cniapOriginalMeasure = originalMeasure;

                const patchedMeasure: Performance["measure"] = (...args) => {
                    try {
                        // Attempt the original measure call
                        return originalMeasure(...args);
                    } catch (error: unknown) {
                        const errorMessage = error instanceof Error ? error.message : String(error);
                        
                        // Handle various forms of "negative timestamp" errors across different browsers/environments
                        const isNegativeError = 
                            errorMessage.toLowerCase().includes("negative") || 
                            errorMessage.toLowerCase().includes("timestamp") ||
                            errorMessage.toLowerCase().includes("time stamp");

                        if (isNegativeError) {
                            // Silently ignore to prevent app crash/overlay in development
                            return {} as PerformanceMeasure;
                        }
                        // Re-throw other errors
                        throw error;
                    }
                };

                perf.measure = patchedMeasure;
                perf.__cniapMeasurePatched = true;

                return () => {
                    if (perf.__cniapOriginalMeasure) {
                        perf.measure = perf.__cniapOriginalMeasure;
                    }
                    perf.__cniapMeasurePatched = false;
                };
            }
        }
    }, []);

    return null;
}
