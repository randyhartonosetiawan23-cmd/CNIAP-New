"use client";

import { AppLogo } from "@/components/layout/AppLogo";
import { Card, CardContent } from "@/components/ui/Card";
import { ChevronLeft } from "lucide-react";
import { Link } from "react-router";
import React from "react";

interface PortalAuthShellProps {
    title: string;
    subtitle: string;
    children: React.ReactNode;
    backHref?: string;
    backLabel?: string;
}

export function PortalAuthShell({
    title,
    subtitle,
    children,
    backHref = "/portal",
    backLabel = "Back to Login",
}: PortalAuthShellProps) {
    return (
        <div className="w-full max-w-md">
            <div className="text-center mb-8">
                <div className="inline-flex justify-center mb-4">
                    <AppLogo size={56} animate />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
                <p className="text-sm mt-1 text-muted-foreground">{subtitle}</p>
            </div>

            <Card className="rounded-2xl shadow-2xl bg-card border border-border">
                <CardContent className="p-6 space-y-4">
                    <Link
                        to={backHref}
                        className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground hover:underline transition-colors"
                    >
                        <ChevronLeft className="w-3 h-3 mr-1" />
                        {backLabel}
                    </Link>

                    {children}
                </CardContent>
            </Card>
        </div>
    );
}
