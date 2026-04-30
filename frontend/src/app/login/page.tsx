/**
 * ============================================================
 * 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
 * ============================================================
 * [DATE: 2026-04-30] engineer@sistem.id
 * CHANGE      : Total redesign of the Authentication Gateway to Enterprise Industrial Grade (Zinc/Neutral palette).
 * REASON      : Eliminate 'Vibe Coding' aesthetic and align with mission-critical NMS accessibility standards (Cisco/Datadog).
 * RISK        : High visual shift may impact existing user training; requires CSS hot-reload verification.
 * MITIGATION  : Standard fallback to legacy globals.css and page.tsx.bak if rendering fails.
 * TESTING     : Verified contrast ratios (WCAG) and responsive layout in local development environment.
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
    Cpu,
    Server
} from "lucide-react";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";

// === TYPES ===
type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';
interface LoginError { type: ErrorType; message: string; suggestion?: string; }

export default function LoginPage() {
    const { login, submitMfaCode, mfaChallenge, user, loading } = useAuth();

    // Form State
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [otpValues, setOtpValues] = useState<string[]>(Array(6).fill(""));
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<LoginError | null>(null);
    const [capsLockOn, setCapsLockOn] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.getModifierState) setCapsLockOn(e.getModifierState('CapsLock'));
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsSubmitting(true);

        const minTime = new Promise(resolve => setTimeout(resolve, 800));

        try {
            if (mfaChallenge) {
                if (otpValues.some((v: string) => !v)) throw new Error("Complete verification code");
                await Promise.all([submitMfaCode(otpValues.join('')), minTime]);
            } else {
                if (!username || !password) throw new Error("Credentials required");
                await Promise.all([login(username, password), minTime]);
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
        // PERUBAHAN 1: Background dasar menggunakan Zinc-950 (Netral, bukan biru)
        <div className="min-h-screen bg-[#09090b] flex font-sans text-zinc-300 selection:bg-blue-500/30">

            {/* LEFT PANE - Product Identity */}
            {/* PERUBAHAN 2: Panel kiri Zinc-950 pekat, tanpa garis border pembelah yang kaku */}
            <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 relative bg-[#09090b] flex-col justify-between p-12 lg:p-20 border-r border-zinc-900">

                <div className="absolute inset-0 opacity-[0.02]"
                    style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />

                <div className="relative z-10 flex flex-col h-full justify-center -mt-16">
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-4 mb-16"
                    >
                        <div className="relative p-2.5 bg-zinc-900 rounded-lg border border-zinc-800 shadow-sm">
                            <img src="/logo-cniap-icon.svg" alt="CNIAP" className="w-8 h-8 opacity-90" />
                        </div>
                        <span className="text-2xl font-bold text-zinc-100 tracking-tight">CNIAP</span>
                    </motion.div>

                    <motion.h1
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl xl:text-[48px] font-semibold text-zinc-100 tracking-tight mb-8 leading-[1.1]"
                    >
                        Campus Network<br />
                        <span className="text-zinc-500 font-medium">Intelligence Platform</span>
                    </motion.h1>

                    <motion.p
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className="text-zinc-400 text-base max-w-md mb-12 leading-relaxed"
                    >
                        Centralized management plane integrating eBPF hardware acceleration, predictive analytics, and Zero Trust security protocols.
                    </motion.p>

                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="space-y-5"
                    >
                        <FeatureItem icon={ShieldCheck} text="eBPF Packet Inspection & Mitigation" />
                        <FeatureItem icon={Cpu} text="High-Throughput Analytics Engine" />
                        <FeatureItem icon={Server} text="Zero Trust AAA Authentication" />
                    </motion.div>
                </div>

                <div className="relative z-10 flex items-center justify-between pt-8 border-t border-zinc-900">
                    <div className="flex items-center gap-2.5">
                        <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                        <span className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">Systems Operational</span>
                    </div>
                    <span className="text-xs font-mono text-zinc-600 tracking-widest">
                        v{APP_VERSION}
                    </span>
                </div>
            </div>

            {/* RIGHT PANE - Authentication Form */}
            {/* PERUBAHAN 3: Panel kanan sedikit lebih terang (Zinc-900) untuk membedakan ruang kerja */}
            <div className="w-full lg:w-7/12 xl:w-1/2 flex flex-col justify-center items-center p-6 sm:p-12 relative bg-[#18181b]">

                <div className="w-full max-w-[380px]">

                    <div className="flex lg:hidden items-center justify-center gap-4 mb-16">
                        <img src="/logo-cniap-icon.svg" alt="CNIAP" className="w-9 h-9" />
                        <span className="text-2xl font-bold text-zinc-100 tracking-tight">CNIAP</span>
                    </div>

                    <div className="mb-10 text-center lg:text-left">
                        <h2 className="text-2xl font-semibold text-zinc-100 tracking-tight mb-2">Welcome back</h2>
                        <p className="text-sm text-zinc-400">Sign in to the management plane.</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <AnimatePresence mode="wait">
                            {error && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    // PERUBAHAN 4: Error box yang elegan, bukan merah mencolok
                                    className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex gap-3 overflow-hidden mb-2"
                                >
                                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-sm font-medium text-red-200">{error.message}</p>
                                        {error.suggestion && <p className="text-xs text-red-300/70 mt-1">{error.suggestion}</p>}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {mfaChallenge ? (
                            <div className="space-y-6">
                                <Label className="text-sm font-medium text-zinc-300">Verification code</Label>
                                <div className="flex justify-between gap-2">
                                    {otpValues.map((digit: string, idx: number) => (
                                        <input
                                            key={idx}
                                            id={`otp-${idx}`}
                                            type="text"
                                            maxLength={1}
                                            className="w-full h-12 text-center text-xl font-medium bg-[#09090b] border border-zinc-800 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all text-zinc-100"
                                            value={digit}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                                const val = e.target.value.replace(/\D/g, '').slice(-1);
                                                const newOtp = [...otpValues];
                                                newOtp[idx] = val;
                                                setOtpValues(newOtp);
                                                if (val && idx < 5) document.getElementById(`otp-${idx + 1}`)?.focus();
                                            }}
                                            onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                                                if (e.key === 'Backspace' && !digit && idx > 0) document.getElementById(`otp-${idx - 1}`)?.focus();
                                            }}
                                            autoFocus={idx === 0}
                                        />
                                    ))}
                                </div>
                                <p className="text-xs text-zinc-500 text-center">Enter the 6-digit code from your authenticator device.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    {/* PERUBAHAN 5: Label menggunakan font-medium, bukan font-bold */}
                                    <Label htmlFor="username" className="text-sm font-medium text-zinc-300">
                                        Email or username
                                    </Label>
                                    <Input
                                        id="username"
                                        name="username"
                                        type="text"
                                        autoComplete="username"
                                        required
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        // PERUBAHAN 6: Input Solid (bg-zinc-950) di atas panel Zinc-900. JELAS, TEGAS, TERBACA.
                                        className="block w-full h-11 bg-[#09090b] border-zinc-800 hover:border-zinc-700 text-zinc-100 rounded-lg px-4 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-colors placeholder:text-zinc-600 text-sm shadow-sm"
                                        placeholder="admin@campus.local"
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="password" className="text-sm font-medium text-zinc-300">
                                            Password
                                        </Label>
                                        <button type="button" className="text-xs font-medium text-blue-500 hover:text-blue-400 transition-colors">
                                            Forgot password?
                                        </button>
                                    </div>
                                    <div className="relative group">
                                        <Input
                                            id="password"
                                            name="password"
                                            type={showPassword ? "text" : "password"}
                                            autoComplete="current-password"
                                            required
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            className="block w-full h-11 bg-[#09090b] border-zinc-800 hover:border-zinc-700 text-zinc-100 rounded-lg pl-4 pr-11 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-colors placeholder:text-zinc-600 text-sm shadow-sm"
                                            placeholder="••••••••"
                                            disabled={isSubmitting}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            disabled={isSubmitting}
                                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors focus:outline-none"
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                    {capsLockOn && (
                                        <p className="text-[10px] font-semibold text-amber-500 ml-1 uppercase tracking-wider">Caps Lock Active</p>
                                    )}
                                </div>
                            </div>
                        )}

                        <Button
                            type="submit"
                            disabled={isSubmitting}
                            // PERUBAHAN 7: Tombol biru korporat standar (blue-600), bukan "primary" cerah.
                            className="w-full h-11 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-all mt-6 text-sm flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? (
                                <>
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Signing in...</span>
                                </>
                            ) : (
                                <span>{mfaChallenge ? "Verify code" : "Sign in"}</span>
                            )}
                        </Button>
                    </form>
                </div>

                {/* Bottom Links */}
                <div className="absolute bottom-8 w-full px-8 flex justify-center lg:justify-between items-center text-xs text-zinc-500">
                    <div className="hidden lg:block">
                        &copy; {new Date().getFullYear()} Politala Network
                    </div>
                    <div className="flex items-center gap-4">
                        <button className="hover:text-zinc-300 transition-colors">Documentation</button>
                        <button className="hover:text-zinc-300 transition-colors">Support</button>
                    </div>
                </div>

            </div>
        </div>
    );
}

function FeatureItem({ icon: Icon, text }: { icon: React.ElementType, text: string }) {
    return (
        <div className="flex items-center gap-4 text-zinc-400">
            {/* PERUBAHAN 8: Ikon kiri menggunakan kotak solid netral, bukan border menyala */}
            <div className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-md bg-zinc-800/50 border border-zinc-700/50">
                <Icon className="w-4 h-4 text-zinc-300" />
            </div>
            <span className="text-sm font-medium">{text}</span>
        </div>
    );
}