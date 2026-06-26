"use client";

// [2026-05-18] engineer@sistem.id
// CHANGE  : Replaced the redundant Quota limits configuration form with an elegant real-time Quota Usage Monitoring telemetry panel
// REASON  : User instruction: Quota Limits are already administrated in User Create/Edit actions. Detail page must focus strictly on real-time quota & bandwidth consumption monitoring.
// IMPACT  : RADIUS User Detailed forensic management card layout, local states, and live query binding
// REF     : RADIUS-QUOTA-MONITORING-DASHBOARD

import React from "react";
import { useParams, useRouter } from "@/lib/next-compat";
import { 
    IconShieldCheck as ShieldCheck, 
    IconClock as Clock, 
    IconArrowLeft as ArrowLeft, 
    IconBan as Ban,
    IconGlobe as Globe,
    IconRadar as Radar,
    IconNetwork as Network,
    IconGauge as Gauge,
    IconDatabase as Database,
    IconChartLine as ChartLine,
    IconClipboardList as ClipboardList,
    IconSortAscending as SortAscending,
    IconSortDescending as SortDescending,
    IconWifi as Wifi,
    IconCpu as Cpu,
    IconDeviceMobile as DeviceMobile,
    IconDeviceTablet as DeviceTablet,
    IconDeviceLaptop as DeviceLaptop,
    IconDeviceDesktop as DeviceDesktop,
    IconPrinter as Printer,
    IconCameraFilled as Camera,
    IconHelpCircle as HelpCircle,
    IconBrandApple as Apple,
    IconBrandAndroid as Android,
    IconBrandWindows as Windows,
    IconChevronRight as ChevronRight
} from "@tabler/icons-react";
import { Button } from "@/components/ui/Button";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { useRadiusUser, useActiveSessions, useUserUsage, useUserDevices, useUserDomains, useUserQuotaUsage } from "@/hooks/useRadiusData";
import { format } from "date-fns";
import { CoAAuditLog } from "@/components/features/radius/CoAAuditLog";
import { cn } from "@/lib/utils";
import { disconnectSession, disconnectUserSessions, type UserDevice } from "@/services/radius-api";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

// [2026-05-12] Antigravity
// CHANGE  : Removed local UserDevice duplicate; imported from radiusApi for SSoT
// REASON  : Eliminated 'null vs undefined' type conflict—radiusApi is the canonical source
// IMPACT  : User forensic telemetry identity radar widget
// REF     : NOC-DEVICE-INTELLIGENCE-V2

const DEVICE_ICON_MAP: Record<string, React.FC<{ size?: number; className?: string }>> = {
    access_point: Wifi,
    iot: Cpu,
    phone: DeviceMobile,
    tablet: DeviceTablet,
    laptop: DeviceLaptop,
    pc: DeviceDesktop,
    printer: Printer,
    camera: Camera,
    unknown: HelpCircle,
};

const OS_ICON_MAP: Record<string, React.FC<{ size?: number; className?: string }>> = {
    'iOS': Apple,
    'macOS': Apple,
    'Android': Android,
    'Windows': Windows,
};

interface UserDomain {
    domain: string;
    hits: number;
}

export default function UserForensicPage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;

    const { data: user, isLoading: userLoading } = useRadiusUser(username);
    const { data: sessions, isLoading: sessionsLoading } = useActiveSessions({ username });
    const { data: usage, isLoading: usageLoading } = useUserUsage(username);
    const { data: devices, isLoading: devicesLoading } = useUserDevices(username);
    
    const [domainGranularity, setDomainGranularity] = React.useState<'1h' | '1d' | '1w' | '1m' | '1y'>('1d');
    const { data: domains, isLoading: domainsLoading } = useUserDomains(username, domainGranularity);

        const [domainSort, setDomainSort] = React.useState<'asc' | 'desc'>('desc');
    const [sessionsSort, setSessionsSort] = React.useState<'asc' | 'desc'>('desc');
    const [actionLoading, setActionLoading] = React.useState<string | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

        const { data: quotaUsage, isLoading: quotaUsageLoading } = useUserQuotaUsage(username);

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
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col">
            {/* Strict NOC-Grade Header & Breadcrumbs */}
            <header className="flex-none bg-[#0c0c0e] border-b border-zinc-800 px-6 py-4 flex flex-col justify-between items-start gap-4 sticky top-0 z-10">
                <div className="flex items-center gap-3 text-[11px] font-mono tracking-tight w-full justify-between">
                    <div className="flex items-center gap-3">
                        <Button 
                            variant="ghost" 
                            className="bg-transparent hover:bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-100 h-6 px-2 rounded-none font-bold tracking-tight transition-all"
                            onClick={() => router.back()}
                        >
                            <ArrowLeft className="w-3 h-3 mr-1.5" />
                            Return
                        </Button>
                        <div className="h-3 w-px bg-zinc-800" />
                        <div className="flex items-center gap-2 text-zinc-500">
                            <span className="hover:text-zinc-300 cursor-pointer">Radius</span>
                            <span>/</span>
                            <span className="hover:text-zinc-300 cursor-pointer">Identities</span>
                            <span>/</span>
                            <span className="text-zinc-100 font-bold px-1.5 py-0.5 bg-zinc-900 border border-zinc-800">{username}</span>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <Button 
                            variant="outline" 
                            disabled={actionLoading === 'revoke_all'}
                            className="border-rose-500/20 bg-[#0c0c0e] text-rose-500 hover:bg-rose-500 hover:text-white h-7 px-3 rounded-none font-bold text-[10px] transition-all"
                            onClick={handleRevokeAll}
                            title="Terminate all active user sessions globally"
                        >
                            <Ban className={cn("w-3 h-3 mr-1.5", actionLoading === 'revoke_all' && "animate-spin")} />
                            {actionLoading === 'revoke_all' ? "Signaling..." : "Force kill all sessions"}
                        </Button>
                    </div>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto custom-scrollbar p-6">
                <div className="flex flex-col gap-6 max-w-[1600px] mx-auto">
                    
                    {/* TOP METRICS STRIP: Dense, 4-col, separate rounded cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[#0c0c0e]">
                        <div className="bg-[#111113] border border-zinc-800/40 rounded p-4 flex items-center justify-between group hover:bg-[#151517] transition-all duration-300">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight uppercase tracking-widest">Active Sessions</span>
                                <span className="text-xl font-black text-blue-400 font-mono tracking-tight">{sessions?.length || 0}</span>
                            </div>
                            <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-500 group-hover:text-blue-400/80 transition-colors">
                                <Network size={16} strokeWidth={1.5} />
                            </div>
                        </div>
                        <div className="bg-[#111113] border border-zinc-800/40 rounded p-4 flex items-center justify-between group hover:bg-[#151517] transition-all duration-300">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight uppercase tracking-widest">Total Usage</span>
                                <span className="text-xl font-black text-emerald-400 font-mono tracking-tight">
                                    {(() => {
                                        const bytes = (usage?.total_bytes_in || 0) + (usage?.total_bytes_out || 0);
                                        if (bytes === 0) return "0.0 MB";
                                        const mb = bytes / (1024 * 1024);
                                        return mb > 1024 ? (mb / 1024).toFixed(2) + " GB" : mb.toFixed(1) + " MB";
                                    })()}
                                </span>
                            </div>
                            <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-500 group-hover:text-emerald-400/80 transition-colors">
                                <Gauge size={16} strokeWidth={1.5} />
                            </div>
                        </div>
                        <div className="bg-[#111113] border border-zinc-800/40 rounded p-4 flex items-center justify-between group hover:bg-[#151517] transition-all duration-300">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight uppercase tracking-widest">Identity Profile</span>
                                <span className="text-[13px] font-black text-zinc-200 mt-1 truncate max-w-[150px]">{user.groups?.[0] || 'Default'}</span>
                            </div>
                            <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-500 group-hover:text-zinc-300 transition-colors">
                                <ShieldCheck size={16} strokeWidth={1.5} />
                            </div>
                        </div>
                        <div className="bg-[#111113] border border-zinc-800/40 rounded p-4 flex items-center justify-between group hover:bg-[#151517] transition-all duration-300">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight uppercase tracking-widest">Last Seen</span>
                                <span className="text-[13px] font-black text-zinc-200 mt-1">
                                    {sessions?.[0]?.acct_start_time ? format(new Date(sessions?.[0]?.acct_start_time), "MMM dd, HH:mm") : "Offline"}
                                </span>
                            </div>
                            <div className="w-8 h-8 rounded bg-zinc-900 border border-zinc-800/80 flex items-center justify-center text-zinc-500 group-hover:text-zinc-300 transition-colors">
                                <Clock size={16} strokeWidth={1.5} />
                            </div>
                        </div>
                    </div>

                    {/* MAIN GRID: 12 Columns for precise control */}
                    <div className="grid grid-cols-12 gap-6">
                        
                        {/* LEFT COLUMN: Quota & Active Orbits (Span 4) */}
                        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
                                                        {/* Usage Metrics Panel */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col h-fit shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center gap-2">
                                    <Database size={14} className="text-zinc-400" />
                                    <h3 className="text-[11px] font-bold text-zinc-200 tracking-wide">Usage Metrics</h3>
                                </div>
                                <div className="p-4">
                                    {usageLoading ? (
                                        <div className="h-16 animate-pulse bg-zinc-900" />
                                    ) : usage ? (
                                        <div className="flex flex-col gap-3">
                                            <div className="flex justify-between items-center pb-2 border-b border-zinc-800/50">
                                                <span className="text-[10px] text-zinc-500">Upload (Ingress)</span>
                                                <span className="text-[11px] font-mono font-bold text-zinc-300">{(usage.total_bytes_in / (1024**2)).toFixed(2)} MB</span>
                                            </div>
                                            <div className="flex justify-between items-center pb-2 border-b border-zinc-800/50">
                                                <span className="text-[10px] text-zinc-500">Download (Egress)</span>
                                                <span className="text-[11px] font-mono font-bold text-emerald-400">{(usage.total_bytes_out / (1024**2)).toFixed(2)} MB</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="py-6 text-center text-zinc-600 text-[10px]">No consumption data available</div>
                                    )}
                                </div>
                            </div>                            {/* Active Quota Monitoring Panel */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col h-fit shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center gap-2">
                                    <Gauge size={14} className="text-zinc-400" />
                                    <h3 className="text-[11px] font-bold text-zinc-200 tracking-wide">Active Quota Monitoring</h3>
                                </div>
                                <div className="p-4 space-y-4">
                                    {quotaUsageLoading ? (
                                        <div className="space-y-3 py-2 animate-pulse">
                                            <div className="h-3 bg-zinc-900 rounded w-1/3" />
                                            <div className="h-2 bg-zinc-900 rounded" />
                                            <div className="h-3 bg-zinc-900 rounded w-1/4" />
                                            <div className="h-2 bg-zinc-900 rounded" />
                                        </div>
                                    ) : (
                                        (() => {
                                            // Handle both hyphenated response and snake_case backup.
                                            const usageObj = (quotaUsage ?? {}) as unknown as Record<string, unknown>;
                                            const readUsageNumber = (...keys: string[]) => {
                                                for (const key of keys) {
                                                    const value = usageObj[key];
                                                    if (typeof value === 'number') return value;
                                                    if (typeof value === 'string') {
                                                        const parsed = Number(value);
                                                        if (Number.isFinite(parsed)) return parsed;
                                                    }
                                                }
                                                return 0;
                                            };
                                            const dailyTime = readUsageNumber("Usage-Time-Daily", "daily_time_seconds");
                                            const dailyData = readUsageNumber("Usage-Data-Daily-Total", "daily_data_bytes");
                                            const monthlyTime = readUsageNumber("Usage-Time-Monthly", "monthly_time_seconds");
                                            const monthlyData = readUsageNumber("Usage-Data-Monthly-Total", "monthly_data_bytes");

                                            const limitDataMb = user?.data_quota_mb || 0;
                                            const limitTimeHours = user?.time_quota_hours || 0;

                                            const consumedDataMb = monthlyData / (1024 * 1024);
                                            const consumedTimeHours = monthlyTime / 3600;

                                            const dataPercent = limitDataMb > 0 ? Math.min((consumedDataMb / limitDataMb) * 100, 100) : 0;
                                            const timePercent = limitTimeHours > 0 ? Math.min((consumedTimeHours / limitTimeHours) * 100, 100) : 0;

                                            return (
                                                <div className="space-y-4">
                                                    {/* Data Quota */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between items-end">
                                                            <span className="text-[9px] font-black uppercase tracking-wider text-zinc-500">Data Quota Limit</span>
                                                            <span className="text-[11px] font-mono font-bold text-zinc-300">
                                                                {limitDataMb > 0 ? (
                                                                    <>
                                                                        <span className="text-zinc-200">{consumedDataMb.toFixed(1)}</span>
                                                                        <span className="text-zinc-500 text-[10px]"> / {limitDataMb} MB</span>
                                                                    </>
                                                                ) : (
                                                                    <span className="text-emerald-400 font-bold uppercase text-[9px] tracking-wider">Unlimited</span>
                                                                )}
                                                            </span>
                                                        </div>
                                                        {limitDataMb > 0 ? (
                                                            <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900">
                                                                <div 
                                                                    className={cn(
                                                                        "h-full rounded-full transition-all duration-500",
                                                                        dataPercent > 90 ? "bg-red-500" : dataPercent > 75 ? "bg-amber-500" : "bg-emerald-400"
                                                                    )} 
                                                                    style={{ width: `${dataPercent}%` }}
                                                                />
                                                            </div>
                                                        ) : null}
                                                    </div>

                                                    {/* Time Quota */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex justify-between items-end">
                                                            <span className="text-[9px] font-black uppercase tracking-wider text-zinc-500">Time Quota Limit</span>
                                                            <span className="text-[11px] font-mono font-bold text-zinc-300">
                                                                {limitTimeHours > 0 ? (
                                                                    <>
                                                                        <span className="text-zinc-200">{consumedTimeHours.toFixed(1)}</span>
                                                                        <span className="text-zinc-500 text-[10px]"> / {limitTimeHours} hrs</span>
                                                                    </>
                                                                ) : (
                                                                    <span className="text-blue-400 font-bold uppercase text-[9px] tracking-wider">Unlimited</span>
                                                                )}
                                                            </span>
                                                        </div>
                                                        {limitTimeHours > 0 ? (
                                                            <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-900">
                                                                <div 
                                                                    className={cn(
                                                                        "h-full rounded-full transition-all duration-500",
                                                                        timePercent > 90 ? "bg-red-500" : timePercent > 75 ? "bg-amber-500" : "bg-blue-400"
                                                                    )} 
                                                                    style={{ width: `${timePercent}%` }}
                                                                />
                                                            </div>
                                                        ) : null}
                                                    </div>

                                                    {/* Detailed Telemetry Grid */}
                                                    <div className="pt-2 border-t border-zinc-800/40 grid grid-cols-2 gap-3 text-[10px]">
                                                        <div className="bg-zinc-950 p-2 rounded border border-zinc-900/60">
                                                            <div className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">Daily Data Used</div>
                                                            <div className="font-mono font-bold text-zinc-300 mt-0.5">{(dailyData / (1024**2)).toFixed(2)} MB</div>
                                                        </div>
                                                        <div className="bg-zinc-950 p-2 rounded border border-zinc-900/60">
                                                            <div className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">Daily Time Used</div>
                                                            <div className="font-mono font-bold text-zinc-300 mt-0.5">{(dailyTime / 60).toFixed(0)} min</div>
                                                        </div>
                                                    </div>

                                                    {/* Speed Limit Passive Info */}
                                                    <div className="grid grid-cols-2 gap-3 text-[10px]">
                                                        <div className="bg-zinc-950 p-2 rounded border border-zinc-900/60">
                                                            <div className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">Download Limit</div>
                                                            <div className="font-mono font-bold text-zinc-300 mt-0.5">
                                                                {user?.bandwidth_limit_kbps ? `${(user.bandwidth_limit_kbps / 1024).toFixed(1)} Mbps` : "No Limit"}
                                                            </div>
                                                        </div>
                                                        <div className="bg-zinc-950 p-2 rounded border border-zinc-900/60">
                                                            <div className="text-zinc-500 uppercase tracking-widest text-[8px] font-black">Upload Limit</div>
                                                            <div className="font-mono font-bold text-zinc-300 mt-0.5">
                                                                {user?.upload_limit_kbps ? `${(user.upload_limit_kbps / 1024).toFixed(1)} Mbps` : "No Limit"}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })()
                                    )}
                                </div>
                            </div>

                            {/* Active Orbits Panel */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col flex-1 min-h-[300px] shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Network size={14} className="text-blue-400" />
                                        <h3 className="text-[11px] font-bold text-blue-400/90 tracking-wide">Active Sessions</h3>
                                    </div>
                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="h-6 w-6 p-0 hover:bg-zinc-800/60 text-zinc-500"
                                        onClick={() => setSessionsSort(sessionsSort === 'asc' ? 'desc' : 'asc')}
                                    >
                                        {sessionsSort === 'desc' ? <SortDescending size={12} /> : <SortAscending size={12} />}
                                    </Button>
                                </div>
                                <ScrollArea className="flex-1 p-3">
                                    {sessionsLoading ? (
                                        <div className="space-y-2">
                                            {[1, 2].map(i => <div key={i} className="h-20 bg-zinc-900/50 border border-zinc-800 animate-pulse" />)}
                                        </div>
                                    ) : sessions && sessions.length > 0 ? (
                                        <div className="space-y-3">
                                            {[...sessions].sort((a, b) => {
                                                const timeA = a.acct_start_time ? new Date(a.acct_start_time).getTime() : 0;
                                                const timeB = b.acct_start_time ? new Date(b.acct_start_time).getTime() : 0;
                                                return sessionsSort === 'desc' ? timeB - timeA : timeA - timeB;
                                            }).map((session, idx) => (
                                                <div key={idx} className="bg-zinc-950/40 border border-zinc-800/40 p-3 flex flex-col gap-3 group rounded-[3px] hover:border-zinc-750 transition-colors">
                                                    <div className="flex items-center justify-between border-b border-zinc-800/30 pb-2">
                                                        <span className="text-[11px] font-mono font-bold text-emerald-400">{session.framed_ip_address}</span>
                                                        <span className="text-[9px] font-mono text-zinc-500 bg-zinc-900 px-1 border border-zinc-800">{session.nas_ip_address}</span>
                                                    </div>
                                                    <div className="flex flex-col gap-0.5 mt-1">
                                                        <div className="flex items-center gap-1.5 overflow-hidden">
                                                            <span className="text-[10px] font-bold text-zinc-200 truncate">{session.hostname || session.vendor || 'Unknown Device'}</span>
                                                            {session.os && (
                                                                <span className="text-[8px] font-bold text-zinc-500 bg-zinc-900 border border-zinc-800 px-1 uppercase tracking-tighter shrink-0">{session.os}</span>
                                                            )}
                                                        </div>
                                                        <span className="text-[10px] font-mono text-zinc-500">{session.mac_address || 'No MAC'}</span>
                                                    </div>
                                                    <div className="flex items-center justify-between mt-auto pt-2 border-t border-zinc-800/30">
                                                        <span className="text-[9px] font-mono text-zinc-600">ID: {session.acct_session_id?.substring(0, 8)}</span>
                                                        <Button 
                                                            size="sm" 
                                                            disabled={actionLoading === session.acct_session_id || !session.nas_ip_address || !session.acct_session_id}
                                                            className="h-6 px-3 bg-zinc-900 hover:bg-rose-500 hover:text-white border border-zinc-800 transition-all text-[9px] font-bold rounded"
                                                            onClick={() => {
                                                                if (session.nas_ip_address && session.acct_session_id) {
                                                                    handleForceDisconnect(session.nas_ip_address, session.acct_session_id);
                                                                }
                                                            }}
                                                        >
                                                            {actionLoading === session.acct_session_id ? "..." : "Terminate"}
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-16 opacity-30">
                                            <Network size={32} className="text-zinc-600 mb-2" />
                                            <p className="text-[10px] font-bold text-zinc-500">No active sessions detected</p>
                                        </div>
                                    )}
                                </ScrollArea>
                            </div>
                        </div>

                        {/* MIDDLE COLUMN: Radar & Domains (Span 4) */}
                        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
                                                        {/* Device Radar */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col h-[300px] shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center gap-2">
                                    <Radar size={14} className="text-emerald-400" />
                                    <h3 className="text-[11px] font-bold text-emerald-400/90 tracking-wide">Identity Radar</h3>
                                </div>
                                <ScrollArea className="flex-1 p-3">
                                    {devicesLoading ? (
                                        <div className="space-y-2">
                                            {[1, 2, 3].map(i => <div key={i} className="h-10 bg-zinc-900/50 border border-zinc-800 animate-pulse" />)}
                                        </div>
                                    ) : devices && devices.length > 0 ? (
                                        <div className="flex flex-col gap-1">
                                            {devices.map((dev: UserDevice, i: number) => {
                                                const DevIcon = DEVICE_ICON_MAP[dev.device_type ?? 'unknown'] ?? HelpCircle;
                                                const OsIcon = dev.os?.family ? OS_ICON_MAP[dev.os.family] : null;
                                                
                                                return (
                                                    <div key={i} className="flex items-center gap-3 p-2 border-b border-zinc-800/40 last:border-0 hover:bg-zinc-900/40 group">
                                                        <div className="w-8 h-8 flex items-center justify-center bg-zinc-900 border border-zinc-800 shrink-0 relative rounded-[3px]">
                                                            <DevIcon size={14} className="text-emerald-400/80" />
                                                            {OsIcon && (
                                                                <div className="absolute -bottom-1 -right-1 bg-zinc-950 p-[1px] border border-zinc-800 rounded-full">
                                                                    <OsIcon size={8} className="text-zinc-500" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-col gap-0 flex-1 min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[10px] font-bold text-zinc-100 truncate">
                                                                    {dev.hostname || dev.vendor}
                                                                </span>
                                                                {dev.is_randomized && (
                                                                    <span className="text-[8px] font-bold text-amber-400/70 bg-amber-400/10 border border-amber-400/20 px-1 rounded shrink-0">Randomized</span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 overflow-hidden">
                                                                <span className="text-[9px] font-mono text-zinc-600 shrink-0">{dev.mac}</span>
                                                                {dev.hostname && (
                                                                    <>
                                                                        <ChevronRight size={8} className="text-zinc-800 shrink-0" />
                                                                        <span className="text-[9px] font-bold text-zinc-700 truncate">{dev.vendor}</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                                            <span className="text-[10px] font-mono font-bold text-zinc-500">{dev.session_count} <span className="opacity-50 font-sans">Sessions</span></span>
                                                            {dev.os?.family && (
                                                                <span className="text-[8px] font-bold text-zinc-600 bg-zinc-900 border border-zinc-800 px-1 uppercase tracking-tighter rounded-[2px]">{dev.os.family}</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="py-12 text-center text-zinc-600 text-[10px]">No historic devices identified</div>
                                    )}
                                </ScrollArea>
                            </div>

                            {/* L7 Domain Horizon */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col flex-1 min-h-[300px] shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Globe size={14} className="text-indigo-400" />
                                        <h3 className="text-[11px] font-bold text-indigo-400/90 tracking-wide">L7 Forensics Layer</h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="h-6 w-6 p-0 hover:bg-zinc-800 text-zinc-500"
                                            onClick={() => setDomainSort(domainSort === 'asc' ? 'desc' : 'asc')}
                                        >
                                            {domainSort === 'desc' ? <SortDescending size={12} /> : <SortAscending size={12} />}
                                        </Button>
                                        <select
                                            value={domainGranularity}
                                            onChange={(e) => setDomainGranularity(e.target.value as '1h' | '1d' | '1w' | '1m' | '1y')}
                                            className="bg-[#0c0c0e] border border-zinc-850 text-zinc-400 hover:text-zinc-200 text-[9px] font-bold px-2 py-0.5 rounded outline-none focus:border-indigo-500/50 cursor-pointer h-6"
                                        >
                                            <option value="1h">Last Hour</option>
                                            <option value="1d">Last 24 Hours</option>
                                            <option value="1w">Last 7 Days</option>
                                            <option value="1m">Last 30 Days</option>
                                        </select>
                                    </div>
                                </div>
                                <ScrollArea className="flex-1 p-3">
                                    {domainsLoading ? (
                                        <div className="space-y-2">
                                            {[1, 2, 3, 4, 5].map(i => <div key={i} className="h-8 bg-zinc-900/50 border border-zinc-800 flex-1 animate-pulse" />)}
                                        </div>
                                    ) : domains && domains.length > 0 ? (
                                        <div className="flex flex-col">
                                            {[...domains].sort((a, b) => domainSort === 'desc' ? b.hits - a.hits : a.hits - b.hits).map((dom: UserDomain, i: number) => (
                                                <div key={i} className="flex items-center justify-between p-2 border-b border-zinc-800/30 hover:bg-zinc-900/30 transition-colors">
                                                    <span className="text-[10px] font-mono text-zinc-400 truncate max-w-[200px]">{dom.domain}</span>
                                                    <span className="text-[10px] font-mono font-bold text-indigo-400/80">{dom.hits} <span className="opacity-50 font-sans">Hits</span></span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="py-12 text-center text-zinc-600 text-[10px]">No activity patterns correlated</div>
                                    )}
                                </ScrollArea>
                            </div>

                        </div>

                        {/* RIGHT COLUMN: Trend Chart & Audit Log (Span 4) */}
                        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
                                                        {/* Trend Chart Panel */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col h-[300px] overflow-hidden shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <ChartLine size={14} className="text-zinc-500" />
                                        <h3 className="text-[11px] font-bold text-zinc-300 tracking-wide">Historical Throughput Trend</h3>
                                    </div>
                                </div>
                                <div className="p-4 flex-1 w-full relative">
                                    <TrafficTrendChart 
                                        title=""
                                        username={username}
                                        height={220}
                                        compact={true}
                                        showControls={false}
                                    />
                                </div>
                            </div>
                            
                            {/* Audit Log Panel */}
                            <div className="bg-[#111113] border border-zinc-800/40 rounded flex flex-col flex-1 min-h-[300px] shadow-md hover:border-zinc-700/50 transition-colors duration-300">
                                <div className="border-b border-zinc-800/40 p-3 bg-zinc-900/10 rounded-t flex items-center gap-2">
                                    <ClipboardList size={14} className="text-zinc-500" />
                                    <h3 className="text-[11px] font-bold text-zinc-300 tracking-wide">System Audit Trail</h3>
                                </div>
                                <div className="p-3 flex-1 overflow-hidden">
                                    <CoAAuditLog username={username} limit={10} />
                                </div>
                            </div>

                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
