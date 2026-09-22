// [2026-07-05] OpenCode
// CHANGE : Full NOC redesign of Credentials page to match NAS Operational Workspace pattern.
// REASON : Align credentials view with enterprise NOC layout reference (flat layout, no Card borders, consistent tokens, KPI strip).
// IMPACT : Credentials page layout, token display, security notices.
// REF : CREDENTIALS-NOC-REDESIGN-2026-07-05

'use client';

import {
 Security,
 Key,
 View,
 ViewOff,
 Copy,
 CheckmarkFilled,
 User,
 Timer,
 Reset,
 Warning,
 Information,
 Network_2,
 Settings,
} from "@/lib/icons/carbon";
import { useState, useReducer, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { getToken, parseJwtPayload } from "@/lib/api-client";
import { useToast } from "@/context/ToastContext";
import { cn } from "@/lib/utils";

// ─── Token Computation ────────────────────────────────────────────────────────
function computeTokenInfo() {
 const token = getToken();
 if (!token) return { token: "", sub: null, expiresIn: "—", isValid: false, issuedAt: null, expiresAt: null };
 const payload = parseJwtPayload(token);
 const now = Math.floor(Date.now() / 1000);
 const exp = payload?.exp ?? null;
 const iat = payload?.iat ?? null;
 let expiresIn = "Unknown";
 let isValid = false;
 if (exp) {
 const diff = exp - now;
 isValid = diff > 0;
 const h = Math.floor(Math.abs(diff) / 3600);
 const m = Math.floor((Math.abs(diff) % 3600) / 60);
 expiresIn = diff > 0 ? (h > 0 ? `${h}h ${m}m` : `${m}m`) : "Expired";
 }
 return {
 token,
 sub: payload?.sub ?? null,
 expiresIn,
 isValid,
 issuedAt: iat ? new Date(iat * 1000) : null,
 expiresAt: exp ? new Date(exp * 1000) : null,
 };
}

// ─── Token Display ────────────────────────────────────────────────────────────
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
 <div className="space-y-2">
 <div className="flex justify-between items-center text-[10px] font-bold text-zinc-500 tracking-[0.08em]">
 <span>{label}</span>
 <span className="text-emerald-400 flex items-center gap-1 font-semibold">
 <CheckmarkFilled size={11} /> Active
 </span>
 </div>
 <div className="flex items-center gap-2">
 <code className="flex-1 font-mono text-[11px] text-zinc-300 bg-black/40 px-2.5 py-2 border border-zinc-800 truncate select-all">
 {revealed ? value : "\u2022".repeat(Math.min(value.length, 40))}
 </code>
 {masked && (
 <button
 type="button"
 onClick={() => setRevealed(r => !r)}
 className="inline-flex h-8 w-8 items-center justify-center text-zinc-400 hover:text-zinc-200 border border-zinc-800 hover:bg-zinc-900 transition-colors"
 title={revealed ? "Hide" : "Reveal"}
 >
 {revealed ? <ViewOff size={14} /> : <View size={14} />}
 </button>
 )}
 <button
 type="button"
 onClick={handleCopy}
 className="inline-flex h-8 w-8 items-center justify-center text-zinc-400 hover:text-zinc-200 border border-zinc-800 hover:bg-zinc-900 transition-colors"
 title="Copy to clipboard"
 >
 {copied ? <CheckmarkFilled size={14} className="text-emerald-400" /> : <Copy size={14} />}
 </button>
 </div>
 </div>
 );
}

// ─── Info Row ─────────────────────────────────────────────────────────────────
function InfoRow({ label, value, icon: Icon, status }: { label: string; value: string; icon: React.ElementType; status?: 'success' | 'warning' | 'danger' }) {
 const statusColors = {
 success: 'text-emerald-400',
 warning: 'text-amber-400',
 danger: 'text-rose-400',
 };
 return (
 <div className="flex items-center justify-between py-2 border-b border-zinc-800/30 last:border-b-0">
 <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-500">
 <Icon size={12} className="text-zinc-600" />
 {label}
 </div>
 <span className={cn("text-[11px] font-semibold tabular-nums", status ? statusColors[status] : "text-zinc-200")}>
 {value}
 </span>
 </div>
 );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function CredentialsPage() {
 const { user } = useAuth();
 const [, refresh] = useReducer(x => x + 1, 0);
 const { token, sub, expiresIn, isValid, issuedAt, expiresAt } = computeTokenInfo();

 // [2026-07-19] randyhartonosetiawan23@mhs.politala.ac.id
 // CHANGE : Derive token preview from the current token on every render.
 // REASON : An empty memo dependency list could retain stale token metadata.
 // IMPACT : Credentials UI state only; no API contract changes.
 // REF : none
 const tokenPreview = (() => {
 if (!token) return '';
 try {
 const parts = token.split('.');
 if (parts.length === 3) {
 const header = JSON.parse(atob(parts[0]));
 return { alg: header.alg || '—', typ: header.typ || '—' };
 }
 } catch { /* ignore */ }
 return { alg: '—', typ: '—' };
 })();

 return (
 <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2">
 {/* Header */}
 <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] items-center justify-between gap-4 border border-zinc-800 bg-zinc-900 px-4 py-4 md:px-5">
 <div className="flex items-center gap-2.5 min-w-0">
 <div className="h-9 w-9 bg-zinc-900/80 flex items-center justify-center rounded-md shrink-0">
 <Key size={16} className="text-zinc-500" />
 </div>
 <div className="flex flex-col min-w-0">
 <h1 className="text-[14px] font-semibold text-zinc-200 tracking-tight leading-none truncate">
 Access Credentials
 </h1>
 <div className="hidden sm:flex items-center gap-2.5 mt-1">
 <span className="text-[10px] text-zinc-500 font-medium truncate">
 Session tokens and access information for API usage
 </span>
 <span className="text-zinc-700/60 text-[9px] mx-0.5">|</span>
 <div className="flex items-center gap-1.5">
 <span className={cn("w-1.5 h-1.5 rounded-full", isValid ? "bg-emerald-500" : "bg-rose-500")} />
 <span className="text-[10px] text-zinc-400 font-medium">{isValid ? "Session Active" : "Session Expired"}</span>
 </div>
 <span className="text-zinc-700/60 text-[9px] mx-0.5">|</span>
 <span className="text-[10px] text-zinc-400 font-mono tabular-nums">{expiresIn}</span>
 </div>
 </div>
 </div>
 <div className="flex items-center gap-1 shrink-0">
 <button
 type="button"
 onClick={refresh}
 className="inline-flex h-8 items-center gap-1.5 rounded bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
 title="Refresh session token"
 aria-label="Refresh session token"
 >
 <Reset size={15} />
 <span className="hidden md:inline">Refresh</span>
 </button>
 </div>
 </header>

 {/* Main Content */}
 <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-zinc-950">
 <div className="flex flex-col min-h-full p-4 sm:p-5 md:p-6 gap-6">

 {/* Session Status KPI Strip */}
 <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
 <div className="flex items-center gap-3 p-3 rounded border border-zinc-800/50 bg-zinc-900/30">
 <div className={cn(
 "h-8 w-8 flex items-center justify-center rounded",
 isValid ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
 )}>
 <Key size={14} />
 </div>
 <div className="flex flex-col min-w-0">
 <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Status</span>
 <span className={cn("text-[12px] font-semibold", isValid ? "text-emerald-400" : "text-rose-400")}>
 {isValid ? "Valid" : "Expired"}
 </span>
 </div>
 </div>
 <div className="flex items-center gap-3 p-3 rounded border border-zinc-800/50 bg-zinc-900/30">
 <div className="h-8 w-8 flex items-center justify-center rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
 <Timer size={14} />
 </div>
 <div className="flex flex-col min-w-0">
 <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Expires In</span>
 <span className={cn("text-[12px] font-semibold tabular-nums", isValid ? "text-zinc-200" : "text-rose-400")}>
 {expiresIn}
 </span>
 </div>
 </div>
 <div className="flex items-center gap-3 p-3 rounded border border-zinc-800/50 bg-zinc-900/30">
 <div className="h-8 w-8 flex items-center justify-center rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
 <User size={14} />
 </div>
 <div className="flex flex-col min-w-0">
 <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Subject</span>
 <span className="text-[12px] font-semibold text-zinc-200 truncate">
 {sub ?? user?.username ?? "\u2014"}
 </span>
 </div>
 </div>
 <div className="flex items-center gap-3 p-3 rounded border border-zinc-800/50 bg-zinc-900/30">
 <div className="h-8 w-8 flex items-center justify-center rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">
 <Security size={14} />
 </div>
 <div className="flex flex-col min-w-0">
 <span className="text-[10px] font-bold text-zinc-500 tracking-wider">MFA</span>
 <span className={cn("text-[12px] font-semibold", user?.mfa_enabled ? "text-emerald-400" : "text-zinc-400")}>
 {user?.mfa_enabled ? "Enabled" : "Disabled"}
 </span>
 </div>
 </div>
 </section>

 {/* Two-Column Layout */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

 {/* Session Token Panel */}
 <div className="flex flex-col border border-zinc-800/50 bg-zinc-900/20 rounded overflow-hidden">
 {/* Panel Header */}
 <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800/50 bg-zinc-900/40">
 <div className="h-7 w-7 flex items-center justify-center rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
 <Key size={13} />
 </div>
 <div className="flex flex-col">
 <span className="text-[11px] font-bold text-zinc-200 tracking-tight">Session Bearer Token</span>
 <span className="text-[9px] text-zinc-500">Use this token in the Authorization header for API access</span>
 </div>
 </div>

 {/* Panel Content */}
 <div className="flex-1 p-4 space-y-4">
 {token ? (
 <>
 <TokenDisplay label="Bearer Token" value={token} masked />

 {/* Token Info Table */}
 <div className="rounded border border-zinc-800/40 bg-black/20 divide-y divide-zinc-800/30">
 <InfoRow label="Algorithm" value={typeof tokenPreview === 'object' ? tokenPreview.alg : '\u2014'} icon={Security} />
 <InfoRow label="Type" value={typeof tokenPreview === 'object' ? tokenPreview.typ : '\u2014'} icon={Information} />
 <InfoRow label="Subject" value={sub ?? user?.username ?? '\u2014'} icon={User} />
 <InfoRow
 label="Issued At"
 value={issuedAt ? issuedAt.toLocaleString() : '\u2014'}
 icon={Timer}
 />
 <InfoRow
 label="Expires At"
 value={expiresAt ? expiresAt.toLocaleString() : '\u2014'}
 icon={Timer}
 status={isValid ? 'success' : 'danger'}
 />
 </div>

 {/* Usage Hint */}
 <div className="p-3 rounded bg-amber-500/5 border border-amber-500/20 text-[10.5px] text-amber-400 leading-relaxed">
 <strong className="font-bold">Usage:</strong>{" "}
 <code className="font-mono bg-black/40 px-1 py-0.5 rounded text-[9.5px] border border-amber-500/20">
 Authorization: Bearer &lt;token&gt;
 </code>
 </div>
 </>
 ) : (
 <div className="flex flex-col items-center justify-center py-10 text-zinc-500">
 <Key size={24} className="text-zinc-700 mb-2" />
 <span className="text-[11px] font-medium">No active session token found.</span>
 <span className="text-[10px] text-zinc-600 mt-1">Log in to generate a new session.</span>
 </div>
 )}
 </div>
 </div>

 {/* Security Policy Panel */}
 <div className="flex flex-col border border-zinc-800/50 bg-zinc-900/20 rounded overflow-hidden">
 {/* Panel Header */}
 <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800/50 bg-zinc-900/40">
 <div className="h-7 w-7 flex items-center justify-center rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
 <Security size={13} />
 </div>
 <div className="flex flex-col">
 <span className="text-[11px] font-bold text-zinc-200 tracking-tight">Security Policy</span>
 <span className="text-[9px] text-zinc-500">Infrastructure credential governance</span>
 </div>
 </div>

 {/* Panel Content */}
 <div className="flex-1 p-4 space-y-4">
 {/* Session Token Policy */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-400 tracking-wider">
 <Information size={11} className="text-zinc-500" />
 Session Token
 </div>
 <p className="text-[11px] text-zinc-500 leading-relaxed">
 The session token above expires automatically and is only valid for the current session.
 Use it to authenticate API calls during development or integration testing.
 </p>
 </div>

 {/* Infrastructure Secrets */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-400 tracking-wider">
 <Warning size={11} className="text-amber-500" />
 Infrastructure Secrets
 </div>
 <div className="p-3 rounded bg-black/20 border border-zinc-800/40">
 <p className="text-[11px] text-zinc-500 leading-relaxed">
 Sensitive secrets (Database password, RabbitMQ, Redis, RADIUS) are{" "}
 <strong className="font-semibold text-zinc-400">never</strong> exposed
 through the UI. Manage them via the secure{" "}
 <code className="font-mono text-blue-400 text-[10px] bg-black/40 px-1 py-0.5 rounded border border-zinc-800/40">
 deployment/environments/prod/
 </code>{" "}
 env files or a secrets manager (HashiCorp Vault, AWS Secrets Manager).
 </p>
 </div>
 </div>

 {/* System Settings */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-400 tracking-wider">
 <Settings size={11} className="text-blue-400" />
 System Settings
 </div>
 <div className="p-3 rounded bg-black/20 border border-zinc-800/40">
 <p className="text-[11px] text-zinc-500 leading-relaxed">
 SMTP, Zabbix, RADIUS and other integration credentials can be configured in{" "}
 <a
 href="/settings/system"
 className="text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors"
 >
 Settings {"\u2192"} System
 </a>.
 </p>
 </div>
 </div>

 {/* Admin Badge */}
 {user?.is_superuser && (
 <div className="flex items-center gap-2.5 p-3 rounded bg-emerald-500/5 border border-emerald-500/20">
 <CheckmarkFilled size={14} className="text-emerald-400 shrink-0" />
 <span className="text-[10.5px] text-emerald-400 font-medium">
 <strong className="font-bold">Admin access confirmed.</strong> You may rotate internal keys via the deployment scripts.
 </span>
 </div>
 )}

 {/* User Info */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-400 tracking-wider">
 <User size={11} className="text-zinc-500" />
 Current Session
 </div>
 <div className="rounded border border-zinc-800/40 bg-black/20 divide-y divide-zinc-800/30">
 <InfoRow label="Username" value={user?.username ?? '\u2014'} icon={User} />
 <InfoRow label="Email" value={user?.email ?? '\u2014'} icon={Information} />
 <InfoRow label="Role" value={user?.role_name ?? (user?.is_superuser ? 'Super Admin' : 'User')} icon={Security} status={user?.is_superuser ? 'warning' : undefined} />
 <InfoRow label="Department" value={user?.department ?? '\u2014'} icon={Network_2} />
 </div>
 </div>
 </div>
 </div>
 </div>
 </div>
 </main>
 </div>
 );
}
// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry.
// REASON  : Credentials retained a bespoke sticky toolbar that diverged from standard route headers.
// IMPACT  : Credentials header presentation only.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16
