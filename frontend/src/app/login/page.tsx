/**
 * ============================================================
 * 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
 * ============================================================
 * [DATE: 2026-04-30] engineer@sistem.id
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

    // [2026-05-01] engineer@sistem.id
    // CHANGE  : Fetch real-time telemetry from public API
    // REASON  : Eliminate hardcoded data and reflect actual system state.
    useEffect(() => {
        const fetchTelemetry = async () => {
            const start = performance.now();
            try {
                const res = await fetch('/api/v1/public/telemetry');
                if (!res.ok) throw new Error("API Offline");
                const data = await res.json();
                setTelemetry({ ...data, latency: Math.round(performance.now() - start) });
                setApiStatus('ONLINE');
            } catch (err) {
                setApiStatus('OFFLINE');
                console.error("Telemetry fetch failed:", err);
            }
        };

        const fetchTerms = async () => {
            try {
                const res = await fetch('/api/public/portal/terms');
                if (res.ok) {
                    const data = await res.json();
                    setTermsContent(data.content);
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
            // eslint-disable-next-line react-hooks/immutability
            window.location.href = "/api/v1/auth/saml/login";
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
        <div className="min-h-screen bg-[#020202] flex items-center justify-center font-sans text-zinc-300 selection:bg-blue-500/30 relative overflow-hidden">
            
            {/* Minimal Depth Gradient */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,_#0a0a0a,_#020202)]" />
            <div className="absolute inset-0 opacity-[0.02] pointer-events-none"
                style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '64px 64px' }} />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1000px] h-[1000px] bg-blue-500/5 rounded-full blur-[120px] pointer-events-none opacity-40" />

            {/* ─── CENTERED CONSOLE — Authentication Module ─── */}
            <motion.div 
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="w-full max-w-[400px] z-10 px-6"
            >
                <div className="flex flex-col items-center mb-10">
                    <div className="flex items-center justify-center w-14 h-14 bg-zinc-900 border border-zinc-800 shadow-lg mb-5 rounded-2xl">
                        <Image src="/logo-cniap-icon.svg" alt="CNIAP" width={32} height={32} />
                    </div>
                    <h1 className="text-3xl font-black text-zinc-100 tracking-tighter leading-none mb-2.5">CNIAP</h1>
                    <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.25em] opacity-80">Unified Core Management Plane</p>
                </div>

                <div className="bg-[#0a0a0a] border border-zinc-800 rounded-2xl p-8 shadow-[0_10px_14px_-10px_rgba(0,0,0,0.8)] relative overflow-hidden">
                    {/* Architectural top edge highlight */}
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-white/10" />

                    {/* Form header */}
                    <div className="mb-6">
                        <h2 className="text-lg font-semibold text-zinc-100 tracking-tight">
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
                                    <Label htmlFor="identifier" className="text-[11px] font-medium text-zinc-400 mb-1.5 block">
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
                                                // eslint-disable-next-line react-hooks/immutability
                                                window.location.href = "/api/v1/auth/saml/login";
                                            }
                                        }}
                                        className={`block w-full h-[44px] bg-[#050505] border ${error ? 'border-red-500/40 focus:border-red-500' : 'border-zinc-800 focus:border-blue-500'} text-zinc-100 ${error ? 'caret-red-500' : 'caret-blue-500'} rounded-lg px-4 focus:outline-none focus:ring-1 ${error ? 'focus:ring-red-500/10' : 'focus:ring-blue-500/20'} transition-all placeholder:text-zinc-700 text-sm font-mono`}
                                        placeholder="user@organization.id"
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <Label htmlFor="password" className="text-[11px] font-medium text-zinc-400">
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
                                            className={`block w-full h-[44px] bg-[#050505] border ${error ? 'border-red-500/40 focus:border-red-500' : 'border-zinc-700 focus:border-blue-500'} text-zinc-100 ${error ? 'caret-red-400' : 'caret-blue-500'} rounded-lg px-4 focus:outline-none focus:ring-1 ${error ? 'focus:ring-red-400/10' : 'focus:ring-blue-500/20'} transition-all placeholder:text-zinc-700 text-sm font-mono`}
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
                                        <p className="text-[9px] font-bold text-amber-500/80 uppercase tracking-widest mt-2 flex items-center gap-1">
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
                                            className="mb-4 p-4 bg-red-950/20 border border-red-500/30 rounded-xl flex gap-3 shadow-[0_4px_20px_-4px_rgba(239,68,68,0.2)]"
                                        >
                                            <div className="p-1.5 bg-red-500/20 rounded-lg shrink-0 h-fit">
                                                <AlertCircle className="w-4 h-4 text-red-400" strokeWidth={2.5} />
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-sm font-bold text-red-50 leading-none" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>{error.message}</p>
                                                {error.suggestion && <p className="text-[11px] text-red-300/80 leading-relaxed font-medium">{error.suggestion}</p>}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <Button
                                    type="submit"
                                    disabled={isSubmitting || !identifier || !password}
                                    className="w-full h-[46px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-sm transition-all shadow-lg active:scale-[0.98] disabled:opacity-40"
                                >
                                    {isSubmitting ? "Signing in..." : "Sign in"}
                                </Button>

                                <div className="pt-6 flex flex-col items-center gap-4">
                                    <div className="flex items-center gap-4 w-full">
                                        <div className="h-px bg-zinc-800/60 flex-1" />
                                        <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-[0.2em]">Platform SSO</span>
                                        <div className="h-px bg-zinc-800/60 flex-1" />
                                    </div>
                                    
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsSubmitting(true);
                                            // eslint-disable-next-line react-hooks/immutability
                                            window.location.href = "/api/v1/auth/saml/login";
                                        }}
                                        className="w-full h-11 bg-zinc-950/40 border border-zinc-800 hover:border-zinc-600 text-zinc-300 hover:text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 hover:bg-zinc-800/50"
                                    >
                                        <Server size={14} className="text-zinc-500" />
                                        Continue with SSO
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowForgotModal(true)}
                                        className="text-[11px] font-medium text-zinc-500 hover:text-zinc-300 transition-colors mt-1"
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
                                                className="w-10 h-12 text-center text-lg font-bold font-mono bg-zinc-900 border border-zinc-700 rounded-lg focus:border-zinc-300 outline-none transition-all text-zinc-100"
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
                                    <p className="text-[10px] text-zinc-400 text-center uppercase tracking-widest">
                                        Enter 6-digit authenticator code
                                    </p>
                                </div>

                                <Button
                                    type="submit"
                                    disabled={isSubmitting || otpValues.some(v => !v)}
                                    className="w-full h-[44px] bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold text-sm transition-all shadow-[0_0_20px_rgba(37,99,235,0.2)] disabled:opacity-50"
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
                        <div className="h-px w-8 bg-zinc-800" />
                        <span className="text-[10px] font-semibold text-zinc-300 tracking-wide">CNIAP Core Infrastructure</span>
                        <div className="h-px w-8 bg-zinc-800" />
                    </div>
                    <div className="flex items-center gap-8">
                        <button onClick={() => setInfoModal({ open: true, type: 'legal' })} className="text-[10px] font-medium text-zinc-400 hover:text-zinc-100 transition-colors tracking-wide">Legal Framework</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'privacy' })} className="text-[10px] font-medium text-zinc-400 hover:text-zinc-100 transition-colors tracking-wide">Privacy Protocol</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'support' })} className="text-[10px] font-medium text-zinc-400 hover:text-zinc-100 transition-colors tracking-wide">NOC Support</button>
                    </div>
                </div>
            </motion.div>

            {/* ─── PERIPHERAL INTELLIGENCE — Edges ─── */}
            
            <div className="absolute bottom-8 left-8 z-20 flex flex-col gap-2">
                <div className="flex items-center gap-4 font-mono text-[10px] tabular-nums">
                    <span className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.4)] ${apiStatus === 'ONLINE' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
                        <span className="text-zinc-300 uppercase font-bold tracking-widest">API:{apiStatus}</span>
                        <span className="text-zinc-500">/ {telemetry.latency}ms</span>
                    </span>
                    <span className="text-zinc-700">|</span>
                    <span className="flex items-center gap-1.5">
                        <Server className="w-3 h-3 text-zinc-500" />
                        <span className="text-zinc-400 uppercase tracking-widest">Auth:NODE-01</span>
                    </span>
                </div>
                <div className="text-[9px] font-mono text-zinc-500 uppercase tracking-[0.4em]">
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
                            className="relative w-full max-w-[400px] bg-[#111113] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden p-8"
                        >
                            <div className="flex items-center gap-3 mb-6">
                                <div className="p-2 bg-zinc-900 rounded-lg border border-zinc-800">
                                    <UserCog className="w-5 h-5 text-zinc-400" />
                                </div>
                                <h3 className="text-lg font-semibold text-zinc-100 tracking-tight">Credential Recovery</h3>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-lg">
                                    <h4 className="text-[11px] font-bold text-zinc-300 uppercase tracking-widest mb-2">Standard Protocol</h4>
                                    <p className="text-sm text-zinc-300 leading-relaxed">
                                        Automated recovery is restricted. Please contact the <span className="text-zinc-100">Network Operations Center</span> or your immediate supervisor to initiate a manual identity verification.
                                    </p>
                                </div>
                                <Button
                                    onClick={() => setShowForgotModal(false)}
                                    className="w-full h-11 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-lg font-bold text-[11px] uppercase tracking-widest"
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
                            className="relative w-full max-w-[500px] bg-[#111113] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden p-10"
                        >
                            <h3 className="text-lg font-bold text-zinc-100 uppercase tracking-widest mb-6">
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
                                        <p>Emergency Line: <span className="text-zinc-100">+62 123-4567-890</span></p>
                                        <p>Email: <span className="text-zinc-100">noc@politala.ac.id</span></p>
                                        <p>Support Ticket: <span className="text-zinc-100">https://support.campus.id</span></p>
                                    </>
                                )}
                            </div>
                            
                            <Button
                                onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                                className="w-full h-11 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-lg font-bold text-[11px] uppercase tracking-widest mt-8"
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

