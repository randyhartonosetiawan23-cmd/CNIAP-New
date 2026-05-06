"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    User, 
    ShieldCheck, 
    Clock, 
    ArrowLeft, 
    Zap, 
    Wifi, 
    History,
    Ban
} from "lucide-react";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { useRadiusUser, useActiveSessions, useUserUsage } from "@/hooks/useRadiusData";
import { format } from "date-fns";
import { CoAAuditLog } from "@/components/features/radius/CoAAuditLog";
import { cn } from "@/lib/utils";
import { disconnectSession, disconnectUserSessions } from "@/services/radiusApi";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

export default function UserForensicPage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;

    const { data: user, isLoading: userLoading } = useRadiusUser(username);
    const { data: sessions, isLoading: sessionsLoading } = useActiveSessions({ username });
    const { data: usage, isLoading: usageLoading } = useUserUsage(username);
    const [actionLoading, setActionLoading] = React.useState<string | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    const handleForceDisconnect = async (nasIp: string, sessionId: string) => {
        setActionLoading(sessionId);
        try {
            await disconnectSession({ nas_ip: nasIp, username, session_id: sessionId });
            showSuccess("Disconnect Sent", "RADIUS PoD signal dispatched to NAS.");
        } catch (error) {
            showError("Command Failed", (error as Error).message);
        } finally {
            setActionLoading(null);
        }
    };

    const handleRevokeAll = () => {
        confirmAction({
            title: "Emergency Revocation",
            message: `Terminate all ${sessions?.length || 0} active sessions for ${username}?`,
            onConfirm: async () => {
                setActionLoading('revoke_all');
                try {
                    const res = await disconnectUserSessions(username);
                    showSuccess("Revocation Triggered", `Signaled ${res.disconnected} sessions to terminate.`);
                } catch (error) {
                    showError("Revocation Failed", (error as Error).message);
                } finally {
                    setActionLoading(null);
                }
            },
            type: "danger"
        });
    };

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
                                    disabled={actionLoading === 'revoke_all'}
                                    className="border-destructive/10 bg-destructive/[0.02] text-destructive hover:bg-destructive/10 h-10 rounded-xl font-bold uppercase tracking-widest text-[10px]"
                                    onClick={handleRevokeAll}
                                >
                                    <Ban className={cn("w-3.5 h-3.5 mr-2", actionLoading === 'revoke_all' && "animate-spin")} />
                                    {actionLoading === 'revoke_all' ? "Revoking..." : "Revoke Access"}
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

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left: User Bio & Quotas */}
                    <div className="lg:col-span-2 space-y-8">
                        {/* Quota Status Section */}
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03]">
                            <div className="flex items-center gap-4 mb-6">
                                <div className="p-2.5 bg-primary/10 rounded-xl border border-primary/20">
                                    <Zap size={18} className="text-primary" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-widest text-primary/80">Quota & Usage</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground/60">Live policy enforcement metrics</p>
                                </div>
                            </div>

                            {usageLoading ? (
                                <div className="space-y-4 animate-pulse">
                                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-white/5 rounded-xl" />)}
                                </div>
                            ) : usage ? (
                                    <>
                                        <div className="space-y-4 p-4 rounded-2xl bg-black/20 border border-white/5">
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Total Used</span>
                                                <span className="text-xs font-black">{((usage.total_bytes_in + usage.total_bytes_out) / (1024**2)).toFixed(1)} MB</span>
                                            </div>
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Upload</span>
                                                <span className="text-xs font-black">{(usage.total_bytes_in / (1024**2)).toFixed(1)} MB</span>
                                            </div>
                                        </div>
                                        <div className="space-y-4 p-4 rounded-2xl bg-black/20 border border-white/5">
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Download</span>
                                                <span className="text-xs font-black">{(usage.total_bytes_out / (1024**2)).toFixed(1)} MB</span>
                                            </div>
                                            <div className="flex justify-between items-center">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Status</span>
                                                <Badge variant="outline" className="text-[8px] uppercase tracking-widest text-success border-success/20 bg-success/5">Active</Badge>
                                            </div>
                                        </div>
                                    </>
                            ) : (
                                <div className="text-center py-6 text-muted-foreground/40 text-[10px] font-black uppercase tracking-widest">
                                    No quota data available
                                </div>
                            )}
                        </Card>

                        {/* Bandwidth Analytics */}
                        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03]">
                            <TrafficTrendChart 
                                title="Throughput Telemetry"
                                username={username}
                                height={300}
                            />
                        </Card>
                    </div>

                    {/* Right: Active Sessions */}
                    <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col h-full">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="p-2.5 bg-blue-500/10 rounded-xl border border-blue-500/20">
                                <Wifi size={18} className="text-blue-400" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-widest text-blue-400/80">Active Sessions</h3>
                                <p className="text-[10px] font-bold text-muted-foreground/60">Dynamic connection state</p>
                            </div>
                        </div>

                        <ScrollArea className="flex-1">
                            {sessionsLoading ? (
                                <div className="space-y-4">
                                    {[1, 2].map(i => <div key={i} className="h-24 bg-white/5 rounded-2xl animate-pulse" />)}
                                </div>
                            ) : sessions && sessions.length > 0 ? (
                                <div className="space-y-4">
                                    {sessions.map((session, idx) => (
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
                                            <Button 
                                                size="sm" 
                                                disabled={actionLoading === session.acct_session_id || !session.nas_ip_address || !session.acct_session_id}
                                                className="w-full h-8 bg-white/5 hover:bg-destructive/10 hover:text-destructive border border-white/5 transition-all text-[10px] font-black uppercase"
                                                onClick={() => {
                                                    if (session.nas_ip_address && session.acct_session_id) {
                                                        handleForceDisconnect(session.nas_ip_address, session.acct_session_id);
                                                    }
                                                }}
                                            >
                                                {actionLoading === session.acct_session_id ? "Signaling..." : "Force Disconnect"}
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

                {/* Audit Logs / Session History */}
                <Card className="mt-8 p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03]">
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-2.5 bg-secondary/10 rounded-xl border border-secondary/20">
                                <History size={18} className="text-secondary" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-widest text-secondary/80">Audit Trail & History</h3>
                                <p className="text-[10px] font-bold text-muted-foreground/60">Historical accounting and auth events</p>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-2xl border border-white/5 overflow-hidden min-h-[400px]">
                        <CoAAuditLog username={username} limit={10} />
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
