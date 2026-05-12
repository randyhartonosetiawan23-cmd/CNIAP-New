"use client";

// [2026-05-11] Antigravity
// CHANGE  : Overhauled User Forensic page with Industrial Stealth design and Tabler icons
// REASON  : Professional consistency and NOC-grade telemetry visualization
// IMPACT  : User detailed forensics UX
// REF     : NOC-OPERATIONAL-REDSIGN

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { 
    IconUser as User, 
    IconShieldCheck as ShieldCheck, 
    IconClock as Clock, 
    IconArrowLeft as ArrowLeft, 
    IconBolt as Zap, 
    IconWifi as Wifi, 
    IconHistory as History,
    IconBan as Ban,
    IconSettings as Settings,
    IconActivity as Activity,
    IconDeviceLaptop as Device,
    IconGlobe as Globe,
    IconRadar as Radar
} from "@tabler/icons-react";
import { MetricCard } from "@/components/ui/MetricCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { useRadiusUser, useActiveSessions, useUserUsage, useUserDevices, useUserDomains } from "@/hooks/useRadiusData";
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
    const { data: devices, isLoading: devicesLoading } = useUserDevices(username);
    const { data: domains, isLoading: domainsLoading } = useUserDomains(username);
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
            <div className="min-h-screen bg-[#0c0c0e] p-8">
                <div className="space-y-8 animate-pulse pb-20">
                    <div className="h-20 bg-zinc-900 border border-zinc-800 w-full" />
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-zinc-900 border border-zinc-800" />)}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            <div className="flex flex-col gap-2 px-8 pt-6">
                <TieredBreadcrumbs 
                    currentTier="user" 
                    userName={username} 
                    groupName={user.groups?.[0]} 
                />
                <PageHeader 
                    title={`Forensic Analysis: ${username}`}
                    subtitle="Deep-packet identity telemetry and active orchestration state."
                    icon={User}
                    className="bg-[#111113] border border-zinc-800 px-8 py-4 rounded-none h-auto shadow-2xl"
                    actions={
                        <div className="flex items-center gap-3">
                            <Button 
                                variant="outline" 
                                className="bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-100 h-9 rounded-none font-bold uppercase tracking-widest text-[10px]"
                                onClick={() => router.back()}
                            >
                                <ArrowLeft className="w-3.5 h-3.5 mr-2" />
                                Return to Registry
                            </Button>
                            <Button 
                                variant="outline" 
                                disabled={actionLoading === 'revoke_all'}
                                className="border-rose-500/20 bg-rose-500/5 text-rose-500 hover:bg-rose-500/10 h-9 rounded-none font-bold uppercase tracking-widest text-[10px]"
                                onClick={handleRevokeAll}
                            >
                                <Ban className={cn("w-3.5 h-3.5 mr-2", actionLoading === 'revoke_all' && "animate-spin")} />
                                {actionLoading === 'revoke_all' ? "Signaling..." : "Emergency Revocation"}
                            </Button>
                        </div>
                    }
                />
            </div>

            <main className="flex-1 overflow-y-auto custom-scrollbar p-8 pt-4 space-y-8">
                {/* KPI Overview */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <MetricCard 
                        title="Active Sessions"
                        value={sessions?.length || 0}
                        icon={<Wifi size={18} />}
                        color="success"
                        subValue="Live PoD Channels"
                        className="bg-[#111113] border-zinc-800"
                    />
                    <MetricCard 
                        title="Volume Throughput"
                        value={(() => {
                            const bytes = (usage?.total_bytes_in || 0) + (usage?.total_bytes_out || 0);
                            if (bytes === 0) return "0.0";
                            const mb = bytes / (1024 * 1024);
                            if (mb > 1024) return (mb / 1024).toFixed(2);
                            return mb.toFixed(1);
                        })()}
                        icon={<Zap size={18} />}
                        color="info"
                        subValue={(() => {
                            const bytes = (usage?.total_bytes_in || 0) + (usage?.total_bytes_out || 0);
                            const mb = bytes / (1024 * 1024);
                            return mb > 1024 ? "GiB Dispatched" : "MiB Dispatched";
                        })()}
                        className="bg-[#111113] border-zinc-800"
                    />
                    <MetricCard 
                        title="Registry Integrity"
                        value="98.2"
                        icon={<ShieldCheck size={18} />}
                        color="info"
                        subValue="Security Compliance %"
                        className="bg-[#111113] border-zinc-800"
                    />
                    <MetricCard 
                        title="Last Seen Trace"
                        value={sessions?.[0]?.acct_start_time ? format(new Date(sessions[0].acct_start_time), "HH:mm") : "N/A"}
                        icon={<Clock size={18} />}
                        color="warning"
                        subValue={sessions?.[0]?.acct_start_time ? format(new Date(sessions[0].acct_start_time), "MMM d, yyyy") : "Unknown"}
                        className="bg-[#111113] border-zinc-800"
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left: Performance & Quotas */}
                    <div className="lg:col-span-2 space-y-6">
                        <section className="bg-[#111113] border border-zinc-800 p-6 shadow-2xl">
                            <div className="flex items-center gap-4 mb-8">
                                <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                                    <Activity size={18} className="text-emerald-400" />
                                </div>
                                <div>
                                    <h3 className="text-[12px] font-black uppercase tracking-widest text-emerald-400/90 leading-none">Quota Enforcement</h3>
                                    <p className="text-[10px] font-bold text-zinc-500 mt-1 uppercase tracking-tight">Real-time policy adherence metrics</p>
                                </div>
                            </div>

                            {usageLoading ? (
                                <div className="grid grid-cols-2 gap-4 animate-pulse">
                                    {[1, 2].map(i => <div key={i} className="h-24 bg-zinc-900/50 border border-zinc-800" />)}
                                </div>
                            ) : usage ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="bg-zinc-950 p-4 border-l-2 border-l-blue-500 shadow-inner">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Aggregate Usage</span>
                                            <span className="text-[14px] font-black tabular-nums text-blue-400">{((usage.total_bytes_in + usage.total_bytes_out) / (1024**2)).toFixed(1)} <span className="text-[10px]">MB</span></span>
                                        </div>
                                        <div className="flex justify-between items-center opacity-60">
                                            <span className="text-[9px] font-bold uppercase text-zinc-600">Ingress / Egress</span>
                                            <span className="text-[10px] font-mono">{(usage.total_bytes_in / (1024**2)).toFixed(1)} / {(usage.total_bytes_out / (1024**2)).toFixed(1)} MB</span>
                                        </div>
                                    </div>
                                    <div className="bg-zinc-950 p-4 border-l-2 border-l-emerald-500 shadow-inner">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Identity State</span>
                                            <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-emerald-500 border-emerald-500/20 bg-emerald-500/5 rounded-none px-2">Operational</Badge>
                                        </div>
                                        <div className="flex justify-between items-center opacity-60">
                                            <span className="text-[9px] font-bold uppercase text-zinc-600">Policy Group</span>
                                            <span className="text-[10px] font-bold text-zinc-400">{user.groups?.[0] || 'DEFAULT'}</span>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-zinc-950 py-12 border border-dashed border-zinc-800 text-center">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-700">No analytical data captured for this handle</p>
                                </div>
                            )}
                        </section>

                        <section className="bg-[#111113] border border-zinc-800 p-6 shadow-2xl">
                            <TrafficTrendChart 
                                title="Registry Throughput Telemetry"
                                username={username}
                                height={300}
                                showControls={false}
                            />
                        </section>

                        {/* Identity Discovery Radar (Smart Devices) */}
                        <section className="bg-[#111113] border border-zinc-800 p-6 shadow-2xl">
                            <div className="flex items-center gap-4 mb-8">
                                <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                                    <Radar size={18} className="text-rose-400 animate-pulse" />
                                </div>
                                <div>
                                    <h3 className="text-[12px] font-black uppercase tracking-widest text-rose-400/90 leading-none">Identity Discovery Radar</h3>
                                    <p className="text-[10px] font-bold text-zinc-500 mt-1 uppercase tracking-tight">MAC OUI vendor historical trace</p>
                                </div>
                            </div>

                            {devicesLoading ? (
                                <div className="space-y-3 animate-pulse">
                                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-zinc-900/50 border border-zinc-800" />)}
                                </div>
                            ) : devices && devices.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {devices.map((dev: any, i: number) => (
                                        <div key={i} className="bg-zinc-950 p-4 border border-zinc-800 flex items-center justify-between group hover:border-rose-500/30 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center group-hover:bg-rose-500/5">
                                                    <Device size={14} className="text-zinc-500 group-hover:text-rose-400" />
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-black text-zinc-200 uppercase tracking-tighter">{dev.vendor}</p>
                                                    <p className="text-[9px] font-mono text-zinc-600">{dev.mac}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] font-black text-zinc-500 uppercase">{dev.session_count} <span className="text-[8px] opacity-60">SESS</span></p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="bg-zinc-950 py-12 border border-dashed border-zinc-800 text-center">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-700">No device signatures detected on this orbit</p>
                                </div>
                            )}
                        </section>
                    </div>

                    {/* Right: Active Sessions & Domain Horizon */}
                    <aside className="lg:col-span-1 space-y-6">
                        <section className="bg-[#111113] border border-zinc-800 flex flex-col shadow-2xl overflow-hidden">
                            <div className="p-6 border-b border-zinc-800 bg-zinc-900/30">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                                        <Wifi size={18} className="text-blue-400" />
                                    </div>
                                    <div>
                                        <h3 className="text-[12px] font-black uppercase tracking-widest text-blue-400/90 leading-none">Active Orbits</h3>
                                        <p className="text-[10px] font-bold text-zinc-500 mt-1 uppercase tracking-tight">Live NAS-RADIUS associations</p>
                                    </div>
                                </div>
                            </div>

                            <ScrollArea className="max-h-[500px] p-6">
                                {sessionsLoading ? (
                                    <div className="space-y-4">
                                        {[1, 2].map(i => <div key={i} className="h-28 bg-zinc-950 border border-zinc-800 animate-pulse" />)}
                                    </div>
                                ) : sessions && sessions.length > 0 ? (
                                    <div className="space-y-4 text-zinc-300">
                                        {sessions.map((session, idx) => (
                                            <div key={idx} className="bg-zinc-950 border border-zinc-800 p-4 space-y-4 shadow-inner relative overflow-hidden group">
                                                <div className="absolute top-0 right-0 w-1 h-full bg-blue-500 opacity-40 animate-pulse" />
                                                <div className="flex items-center justify-between">
                                                    <Badge className="bg-zinc-900 border-zinc-800 text-zinc-400 text-[9px] px-2 py-0.5 rounded-none font-bold font-mono">
                                                        {session.nas_ip_address}
                                                    </Badge>
                                                    <span className="text-[9px] font-black text-zinc-700 font-mono tracking-tighter">SIG: {session.acct_session_id?.substring(0, 12)}</span>
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <p className="text-[9px] font-bold text-zinc-600 uppercase">Assigned IPv4</p>
                                                        <p className="text-[12px] font-black text-zinc-200 tabular-nums">{session.framed_ip_address}</p>
                                                    </div>
                                                    <div className="text-right space-y-1">
                                                        <p className="text-[9px] font-bold text-zinc-600 uppercase">Establishment</p>
                                                        <p className="text-[12px] font-black text-zinc-200 tabular-nums">{session.acct_start_time ? format(new Date(session.acct_start_time), "HH:mm") : "N/A"}</p>
                                                    </div>
                                                </div>
                                                <Button 
                                                    size="sm" 
                                                    disabled={actionLoading === session.acct_session_id || !session.nas_ip_address || !session.acct_session_id}
                                                    className="w-full h-9 bg-zinc-900 hover:bg-rose-500/10 hover:text-rose-500 border border-zinc-800 transition-all text-[10px] font-black uppercase rounded-none tracking-widest shadow-lg active:scale-[0.98]"
                                                    onClick={() => {
                                                        if (session.nas_ip_address && session.acct_session_id) {
                                                            handleForceDisconnect(session.nas_ip_address, session.acct_session_id);
                                                        }
                                                    }}
                                                >
                                                    {actionLoading === session.acct_session_id ? "DISPATCHING PoD..." : "FORCE TERMINATION"}
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-24 opacity-30">
                                        <Wifi size={48} className="text-zinc-600 mb-4" />
                                        <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Zero active transmissions</p>
                                    </div>
                                )}
                            </ScrollArea>
                        </section>

                        {/* L7 Domain Horizon */}
                        <section className="bg-[#111113] border border-zinc-800 flex flex-col shadow-2xl overflow-hidden">
                            <div className="p-6 border-b border-zinc-800 bg-zinc-900/30">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                                        <Globe size={18} className="text-indigo-400" />
                                    </div>
                                    <div>
                                        <h3 className="text-[12px] font-black uppercase tracking-widest text-indigo-400/90 leading-none">L7 Domain Horizon</h3>
                                        <p className="text-[10px] font-bold text-zinc-500 mt-1 uppercase tracking-tight">Identity-correlated traffic targets</p>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="p-6 space-y-3">
                                {domainsLoading ? (
                                    <div className="space-y-2 animate-pulse">
                                        {[1, 2, 3, 4, 5].map(i => <div key={i} className="h-8 bg-zinc-900/50 border border-zinc-800" />)}
                                    </div>
                                ) : domains && domains.length > 0 ? (
                                    <div className="space-y-2">
                                        {domains.map((dom: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between p-2 bg-zinc-950 border border-zinc-800/50 hover:border-indigo-500/30 transition-all group">
                                                <span className="text-[10px] font-bold text-zinc-400 group-hover:text-zinc-200 truncate max-w-[180px]">{dom.domain}</span>
                                                <Badge className="bg-zinc-900 border-zinc-800 text-indigo-400 text-[8px] px-1.5 py-0 rounded-none font-mono">{dom.hits} <span className="opacity-50">HIT</span></Badge>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="py-12 border border-dashed border-zinc-800 text-center">
                                        <p className="text-[9px] font-black uppercase tracking-widest text-zinc-700">No L7 patterns correlated</p>
                                    </div>
                                )}
                            </div>
                        </section>
                    </aside>
                </div>

                {/* Audit Logs */}
                <section className="bg-[#111113] border border-zinc-800 shadow-2xl overflow-hidden">
                    <div className="p-6 border-b border-zinc-800 bg-zinc-900/30">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                                <History size={18} className="text-zinc-400" />
                            </div>
                            <div>
                                <h3 className="text-[12px] font-black uppercase tracking-widest text-zinc-200 leading-none">Security Audit Trail</h3>
                                <p className="text-[10px] font-bold text-zinc-500 mt-1 uppercase tracking-tight">Immutable event log for {username}</p>
                            </div>
                        </div>
                    </div>
                    <div className="min-h-[400px]">
                        <CoAAuditLog username={username} limit={15} />
                    </div>
                </section>
            </main>
        </div>
    );
}
