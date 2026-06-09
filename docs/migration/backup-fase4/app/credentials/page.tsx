"use client";

import { Shield, Key, AlertTriangle, Eye, EyeOff, Copy, CheckCircle2, User, Clock, RefreshCw } from "lucide-react";
import { useState, useReducer, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/context/AuthContext";
import { getToken, parseJwtPayload } from "@/lib/api-client";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';

function computeTokenInfo() {
    const token = getToken();
    if (!token) return { token: "", sub: null, expiresIn: "—", isValid: false };
    const payload = parseJwtPayload(token);
    const now = Math.floor(Date.now() / 1000);
    const exp = payload?.exp ?? null;
    let expiresIn = "Unknown";
    let isValid = false;
    if (exp) {
        const diff = exp - now;
        isValid = diff > 0;
        const h = Math.floor(Math.abs(diff) / 3600);
        const m = Math.floor((Math.abs(diff) % 3600) / 60);
        expiresIn = diff > 0 ? (h > 0 ? `${h}h ${m}m` : `${m}m`) : "Expired";
    }
    return { token, sub: payload?.sub ?? null, expiresIn, isValid };
}

function TokenDisplay({ label, masked = true, value }: { label: string; masked?: boolean; value: string }) {
    const [revealed, setRevealed] = useState(!masked);
    const [copied, setCopied] = useState(false);
    const { showSuccess } = useToast();

    const handleCopy = useCallback(async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        showSuccess("Copied", `${label} copied to clipboard.`);
        setTimeout(() => setCopied(false), 2000);
    }, [value, label, showSuccess]);

    return (
        <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] space-y-2">
            <div className="flex justify-between items-center text-xs text-slate-400 uppercase tracking-wider font-semibold">
                <span>{label}</span>
                <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={10} /> Active
                </span>
            </div>
            <div className="flex items-center gap-2">
                <code className="flex-1 font-mono text-xs text-slate-300 bg-[rgba(0,0,0,0.3)] p-2 rounded border border-[rgba(255,255,255,0.05)] truncate">
                    {revealed ? value : "•".repeat(Math.min(value.length, 40))}
                </code>
                {masked && (
                    <Button variant="ghost" size="icon" onClick={() => setRevealed(r => !r)} title={revealed ? "Hide" : "Reveal"}>
                        {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
                    </Button>
                )}
                <Button variant="ghost" size="icon" onClick={handleCopy} title="Copy to clipboard">
                    {copied ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Copy size={16} />}
                </Button>
            </div>
        </div>
    );
}

export default function CredentialsPage() {
    const { user } = useAuth();
    // useReducer tick forces re-evaluation of computeTokenInfo()
    const [, refresh] = useReducer(x => x + 1, 0);
    const { token, sub, expiresIn, isValid } = computeTokenInfo();

    return (
        <PageContainer>
            <PageHeader
                title="Access Credentials"
                subtitle={
                    <span className="flex items-center gap-2">
                        Session tokens and access information for API usage.
                        <span className="inline-flex items-center gap-1 text-amber-500 font-medium text-xs bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                            <AlertTriangle size={10} />
                            Restricted Access
                        </span>
                    </span>
                }
                actions={
                    <Button variant="outline" size="sm" onClick={refresh}>
                        <RefreshCw size={14} className="mr-2" /> Refresh
                    </Button>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Session Token */}
                <Card className="p-6 space-y-5">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[rgba(6,182,212,0.1)] text-cyan-400">
                            <Key size={22} />
                        </div>
                        <div>
                            <h3 className="text-base font-semibold">Session Bearer Token</h3>
                            <p className="text-xs text-muted-foreground">Use this token in the Authorization header for API access</p>
                        </div>
                    </div>

                    {token ? (
                        <div className="space-y-3">
                            <TokenDisplay label="Bearer Token" value={token} masked />

                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)]">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                                        <User size={12} /> Subject
                                    </div>
                                    <span className="font-mono text-sm text-foreground">{sub ?? user?.username ?? "—"}</span>
                                </div>
                                <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)]">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                                        <Clock size={12} /> Expires In
                                    </div>
                                    <span className={`font-mono text-sm ${isValid ? "text-emerald-400" : "text-red-400"}`}>
                                        {expiresIn}
                                    </span>
                                </div>
                            </div>

                            <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 text-xs text-amber-400">
                                <strong>Usage:</strong>{" "}
                                <code>Authorization: Bearer &lt;token&gt;</code>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-6 text-muted-foreground text-sm">
                            No active session token found.
                        </div>
                    )}
                </Card>

                {/* Security Info */}
                <Card className="p-6 space-y-5">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400">
                            <Shield size={22} />
                        </div>
                        <div>
                            <h3 className="text-base font-semibold">Security Notice</h3>
                            <p className="text-xs text-muted-foreground">Infrastructure credential policy</p>
                        </div>
                    </div>

                    <div className="space-y-3 text-sm text-muted-foreground">
                        <p>
                            The session token above expires automatically and is only valid for the current session.
                            Use it to authenticate API calls during development or integration testing.
                        </p>
                        <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] space-y-2">
                            <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Infrastructure Secrets</p>
                            <p className="text-xs">
                                Sensitive secrets (Database password, RabbitMQ, Redis, RADIUS) are <strong>never</strong> exposed
                                through the UI. Manage them via the secure <code className="text-cyan-400">deployment/environments/prod/</code> env
                                files or a secrets manager (HashiCorp Vault, AWS Secrets Manager).
                            </p>
                        </div>
                        <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] space-y-2">
                            <p className="text-xs font-semibold text-foreground uppercase tracking-wider">System Settings</p>
                            <p className="text-xs">
                                SMTP, Zabbix, RADIUS and other integration credentials can be configured in{" "}
                                <a href="/settings/system" className="text-cyan-400 hover:underline">Settings → System</a>.
                            </p>
                        </div>
                    </div>

                    {user?.is_superuser && (
                        <div className="p-3 rounded-lg bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.2)] text-xs text-emerald-400">
                            <strong>Admin access confirmed.</strong> You may rotate internal keys via the deployment scripts.
                        </div>
                    )}
                </Card>
            </div>
        </PageContainer>
    );
}
