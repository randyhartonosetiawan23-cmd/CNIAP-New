"use client";

/**
 * CNIAP - RADIUS User Detail Page
 * Enterprise user profile with activity overview
 */

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { HealthBadge, type SystemHealth } from "@/components/ui/SystemHealthIndicator";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/context/ToastContext";
import type { RadiusSession, RadiusUser } from "@/types";
import { apiFetch } from "@/lib/api-client";
import {
    AlertTriangle,
    ArrowLeft,
    Clock,
    Key,
    Laptop,
    Mail,
    MapPin,
    Power,
    RefreshCw,
    Shield,
    User,
    Wifi,
    Zap,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

// Extended User type with detail fields
interface UserDetail {
    username: string;
    comment?: string | null;
    groups: string[];
    custom_attributes: Array<{ attribute: string; op: string; value: string }>;
    is_active?: boolean;
    created_at?: string | null;
    last_seen?: string | null;
    total_sessions?: number;
    total_bytes_in?: number;
    total_bytes_out?: number;
    devices?: Array<{ mac: string; vendor: string; last_seen: string }>;
}

// Format bytes helper
function formatBytes(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function UserDetailPage() {
    const params = useParams();
    const router = useRouter();
    const username = params.username as string;
    const { showSuccess, showError } = useToast();

    const [user, setUser] = useState<UserDetail | null>(null);
    const [sessions, setSessions] = useState<RadiusSession[]>([]);
    const [loading, setLoading] = useState(true);

    // Action modals
    const [showDisconnectModal, setShowDisconnectModal] = useState(false);
    const [showDisableModal, setShowDisableModal] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // Fetch user detail
            const userData = await apiFetch<RadiusUser>(`/radius/users/${username}`);
            setUser(userData as UserDetail);

            // Fetch user sessions
            const sessData = await apiFetch<RadiusSession[]>(`/radius/sessions/active?username=${username}`);
            setSessions(sessData || []);
        } catch (err) {
            console.error("Failed to fetch user detail:", err);
            showError("Load Failed", "Could not load user details");
        } finally {
            setLoading(false);
        }
    }, [username, showError]);

    useEffect(() => {
        if (!username) return;
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [username, fetchData]);

    // Action handlers
    const handleDisconnect = async () => {
        setActionLoading(true);
        try {
            await apiFetch(`/radius/sessions/disconnect-user/${username}`, { method: "POST" });
            showSuccess("Disconnected", `All sessions for ${username} terminated`);
            setShowDisconnectModal(false);
            fetchData();
        } catch {
            showError("Failed", "Could not disconnect user sessions");
        } finally {
            setActionLoading(false);
        }
    };

    const handleDisableUser = async () => {
        setActionLoading(true);
        try {
            await apiFetch(`/radius/users/${username}`, {
                method: "PATCH",
                body: JSON.stringify({ is_active: false }),
            });
            showSuccess("User Disabled", `${username} has been disabled`);
            setShowDisableModal(false);
            fetchData();
        } catch {
            showError("Failed", "Could not disable user");
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return (
            <PageContainer>
                <div className="flex items-center justify-center h-64">
                    <RefreshCw className="w-8 h-8 animate-spin text-muted-foreground" />
                </div>
            </PageContainer>
        );
    }

    if (!user) {
        return (
            <PageContainer>
                <div className="text-center py-12">
                    <User className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                    <h2 className="text-xl font-bold text-foreground">User Not Found</h2>
                    <p className="text-muted-foreground mt-2">The user &quot;{username}&quot; does not exist.</p>
                    <Button variant="outline" className="mt-4" onClick={() => router.push("/radius-users")}>
                        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Users
                    </Button>
                </div>
            </PageContainer>
        );
    }

    const activeSessions = sessions.length;
    const userHealth: SystemHealth = activeSessions > 0 ? "operational" : "degraded";

    return (
        <PageContainer>
            {/* Header */}
            <PageHeader
                title="User Profile"
                subtitle={`${username} • ${activeSessions} active session${activeSessions !== 1 ? "s" : ""}`}
                actions={
                    <div className="flex gap-2">
                        <Button variant="ghost" size="sm" onClick={() => router.push("/radius-users")}>
                            <ArrowLeft className="w-4 h-4 mr-2" /> Back
                        </Button>
                        <Button variant="ghost" size="sm" onClick={fetchData}>
                            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setShowDisconnectModal(true)}>
                            <Power className="w-4 h-4 mr-2" /> Disconnect All
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="text-danger border-danger/30 hover:bg-danger/10"
                            onClick={() => setShowDisableModal(true)}
                        >
                            <Shield className="w-4 h-4 mr-2" /> Disable
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column - User Profile */}
                <div className="space-y-6">
                    {/* Profile Card */}
                    <Card className="p-6">
                        <div className="flex items-center gap-4 mb-6">
                            <div className="w-16 h-16 rounded-full bg-[rgba(6,182,212,0.1)] flex items-center justify-center">
                                <User className="w-8 h-8 text-primary" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-xl font-bold text-foreground font-mono">{username}</h2>
                                    <HealthBadge status={userHealth} size="sm" />
                                </div>
                                <p className="text-sm text-muted-foreground">{user.comment || "RADIUS User"}</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center gap-3 text-sm">
                                <Key className="w-4 h-4 text-muted-foreground" />
                                <span className="text-muted-foreground">Authentication:</span>
                                <Badge variant={user.is_active !== false ? "success" : "destructive"}>
                                    {user.is_active !== false ? "Active" : "Disabled"}
                                </Badge>
                            </div>

                            <div className="flex items-center gap-3 text-sm">
                                <Clock className="w-4 h-4 text-muted-foreground" />
                                <span className="text-muted-foreground">Last Seen:</span>
                                <span className="text-foreground">
                                    {user.last_seen ? new Date(user.last_seen).toLocaleString() : "Never"}
                                </span>
                            </div>

                            <div className="flex items-center gap-3 text-sm">
                                <Mail className="w-4 h-4 text-muted-foreground" />
                                <span className="text-muted-foreground">Groups:</span>
                                <div className="flex gap-1 flex-wrap">
                                    {user.groups?.length ? (
                                        user.groups.map((g) => (
                                            <Badge key={g} variant="muted">
                                                {g}
                                            </Badge>
                                        ))
                                    ) : (
                                        <span className="text-muted-foreground">None</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* Stats Card */}
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
                            Usage Statistics
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="text-center p-3 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                                <Wifi className="w-5 h-5 mx-auto mb-2 text-emerald-400" />
                                <p className="text-2xl font-bold text-foreground">{user.total_sessions || sessions.length}</p>
                                <p className="text-[10px] text-muted-foreground uppercase">Total Sessions</p>
                            </div>
                            <div className="text-center p-3 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                                <Laptop className="w-5 h-5 mx-auto mb-2 text-blue-400" />
                                <p className="text-2xl font-bold text-foreground">{user.devices?.length || 1}</p>
                                <p className="text-[10px] text-muted-foreground uppercase">Devices</p>
                            </div>
                            <div className="text-center p-3 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                                <Zap className="w-5 h-5 mx-auto mb-2 text-cyan-400" />
                                <p className="text-lg font-bold text-foreground font-mono">
                                    {formatBytes(user.total_bytes_in || 0)}
                                </p>
                                <p className="text-[10px] text-muted-foreground uppercase">Downloaded</p>
                            </div>
                            <div className="text-center p-3 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]">
                                <MapPin className="w-5 h-5 mx-auto mb-2 text-violet-400" />
                                <p className="text-lg font-bold text-foreground font-mono">
                                    {formatBytes(user.total_bytes_out || 0)}
                                </p>
                                <p className="text-[10px] text-muted-foreground uppercase">Uploaded</p>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Right Column - Sessions */}
                <div className="lg:col-span-2">
                    <Card className="p-6">
                        <h3 className="text-lg font-semibold text-foreground mb-4">Active Sessions</h3>
                        {sessions.length > 0 ? (
                            <div className="space-y-3">
                                {sessions.map((session, idx) => (
                                    <div
                                        key={session.acct_session_id || idx}
                                        className="flex items-center justify-between p-4 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)]"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-[rgba(16,185,129,0.1)] flex items-center justify-center">
                                                <Wifi className="w-5 h-5 text-emerald-400" />
                                            </div>
                                            <div>
                                                <p className="font-mono text-sm text-foreground">{session.nas_ip_address}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    Session: {session.acct_session_id?.substring(0, 12)}...
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm text-foreground">
                                                {session.duration_seconds
                                                    ? `${Math.floor(session.duration_seconds / 60)}m`
                                                    : "Active"}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                ↓{formatBytes(session.acct_input_octets || 0)} ↑{formatBytes(session.acct_output_octets || 0)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-12 text-muted-foreground">
                                <Clock className="w-8 h-8 mx-auto mb-3 opacity-[0.5]" />
                                <p>No active sessions for this user</p>
                            </div>
                        )}
                    </Card>
                </div>
            </div>

            {/* Disconnect Modal */}
            <Modal
                open={showDisconnectModal}
                onOpenChange={setShowDisconnectModal}
                title="Disconnect All Sessions"
                size="sm"
            >
                <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-warning/10 border border-warning/20 flex items-start gap-4">
                        <AlertTriangle className="w-6 h-6 text-warning shrink-0" />
                        <div className="space-y-1">
                            <h4 className="font-semibold text-warning text-sm">Confirm Disconnect</h4>
                            <p className="text-xs text-foreground-muted">
                                You are about to disconnect all active sessions for <strong>{username}</strong>.
                                This will immediately terminate their network access.
                            </p>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <Button variant="ghost" onClick={() => setShowDisconnectModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="default"
                            className="bg-warning hover:bg-warning/80 text-black"
                            onClick={handleDisconnect}
                            isLoading={actionLoading}
                        >
                            Disconnect All
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Disable User Modal */}
            <Modal
                open={showDisableModal}
                onOpenChange={setShowDisableModal}
                title="Disable User Account"
                size="sm"
            >
                <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 flex items-start gap-4">
                        <Shield className="w-6 h-6 text-danger shrink-0" />
                        <div className="space-y-1">
                            <h4 className="font-semibold text-danger text-sm">Critical Action</h4>
                            <p className="text-xs text-foreground-muted">
                                You are about to disable the account for <strong>{username}</strong>.
                                They will not be able to authenticate until re-enabled.
                            </p>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <Button variant="ghost" onClick={() => setShowDisableModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="default"
                            className="bg-danger hover:bg-danger/80 text-white border-danger/50"
                            onClick={handleDisableUser}
                            isLoading={actionLoading}
                        >
                            Disable Account
                        </Button>
                    </div>
                </div>
            </Modal>
        </PageContainer>
    );
}
