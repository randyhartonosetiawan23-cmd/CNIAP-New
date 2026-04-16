"use client";

import { useEffect } from "react";

/**
 * PerformancePatch
 * 
 * Patches the window.performance.measure method to suppress 
 * "Failed to execute 'measure' on 'Performance': The mark '...' cannot have a negative time stamp"
 * errors, which are currently occurring in the Next.js/React environment.
 */
export function PerformancePatch() {
    useEffect(() => {
        if (typeof window !== "undefined" && window.performance) {
            const originalMeasure = window.performance.measure;

            window.performance.measure = function (measureName, startMark, endMark) {
                try {
                    // Attempt the original measure call
                    return originalMeasure.call(this, measureName, startMark, endMark);
                } catch (error: unknown) {
                    // Check if it's the specific "negative time stamp" error
                    const errorMessage = error instanceof Error ? error.message : '';
                    if (errorMessage.includes("negative time stamp")) {
                        // Silently ignore this specific error to prevent app crash/overlay
                        // We can optionally log a warning in development if needed,
                        // but for now we keep it clean for the user.
                        return {} as PerformanceMeasure;
                    }
                    // Re-throw other errors
                    throw error;
                }
            };
        }
    }, []);

    return null;
}
