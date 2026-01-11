"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { apiFetch } from "@/utils/api";
import { formatDistanceToNow } from "date-fns";
import {
    AlertTriangle,
    ArrowLeft,
    Laptop,
    Loader2,
    LogOut,
    RefreshCw,
    Shield,
    Smartphone
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface Session {
    id: number;
    token_id: string;
    ip_address: string;
    device_name?: string;
    created_at: string;
    last_activity_at: string;
    is_active: boolean;
}

export default function SessionsSettingsPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [revokingId, setRevokingId] = useState<number | null>(null);

    const fetchSessions = async () => {
        try {
            setLoading(true);
            const res = await apiFetch<{ sessions: Session[] }>("/auth/sessions");
            setSessions(res.sessions || []);
            setError(null);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to load sessions");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSessions();
    }, []);

    const handleRevoke = async (id: number) => {
        if (!confirm("Are you sure you want to log out this session?")) return;

        setRevokingId(id);
        try {
            await apiFetch(`/auth/sessions/${id}`, { method: "DELETE" });
            // Remove from list immediately for better UX
            setSessions(prev => prev.filter(s => s.id !== id));
        } catch (err: unknown) {
            alert(err instanceof Error ? err.message : "Failed to revoke session");
        } finally {
            setRevokingId(null);
        }
    };

    const getDeviceIcon = (userAgent: string = "") => {
        const ua = userAgent.toLowerCase();
        if (ua.includes("mobile") || ua.includes("android") || ua.includes("iphone")) {
            return <Smartphone className="w-5 h-5" />;
        }
        return <Laptop className="w-5 h-5" />;
    };

    return (
        <div className="max-w-3xl mx-auto">
            <button
                onClick={() => router.back()}
                className="flex items-center gap-2 text-gray-400 hover:text-white mb-6 transition-colors"
            >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Settings</span>
            </button>

            <GlassCard>
                <div className="flex items-center justify-between mb-8 pb-6 border-b border-white/5">
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-xl bg-purple-500/20 text-purple-400">
                            <Shield className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-white">Active Sessions</h1>
                            <p className="text-sm text-gray-400">Manage devices logged into your account</p>
                        </div>
                    </div>
                    <button
                        onClick={fetchSessions}
                        className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
                        title="Refresh list"
                    >
                        <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                </div>

                {error && (
                    <div className="mb-6 p-4 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400">
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                        <p className="text-sm">{error}</p>
                    </div>
                )}

                <div className="space-y-4">
                    {sessions.length === 0 && !loading ? (
                        <div className="text-center py-12 text-gray-500">
                            No active sessions found (This is strange, you should be logged in!)
                        </div>
                    ) : (
                        sessions.map((session) => (
                            <div
                                key={session.id}
                                className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 transition-colors"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="p-3 rounded-lg bg-white/5 text-gray-400">
                                        {getDeviceIcon(session.device_name || "")}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <p className="font-medium text-white">
                                                {session.ip_address}
                                            </p>

                                        </div>
                                        <p className="text-sm text-gray-400 mt-0.5">
                                            Active {formatDistanceToNow(new Date(session.last_activity_at))} ago
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1 font-mono">
                                            Created: {new Date(session.created_at).toLocaleDateString()}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    onClick={() => handleRevoke(session.id)}
                                    disabled={revokingId === session.id}
                                    className="px-3 py-1.5 text-sm my-auto text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-2"
                                >
                                    {revokingId === session.id ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <LogOut className="w-4 h-4" />
                                    )}
                                    Revoke
                                </button>
                            </div>
                        ))
                    )}
                </div>

                <div className="mt-8 pt-6 border-t border-white/5 text-xs text-gray-500">
                    <p>
                        * Revoking a session will immediately log out that device.
                        If you suspect unauthorized access, please change your password immediately.
                    </p>
                </div>
            </GlassCard>
        </div>
    );
}
