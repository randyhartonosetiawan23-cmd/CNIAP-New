"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    IconServer as HardDrive,
    IconArrowLeft as ArrowLeft,
    IconCircleCheck as CheckCircle2,
    IconCircleX as XCircle,
} from "@tabler/icons-react";
import { useNasAnalytics } from "@/hooks/useRadiusData";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { NasMonitoringPanel } from "@/components/features/radius/nas/NasMonitoringPanel";

export default function NasDetailPage() {
    const params = useParams();
    const router = useRouter();
    const nasId = parseInt(params.id as string);
    const { data: nas, isLoading } = useNasAnalytics(nasId);

    if (isLoading && !nas) {
        return (
            <PageContainer>
                <div className="space-y-8 animate-pulse">
                    <div className="h-20 bg-white/5 rounded-2xl" />
                    <div className="grid grid-cols-4 gap-6">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-white/5 rounded-2xl" />)}
                    </div>
                    <div className="h-[400px] bg-white/5 rounded-2xl" />
                </div>
            </PageContainer>
        );
    }

    if (!nas) return null;


    return (
        <PageContainer>
            <div className="space-y-8 pb-20">
                <div className="flex flex-col gap-2 mb-8">
                    <TieredBreadcrumbs 
                        currentTier="nas" 
                        nasId={nas.nasname} 
                        nasName={nas.shortname || undefined} 
                    />
                    <PageHeader 
                        title={`NAS Detail: ${nas.shortname || nas.nasname}`}
                        subtitle={`Operational view for node ${nas.nasname}.`}
                        icon={HardDrive}
                        breadcrumbs={[
                            { label: "Network", href: "/radius" },
                            { label: "NAS Inventory", href: "/radius/nas" },
                            { label: nas.shortname || nas.nasname }
                        ]}
                        actions={
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.back()}
                                    aria-label="Return to previous page"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5 mr-2" aria-hidden="true" />
                                    Return
                                </Button>
                                <Badge className={cn(
                                    "h-10 px-4 rounded-xl border font-black uppercase tracking-widest text-[10px] flex items-center gap-2",
                                    nas.health.status === 'online' 
                                        ? "bg-success/10 text-success border-success/20 shadow-lg shadow-success/5" 
                                        : "bg-destructive/10 text-destructive border-destructive/20"
                                )}>
                                    {nas.health.status === 'online' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                    {nas.health.status}
                                </Badge>
                            </div>
                        }
                    />
                </div>

                <NasMonitoringPanel nas={nas} />
            </div>
        </PageContainer>
    );
}

