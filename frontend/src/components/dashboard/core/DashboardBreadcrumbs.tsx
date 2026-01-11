"use client";

import { ChevronRight, Home } from "lucide-react";
import type { DataSemanticProps } from "@/types/widget-enterprise";

interface DashboardBreadcrumbsProps {
    path: DataSemanticProps['scope'][];
    onNavigate: (index: number) => void;
}

export function DashboardBreadcrumbs({ path, onNavigate }: DashboardBreadcrumbsProps) {
    return (
        <nav className="flex items-center text-sm text-muted-foreground my-2 ml-1">
            <button
                onClick={() => onNavigate(-1)}
                className="flex items-center hover:text-foreground transition-colors"
            >
                <Home className="w-4 h-4 mr-1" />
                <span className="font-medium">Overview</span>
            </button>

            {path.map((step, index) => (
                <div key={`${step.type}-${step.id}`} className="flex items-center animate-in fade-in slide-in-from-left-2 duration-200">
                    <ChevronRight className="w-4 h-4 mx-1.5 text-muted-foreground/50" />
                    <button
                        onClick={() => onNavigate(index)}
                        className={`font-medium transition-colors ${index === path.length - 1
                                ? "text-primary font-semibold cursor-default pointer-events-none"
                                : "hover:text-foreground"
                            }`}
                    >
                        {step.label || step.type}
                    </button>
                </div>
            ))}
        </nav>
    );
}
