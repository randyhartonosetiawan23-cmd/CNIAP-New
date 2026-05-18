/**
 * ============================================================
 * 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
 * ============================================================
 * [DATE: 2026-04-30]
 * CHANGE      : Full polish pass on Authentication Gateway.
 *               Refined spacing, visual hierarchy, FeatureItem treatment,
 *               form section proportions, and modal layout.
 * REASON      : Achieve production-grade Enterprise UI fidelity. Eliminate
 *               remaining visual inconsistencies identified in UX review.
 * RISK        : Low — purely visual/layout changes, no logic touched.
 * MITIGATION  : Verified locally. All form logic and auth flow unchanged.
 * TESTING     : Verified layout, spacing, and responsive behavior.
 * APPROVAL    : Security Reviewer / Lead Frontend Architect
 * REF         : ADR-024 (UI Transformation), CNIAP-UIX-2026-REDESIGN
 * ============================================================
 */

"use client";

import { useAuth } from "@/context/AuthContext";
import {
    Eye,
    EyeOff,
    AlertCircle,
    UserCog,
    Server
} from "lucide-react";
import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";
import Image from "next/image";

// === TYPES ===
type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';
interface LoginError { type: ErrorType; message: string; suggestion?: string; }

interface TelemetryData {
    active_assets: number;
    core_uplink: string;
    geo_routing: string;
    threat_defense: string;
    latency?: number;
}

export default function LoginPage() {
    const { login, submitMfaCode, mfaChallenge, user, loading } = useAuth();

    // Form State
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [otpValues, setOtpValues] = useState<string[]>(Array(6).fill(""));
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<LoginError | null>(null);
    const [loginAttempts, setLoginAttempts] = useState(0);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [showForgotModal, setShowForgotModal] = useState(false);
    const [infoModal, setInfoModal] = useState<{ open: boolean; type: 'legal' | 'privacy' | 'support' }>({ open: false, type: 'legal' });
    const [termsContent, setTermsContent] = useState<string>("");
    const [telemetry, setTelemetry] = useState<TelemetryData>({
        active_assets: 0,
        core_uplink: "0 Gbps",
        geo_routing: "Enabled",
        threat_defense: "Active",
        latency: 0
    });
    const [apiStatus, setApiStatus] = useState<'ONLINE' | 'DEGRADED' | 'OFFLINE'>('ONLINE');

    // [2026-05-01] engineer@sistem.id
    // CHANGE  : Derive active step from local state and MFA challenge presence.
    // REASON  : Avoid cascading renders from setState in useEffect.
    const step = useMemo(() => {
        if (mfaChallenge) return 'mfa';
        return 'login';
    }, [mfaChallenge]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.getModifierState) setCapsLockOn(e.getModifierState('CapsLock'));
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Prepended basePath to public fetch endpoints and added data envelope unwrapping.
    // REASON  : Prevent 404 Offline errors on public portal when basePath config is /cniap, and correctly parse wrapped API responses.
    // IMPACT  : login telemetry and terms fetch reliability
    // REF     : none
    useEffect(() => {
        const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "/cniap";
        const fetchTelemetry = async () => {
            const start = performance.now();
            try {
                const res = await fetch(`${basePath}/api/v1/public/telemetry`);
                if (!res.ok) throw new Error("API Offline");
                const resJson = await res.json();
                const telemetryData = resJson && typeof resJson === 'object' && 'data' in resJson ? resJson.data : resJson;
                setTelemetry({ ...telemetryData, latency: Math.round(performance.now() - start) });
                setApiStatus('ONLINE');
            } catch (err) {
                setApiStatus('OFFLINE');
                console.error("Telemetry fetch failed:", err);
            }
        };

        const fetchTerms = async () => {
            try {
                const res = await fetch(`${basePath}/api/public/portal/terms`);
                if (res.ok) {
                    const resJson = await res.json();
                    const termsData = resJson && typeof resJson === 'object' && 'data' in resJson ? resJson.data : resJson;
                    setTermsContent(termsData.content);
                }
            } catch (err) {
                console.error("Terms fetch failed:", err);
            }
        };

        fetchTelemetry();
        fetchTerms();
        const interval = setInterval(fetchTelemetry, 30000); // Update every 30s
        return () => clearInterval(interval);
    }, []);

    // Close modal on Escape key
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setShowForgotModal(false);
                setInfoModal(prev => ({ ...prev, open: false }));
            }
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, []);


    const handleLoginAction = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        
        if (!identifier) {
            setError({ type: 'validation', message: "Identifier is required" });
            return;
        }

        // Home Realm Discovery (HRD) Logic
        const institutionalDomains = ['politala.ac.id', 'campus.id', 'mitra.link'];
        const domain = identifier.split('@')[1];

        if (domain && institutionalDomains.includes(domain.toLowerCase())) {
            // Kinetic Redirect to SSO
            const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "/cniap";
            window.location.assign(`${basePath}/api/v1/auth/saml/login`);
            return;
        }

        // Proceed to Local Admin login
        await handleSubmit(e);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsSubmitting(true);

        const minTime = new Promise(resolve => setTimeout(resolve, 800));

        try {
            if (step === 'mfa') {
                if (otpValues.some((v: string) => !v)) throw new Error("Complete verification code");
                await Promise.all([submitMfaCode(otpValues.join('')), minTime]);
            } else {
                if (!identifier || !password) throw new Error("Credentials required");
                await Promise.all([login(identifier, password), minTime]);
            }
        } catch (err: unknown) {
            const newAttempts = loginAttempts + 1;
            setLoginAttempts(newAttempts);
            
            const errorMessage = err instanceof Error ? err.message : 'Authentication Failed';
            setError({
                type: 'auth',
                message: errorMessage,
                suggestion: newAttempts >= 3 
                    ? `Final attempt before temporary account lockout.` 
                    : `Identity verification failed. ${5 - newAttempts} attempts remaining.`
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (user && !loading) return null;

    return (
        <div className="min-h-screen bg-background flex items-center justify-center font-sans text-foreground-muted selection:bg-foreground/20 relative overflow-hidden">
            
            {/* Pure Solid NOC Background */}
            <div className="absolute inset-0 opacity-[0.02] pointer-events-none"
                style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '64px 64px' }} />

            {/* ─── CENTERED CONSOLE — Authentication Module ─── */}
            <motion.div 
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="w-full max-w-[400px] z-10 px-6"
            >
                <div className="flex flex-col items-center mb-10">
                    <div className="flex items-center justify-center w-14 h-14 bg-surface-0 border border-border shadow-lg mb-5 rounded-none">
                        <Image src="/logo-cniap-icon.svg" alt="CNIAP" width={32} height={32} />
                    </div>
                    <h1 className="text-3xl font-black text-foreground tracking-tighter leading-none mb-2.5">CNIAP</h1>
                    <p className="text-[10px] font-bold text-foreground-muted tracking-[0.25em] opacity-80">Unified Core Management Plane</p>
                </div>

                <div className="bg-surface-0 border border-border rounded-none p-8 shadow-[0_10px_14px_-10px_rgba(0,0,0,0.8)] relative overflow-hidden">
                    {/* [2026-05-04] Antigravity — CHANGE: Removed top-edge glow; REASON: No-Glow Policy / NOC consistency */}

                    {/* Form header */}
                    <div className="mb-6">
                        <h2 className="text-lg font-bold text-foreground tracking-tight tracking-widest">
                            {step === 'mfa' ? "Verify identity" : "Authenticate to continue"}
                        </h2>
                    </div>

                    <AnimatePresence mode="wait">
                        {step !== 'mfa' && (
                            <motion.form
                                key="login-form"
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                onSubmit={handleLoginAction}
                                className="space-y-6"
                            >
                                <div>
                                    <Label htmlFor="identifier" className="text-[10px] font-bold text-foreground-muted mb-1.5 block tracking-widest">
                                        Email or username
                                    </Label>
                                    <Input
                                        id="identifier"
                                        type="text"
                                        autoFocus
                                        value={identifier}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setIdentifier(val);
                                            if (error) setError(null);
                                            
                                            // Immediate HRD detection
                                            const institutionalDomains = ['politala.ac.id', 'campus.id', 'mitra.link'];
                                            const domain = val.split('@')[1];
                                            if (domain && institutionalDomains.includes(domain.toLowerCase())) {
                                                setIsSubmitting(true);
                                                const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "/cniap";
                                                window.location.href = `${basePath}/api/v1/auth/saml/login`;
                                            }
                                        }}
                                        className={`block w-full h-[44px] bg-background border ${error ? 'border-destructive/40 focus:border-destructive' : 'border-border focus:border-border-strong'} text-foreground ${error ? 'caret-destructive' : 'caret-foreground'} rounded-none px-4 focus:outline-none focus:ring-0 transition-all placeholder:text-foreground-muted/50 text-sm font-mono`}
                                        placeholder="user@organization.id"
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <Label htmlFor="password" className="text-[10px] font-bold text-foreground-muted tracking-widest">
                                            Password
                                        </Label>
                                    </div>
                                    <div className="relative">
                                        <Input
                                            id="password"
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => {
                                                setPassword(e.target.value);
                                                if (error) setError(null);
                                            }}
                                            className={`block w-full h-[44px] bg-background border ${error ? 'border-destructive/40 focus:border-destructive' : 'border-border focus:border-border-strong'} text-foreground ${error ? 'caret-destructive' : 'caret-foreground'} rounded-none px-4 focus:outline-none focus:ring-0 transition-all placeholder:text-foreground-muted/50 text-sm font-mono`}
                                            placeholder="••••••••••••"
                                            disabled={isSubmitting}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                                        >
                                            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                        </button>
                                    </div>
                                    {capsLockOn && (
                                        <p className="text-[9px] font-bold text-amber-500/80 tracking-widest mt-2 flex items-center gap-1">
                                            <AlertCircle size={10} /> Caps Lock Active
                                        </p>
                                    )}
                                </div>

                                {/* Error Display - Positioned for immediate contextual awareness */}
                                <AnimatePresence>
                                    {error && (
                                        <motion.div
                                            initial={{ opacity: 0, x: -4 }}
                                            animate={{ opacity: 1, x: [0, -4, 4, -4, 4, 0] }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            transition={{ duration: 0.4 }}
                                            role="alert"
                                            aria-live="assertive"
                                            className="mb-4 p-4 bg-destructive/5 border border-destructive/20 rounded-none flex gap-3"
                                        >
                                            <div className="p-1.5 bg-destructive/10 rounded-none shrink-0 h-fit">
                                                <AlertCircle className="w-4 h-4 text-destructive" strokeWidth={2.5} />
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-sm font-bold text-foreground leading-none" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>{error.message}</p>
                                                {error.suggestion && <p className="text-[11px] text-foreground-muted leading-relaxed font-bold tracking-tight">{error.suggestion}</p>}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <Button
                                    type="submit"
                                    variant="default"
                                    disabled={isSubmitting || !identifier || !password}
                                    className="w-full h-[46px] rounded-none font-black text-[11px] tracking-[0.2em] transition-all bg-foreground text-background hover:bg-foreground/90 active:scale-[0.98] disabled:opacity-40"
                                >
                                    {isSubmitting ? "Signing in..." : "Sign In"}
                                </Button>

                                <div className="pt-6 flex flex-col items-center gap-4">
                                    <div className="flex items-center gap-4 w-full">
                                        <div className="h-px bg-zinc-800/60 flex-1" />
                                        <span className="text-[10px] text-zinc-600 font-bold tracking-[0.2em]">Platform SSO</span>
                                        <div className="h-px bg-zinc-800/60 flex-1" />
                                    </div>
                                    
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsSubmitting(true);
                                            const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "/cniap";
                                            window.location.href = `${basePath}/api/v1/auth/saml/login`;
                                        }}
                                        className="w-full h-11 bg-surface-1 border border-border hover:border-border-strong text-foreground-muted hover:text-foreground rounded-none font-bold text-[11px] tracking-widest transition-all flex items-center justify-center gap-2 hover:bg-surface-2"
                                    >
                                        <Server size={14} className="text-foreground-muted" />
                                        Continue with SSO
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowForgotModal(true)}
                                        className="text-[10px] font-bold text-foreground-muted hover:text-foreground transition-colors mt-1 tracking-widest"
                                    >
                                        Forgot password?
                                    </button>
                                </div>
                            </motion.form>
                        )}

                        {step === 'mfa' && (
                            <motion.form
                                key="mfa"
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                onSubmit={handleSubmit}
                                className="space-y-6"
                            >
                                <div className="space-y-4">
                                    <Label className="text-[11px] font-medium text-zinc-400 mb-3 block text-center">Multi-factor token</Label>
                                    <div className="flex gap-2 justify-center">
                                        {otpValues.map((digit, idx) => (
                                            <input
                                                key={idx}
                                                id={`otp-${idx}`}
                                                type="text"
                                                maxLength={1}
                                                className="w-10 h-12 text-center text-lg font-bold font-mono bg-surface-1 border border-border rounded-none focus:border-border-strong outline-none transition-all text-foreground"
                                                value={digit}
                                                onChange={(e) => {
                                                    const val = e.target.value.replace(/\D/g, '').slice(-1);
                                                    const newOtp = [...otpValues];
                                                    newOtp[idx] = val;
                                                    setOtpValues(newOtp);
                                                    if (val && idx < 5) document.getElementById(`otp-${idx + 1}`)?.focus();
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Backspace' && !digit && idx > 0) document.getElementById(`otp-${idx - 1}`)?.focus();
                                                }}
                                                autoFocus={idx === 0}
                                            />
                                        ))}
                                    </div>
                                    <p className="text-[10px] text-zinc-400 text-center tracking-widest">
                                        Enter 6-digit authenticator code
                                    </p>
                                </div>

                                <Button
                                    type="submit"
                                    variant="default"
                                    disabled={isSubmitting || otpValues.some(v => !v)}
                                    className="w-full h-[44px] rounded-none font-black text-[11px] tracking-[0.2em] transition-all bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50"
                                >
                                    {isSubmitting ? "Verifying..." : "Complete verification"}
                                </Button>
                            </motion.form>
                        )}
                    </AnimatePresence>


                </div>

                {/* Footer Disclaimer */}
                <div className="mt-8 flex flex-col items-center gap-5">
                    <div className="flex items-center gap-3">
                        <div className="h-px w-8 bg-border" />
                        <span className="text-[9px] font-black text-foreground-muted tracking-[0.3em]">CNIAP Core Infrastructure</span>
                        <div className="h-px w-8 bg-border" />
                    </div>
                    <div className="flex items-center gap-8">
                        <button onClick={() => setInfoModal({ open: true, type: 'legal' })} className="text-[10px] font-bold text-foreground-muted hover:text-foreground transition-colors tracking-widest">Legal Framework</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'privacy' })} className="text-[10px] font-bold text-foreground-muted hover:text-foreground transition-colors tracking-widest">Privacy Protocol</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'support' })} className="text-[10px] font-bold text-foreground-muted hover:text-foreground transition-colors tracking-widest">NOC Support</button>
                    </div>
                </div>
            </motion.div>

            {/* ─── PERIPHERAL INTELLIGENCE — Edges ─── */}
            
            <div className="absolute bottom-8 left-8 z-20 flex flex-col gap-2">
                <div className="flex items-center gap-4 font-mono text-[10px] tabular-nums">
                    <span className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-none ${apiStatus === 'ONLINE' ? 'bg-success' : 'bg-destructive'}`} />
                        <span className="text-foreground font-bold tracking-widest">API:{apiStatus}</span>
                        <span className="text-foreground-muted">/ {telemetry.latency}ms</span>
                    </span>
                    <span className="text-border">|</span>
                    <span className="flex items-center gap-1.5">
                        <Server className="w-3 h-3 text-foreground-muted" />
                        <span className="text-foreground-secondary tracking-widest">Auth:NODE-01</span>
                    </span>
                </div>
                <div className="text-[9px] font-mono text-foreground-muted tracking-[0.4em]">
                    CNIAP Platform | Core v{APP_VERSION}
                </div>
            </div>


            {/* ─── Forgot Password Modal ─── */}
            <AnimatePresence>
                {showForgotModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowForgotModal(false)}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 8 }}
                            className="relative w-full max-w-[400px] bg-surface-0 border border-border rounded-none shadow-2xl overflow-hidden p-8"
                        >
                            <div className="flex items-center gap-3 mb-6">
                                <div className="p-2 bg-surface-1 rounded-none border border-border">
                                    <UserCog className="w-5 h-5 text-foreground-muted" />
                                </div>
                                <h3 className="text-lg font-bold text-foreground tracking-widest">Credential Recovery</h3>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="p-4 bg-surface-1 border border-border rounded-none">
                                    <h4 className="text-[10px] font-bold text-foreground-muted tracking-widest mb-2">Standard Protocol</h4>
                                    <p className="text-sm text-foreground-muted leading-relaxed font-bold tracking-tight">
                                        Automated recovery is restricted. Please contact the <span className="text-foreground">Network Operations Center</span> or your immediate supervisor to initiate a manual identity verification.
                                    </p>
                                </div>
                                <Button
                                    onClick={() => setShowForgotModal(false)}
                                    className="w-full h-11 bg-foreground text-background hover:bg-foreground/90 rounded-none font-black text-[11px] tracking-widest"
                                >
                                    Return to Console
                                </Button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* ─── Info Modals (Legal, Privacy, Support) ─── */}
            <AnimatePresence>
                {infoModal.open && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 8 }}
                            className="relative w-full max-w-[500px] bg-surface-0 border border-border rounded-none shadow-2xl overflow-hidden p-10"
                        >
                            <h3 className="text-lg font-bold text-foreground tracking-widest mb-6">
                                {infoModal.type === 'legal' ? "Legal Framework" : infoModal.type === 'privacy' ? "Privacy Protocol" : "NOC Support"}
                            </h3>
                            
                            <div className="space-y-4 max-h-[300px] overflow-y-auto pr-4 font-mono text-xs text-zinc-400 leading-relaxed scrollbar-thin scrollbar-thumb-zinc-800">
                                {infoModal.type === 'legal' && (
                                    <div className="whitespace-pre-wrap">
                                        {termsContent || (
                                            <>
                                                <p>This system is restricted to authorized personnel only. All access and activity is logged and monitored.</p>
                                                <p>Unauthorized access is a violation of the Computer Misuse Act and organizational policy.</p>
                                                <p>Jurisdiction: Republic of Indonesia / Institutional Charter.</p>
                                            </>
                                        )}
                                    </div>
                                )}
                                {infoModal.type === 'privacy' && (
                                    <>
                                        <p>We process personal identifiers solely for security audit and access control purposes.</p>
                                        <p>Data retention is governed by the CNIAP Retention Policy (Standard: 90 days for audit logs).</p>
                                        <p>IP addresses and MAC addresses are tracked to ensure network integrity.</p>
                                    </>
                                )}
                                {infoModal.type === 'support' && (
                                    <>
                                        <p>For authentication issues or account lockouts, contact the Network Operations Center.</p>
                                        <p>Emergency Line: <span className="text-foreground">+62 123-4567-890</span></p>
                                        <p>Email: <span className="text-foreground">noc@politala.ac.id</span></p>
                                        <p>Support Ticket: <span className="text-foreground">https://support.campus.id</span></p>
                                    </>
                                )}
                            </div>
                            
                            <Button
                                onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                                className="w-full h-11 bg-foreground text-background hover:bg-foreground/90 rounded-none font-black text-[11px] tracking-widest mt-8"
                            >
                                Acknowledge
                            </Button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

