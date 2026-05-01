"use client";

import { Building2, ChevronDown, Globe, MapPin } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuSub,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
} from "@/components/ui/DropdownMenu";
import { Button } from "@/components/ui/Button";
import { useState } from "react";
import type { WidgetScope } from "@/types/widget";

export function ScopeSelector() {
    // In a real app, this would come from a Context that affects all widgets
    // For now, we just visually demonstrate it
    const [scope, setScope] = useState<WidgetScope>({ type: "global", id: "all", label: "Global Scope" });

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-2 bg-[#0a0b0e] hover:bg-[#161922] border-[#1f2230] hover:border-zinc-700 text-zinc-300 rounded-md">
                    <Globe className="w-3.5 h-3.5 text-blue-500" />
                    <span className="text-[11px] font-bold uppercase tracking-wider">{scope.label}</span>
                    <ChevronDown className="w-3 h-3 text-zinc-600" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
                <DropdownMenuItem onClick={() => setScope({ type: "global", id: "all", label: "Global Scope" })}>
                    <Globe className="w-4 h-4 mr-2" /> Entire Network
                </DropdownMenuItem>
                <DropdownMenuSeparator />

                {/* Building A */}
                <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                        <Building2 className="w-4 h-4 mr-2" /> Gedung A (Rektorat)
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                        <DropdownMenuItem onClick={() => setScope({ type: "floor", id: "ga-l1", label: "Gedung A - Lt 1" })}>
                            <MapPin className="w-4 h-4 mr-2" /> Lantai 1
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setScope({ type: "floor", id: "ga-l2", label: "Gedung A - Lt 2" })}>
                            <MapPin className="w-4 h-4 mr-2" /> Lantai 2
                        </DropdownMenuItem>
                    </DropdownMenuSubContent>
                </DropdownMenuSub>

                {/* Building B */}
                <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                        <Building2 className="w-4 h-4 mr-2" /> Gedung B (Akademik)
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                        <DropdownMenuItem onClick={() => setScope({ type: "floor", id: "gb-l1", label: "Gedung B - Lt 1" })}>
                            <MapPin className="w-4 h-4 mr-2" /> Lantai 1
                        </DropdownMenuItem>
                    </DropdownMenuSubContent>
                </DropdownMenuSub>

            </DropdownMenuContent>
        </DropdownMenu>
    );
}
