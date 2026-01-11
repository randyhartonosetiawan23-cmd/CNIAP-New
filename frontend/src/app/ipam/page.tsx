"use client";

import { useEffect, useState, useCallback } from "react";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Plus, Network, Server, RefreshCw, LayoutGrid, List } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { apiFetch } from "@/utils/api";
import { useRouter } from "next/navigation";
import { useToast } from "@/context/ToastContext";

interface Subnet {
    id: number;
    name: string;
    cidr: string;
    gateway: string | null;
    vlan_id: number | null;
    utilization_pct: number;
    is_monitored: boolean;
}

export default function IPAMDashboard() {
    const router = useRouter();
    const { showError } = useToast();
    const [subnets, setSubnets] = useState<Subnet[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    const fetchSubnets = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await apiFetch<Subnet[]>('/ipam/subnets');
            setSubnets(res);
        } catch {
            showError("Load Failed", "Could not load subnets");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        fetchSubnets();
    }, [fetchSubnets]);

    // Table Columns
    const columns = [
        { header: "Name", accessorKey: "name" as keyof Subnet, sortable: true },
        { header: "CIDR", accessorKey: "cidr" as keyof Subnet, sortable: true },
        { header: "VLAN", accessorKey: "vlan_id" as keyof Subnet, sortable: true },
        {
            header: "Utilization",
            accessorKey: "utilization_pct" as keyof Subnet,
            sortable: true,
            cell: (item: Subnet) => (
                <div className="flex items-center gap-2 w-32">
                    <Progress value={item.utilization_pct} className="h-2 flex-1" />
                    <span className="text-xs w-8">{item.utilization_pct}%</span>
                </div>
            )
        },
        { header: "Gateway", accessorKey: "gateway" as keyof Subnet },
        {
            header: "Status",
            accessorKey: "is_monitored" as keyof Subnet,
            cell: (item: Subnet) => (
                <Badge variant={item.is_monitored ? "default" : "secondary"}>
                    {item.is_monitored ? "Monitored" : "Manual"}
                </Badge>
            )
        }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="IP Address Management"
                description="Manage subnets, IP assignments, and VLANs."
                actions={
                    <div className="flex gap-2">
                        <div className="flex bg-white/5 border border-white/10 rounded-lg p-1 mr-2">
                            <button
                                onClick={() => setViewMode('grid')}
                                className={`p-1.5 rounded-md transition-all ${viewMode === 'grid' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                            >
                                <LayoutGrid className="h-4 w-4" />
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                className={`p-1.5 rounded-md transition-all ${viewMode === 'list' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
                            >
                                <List className="h-4 w-4" />
                            </button>
                        </div>
                        <Button variant="outline" onClick={fetchSubnets}>
                            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                        </Button>
                        <Button onClick={() => router.push('/ipam/subnets/new')}>
                            <Plus className="h-4 w-4 mr-2" /> New Subnet
                        </Button>
                    </div>
                }
            />

            {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Stats Summary - Only show in Grid for now (or move above) */}
                    <GlassCard className="col-span-1 md:col-span-2 lg:col-span-3 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-4 border-r border-border/50">
                            <div className="text-sm text-muted-foreground">Total Subnets</div>
                            <div className="text-2xl font-bold">{subnets.length}</div>
                        </div>
                        <div className="p-4 border-r border-border/50">
                            <div className="text-sm text-muted-foreground">Total IPs Managed</div>
                            <div className="text-2xl font-bold">--</div>
                        </div>
                        <div className="p-4 border-r border-border/50">
                            <div className="text-sm text-muted-foreground">Avg Utilization</div>
                            <div className="text-2xl font-bold text-cyan-400">
                                {subnets.length > 0
                                    ? Math.round(subnets.reduce((acc, s) => acc + s.utilization_pct, 0) / subnets.length)
                                    : 0}%
                            </div>
                        </div>
                        <div className="p-4">
                            <div className="text-sm text-muted-foreground">Active Alerts</div>
                            <div className="text-2xl font-bold text-green-400">0</div>
                        </div>
                    </GlassCard>

                    {subnets.map(subnet => (
                        <GlassCard key={subnet.id} className="relative group hover:border-primary/50 transition-colors cursor-pointer" onClick={() => router.push(`/ipam/subnets/${subnet.id}`)}>
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-blue-500/10 rounded-lg">
                                        <Network className="h-6 w-6 text-blue-500" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg">{subnet.name}</h3>
                                        <div className="text-xs font-mono text-muted-foreground">{subnet.cidr}</div>
                                    </div>
                                </div>
                                <Badge variant={subnet.is_monitored ? "default" : "secondary"}>
                                    {subnet.is_monitored ? "Monitored" : "Manual"}
                                </Badge>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span>Utilization</span>
                                        <span className={subnet.utilization_pct > 80 ? "text-red-400" : "text-cyan-400"}>
                                            {subnet.utilization_pct}%
                                        </span>
                                    </div>
                                    <Progress value={subnet.utilization_pct} className="h-2" />
                                </div>

                                <div className="flex justify-between text-sm text-muted-foreground border-t border-border pt-4">
                                    <div className="flex items-center gap-1">
                                        <Server className="h-3 w-3" />
                                        <span>GW: {subnet.gateway || "N/A"}</span>
                                    </div>
                                    <div>VLAN: {subnet.vlan_id || "-"}</div>
                                </div>
                            </div>
                        </GlassCard>
                    ))}
                </div>
            ) : (
                <div className="animate-fade-in">
                    <DataTable
                        title="Subnet List"
                        data={subnets}
                        columns={columns}
                        onRefresh={fetchSubnets}
                        onCreate={() => router.push('/ipam/subnets/new')}
                        loading={isLoading}
                        density="normal" // Default density
                    />
                </div>
            )}
        </PageContainer>
    );
}
