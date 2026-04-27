"use client";

import React, { useEffect, useState } from "react";
import { Command } from "cmdk";
import {
    Search, LayoutDashboard, Settings, Users, Server,
    Network, Ticket, HardDrive, BarChart3, FileText,
    Shield, Activity, Map, Zap, LogOut
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const NAVIGATION_ITEMS = [
    { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard", keywords: ["home", "main"] },
    { icon: Activity, label: "Traffic Monitoring", path: "/monitoring", keywords: ["traffic", "bandwidth"] },
    { icon: Network, label: "Network Topology", path: "/topology", keywords: ["map", "devices", "network"] },
    { icon: Users, label: "RADIUS Users", path: "/radius/users", keywords: ["users", "accounts"] },
    { icon: Shield, label: "Policy Engine", path: "/policy", keywords: ["rules", "access", "firewall"] },
    { icon: Ticket, label: "Vouchers", path: "/hotspot/vouchers", keywords: ["hotspot", "billing", "codes"] },
    { icon: HardDrive, label: "IP Management", path: "/ipam", keywords: ["subnet", "ip", "vlan"] },
    { icon: BarChart3, label: "Analytics", path: "/analytics", keywords: ["reports", "stats"] },
    { icon: FileText, label: "Reports", path: "/analytics/reports", keywords: ["pdf", "export"] },
    { icon: Server, label: "NAS Devices", path: "/radius/nas", keywords: ["router", "switch", "ap"] },
    { icon: Zap, label: "Automation", path: "/automation", keywords: ["ztp", "config"] },
    { icon: Map, label: "Network Map", path: "/network-map", keywords: ["geo", "floor"] },
    { icon: Settings, label: "Settings", path: "/settings", keywords: ["config", "preferences"] },
];

export function CommandMenu() {
    const [open, setOpen] = useState(false);
    const router = useRouter();
    const { logout } = useAuth();

    useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setOpen((prev) => !prev);
            }
            if (e.key === "Escape") {
                setOpen(false);
            }
        };
        document.addEventListener("keydown", down);
        return () => document.removeEventListener("keydown", down);
    }, []);

    const runCommand = (command: () => void) => {
        setOpen(false);
        command();
    };

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[100] bg-[rgba(0,0,0,0.8)] backdrop-blur-sm flex items-start justify-center pt-[15vh]"
            onClick={() => setOpen(false)}
        >
            <div
                className="w-full max-w-xl bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                <Command label="Global Command Menu" className="bg-transparent">
                    <div className="flex items-center border-b border-border px-4">
                        <Search className="mr-3 h-5 w-5 shrink-0 text-muted-foreground" />
                        <Command.Input
                            autoFocus
                            placeholder="Search pages, actions..."
                            className="flex h-14 w-full bg-transparent py-3 text-base outline-none placeholder:text-muted-foreground text-foreground"
                        />
                        <kbd className="hidden sm:inline-flex h-6 items-center gap-1 rounded border border-border bg-muted px-2 font-mono text-[10px] font-medium text-muted-foreground">
                            ESC
                        </kbd>
                    </div>

                    <Command.List className="max-h-100 overflow-y-auto p-2">
                        <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
                            No results found.
                        </Command.Empty>

                        <Command.Group heading="Navigation" className="text-muted-foreground text-xs font-semibold uppercase tracking-wider px-2 py-2">
                            {NAVIGATION_ITEMS.map((item) => (
                                <CommandItem
                                    key={item.path}
                                    icon={item.icon}
                                    onSelect={() => runCommand(() => router.push(item.path))}
                                    keywords={item.keywords}
                                >
                                    {item.label}
                                </CommandItem>
                            ))}
                        </Command.Group>

                        <Command.Group heading="Actions" className="text-muted-foreground text-xs font-semibold uppercase tracking-wider px-2 py-2 mt-2 border-t border-border pt-3">
                            <CommandItem
                                icon={LogOut}
                                onSelect={() => runCommand(() => logout())}
                                keywords={["signout", "exit"]}
                            >
                                Sign Out
                            </CommandItem>
                        </Command.Group>
                    </Command.List>

                    <div className="border-t border-border px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px] mr-1">↑</kbd>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px] mr-1">↓</kbd>
                            to navigate
                        </span>
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px] mr-1">↵</kbd>
                            to select
                        </span>
                    </div>
                </Command>
            </div>
        </div>
    );
}

import type { LucideIcon } from 'lucide-react';

interface CommandItemProps {
    children: React.ReactNode;
    icon?: LucideIcon;
    onSelect: () => void;
    keywords?: string[];
}

function CommandItem({ children, icon: Icon, onSelect, keywords = [] }: CommandItemProps) {
    return (
        <Command.Item
            onSelect={onSelect}
            keywords={keywords}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground/80 hover:bg-[rgba(6,182,212,0.1)] hover:text-foreground cursor-pointer aria-selected:bg-[rgba(6,182,212,0.2)] aria-selected:text-foreground transition-colors"
        >
            {Icon && <Icon className="w-4 h-4 text-muted-foreground" />}
            <span>{children}</span>
        </Command.Item>
    );
}
