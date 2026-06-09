"use client";

import { usePathname } from "@/lib/next-compat";
import { ChevronRight, Home, Building2, Network, Globe, Shield, Users, Settings } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

/**
 * Enterprise Scope Header
 * Displays the current context path (Breadcrumbs) with semantic icons.
 */
export function ScopeHeader() {
    const pathname = usePathname();

    // Hide Breadcrumbs on Dashboard Root
    if (pathname === '/dashboard') return null;

    const segments = pathname.split('/').filter(Boolean);

    const getSegmentMeta = (segment: string, index: number) => {
        if (index === 0) {
            switch (segment) {
                case 'dashboard': return { label: 'Dashboard', icon: Home };
                case 'network': return { label: 'Network', icon: Network };
                case 'ipam': return { label: 'IP Address Management', icon: Globe };
                case 'policy': return { label: 'Policy Engine', icon: Shield };
                case 'users': return { label: 'Identity & Access', icon: Users };
                case 'settings': return { label: 'System Settings', icon: Settings };
                case 'hotspot': return { label: 'Hotspot Billing', icon: Building2 };
                case 'automation': return { label: 'Automation', icon: Settings };
                default: return { label: segment.charAt(0).toUpperCase() + segment.slice(1), icon: null };
            }
        }

        // Pretty print segments
        const label = segment
            .split('-')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');

        return { label, icon: null };
    };

    if (segments.length === 0) return null;

    return (
        <div className="flex items-center gap-2 mb-6 text-sm text-muted-foreground animate-fade-in select-none">
            <Link to="/dashboard" className="hover:text-primary transition-colors flex items-center gap-1 group">
                <Home className="w-4 h-4 group-hover:scale-110 transition-transform" />
            </Link>

            {segments.map((segment, index) => {
                const isLast = index === segments.length - 1;
                const path = `/${segments.slice(0, index + 1).join('/')}`;
                const meta = getSegmentMeta(segment, index);
                const Icon = meta.icon;

                return (
                    <div key={path} className="flex items-center gap-2">
                        <ChevronRight className="w-3.5 h-3.5 opacity-40" />

                        <Link
                            to={path}
                            className={cn(
                                "flex items-center gap-1.5 transition-colors",
                                isLast
                                    ? "text-foreground font-medium pointer-events-none"
                                    : "hover:text-primary"
                            )}
                        >
                            {Icon && <Icon className="w-3.5 h-3.5" />}
                            <span>{meta.label}</span>
                        </Link>
                    </div>
                );
            })}
        </div>
    );
}
