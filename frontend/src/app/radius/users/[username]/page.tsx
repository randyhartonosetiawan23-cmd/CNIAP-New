"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    User, 
    Activity, 
    ShieldCheck, 
    Clock, 
    ArrowLeft, 
    Zap, 
    Wifi, 
    History,
    MoreHorizontal,
    Ban,
    RefreshCw
} from "lucide-react";
import { motion } from "framer-motion";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { cn } from "@/lib/utils";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { useRadiusUser, useActiveSessions, useUserUsage } from "@/hooks/useRadiusData";
import { format } from "date-fns";

export default function UserForensicPage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;

    const { data: user, isLoading: userLoading } = useRadiusUser(username);
    const { data: sessions, isLoading: sessionsLoading } = useActiveSessions({ username });
    const { data: usage, isLoading: usageLoading } = useUserUsage(username);

    if (userLoading || !user) {
        return (
            <PageContainer>
                <div className="space-y-8 animate-pulse pb-20">
                    <div className="h-20 bg-surface-subtle/20 rounded-2xl w-full" />
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-surface-subtle/20 rounded-2xl" />)}
                    </div>
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <div className="space-y-8 pb-20">
                <div className="flex flex-col gap-2 mb-8">
                    <TieredBreadcrumbs 
                        currentTier="user" 
                        userName={username} 
                        groupName={user.groups?.[0]} 
                    />
                    <PageHeader 
                        title={`Forensic Analysis: ${username}`}
                        subtitle="Tier 4 Detail: Individual session telemetry, quota tracking, and audit trails."
                        icon={User}
                        breadcrumbs={[
                            { label: "RADIUS", href: "/radius" },
                            { label: "Users", href: "/radius/users" },
                            { label: username }
                        ]}
                        actions={
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    className="border-white/5 bg-surface-subtle/30 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={() => router.back()}
                                >
                                    <ArrowLeft className="w-3.5 h-3.5 mr-2" />
                                    Return
                                </Button>
                                <Button 
                                    variant="outline" 
                                    className="border-destructive/10 bg-destructive/[0.02] text-destructive hover:bg-destructive/10 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                >
                                    <Ban className="w-3.5 h-3.5 mr-2" />
                                    Revoke Access
                                </Button>
                            </div>
                        }
                    />
                </div>

                {/* KPI Overview */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <MetricCard 
                        title="Active Sessions"
                        value={sessions?.length || 0}
                        icon={<Wifi />}
                        color="success"
                        subValue="Live Connections"
                    />
                    <MetricCard 
                        title="Total Data Consumed"
                        value={usage?.total_bytes_out ? (usage.total_bytes_out / (1024 * 1024)).toFixed(2) : "0"}
                        icon={<Zap />}
                        color="primary"
                        subValue="MiB Downloaded"
                    />
                    <MetricCard 
                        title="Auth Success Rate"
                        value="98.2"
                        icon={<ShieldCheck />}
                        color="info"
                        subValue="% over 30 days"
                    />
                    <MetricCard 
                        title="Last Seen"
                        value={sessions?.[0]?.acct_start_time ? format(new Date(sessions[0].acct_start_time), "HH:mm") : "N/A"}
                        icon={<Clock />}
                        color="warning"
                        subValue={sessions?.[0]?.acct_start_time ? format(new Date(sessions[0].acct_start_time), "MMM d") : "Unknown"}
                    />
                </div>

                {/* Detailed Analytics */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                    <div className="lg:col-span-8">
                        <TrafficTrendChart 
                            title={`${username} Usage Patterns`}
                            username={username}
                            height={360}
                        />
                    </div>
                    <div className="lg:col-span-4">
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] h-full flex flex-col">
                            <div className="flex items-center gap-4 mb-8">
                                <div className="p-2.5 bg-primary/10 rounded-xl border border-primary/20">
                                    <Activity size={18} className="text-primary" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-widest text-primary/80">Active Context</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground/60">Live session details</p>
                                </div>
                            </div>

                            <ScrollArea className="flex-1">
                                {sessions && sessions.length > 0 ? (
                                    <div className="space-y-4">
                                        {sessions.map((session: any, idx: number) => (
                                            <div key={idx} className="p-4 rounded-2xl bg-black/20 border border-white/5 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[8px] px-1.5 py-0">
                                                        {session.nas_ip_address}
                                                    </Badge>
                                                    <span className="text-[9px] font-black text-muted-foreground/40">{session.acct_session_id?.substring(0, 8)}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <div className="space-y-1">
                                                        <p className="text-[10px] font-bold text-muted-foreground">Assigned IP</p>
                                                        <p className="text-xs font-black">{session.framed_ip_address}</p>
                                                    </div>
                                                    <div className="text-right space-y-1">
                                                        <p className="text-[10px] font-bold text-muted-foreground">Connected</p>
                                                        <p className="text-xs font-black">{session.acct_start_time ? format(new Date(session.acct_start_time), "HH:mm") : "N/A"}</p>
                                                    </div>
                                                </div>
                                                <Button size="sm" className="w-full h-8 bg-white/5 hover:bg-destructive/10 hover:text-destructive border border-white/5 transition-all text-[10px] font-black uppercase">
                                                    Force Disconnect
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                                        <Wifi size={40} className="opacity-10 mb-4" />
                                        <p className="text-[10px] font-black uppercase tracking-widest opacity-40">No Active Sessions</p>
                                    </div>
                                )}
                            </ScrollArea>
                        </Card>
                    </div>
                </div>

                {/* Audit Logs */}
                <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03]">
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-2.5 bg-secondary/10 rounded-xl border border-secondary/20">
                                <History size={18} className="text-secondary" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-widest text-secondary/80">Audit Trail</h3>
                                <p className="text-[10px] font-bold text-muted-foreground/60">Historical authentication events</p>
                            </div>
                        </div>
                        <Button variant="ghost" size="sm" className="h-8 rounded-lg text-[10px] font-black uppercase tracking-widest">
                            <RefreshCw size={12} className="mr-2" /> Refresh Logs
                        </Button>
                    </div>

                    <div className="rounded-2xl border border-white/5 overflow-hidden">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-black/40 border-b border-white/5">
                                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Timestamp</th>
                                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">NAS Node</th>
                                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Action</th>
                                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Status</th>
                                    <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Reply Message</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {[1, 2, 3, 4, 5].map(i => (
                                    <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                                        <td className="px-6 py-4 text-xs font-bold text-muted-foreground/80">{format(new Date(), "yyyy-MM-dd HH:mm:ss")}</td>
                                        <td className="px-6 py-4 text-xs font-black">10.10.10.254</td>
                                        <td className="px-6 py-4">
                                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">Access-Request</Badge>
                                        </td>
                                        <td className="px-6 py-4">
                                            <Badge className="bg-success/10 text-success border-success/20 text-[8px] font-black uppercase tracking-widest">Accept</Badge>
                                        </td>
                                        <td className="px-6 py-4 text-[10px] font-bold text-muted-foreground/40 italic">Login OK</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
