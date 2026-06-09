
"use client";

import { IpGrid } from "@/components/features/ipam/IpGrid";
import { Card } from "@/components/ui/Card";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/lib/api-client";
import { ArrowLeft, RefreshCw, Settings, Trash2 } from "lucide-react";
import { useParams, useRouter } from "@/lib/next-compat";
import { useCallback, useEffect, useState } from "react";

interface SubnetDetail {
    id: number;
    name: string;
    cidr: string;
    gateway: string | null;
    description: string | null;
    utilization_pct: number;
}

interface IpAddress {
    address: string;
    status: string;
    hostname: string | null;
}

export default function SubnetDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { showError } = useToast();
    const [subnet, setSubnet] = useState<SubnetDetail | null>(null);
    const [ips, setIps] = useState<IpAddress[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const loadSubnetOnly = useCallback(async () => {
        try {
            const res = await apiFetch<SubnetDetail>(`/ipam/subnets/${params.id}`);
            setSubnet(res);
        } catch {
            showError("Error", "Failed to load subnet details");
        }
    }, [params.id, showError]);

    const fetchDetails = useCallback(async () => {
        setIsLoading(true);
        try {
            const [subnetRes, ipsRes] = await Promise.all([
                apiFetch<SubnetDetail>(`/ipam/subnets/${params.id}`),
                apiFetch<IpAddress[]>(`/ipam/subnets/${params.id}/ips`)
            ]);
            setSubnet(subnetRes);
            setIps(ipsRes || []);
        } catch (_err) {
            console.error(_err);
            await loadSubnetOnly();
        } finally {
            setIsLoading(false);
        }
    }, [params.id, loadSubnetOnly]);

    useEffect(() => {
        if (!params.id) return;
        const initialTimer = setTimeout(() => {
            void fetchDetails();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [params.id, fetchDetails]);

    const allocatedSet = new Set(ips.map(ip => ip.address));

    if (!subnet && isLoading) {
        return (
            <div className="flex items-center justify-center p-12 text-muted-foreground animate-pulse">
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Loading subnet topology...
            </div>
        );
    }
    if (!subnet) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-destructive">
                <p className="font-semibold">Subnet not found</p>
                <Button variant="ghost" onClick={() => router.push('/ipam')} className="mt-4">
                    <ArrowLeft className="mr-2 h-4 w-4" /> Go Back
                </Button>
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title={subnet.name}
                subtitle={subnet.description || `Managed Subnet: ${subnet.cidr}`}
                actions={
                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => router.push('/ipam')}>
                            <ArrowLeft className="h-4 w-4 mr-2" /> Back
                        </Button>
                        <Button variant="outline" onClick={fetchDetails}>
                            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                        </Button>
                        <Button variant="destructive" size="icon">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 space-y-6">
                    <div>
                        <h3 className="text-lg font-semibold mb-2">Address Space Visualizer</h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            Interactive map of {subnet.cidr}. Click blocks to manage IPs.
                        </p>
                        <div className="p-4 bg-[rgba(0,0,0,0.2)] rounded-xl border border-border/50">
                            <IpGrid
                                cidr={subnet.cidr}
                                gateway={subnet.gateway}
                                allocatedIps={allocatedSet}
                                onIpClick={() => { /* IP management modal - planned for v2 */ }}
                            />
                        </div>
                        <div className="flex gap-4 mt-4 text-xs justify-center">
                            <div className="flex items-center gap-1"><div className="w-3 h-3 bg-success-500 rounded-sm"></div> Allocated</div>
                            <div className="flex items-center gap-1"><div className="w-3 h-3 bg-primary-500 rounded-sm"></div> Gateway</div>
                            <div className="flex items-center gap-1"><div className="w-3 h-3 bg-muted rounded-sm"></div> Available</div>
                            <div className="flex items-center gap-1"><div className="w-3 h-3 bg-warning-500/20 text-warning-500 rounded-sm"></div> Reserved</div>
                        </div>
                    </div>
                </Card>

                <div className="space-y-6">
                    <Card>
                        <h3 className="font-semibold mb-4 flex items-center gap-2">
                            <Settings className="w-4 h-4" /> Properties
                        </h3>
                        <dl className="space-y-2 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-muted-foreground">CIDR</dt>
                                <dd className="font-mono">{subnet.cidr}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-muted-foreground">Gateway</dt>
                                <dd className="font-mono">{subnet.gateway || "None"}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-muted-foreground">VLAN ID</dt>
                                <dd>{subnet.id}</dd>
                            </div>
                            <div className="pt-2 border-t border-border mt-2">
                                <div className="flex justify-between mb-1">
                                    <span className="text-muted-foreground">Utilization</span>
                                    <span>{subnet.utilization_pct}%</span>
                                </div>
                                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-primary-500 transition-all duration-500"
                                        style={{ width: `${subnet.utilization_pct}%` }}
                                    />
                                </div>
                            </div>
                        </dl>
                    </Card>

                    <Alert>
                        <AlertTitle>DHCP Scope</AlertTitle>
                        <AlertDescription className="text-xs text-muted-foreground mt-1">
                            DHCP functionality is managed by the central server. No local scope defined.
                        </AlertDescription>
                    </Alert>
                </div>
            </div>
        </PageContainer>
    );
}
