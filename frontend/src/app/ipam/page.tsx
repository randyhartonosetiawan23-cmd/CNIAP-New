"use client";

import { useEffect, useState, useCallback } from "react";
import { PageContainer } from "@/components/ui/PageContainer"; // Fixed import
import { PageHeader } from "@/components/layout/PageHeader"; // Switched to Layout PageHeader
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Progress } from "@/components/ui/Progress";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Plus, Network, Server, RefreshCw, LayoutGrid, List, Activity, AlertCircle, Globe } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { MetricCard } from "@/components/ui/MetricCard";
import { apiFetch } from "@/lib/api-client";
import { useRouter } from "@/lib/next-compat";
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
        const initialTimer = setTimeout(() => {
            void fetchSubnets();
        }, 0);
        return () => clearTimeout(initialTimer);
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
                <StatusBadge
                    status={item.is_monitored ? "active" : "neutral"}
                    label={item.is_monitored ? "Monitored" : "Manual"}
                    size="sm"
                />
            )
        }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="IP Address Management"
                subtitle="Manage subnets, IP assignments, and VLANs."
                icon={Globe}
                breadcrumbs={[
                    { label: "Provisioning" },
                    { label: "IPAM", href: "/ipam" }
                ]}
                actions={
                    <div className="flex gap-2">
                        <div className="flex bg-surface-highlight border border-border rounded-lg p-1 mr-2 gap-1">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setViewMode('grid')}
                                className={`h-7 px-2 ${viewMode === 'grid' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:bg-transparent hover:text-foreground'}`}
                            >
                                <LayoutGrid className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setViewMode('list')}
                                className={`h-7 px-2 ${viewMode === 'list' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:bg-transparent hover:text-foreground'}`}
                            >
                                <List className="h-4 w-4" />
                            </Button>
                        </div>
                        <Button
                            variant="outline"
                            onClick={fetchSubnets}
                            className="bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] text-slate-300"
                        >
                            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                        </Button>
                        <Button
                            onClick={() => router.push('/ipam/subnets/new')}
                            className="shadow-lg shadow-[rgba(6,182,212,0.2)]"
                        >
                            <Plus className="h-4 w-4 mr-2" /> New Subnet
                        </Button>
                    </div>
                }
            />

            {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {/* Stats Summary - Utilizing MetricCard for consistency */}
                    <div className="col-span-1 md:col-span-2 lg:col-span-4 grid grid-cols-1 md:grid-cols-4 gap-4 mb-2">
                        <MetricCard
                            title="Total Subnets"
                            value={subnets.length}
                            icon={<Network className="h-4 w-4 text-primary" />}
                        />
                        <MetricCard
                            title="Total IPs Managed"
                            value="--"
                            icon={<Server className="h-4 w-4 text-info" />}
                        />
                        <MetricCard
                            title="Avg Utilization"
                            value={`${subnets.length > 0 ? Math.round(subnets.reduce((acc, s) => acc + s.utilization_pct, 0) / subnets.length) : 0}%`}
                            icon={<Activity className="h-4 w-4 text-indigo-400" />}
                            trend={{ value: 0, isPositive: true, label: "Normal" }}
                        />
                        <MetricCard
                            title="Active Alerts"
                            value={0}
                            icon={<AlertCircle className="h-4 w-4 text-success" />}
                        />
                    </div>

                    {subnets.map(subnet => (
                        <Card key={subnet.id} className="relative group hover:border-[rgba(6,182,212,0.5)] transition-colors cursor-pointer" onClick={() => router.push(`/ipam/subnets/${subnet.id}`)}>
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-[rgba(6,182,212,0.1)] rounded-lg">
                                        <Network className="h-6 w-6 text-primary" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg text-foreground">{subnet.name}</h3>
                                        <div className="text-xs font-mono text-muted-foreground">{subnet.cidr}</div>
                                    </div>
                                </div>
                                <StatusBadge
                                    status={subnet.is_monitored ? "active" : "neutral"}
                                    label={subnet.is_monitored ? "Monitored" : "Manual"}
                                    size="sm"
                                    pulse={subnet.is_monitored}
                                />
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-muted-foreground">Utilization</span>
                                        <span className={subnet.utilization_pct > 80 ? "text-destructive font-bold" : "text-primary"}>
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
                        </Card>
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
