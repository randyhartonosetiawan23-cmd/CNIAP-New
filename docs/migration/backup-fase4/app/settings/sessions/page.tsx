"use client";

import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { apiFetch } from "@/lib/api-client";
import { formatDistanceToNow } from "date-fns";
import {
    AlertTriangle,
    Laptop,
    Loader2,
    LogOut,
    RefreshCw,
    Shield,
    Smartphone
} from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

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
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [revokingId, setRevokingId] = useState<number | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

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
        const initialTimer = setTimeout(() => {
            void fetchSessions();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, []);

    const handleRevoke = (id: number) => {
        confirmAction({
            title: "Revoke Session?",
            message: "Are you sure you want to log out this session? This will immediately terminate access for this device.",
            type: 'danger',
            confirmLabel: 'Revoke',
            onConfirm: async () => {
                setRevokingId(id);
                try {
                    await apiFetch(`/auth/sessions/${id}`, { method: "DELETE" });
                    setSessions(prev => prev.filter(s => s.id !== id));
                    showSuccess("Session Revoked", "The device has been logged out.");
                } catch (err: unknown) {
                    showError("Revoke Failed", err instanceof Error ? err.message : "Failed to revoke session");
                } finally {
                    setRevokingId(null);
                }
            }
        });
    };

    const getDeviceIcon = (userAgent: string = "") => {
        const ua = userAgent.toLowerCase();
        if (ua.includes("mobile") || ua.includes("android") || ua.includes("iphone")) {
            return <Smartphone className="w-5 h-5" />;
        }
        return <Laptop className="w-5 h-5" />;
    };

    return (
        <PageContainer>
            <PageHeader
                title="Active Sessions"
                subtitle="Manage devices currently logged into your account"
                icon={Shield}
                breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Sessions' }]}
                actions={
                    <button
                        onClick={fetchSessions}
                        className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.05)] text-foreground-muted hover:text-foreground transition-colors"
                        title="Refresh list"
                    >
                        <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                }
            />

            <Card>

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
                                className="flex items-center justify-between p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-colors"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.05)] text-gray-400">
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

                <div className="mt-8 pt-6 border-t border-[rgba(255,255,255,0.05)] text-xs text-gray-500">
                    <p>
                        * Revoking a session will immediately log out that device.
                        If you suspect unauthorized access, please change your password immediately.
                    </p>
                </div>
            </Card>
        </PageContainer>
    );
}
