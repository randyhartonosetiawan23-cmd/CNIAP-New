"use client";

import { ChevronRight, Home } from "lucide-react";
import type { DataSemanticProps } from "@/types/widget-enterprise";
import { Button } from "@/components/ui/Button";

interface DashboardBreadcrumbsProps {
    path: DataSemanticProps['scope'][];
    onNavigate: (index: number) => void;
}

export function DashboardBreadcrumbs({ path, onNavigate }: DashboardBreadcrumbsProps) {
    return (
        <nav className="flex items-center text-sm text-muted-foreground my-2 ml-1">
            <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate(-1)}
                className="h-auto px-2 py-1 hover:text-foreground text-muted-foreground transition-colors"
            >
                <Home className="w-4 h-4 mr-1" />
                <span className="font-medium">Overview</span>
            </Button>

            {path.map((step, index) => (
                <div key={`${step.type}-${step.id}`} className="flex items-center animate-in fade-in slide-in-from-left-2 duration-200">
                    <ChevronRight className="w-4 h-4 mx-1.5 text-muted-foreground/50" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate(index)}
                        disabled={index === path.length - 1}
                        className={`font-medium h-auto px-1 py-0.5 ${index === path.length - 1
                            ? "text-primary font-semibold opacity-100"
                            : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {step.label || step.type}
                    </Button>
                </div>
            ))}
        </nav>
    );
}
