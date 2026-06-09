"use client";

import React from "react";
import { AuthProvider } from "@/context/AuthContext";
import { LayoutProvider } from "@/context/LayoutContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { TimeRangeProvider } from "@/context/TimeRangeContext";
import { ToastProvider } from "@/context/ToastContext";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { ConfirmationProvider } from "@/context/ConfirmationContext";
import { FeatureProvider } from "@/context/FeatureContext";
import { QueryProvider } from "@/context/QueryProvider";
import { RealtimeProvider } from "@/context/RealtimeContext";

export function GlobalProviders({ children }: { children: React.ReactNode }) {
    return (
        <QueryProvider>
            <AuthProvider>
                <FeatureProvider>
                    <ThemeProvider>
                        <LayoutProvider>
                            <TimeRangeProvider>
                                <ToastProvider>
                                    <ConfirmationProvider>
                                        <RealtimeProvider>
                                            <TooltipProvider>
                                                {children}
                                            </TooltipProvider>
                                        </RealtimeProvider>
                                    </ConfirmationProvider>
                                </ToastProvider>
                            </TimeRangeProvider>
                        </LayoutProvider>
                    </ThemeProvider>
                </FeatureProvider>
            </AuthProvider>
        </QueryProvider>
    );
}
