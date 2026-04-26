"use client";

import { Card } from "@/components/ui/Card";
import { Tabs, TabPanel } from "@/components/ui/Tabs";
import { InfoTooltip } from "@/components/ui/Tooltip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { authApi } from "@/services/authApi";
import type { Session } from "@/services/authApi";
import { format } from "date-fns";
import { Globe, History, Key, Shield, Smartphone, Trash2, User } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

export default function ProfilePage() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("overview");
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    // Password Change State
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordError, setPasswordError] = useState("");
    const [passwordSuccess, setPasswordSuccess] = useState("");
    const [isChangingPassword, setIsChangingPassword] = useState(false);

    // Sessions State
    const [sessions, setSessions] = useState<Session[]>([]);
    const [loadingSessions, setLoadingSessions] = useState(false);

    const fetchSessions = async () => {
        try {
            setLoadingSessions(true);
            const data = await authApi.getSessions();
            setSessions(data.sessions);
        } catch {
            // Error handling handled by global interceptor usually, or add toast here
        } finally {
            setLoadingSessions(false);
        }
    };

    useEffect(() => {
        if (activeTab !== "sessions") return;
        const initialTimer = setTimeout(() => {
            void fetchSessions();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [activeTab]);

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordError("");
        setPasswordSuccess("");

        if (newPassword !== confirmPassword) {
            setPasswordError("New passwords do not match");
            return;
        }

        if (newPassword.length < 12) {
            setPasswordError("Password must be at least 12 characters");
            return;
        }

        try {
            setIsChangingPassword(true);
            await authApi.changePassword(currentPassword, newPassword);
            setPasswordSuccess("Password changed successfully");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err: unknown) {
            setPasswordError(err instanceof Error ? err.message : "Failed to change password");
        } finally {
            setIsChangingPassword(false);
        }
    };

    const handleRevokeSession = (sessionId: number) => {
        confirmAction({
            title: "Revoke Session?",
            message: "Are you sure you want to revoke this session? This will immediately log out the device.",
            type: 'danger',
            confirmLabel: 'Revoke',
            onConfirm: async () => {
                try {
                    await authApi.revokeSession(sessionId);
                    showSuccess("Session Revoked", "The device has been logged out.");
                    void fetchSessions();
                } catch (err) {
                    showError("Revoke Failed", (err as Error).message);
                }
            }
        });
    };

    // =========================================================================
    // MFA LOGIC
    // =========================================================================

    const { validateSession } = useAuth();
    const [isMfaSetupMode, setIsMfaSetupMode] = useState(false);
    const [mfaData, setMfaData] = useState<{ secret: string, provisioning_uri: string } | null>(null);
    const [mfaOtp, setMfaOtp] = useState("");
    const [mfaError, setMfaError] = useState("");
    const [isSubmittingMfa, setIsSubmittingMfa] = useState(false);

    const [isMfaDisableMode, setIsMfaDisableMode] = useState(false);
    const [disableMfaPassword, setDisableMfaPassword] = useState("");

    const handleStartMfaSetup = async () => {
        try {
            setIsSubmittingMfa(true);
            setMfaError("");
            const data = await authApi.setupMfa();
            setMfaData(data);
            setIsMfaSetupMode(true);
        } catch (err: unknown) {
            setMfaError(err instanceof Error ? err.message : "Failed to start MFA setup");
        } finally {
            setIsSubmittingMfa(false);
        }
    };

    const handleVerifyMfa = async () => {
        try {
            setIsSubmittingMfa(true);
            setMfaError("");
            await authApi.verifyMfa(mfaOtp);
            await validateSession(); // Refresh user state (mfa_enabled)
            setIsMfaSetupMode(false);
            setMfaData(null);
            setMfaOtp("");
            // Success feedback could be added here
        } catch (err: unknown) {
            setMfaError(err instanceof Error ? err.message : "Invalid verification code");
        } finally {
            setIsSubmittingMfa(false);
        }
    };

    const handleDisableMfa = async () => {
        try {
            setIsSubmittingMfa(true);
            await authApi.disableMfa(disableMfaPassword);
            await validateSession(); // Refresh user state
            setIsMfaDisableMode(false);
            setDisableMfaPassword("");
            showSuccess("MFA Disabled", "Two-factor authentication has been deactivated.");
        } catch (err: unknown) {
            showError("MFA Error", err instanceof Error ? err.message : "Failed to disable MFA");
        } finally {
            setIsSubmittingMfa(false);
        }
    };

    if (!user) return null;

    return (
        <PageContainer>
            <PageHeader
                title="My Profile"
                subtitle="Manage your account settings and security preferences"
                icon={User}
                breadcrumbs={[{ label: 'Profile' }]}
            />

            <Card className="p-6">
                <div className="flex flex-col md:flex-row gap-6 items-start">
                    <div className="w-24 h-24 rounded-full bg-primary-500/20 flex items-center justify-center text-primary-300 text-4xl font-bold border border-primary-500/30">
                        {user.username.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                        <h2 className="text-2xl font-bold text-slate-100">{user.full_name || user.username}</h2>
                        <p className="text-slate-400">{user.email}</p>
                        <div className="flex gap-2 mt-3">
                            <span className="px-3 py-1 rounded-full bg-blue-500/10 text-blue-400 text-xs border border-blue-500/20">
                                {user.role_name || "User"}
                            </span>
                            {user.department && (
                                <span className="px-3 py-1 rounded-full bg-purple-500/10 text-purple-400 text-xs border border-purple-500/20">
                                    {user.department}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </Card>

            {/* Define Tabs Config */}
            <Tabs
                tabs={[
                    { id: "overview", label: "Overview", icon: <User className="w-4 h-4" /> },
                    { id: "security", label: "Security", icon: <Shield className="w-4 h-4" /> },
                    { id: "sessions", label: "Active Sessions", icon: <History className="w-4 h-4" /> },
                ]}
                defaultTab="overview"
                onChange={setActiveTab}
            />

            <Card className="mt-6">
                <TabPanel value="overview" activeTab={activeTab}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
                        <Card className="p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 rounded-lg bg-[rgba(16,185,129,0.1)] text-emerald-400">
                                    <User size={20} />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-200">Account Details</h3>
                            </div>
                            <div className="space-y-4">
                                <div className="flex justify-between py-2 border-b border-[rgba(255,255,255,0.05)]">
                                    <span className="text-slate-400">Username</span>
                                    <span className="text-slate-200">{user.username}</span>
                                </div>
                                <div className="flex justify-between py-2 border-b border-[rgba(255,255,255,0.05)]">
                                    <span className="text-slate-400">Email</span>
                                    <span className="text-slate-200">{user.email}</span>
                                </div>
                                <div className="flex justify-between py-2 border-b border-[rgba(255,255,255,0.05)]">
                                    <span className="text-slate-400">Status</span>
                                    <span className={user.is_active ? "text-emerald-400" : "text-red-400"}>
                                        {user.is_active ? "Active" : "Inactive"}
                                    </span>
                                </div>
                                <div className="flex justify-between py-2 border-b border-[rgba(255,255,255,0.05)]">
                                    <span className="text-slate-400">User ID</span>
                                    <span className="text-slate-200 font-mono text-sm">{user.public_id}</span>
                                </div>
                            </div>
                        </Card>
                        {/* Future Stats or Activity could go here */}
                    </div>
                </TabPanel>

                <TabPanel value="security" activeTab={activeTab}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
                        <Card className="p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                                    <Key size={20} />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-200">Change Password</h3>
                            </div>

                            <form onSubmit={handlePasswordChange} className="space-y-4">
                                {passwordError && (
                                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                                        {passwordError}
                                    </div>
                                )}
                                {passwordSuccess && (
                                    <div className="p-3 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-lg text-emerald-400 text-sm">
                                        {passwordSuccess}
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <label className="text-sm text-slate-400">Current Password</label>
                                    <input
                                        type="password"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        className="w-full bg-[rgba(2,6,23,0.5)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-primary-500 transition-colors"
                                        required
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm text-slate-400 flex items-center gap-1.5">
                                        New Password
                                        <InfoTooltip
                                            title="Password Requirements"
                                            content="Strong password with minimum 12 characters recommended."
                                            detail="Stored with Argon2id (OWASP compliant)"
                                        />
                                    </label>
                                    <input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="w-full bg-[rgba(2,6,23,0.5)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-primary-500 transition-colors"
                                        required
                                    />
                                    <p className="text-xs text-slate-500">🔒 Must be at least 12 characters. Hashed with Argon2id.</p>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm text-slate-400">Confirm New Password</label>
                                    <input
                                        type="password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full bg-[rgba(2,6,23,0.5)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-primary-500 transition-colors"
                                        required
                                    />
                                </div>

                                <div className="pt-2">
                                    <button
                                        type="submit"
                                        disabled={isChangingPassword}
                                        className="w-full bg-primary-600 hover:bg-primary-500 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-[0.5] disabled:cursor-not-allowed"
                                    >
                                        {isChangingPassword ? "Updating..." : "Update Password"}
                                    </button>
                                </div>
                            </form>
                        </Card>

                        <Card className="p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                                    <Shield size={20} />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-200">Two-Factor Authentication</h3>
                            </div>

                            {!user.mfa_enabled ? (
                                // STATE: MFA Disabled -> Setup Flow
                                <div className="space-y-4">
                                    <p className="text-sm text-slate-400">
                                        Secure your account with 2FA using Google Authenticator or Authy.
                                    </p>

                                    {!isMfaSetupMode ? (
                                        <button
                                            onClick={handleStartMfaSetup}
                                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium transition-colors"
                                        >
                                            Enable 2FA
                                        </button>
                                    ) : (
                                        <div className="mt-4 p-4 bg-[rgba(2,6,23,0.5)] rounded-xl border border-[rgba(255,255,255,0.1)] space-y-4 animate-in fade-in slide-in-from-top-4">
                                            <div className="text-center space-y-2">
                                                <p className="text-sm font-medium text-slate-200">1. Scan QR Code</p>
                                                {mfaData && (
                                                    <div className="flex justify-center p-2 bg-white rounded-lg w-fit mx-auto">
                                                        {/* Use QR Server API for generation without client libs */}
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(mfaData.provisioning_uri)}`}
                                                            alt="MFA QR Code"
                                                            className="w-32 h-32"
                                                        />
                                                    </div>
                                                )}
                                                <p className="text-xs text-slate-500 font-mono select-all">
                                                    Secret: {mfaData?.secret}
                                                </p>
                                            </div>

                                            <div className="space-y-2">
                                                <p className="text-sm font-medium text-slate-200 text-center">2. Enter Verification Code</p>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={mfaOtp}
                                                        onChange={(e) => setMfaOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                                                        className="flex-1 bg-slate-900 border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-center font-mono tracking-widest text-lg focus:outline-none focus:border-emerald-500"
                                                        placeholder="000000"
                                                    />
                                                    <button
                                                        onClick={handleVerifyMfa}
                                                        disabled={mfaOtp.length < 6 || isSubmittingMfa}
                                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium disabled:opacity-[0.5] disabled:cursor-not-allowed"
                                                    >
                                                        {isSubmittingMfa ? "..." : "Verify"}
                                                    </button>
                                                </div>
                                                {mfaError && <p className="text-xs text-red-400 text-center">{mfaError}</p>}
                                            </div>

                                            <button
                                                onClick={() => setIsMfaSetupMode(false)}
                                                className="w-full text-xs text-slate-500 hover:text-slate-300 py-2"
                                            >
                                                Cancel Setup
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                // STATE: MFA Enabled -> Disable Flow
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 rounded-lg bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)]">
                                        <div className="flex items-center gap-3">
                                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                            <span className="text-emerald-400 font-medium text-sm">Protection Active</span>
                                        </div>
                                        <span className="text-xs text-[rgba(16,185,129,0.7)]">TOTP Enabled</span>
                                    </div>

                                    {!isMfaDisableMode ? (
                                        <button
                                            onClick={() => setIsMfaDisableMode(true)}
                                            className="text-sm text-red-400 hover:text-red-300 underline underline-offset-4"
                                        >
                                            Disable Two-Factor Authentication
                                        </button>
                                    ) : (
                                        <div className="p-4 bg-red-500/5 border border-red-500/20 rounded-xl space-y-3 animate-in fade-in">
                                            <p className="text-sm text-red-300">Enter password to disable MFA:</p>
                                            <div className="flex gap-2">
                                                <input
                                                    type="password"
                                                    value={disableMfaPassword}
                                                    onChange={(e) => setDisableMfaPassword(e.target.value)}
                                                    className="flex-1 bg-slate-900 border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500"
                                                    placeholder="Current Password"
                                                />
                                                <button
                                                    onClick={handleDisableMfa}
                                                    disabled={!disableMfaPassword || isSubmittingMfa}
                                                    className="px-3 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium disabled:opacity-[0.5]"
                                                >
                                                    {isSubmittingMfa ? "..." : "Disable"}
                                                </button>
                                            </div>
                                            <button
                                                onClick={() => {
                                                    setIsMfaDisableMode(false);
                                                    setDisableMfaPassword("");
                                                }}
                                                className="text-xs text-slate-500 hover:text-slate-300"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </Card>
                    </div>
                </TabPanel>

                <TabPanel value="sessions" activeTab={activeTab}>
                    <div className="p-6">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                                <History size={20} />
                            </div>
                            <h3 className="text-lg font-semibold text-slate-200">Active Sessions</h3>
                        </div>

                        {loadingSessions ? (
                            <div className="text-center py-8 text-slate-500">Loading sessions...</div>
                        ) : (
                            <div className="space-y-4">
                                {sessions.map((session) => (
                                    <div key={session.id} className="flex items-center justify-between p-4 rounded-lg bg-[rgba(2,6,23,0.3)] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-colors">
                                        <div className="flex items-center gap-4">
                                            <div className="p-2 rounded-full bg-slate-800 text-slate-400">
                                                {session.device_name?.toLowerCase().includes("mobile") ? <Smartphone size={18} /> : <Globe size={18} />}
                                            </div>
                                            <div>
                                                <div className="text-slate-200 font-medium">
                                                    {session.ip_address}
                                                    {session.device_name && <span className="text-slate-400 font-normal ml-2">- {session.device_name}</span>}
                                                </div>
                                                <div className="text-xs text-slate-500 mt-1">
                                                    Last active: {format(new Date(session.last_activity_at), "MMM d, yyyy HH:mm")}
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => handleRevokeSession(session.id)}
                                            className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                            title="Revoke Session"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                ))}

                                {sessions.length === 0 && (
                                    <div className="text-center py-8 text-slate-500">No active sessions found.</div>
                                )}
                            </div>
                        )}
                    </div>
                </TabPanel>
            </Card>
        </PageContainer>
    );
}
