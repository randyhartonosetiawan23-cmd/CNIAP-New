"use client";

import { usePathname } from "next/navigation";
import { ChevronRight, Home, Building2, Network } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Enterprise Scope Header
 * Displays the current context path (Breadcrumbs) with semantic icons.
 * Placement: Top of Main Content or Below Header.
 */
export function ScopeHeader() {
    const pathname = usePathname();
    const segments = pathname.split('/').filter(Boolean);

    // Map segments to readable labels & icons
    const getSegmentMeta = (segment: string, index: number) => {
        // Base Routes
        if (index === 0) {
            switch (segment) {
                case 'dashboard': return { label: 'Dashboard', icon: Home };
                case 'network': return { label: 'Network', icon: Network };
                case 'ipam': return { label: 'IP Address Management', icon: GlobeIcon };
                case 'policy': return { label: 'Policy Engine', icon: ShieldIcon };
                case 'users': return { label: 'Identity & Access', icon: UsersIcon };
                case 'settings': return { label: 'System Settings', icon: CogIcon };
                default: return { label: segment.charAt(0).toUpperCase() + segment.slice(1), icon: null };
            }
        }
        // Specific IDs or Sub-routes could be mapped here if needed
        return { label: segment, icon: null };
    };

    // Icons needed
    const GlobeIcon = Building2; // IPAM -> Building/Infra
    const ShieldIcon = Building2; // Placeholder
    const UsersIcon = Building2; // Placeholder
    const CogIcon = Building2; // Placeholder

    if (segments.length === 0) return null;

    return (
        <div className="flex items-center gap-2 mb-6 text-sm text-muted-foreground animate-fade-in">
            <Link href="/dashboard" className="hover:text-primary transition-colors flex items-center gap-1">
                <Home className="w-4 h-4" />
                <span className="sr-only">Home</span>
            </Link>

            {segments.map((segment, index) => {
                const isLast = index === segments.length - 1;
                const path = `/${segments.slice(0, index + 1).join('/')}`;
                const meta = getSegmentMeta(segment, index);
                const Icon = meta.icon;

                return (
                    <div key={path} className="flex items-center gap-2">
                        <ChevronRight className="w-3 h-3 opacity-50" />

                        <Link
                            href={path}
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
