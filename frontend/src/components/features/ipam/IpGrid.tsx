"use client";

import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface IpGridProps {
    cidr: string;
    allocatedIps: Set<string>; // Set of IP strings
    gateway?: string | null;
    onIpClick?: (ip: string) => void;
}

export function IpGrid({ cidr, allocatedIps, gateway, onIpClick }: IpGridProps) {
    // Basic support for /24 only for visualization
    const [networkPrefix, prefixLen] = cidr.split("/");
    const subnetBase = networkPrefix.split(".").slice(0, 3).join(".");

    if (parseInt(prefixLen) < 24) {
        return <div className="p-4 text-center text-muted-foreground">Detailed grid visualization only supported for /24 or smaller subnets.</div>;
    }

    const totalHost = 256; // Fixed for /24 visualization logic

    return (
        <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-1 md:gap-2">
            {Array.from({ length: totalHost }).map((_, i) => {
                const ip = `${subnetBase}.${i}`;
                const isGateway = ip === gateway;
                const isAllocated = allocatedIps.has(ip);
                const isNetwork = i === 0;
                const isBroadcast = i === 255;

                let stateClass = "bg-muted hover:bg-muted/80"; // Available
                if (isNetwork || isBroadcast) stateClass = "bg-orange-500/20 text-orange-500 cursor-not-allowed";
                else if (isGateway) stateClass = "bg-purple-500 text-white shadow-glow-purple";
                else if (isAllocated) stateClass = "bg-emerald-500 text-white shadow-glow-emerald";

                return (
                    <TooltipProvider key={ip}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div
                                    className={cn(
                                        "aspect-square rounded-md text-[8px] md:text-[10px] flex items-center justify-center font-mono cursor-pointer transition-all",
                                        stateClass
                                    )}
                                    onClick={() => !isNetwork && !isBroadcast && onIpClick?.(ip)}
                                >
                                    {i}
                                </div>
                            </TooltipTrigger>
                            <TooltipContent>
                                <div className="text-xs font-bold">{ip}</div>
                                <div className="text-[10px] text-muted-foreground">
                                    {isGateway ? "Gateway" : isNetwork ? "Network ID" : isBroadcast ? "Broadcast" : isAllocated ? "Allocated" : "Available"}
                                </div>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            })}
        </div>
    );
}
