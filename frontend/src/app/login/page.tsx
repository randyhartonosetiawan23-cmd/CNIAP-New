"use client";

/**
 * CNIAP Enterprise Login v10.0 (Masterpiece Edition)
 * "The Void" - Deep immersion, seamless animation, zero-latency feel.
 */

import { useAuth } from "@/context/AuthContext";
import { Eye, EyeOff, ShieldCheck, Lock, AlertCircle, ArrowRight, Fingerprint, Activity } from "lucide-react";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardFooter } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

// === TYPES ===
type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';
interface LoginError { type: ErrorType; message: string; suggestion?: string; }

// === CONFIG ===
// ERROR_CONFIG removed as it was redundant with local error handling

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
    const [showRestrictedInfo, setShowRestrictedInfo] = useState(false);

    // Environment Check
    const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';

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

        // Simulated delay for "smoothness" feel if network is too fast
        const minTime = new Promise(resolve => setTimeout(resolve, 600));

        try {
            if (mfaChallenge) {
                if (otpValues.some(v => !v)) throw new Error("Complete the code");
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
                suggestion: "Please verify your credentials"
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (user && !loading) return null; // Redirect handled by AuthContext

    return (
        <main className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-[#020617] text-slate-50 selection:bg-cyan-500/30">

            {/* === CINEMATIC BACKGROUND === */}
            <div className="fixed inset-0 z-0">
                {/* Orbital Gradients */}
                <div className="absolute top-[-20%] left-[-10%] w-[1000px] h-[1000px] bg-indigo-900/20 rounded-full blur-[120px] animate-pulse-slow" />
                <div className="absolute bottom-[-20%] right-[-10%] w-[800px] h-[800px] bg-cyan-950/20 rounded-full blur-[100px] animate-pulse-slow delay-1000" />

                {/* Cyberpunk Grid */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_50%,#000_60%,transparent_100%)] opacity-[0.15]" />

                {/* Digital Noise */}
                <div className="absolute inset-0 opacity-[0.03] mix-blend-overlay bg-[url('/cniap/noise.png')] pointer-events-none" />
            </div>

            {/* === CONTENT LAYER === */}
            <div className="relative z-10 w-full max-w-[400px] px-6">

                {/* Logo & Branding */}
                <div className="text-center mb-10 space-y-6">
                    <motion.div
                        initial={{ y: -20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                        className="relative inline-flex group"
                    >
                        <div className="absolute inset-0 bg-cyan-500/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                        <div className="relative bg-slate-900/50 backdrop-blur-xl border border-white/10 p-5 rounded-2xl shadow-2xl ring-1 ring-white/5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img 
                                src="/cniap/logo-cniap-icon.svg" 
                                alt="CNIAP" 
                                width={48} 
                                height={48}
                                className="drop-shadow-[0_0_10px_rgba(34,211,238,0.5)]" 
                            />
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ y: 10, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.2, duration: 0.6 }}
                    >
                        <h1 className="text-2xl font-semibold tracking-tight text-white/90">
                            {mfaChallenge ? "Security Check" : "Welcome Back"}
                        </h1>
                        <p className="text-sm text-slate-400 mt-2 font-medium tracking-wide">
                            CAMPUS NETWORK INTELLIGENCE
                        </p>
                    </motion.div>
                </div>

                {/* Login Card */}
                <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.1, duration: 0.4 }}
                >
                    <Card className="border-white/5 bg-slate-900/60 backdrop-blur-xl shadow-2xl shadow-black/80 ring-1 ring-white/5 overflow-hidden">

                        {/* Loading Line */}
                        {isSubmitting && (
                            <motion.div
                                className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent z-50"
                                initial={{ x: "-100%" }}
                                animate={{ x: "100%" }}
                                transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                            />
                        )}

                        <CardContent className="p-8 pt-10">
                            <form onSubmit={handleSubmit} className="space-y-6">

                                <AnimatePresence mode="wait">
                                    {error && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: "auto", opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-3 flex gap-3 overflow-hidden"
                                        >
                                            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                                            <span className="text-sm text-rose-200/90 font-medium">{error.message}</span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {mfaChallenge ? (
                                    <div className="space-y-6">
                                        <div className="flex justify-center gap-3">
                                            {otpValues.map((digit, idx) => (
                                                <input
                                                    key={idx}
                                                    id={`otp-${idx}`}
                                                    type="text"
                                                    maxLength={1}
                                                    className="w-11 h-14 text-center text-xl font-mono bg-slate-950/50 border border-slate-700 rounded-lg focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/10 outline-none transition-all placeholder:text-slate-800"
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
                                        <p className="text-center text-xs text-slate-500">Enter code from your authenticator app</p>
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        {/* Identity Field */}
                                        <div className="space-y-2 group">
                                            <div className="flex justify-between items-center pl-1">
                                                <Label className="text-xs font-semibold text-slate-400 uppercase tracking-wider group-focus-within:text-cyan-400 transition-colors">Identity</Label>
                                            </div>
                                            <div className="relative">
                                                <Input
                                                    id="login-username"
                                                    name="username"
                                                    type="text"
                                                    autoComplete="username"
                                                    data-testid="login-username"
                                                    value={username}
                                                    onChange={e => setUsername(e.target.value)}
                                                    className="bg-slate-950/50 border-slate-700/60 focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/10 h-11 pl-4 text-slate-200"
                                                    placeholder="admin@campus.ac.id"
                                                    autoFocus
                                                />
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md bg-slate-900/50 border border-slate-800 opacity-0 group-focus-within:opacity-100 transition-opacity">
                                                    <Fingerprint className="w-4 h-4 text-slate-500" />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Credentials Field */}
                                        <div className="space-y-2 group">
                                            <div className="flex justify-between items-center pl-1">
                                                <Label className="text-xs font-semibold text-slate-400 uppercase tracking-wider group-focus-within:text-cyan-400 transition-colors">Credentials</Label>
                                                <button type="button" onClick={() => setShowRestrictedInfo(true)} className="text-[10px] text-slate-500 hover:text-cyan-400 transition-colors font-medium">RECOVERY</button>
                                            </div>
                                            <div className="relative">
                                                <Input
                                                    id="login-password"
                                                    name="password"
                                                    type={showPassword ? "text" : "password"}
                                                    autoComplete="current-password"
                                                    data-testid="login-password"
                                                    value={password}
                                                    onChange={e => setPassword(e.target.value)}
                                                    className="bg-slate-950/50 border-slate-700/60 focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/10 h-11 pl-4 pr-10 text-slate-200"
                                                    placeholder="••••••••••••"
                                                />
                                                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                            {capsLockOn && (
                                                <div className="flex items-center gap-1.5 text-amber-500 text-[10px] font-medium pt-1 pl-1">
                                                    <AlertCircle size={10} /> CAPS LOCK ON
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <Button
                                    type="submit"
                                    data-testid="login-submit"
                                    disabled={isSubmitting}
                                    className="w-full h-11 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold rounded-lg shadow-lg shadow-cyan-900/20 transition-all active:scale-[0.98] border-0"
                                >
                                    {isSubmitting ? <Activity className="w-5 h-5 animate-spin" /> : <span className="flex items-center gap-2">{mfaChallenge ? "Verify" : "Sign In"} <ArrowRight className="w-4 h-4 opacity-60" /></span>}
                                </Button>
                            </form>
                        </CardContent>

                        <CardFooter className="py-4 bg-slate-950/30 border-t border-white/5 justify-center">
                            <div className="flex items-center gap-2 text-[10px] font-medium tracking-widest text-slate-600 uppercase">
                                <Lock size={10} className={isSecure ? "text-emerald-500" : "text-amber-500"} />
                                {isSecure ? "End-to-End Encrypted" : "Local Connection"}
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>

                {/* Footer Info */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className="mt-8 text-center"
                >
                    <p className="text-[10px] text-slate-700 font-mono">v9.1.0 • CNIAP ENTERPRISE</p>
                </motion.div>
            </div>

            {/* Restricted Info Modal */}
            <AnimatePresence>
                {showRestrictedInfo && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6"
                        >
                            <div className="text-center mb-6">
                                <div className="mx-auto w-12 h-12 bg-rose-500/10 rounded-full flex items-center justify-center mb-4 border border-rose-500/20">
                                    <ShieldCheck className="w-6 h-6 text-rose-500" />
                                </div>
                                <h3 className="text-lg font-bold text-white mb-2">Restricted Access</h3>
                                <p className="text-sm text-slate-400">Authorized personnel only. All access attempts are monitored and logged.</p>
                            </div>
                            <Button onClick={() => setShowRestrictedInfo(false)} variant="outline" className="w-full border-slate-700 hover:bg-slate-800 text-slate-300">Close</Button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    );
}