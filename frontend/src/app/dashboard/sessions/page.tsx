"use client";

import { apiFetch } from "@/lib/api-client";
import { Activity, Clock, Globe, Loader2, Monitor, RefreshCw, Search, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

interface ActiveSession {
    username: string;
    nas_ip_address: string;
    framed_ip_address: string;
    acct_session_id: string;
    acct_start_time: string;
    acct_input_octets: number;
    acct_output_octets: number;
    duration_seconds: number;
}

export default function SessionsPage() {
    const [sessions, setSessions] = useState<ActiveSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState("");
    const [disconnecting, setDisconnecting] = useState<string | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    const fetchSessions = async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        try {
            const data = await apiFetch<ActiveSession[]>('/radius/sessions/active?limit=100');
            setSessions(data);
        } catch (error) {
            console.error("Failed to fetch sessions", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchSessions();
        }, 0);
        const interval = setInterval(() => {
            void fetchSessions(true);
        }, 30000); // Auto refresh 30s
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, []);

    const handleDisconnect = (session: ActiveSession) => {
        confirmAction({
            title: "Disconnect User?",
            message: `Are you sure you want to disconnect ${session.username}? This will immediately terminate their active session.`,
            type: 'danger',
            confirmLabel: 'Disconnect',
            onConfirm: async () => {
                setDisconnecting(session.acct_session_id);
                try {
                    await apiFetch('/radius/sessions/disconnect', {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            nas_ip: session.nas_ip_address,
                            username: session.username,
                            session_id: session.acct_session_id,
                        }),
                    });
                    setSessions(prev => prev.filter(s => s.acct_session_id !== session.acct_session_id));
                    showSuccess("Session Terminated", `User ${session.username} has been disconnected.`);
                } catch (error: unknown) {
                    showError("Disconnect Failed", error instanceof Error ? error.message : "Error disconnecting session");
                } finally {
                    setDisconnecting(null);
                }
            }
        });
    };

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return "0 B";
        const k = 1024;
        const sizes = ["B", "KB", "MB", "GB", "TB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
    };

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h}h ${m}m ${s}s`;
    };

    const filtered = sessions.filter(s =>
        s.username.toLowerCase().includes(search.toLowerCase()) ||
        s.framed_ip_address?.includes(search) ||
        s.nas_ip_address?.includes(search)
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--color-foreground)" }}>
                        Active Sessions
                    </h1>
                    <p className="text-sm mt-1" style={{ color: "var(--color-foreground-muted)" }}>
                        Real-time monitoring of connected users
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => fetchSessions(true)}
                        disabled={refreshing}
                        className="p-2 rounded-xl hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                        style={{ color: "var(--color-foreground-muted)" }}
                        title="Refresh"
                    >
                        <RefreshCw className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`} />
                    </button>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--color-foreground-muted)" }} />
                        <input
                            type="text"
                            placeholder="Search sessions..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="pl-9 pr-4 py-2 rounded-xl glass-input text-sm w-full md:w-64"
                            style={{ color: "var(--color-foreground)" }}
                        />
                    </div>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl glass-card border border-[rgba(255,255,255,0.05)]">
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400">
                            <Activity className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium opacity-[0.7]">Total Active</p>
                            <h3 className="text-2xl font-bold">{sessions.length}</h3>
                        </div>
                    </div>
                </div>
                <div className="p-6 rounded-2xl glass-card border border-[rgba(255,255,255,0.05)]">
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400">
                            <Globe className="w-6 h-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium opacity-[0.7]">Bandwidth (Now)</p>
                            <h3 className="text-2xl font-bold">
                                {formatBytes(sessions.reduce((acc, s) => acc + s.acct_input_octets + s.acct_output_octets, 0))}
                            </h3>
                        </div>
                    </div>
                </div>
                <div className="p-6 rounded-2xl glass-card border border-[rgba(255,255,255,0.05)]">
                    <div className="p-3 rounded-xl bg-green-500/10 text-green-400 w-fit mb-2">
                        <Wifi className="w-6 h-6" />
                    </div>
                    <p className="text-xs opacity-[0.6]">System Status</p>
                    <p className="text-sm font-medium text-green-400">Healthy</p>
                </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl glass-card border border-[rgba(255,255,255,0.05)] overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.05)]">
                                <th className="px-6 py-4 font-medium opacity-[0.7]">User</th>
                                <th className="px-6 py-4 font-medium opacity-[0.7]">Network Asset (NAS)</th>
                                <th className="px-6 py-4 font-medium opacity-[0.7]">IP Address</th>
                                <th className="px-6 py-4 font-medium opacity-[0.7]">Usage</th>
                                <th className="px-6 py-4 font-medium opacity-[0.7]">Duration</th>
                                <th className="px-6 py-4 font-medium opacity-[0.7] text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[rgba(255,255,255,0.05)]">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center opacity-[0.5]">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                                        Loading sessions...
                                    </td>
                                </tr>
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center opacity-[0.5]">
                                        No active sessions found.
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((session) => (
                                    <tr key={session.acct_session_id} className="hover:bg-[rgba(255,255,255,0.05)] transition-colors">
                                        <td className="px-6 py-4 font-medium">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-[rgba(255,255,255,0.1)] flex items-center justify-center">
                                                    <Monitor className="w-4 h-4 opacity-[0.7]" />
                                                </div>
                                                {session.username}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 opacity-[0.8]">{session.nas_ip_address}</td>
                                        <td className="px-6 py-4 font-mono opacity-[0.8]">{session.framed_ip_address}</td>
                                        <td className="px-6 py-4 opacity-[0.8]">
                                            <div className="flex flex-col text-xs">
                                                <span>↓ {formatBytes(session.acct_input_octets)}</span>
                                                <span>↑ {formatBytes(session.acct_output_octets)}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 opacity-[0.8] font-mono">
                                            <div className="flex items-center gap-1.5 ">
                                                <Clock className="w-3 h-3 opacity-[0.5]" />
                                                {formatDuration(session.duration_seconds)}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                onClick={() => handleDisconnect(session)}
                                                disabled={disconnecting === session.acct_session_id}
                                                className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 transition-colors"
                                                title="Disconnect Session"
                                            >
                                                {disconnecting === session.acct_session_id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <WifiOff className="w-4 h-4" />
                                                )}
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
