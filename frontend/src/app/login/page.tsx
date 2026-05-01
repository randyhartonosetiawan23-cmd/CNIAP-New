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
    ShieldCheck,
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
            setIsSubmitting(true);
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
            const errorMessage = err instanceof Error ? err.message : 'Authentication Failed';
            setError({
                type: 'auth',
                message: errorMessage,
                suggestion: "Please verify your security credentials"
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (user && !loading) return null;

    return (
        <div className="min-h-screen bg-[#09090b] flex items-center justify-center font-sans text-zinc-300 selection:bg-blue-500/30 relative overflow-hidden">
            
            {/* Background Texture & Premium Gradients */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-800/40 via-[#111113] to-[#09090b]" />
            <div className="absolute inset-0 opacity-[0.05] pointer-events-none"
                style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] bg-blue-500/10 rounded-full blur-[150px] pointer-events-none opacity-50" />

            {/* ─── CENTERED CONSOLE — Authentication Module ─── */}
            <motion.div 
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="w-full max-w-[400px] z-10 px-6"
            >
                {/* Brand Identity (Minimal) */}
                <div className="flex flex-col items-center mb-8">
                    <div className="flex items-center justify-center w-10 h-10 bg-zinc-900 rounded-lg border border-zinc-800 shadow-xl mb-4 group hover:border-zinc-700 transition-colors">
                        <Image src="/logo-cniap-icon.svg" alt="CNIAP" width={20} height={20} className="brightness-[1.6]" />
                    </div>
                    <h1 className="text-xl font-bold text-zinc-100 tracking-tight">CNIAP</h1>
                    <p className="text-[11px] font-mono text-zinc-400 uppercase tracking-[0.3em] mt-1">Management Plane</p>
                </div>

                <div className="bg-zinc-900/90 backdrop-blur-2xl border border-zinc-800 rounded-2xl p-8 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.8)] relative overflow-hidden group">
                    {/* Top glass reflection */}
                    <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

                    {/* Form header */}
                    <div className="mb-6">
                        <div className="flex items-center gap-2 mb-3">
                            <ShieldCheck className="w-3.5 h-3.5 text-zinc-500" />
                            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">System Access</span>
                        </div>
                        <h2 className="text-lg font-semibold text-zinc-100 tracking-tight">
                            {step === 'mfa' ? "Verify identity" : "Welcome back"}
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
                                className="space-y-4"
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
                                            
                                            // Immediate HRD detection
                                            const institutionalDomains = ['politala.ac.id', 'campus.id', 'mitra.link'];
                                            const domain = val.split('@')[1];
                                            if (domain && institutionalDomains.includes(domain.toLowerCase())) {
                                                setIsSubmitting(true);
                                                window.location.href = "/api/v1/auth/saml/login";
                                            }
                                        }}
                                        className="block w-full h-[44px] bg-zinc-900 border border-zinc-700 focus:border-zinc-300 text-zinc-100 rounded-lg px-4 focus:outline-none focus:ring-0 transition-all placeholder:text-zinc-600 text-sm font-mono"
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
                                            onChange={(e) => setPassword(e.target.value)}
                                            className="block w-full h-[44px] bg-zinc-900 border border-zinc-700 focus:border-zinc-300 text-zinc-100 rounded-lg px-4 focus:outline-none focus:ring-0 transition-all placeholder:text-zinc-600 text-sm font-mono"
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

                                <Button
                                    type="submit"
                                    disabled={isSubmitting || !identifier || !password}
                                    className="w-full h-[44px] bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold text-sm transition-all shadow-[0_0_20px_rgba(37,99,235,0.2)] disabled:opacity-50"
                                >
                                    {isSubmitting ? "Signing in..." : "Sign in"}
                                </Button>

                                <div className="pt-4 flex flex-col items-center gap-3">
                                    <div className="flex items-center gap-3 w-full">
                                        <div className="h-px bg-zinc-800 flex-1" />
                                        <span className="text-[10px] text-zinc-600 font-medium uppercase tracking-widest">OR</span>
                                        <div className="h-px bg-zinc-800 flex-1" />
                                    </div>
                                    
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsSubmitting(true);
                                            window.location.href = "/api/v1/auth/saml/login";
                                        }}
                                        className="w-full h-11 border border-zinc-700 hover:border-zinc-400 text-zinc-300 hover:text-white rounded-lg font-semibold text-sm transition-all flex items-center justify-center gap-2"
                                    >
                                        <Server size={14} className="text-zinc-500" />
                                        Continue with SSO
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowForgotModal(true)}
                                        className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors mt-1"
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

                    {/* Error Display */}
                    <AnimatePresence>
                        {error && (
                            <motion.div
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 4 }}
                                className="mt-4 p-3 bg-red-500/5 border border-red-500/20 rounded-lg flex gap-3"
                            >
                                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" strokeWidth={1.5} />
                                <div className="space-y-0.5">
                                    <p className="text-[11px] font-bold text-red-400 uppercase tracking-tight">{error.message}</p>
                                    {error.suggestion && <p className="text-[10px] text-red-400/60 leading-tight">{error.suggestion}</p>}
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* Footer Disclaimer */}
                <div className="mt-6 flex flex-col items-center gap-4">
                    <div className="flex items-center gap-3">
                        <div className="h-px w-8 bg-zinc-800" />
                        <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-[0.3em]">Institutional Node</span>
                        <div className="h-px w-8 bg-zinc-800" />
                    </div>
                    <div className="flex items-center gap-6">
                        <button onClick={() => setInfoModal({ open: true, type: 'legal' })} className="text-[9px] text-zinc-400 hover:text-zinc-200 transition-colors uppercase tracking-widest font-mono">Legal</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'privacy' })} className="text-[9px] text-zinc-400 hover:text-zinc-200 transition-colors uppercase tracking-widest font-mono">Privacy</button>
                        <button onClick={() => setInfoModal({ open: true, type: 'support' })} className="text-[9px] text-zinc-400 hover:text-zinc-200 transition-colors uppercase tracking-widest font-mono">Support</button>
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
                    CNIAP Management Plane v{APP_VERSION}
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

