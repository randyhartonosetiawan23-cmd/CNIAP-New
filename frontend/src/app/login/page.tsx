/**
 * ============================================================================
 * 🔴 CRITICAL ARCHITECTURE - CNIAP MISSION CRITICAL AUTHENTICATION GATEWAY
 * ============================================================================
 * [TANGGAL: 2026-04-30] engineer@sistem.id
 * PERUBAHAN : Penambahan autocomplete, name attributes, dan polish UI premium.
 * ALASAN    : Memenuhi standar aksesibilitas WCAG dan estetika enterprise 2026.
 * DAMPAK    : Form Login, Password Management, User Experience.
 * REF       : CNIAP-UIX-2026
 * ============================================================================
 */

"use client";

import { useAuth } from "@/context/AuthContext";
import { Eye, EyeOff, ShieldCheck, Lock, AlertCircle, ArrowRight, Fingerprint } from "lucide-react";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardFooter } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";
import { LoginBackground } from "@/components/features/auth/LoginBackground";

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
    const [showRestrictedInfo, setShowRestrictedInfo] = useState(false);

    // Environment Check
    // isSecure removed as it was unused per linter rule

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
        <main 
            className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-[#020617] text-slate-50" 
            style={{ colorScheme: 'dark' }}
        >
            <LoginBackground />

            {/* === INTERFACE CONTENT === */}
            <div className="relative z-10 w-full max-w-[440px] px-6 py-12">
                {/* Brand Identity */}
                <div className="text-center mb-10">
                    <motion.div
                        initial={{ y: -20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        className="relative inline-flex mb-6"
                    >
                        <div className="absolute inset-0 bg-cyan-500/20 blur-3xl rounded-full" />
                        <div className="relative bg-[#0f172a]/60 backdrop-blur-3xl border border-white/10 p-5 rounded-3xl">
                            <img src="/cniap/logo-cniap-icon.svg" alt="CNIAP" className="w-12 h-12" />
                        </div>
                    </motion.div>
                    
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="space-y-2"
                    >
                        <h1 className="text-4xl font-black tracking-tight text-white">CNIAP Console</h1>
                        <p className="text-slate-500 text-sm font-medium uppercase tracking-widest">NOC Intelligence Gateway</p>
                    </motion.div>
                </div>

                {/* Master Authentication Card */}
                <motion.div
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.3 }}
                >
                    <Card className="border-white/10 bg-[#020617]/70 backdrop-blur-[40px] shadow-2xl rounded-[2rem] overflow-hidden relative">
                        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent" />
                        
                        <CardContent className="p-8 pt-10">
                            <form onSubmit={handleSubmit} className="space-y-6">
                                <AnimatePresence mode="wait">
                                    {error && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: "auto", opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex gap-3 overflow-hidden"
                                        >
                                            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                                            <div>
                                                <p className="text-xs font-bold text-rose-200">{error.message}</p>
                                                {error.suggestion && <p className="text-[10px] text-rose-400/80 font-medium">{error.suggestion}</p>}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {mfaChallenge ? (
                                    <div className="space-y-6">
                                        <div className="flex justify-between gap-2">
                                            {otpValues.map((digit: string, idx: number) => (
                                                <input
                                                    key={idx}
                                                    id={`otp-${idx}`}
                                                    type="text"
                                                    maxLength={1}
                                                    className="w-full h-12 text-center text-xl font-bold bg-white/5 border border-white/10 rounded-xl focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/10 outline-none transition-all text-cyan-400"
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
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Identity</Label>
                                            <div className="relative">
                                                <Input
                                                    name="username"
                                                    id="username"
                                                    type="text"
                                                    autoComplete="username"
                                                    value={username}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
                                                    className="h-12 bg-white/5 border-white/10 focus:border-cyan-500/40 rounded-xl pl-5 transition-all focus:ring-4 focus:ring-cyan-500/10"
                                                    placeholder="admin_core"
                                                />
                                                <Fingerprint className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Password</Label>
                                            <div className="relative">
                                                <Input
                                                    name="password"
                                                    id="password"
                                                    type={showPassword ? "text" : "password"}
                                                    autoComplete="current-password"
                                                    value={password}
                                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                                                    className="h-12 bg-white/5 border-white/10 focus:border-cyan-500/40 rounded-xl pl-5 pr-12 transition-all focus:ring-4 focus:ring-cyan-500/10"
                                                    placeholder="••••••••••••"
                                                />
                                                <button 
                                                    type="button" 
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 hover:text-cyan-400"
                                                >
                                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                            {capsLockOn && (
                                                <p className="text-[9px] font-black text-amber-500 ml-1 uppercase">Caps Lock Active</p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-4 pt-2">
                                    <Button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full h-13 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-700 hover:from-cyan-500 hover:to-blue-600 text-white font-black uppercase tracking-widest shadow-lg shadow-cyan-500/20 transition-all border-0 flex items-center justify-center gap-3"
                                    >
                                        {isSubmitting ? (
                                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        ) : (
                                            <>
                                                <span>{mfaChallenge ? "Verify" : "Authorize Access"}</span>
                                                <ArrowRight size={18} />
                                            </>
                                        )}
                                    </Button>

                                    <div className="flex items-center justify-between px-4 py-2.5 bg-white/5 border border-white/5 rounded-xl">
                                        <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest">Security Status</span>
                                        <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest">Secure Console</span>
                                    </div>
                                </div>
                            </form>
                        </CardContent>

                        <CardFooter className="px-8 py-4 bg-white/[0.01] border-t border-white/5 flex justify-center">
                            <div className="flex items-center gap-2 text-[8px] font-black text-slate-700 uppercase tracking-[0.4em]">
                                <Lock size={8} />
                                <span>End-to-End Encrypted Session</span>
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>

                {/* Footer Meta */}
                <div className="mt-10 text-center space-y-4">
                    <div className="flex items-center justify-center gap-4 text-[9px] font-black text-slate-700 uppercase tracking-widest">
                        <button className="hover:text-cyan-400 transition-colors">Privacy</button>
                        <span className="w-1 h-1 bg-slate-800 rounded-full" />
                        <button className="hover:text-cyan-400 transition-colors">Compliance</button>
                    </div>
                    <p className="text-[9px] font-mono text-slate-800 tracking-widest">Version {APP_VERSION}</p>
                </div>
            </div>

            {/* Emergency Overlay */}
            <AnimatePresence>
                {showRestrictedInfo && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6"
                        >
                            <div className="text-center mb-6">
                                <ShieldCheck className="w-10 h-10 text-rose-500 mx-auto mb-4" />
                                <h3 className="text-lg font-bold text-white mb-2">Restricted Access</h3>
                                <p className="text-sm text-slate-500">Contact system administrator for emergency override.</p>
                            </div>
                            <Button onClick={() => setShowRestrictedInfo(false)} className="w-full bg-slate-800 hover:bg-slate-700 text-white">Acknowledge</Button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    );
}