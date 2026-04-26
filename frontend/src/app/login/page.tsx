/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║ CNIAP ENTERPRISE - MISSION CRITICAL AUTHENTICATION GATEWAY                     ║
 * ║ Version: 2.3.1                                                                 ║
 * ║ Release Date: April 2026                                                       ║
 * ║                                                                                ║
 * ║ [MAINTENANCE NOTICE]                                                           ║
 * ║ This file uses explicit rgba() and decimal opacities for engine stability.     ║
 * ║ DO NOT revert to Tailwind shorthand (e.g. /50) to avoid color-mix errors.      ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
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
    const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';

    useEffect(() => {
        /**
         * Monitor CapsLock state for improved UX in secure credential entry.
         */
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

        // Performance Optimization: Artificial delay ensures visual feedback for sub-100ms networks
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

    if (user && !loading) return null; // Logic: Redirect handled by AuthContext

    return (
        <main 
            className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-[#020617] text-slate-50 selection:bg-[rgba(6,182,212,0.3)]" 
            style={{ colorScheme: 'dark' }}
        >

            {/* === CINEMATIC BACKGROUND ENGINE === */}
            <div className="fixed inset-0 z-0">
                {/* Mesh Gradient Base - Primary Ambient Layer */}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.10),transparent_36%),linear-gradient(180deg,#020617_0%,#020617_62%,#030712_100%)]" />
                
                {/* Floating Orbs - Depth & Perspective Layer */}
                <motion.div 
                    animate={{ 
                        x: [0, 100, -50, 0], 
                        y: [0, -100, 50, 0],
                        scale: [1, 1.2, 0.9, 1] 
                    }}
                    transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                    className="absolute top-[-10%] left-[-10%] w-[800px] h-[800px] bg-[rgba(79,70,229,0.15)] rounded-full blur-[140px]" 
                />
                <motion.div 
                    animate={{ 
                        x: [0, -120, 80, 0], 
                        y: [0, 150, -100, 0],
                        scale: [1, 0.8, 1.1, 1] 
                    }}
                    transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
                    className="absolute bottom-[-15%] right-[-10%] w-[700px] h-[700px] bg-[rgba(8,145,178,0.15)] rounded-full blur-[120px]" 
                />
                <motion.div 
                    animate={{ opacity: [0.08, 0.15, 0.08] }}
                    transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(14,165,233,0.15),transparent_60%)]" 
                />

                {/* Grid Overlay - Technical Infrastructure Layer */}
                <div
                    className="absolute inset-0 bg-[linear-gradient(to_right,rgba(30,41,59,0.5)_1px,transparent_1px),linear-gradient(to_bottom,rgba(30,41,59,0.5)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_85%_70%_at_50%_50%,#000,transparent)]"
                    style={{ opacity: 0.07 }}
                />

                {/* Noise/Particle Grain - Visual Texture */}
                <div 
                    className="absolute inset-0"
                    style={{
                        opacity: 0.05,
                        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
                        backgroundRepeat: 'repeat',
                    }}
                />
            </div>

            {/* === INTERFACE CONTENT === */}
            <div className="relative z-10 w-full max-w-[450px] px-6">

                {/* Brand Identity Header */}
                <div className="text-center mb-9 space-y-5">
                    <motion.div
                        initial={{ y: -30, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                        className="relative inline-flex group"
                    >
                        {/* Interactive Aura */}
                        <motion.div
                            animate={{ 
                                scale: [1, 1.15, 1],
                                opacity: [0.4, 0.6, 0.4]
                            }}
                            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                            className="absolute inset-0 bg-[rgba(6,182,212,0.3)] blur-[45px] rounded-full"
                        />
                        <div className="relative bg-[rgba(2,6,23,0.6)] backdrop-blur-3xl border border-[rgba(255,255,255,0.1)] p-5 rounded-3xl shadow-[0_0_60px_-15px_rgba(0,0,0,0.6)] ring-1 ring-[rgba(255,255,255,0.1)] group-hover:ring-[rgba(6,182,212,0.4)] transition-all duration-700">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img 
                                src="/cniap/logo-cniap-icon.svg" 
                                alt="CNIAP" 
                                width={48} 
                                height={48}
                                className="drop-shadow-[0_0_20px_rgba(34,211,238,0.5)] group-hover:scale-110 group-hover:rotate-3 transition-transform duration-700 ease-out" 
                            />
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3, duration: 1, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-4"
                    >
                        <h1 className="text-4xl font-extrabold tracking-[-0.04em] text-white">
                            {mfaChallenge ? "Identity Verification" : "CNIAP"}
                        </h1>
                        <div className="flex flex-col items-center gap-2">
                             <p className="mx-auto max-w-sm text-sm font-medium leading-relaxed text-[rgba(148,163,184,0.8)]">
                                Enterprise access for authorized administrators.
                            </p>
                            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.1)] backdrop-blur-md">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                                <span className="text-[8px] font-bold text-[rgba(52,211,153,0.9)] uppercase tracking-widest">Network Operational</span>
                            </div>
                        </div>
                    </motion.div>
                </div>

                {/* Master Authentication Form */}
                <motion.div
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                >
                    <Card className="border-[rgba(255,255,255,0.05)] bg-[rgba(2,6,23,0.85)] backdrop-blur-3xl shadow-[0_32px_100px_rgba(0,0,0,0.8)] ring-1 ring-[rgba(255,255,255,0.1)] overflow-hidden relative group/card">

                        {/* Visual Depth Accents */}
                        <div className="absolute -top-12 -right-12 w-32 h-32 bg-[rgba(6,182,212,0.1)] blur-[80px] rounded-full pointer-events-none group-hover/card:bg-[rgba(6,182,212,0.15)] transition-colors duration-1000" />
                        <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-[rgba(79,70,229,0.1)] blur-[80px] rounded-full pointer-events-none group-hover/card:bg-[rgba(79,70,229,0.15)] transition-colors duration-1000" />

                        {/* Real-time Processing Indicator */}
                        {isSubmitting && (
                            <motion.div
                                className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent z-50"
                                initial={{ x: "-100%" }}
                                animate={{ x: "100%" }}
                                transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                            />
                        )}

                        <CardContent className="p-8 pt-9">
                            <form onSubmit={handleSubmit} className="space-y-6">

                                {/* Global Messaging Channel */}
                                <AnimatePresence mode="wait">
                                    {error && (
                                        <motion.div
                                            id="login-error"
                                            initial={{ x: -10, opacity: 0 }}
                                            animate={{ x: [0, -5, 5, -5, 5, 0], opacity: 1 }}
                                            exit={{ scale: 0.95, opacity: 0 }}
                                            transition={{ duration: 0.4 }}
                                            role="alert"
                                            aria-live="assertive"
                                            className="bg-[rgba(244,63,94,0.15)] border border-[rgba(251,113,133,0.2)] rounded-2xl p-4 flex gap-4 overflow-hidden shadow-[0_8px_20px_-6px_rgba(244,63,94,0.2)]"
                                        >
                                            <div className="flex-shrink-0 w-10 h-10 bg-[rgba(244,63,94,0.2)] rounded-xl flex items-center justify-center border border-[rgba(244,63,94,0.2)]">
                                                <AlertCircle className="w-5 h-5 text-rose-400" />
                                            </div>
                                            <div className="space-y-1 py-0.5">
                                                <p className="text-sm text-[rgba(255,241,242,0.95)] font-bold tracking-tight">{error.message}</p>
                                                {error.suggestion && <p className="text-xs text-[rgba(254,205,211,0.6)] font-medium">{error.suggestion}</p>}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {mfaChallenge ? (
                                    <div className="space-y-7">
                                        <div className="flex justify-center gap-3">
                                            {otpValues.map((digit, idx) => (
                                                <input
                                                    key={idx}
                                                    id={`otp-${idx}`}
                                                    type="text"
                                                    maxLength={1}
                                                    className="w-12 h-16 text-center text-2xl font-black font-mono bg-[rgba(2,6,23,0.6)] border border-[rgba(255,255,255,0.1)] rounded-2xl focus:border-[rgba(34,211,238,0.5)] focus:ring-[10px] focus:ring-[rgba(6,182,212,0.1)] outline-none transition-all duration-300 text-cyan-400 placeholder:text-slate-800"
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
                                        <div className="flex flex-col items-center gap-2">
                                            <p className="text-center text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">Secondary Verification Required</p>
                                            <div className="h-px w-12 bg-gradient-to-r from-transparent via-slate-700 to-transparent" />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        {/* Identity Control */}
                                         <div className="space-y-3 group">
                                            <div className="flex justify-between items-center px-1">
                                                <Label htmlFor="login-username" className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] group-focus-within:text-cyan-300 transition-all duration-300">Authentication Identity</Label>
                                            </div>
                                                 <div className="relative group/input">
                                                      <Input
                                                          id="login-username"
                                                          name="username"
                                                          type="text"
                                                          autoComplete="username"
                                                          data-testid="login-username"
                                                          aria-invalid={!!error}
                                                          aria-describedby={error ? "login-error" : undefined}
                                                          value={username}
                                                          onChange={e => setUsername(e.target.value)}
                                                          className="bg-[rgba(2,6,23,0.7)] border-[rgba(255,255,255,0.05)] focus:border-[rgba(6,182,212,0.4)] focus:ring-[18px] focus:ring-[rgba(6,182,212,0.05)] h-14 pl-5 text-[15px] text-slate-100 placeholder:text-slate-500 backdrop-blur-3xl transition-all duration-500 rounded-2xl shadow-2xl"
                                                          placeholder="admin_core"
                                                          autoFocus
                                                      />
                                                      <div
                                                          className="absolute right-5 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-[rgba(6,182,212,0.05)] border border-[rgba(34,211,238,0.1)] transition-all duration-500 group-focus-within/input:bg-[rgba(6,182,212,0.1)] group-focus-within/input:scale-110 group-focus-within/input:border-[rgba(34,211,238,0.2)]"
                                                      >
                                                          <Fingerprint className="w-4 h-4 text-[rgba(6,182,212,0.6)] group-focus-within/input:text-cyan-400 transition-colors" />
                                                      </div>
                                                  </div>
                                                 <p className="px-1 text-[9px] font-black text-slate-700 uppercase tracking-widest">Enterprise Identity Protocol</p>
                                        </div>

                                        {/* Security Credential Entry */}
                                        <div className="space-y-3 group">
                                            <div className="flex justify-between items-center px-1">
                                                <Label htmlFor="login-password" className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] group-focus-within:text-cyan-300 transition-all duration-300">Access Credentials</Label>
                                                <button type="button" onClick={() => setShowRestrictedInfo(true)} className="text-[9px] text-slate-500 hover:text-cyan-300 transition-all duration-300 font-black tracking-[0.2em] uppercase">Emergency</button>
                                            </div>
                                            <div className="relative group/input">
                                                 <Input
                                                     key="login-password-input"
                                                     id="login-password"
                                                     name="password"
                                                     type={showPassword ? "text" : "password"}
                                                     autoComplete="current-password"
                                                     data-testid="login-password"
                                                     aria-invalid={!!error}
                                                     aria-describedby={error ? "login-error" : undefined}
                                                     value={password}
                                                     onChange={e => {
                                                         setPassword(e.target.value);
                                                         if (error) setError(null);
                                                     }}
                                                     className="bg-[rgba(2,6,23,0.7)] border-[rgba(255,255,255,0.05)] focus:border-[rgba(6,182,212,0.4)] focus:ring-[18px] focus:ring-[rgba(6,182,212,0.05)] h-14 pl-5 pr-12 text-[15px] text-slate-100 placeholder:text-slate-500 backdrop-blur-3xl transition-all duration-500 rounded-2xl shadow-2xl selection:bg-[rgba(6,182,212,0.3)]"
                                                     placeholder="••••••••••••"
                                                     disabled={isSubmitting}
                                                     spellCheck={false}
                                                 />
                                                 <button 
                                                     type="button" 
                                                     tabIndex={-1}
                                                     onClick={() => setShowPassword(!showPassword)} 
                                                     className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-cyan-400 transition-all duration-500 z-10 hover:scale-110 active:scale-90"
                                                 >
                                                     {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                                                 </button>
                                             </div>
                                             <div className="flex justify-between items-center px-1">
                                                 <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Enterprise Security</p>
                                                 {password.length > 0 && (
                                                     <div className="flex gap-1">
                                                         {[1, 2, 3, 4].map((i) => (
                                                             <div 
                                                                 key={i} 
                                                                 className={`h-1 w-4 rounded-full transition-all duration-500 ${
                                                                     i <= (password.length > 12 ? 4 : password.length > 8 ? 3 : 2) 
                                                                     ? 'bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.5)]' 
                                                                     : 'bg-[rgba(255,255,255,0.1)]'
                                                                 }`} 
                                                             />
                                                         ))}
                                                     </div>
                                                 )}
                                             </div>
                                            {capsLockOn && (
                                                <div className="flex items-center gap-1.5 text-amber-500 text-[10px] font-bold pt-1 pl-1 animate-pulse">
                                                    <AlertCircle size={10} /> CAPS LOCK ON
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="flex items-center justify-between rounded-xl border border-[rgba(255,255,255,0.1)] bg-[rgba(2,6,23,0.25)] px-3 py-2.5 text-[11px] text-slate-400">
                                    <span className="uppercase tracking-[0.12em]">Managed Session</span>
                                    <span className="text-[rgba(203,213,225,0.9)]">Monitored and Logged</span>
                                </div>

                                <Button
                                    type="submit"
                                    data-testid="login-submit"
                                    disabled={isSubmitting}
                                    aria-busy={isSubmitting}
                                    className="relative w-full h-14 overflow-hidden rounded-2xl border border-[rgba(34,211,238,0.2)] bg-[linear-gradient(135deg,#0ea5e9_0%,#0284c7_50%,#0369a1_100%)] text-white font-bold shadow-[0_12px_30px_-12px_rgba(14,165,233,0.5)] ring-1 ring-[rgba(255,255,255,0.1)] transition-all duration-400 hover:-translate-y-0.5 hover:scale-[1.01] hover:shadow-[0_20px_40px_-12px_rgba(14,165,233,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(103,232,249,0.4)] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:brightness-90 disabled:saturate-75 border-0 flex items-center justify-center gap-3 group"
                                >
                                    {/* Kinetic Feedback Layer */}
                                    <motion.div
                                        animate={{ x: ['-100%', '200%'] }}
                                        transition={{ duration: 4, repeat: Infinity, ease: "linear", repeatDelay: 2 }}
                                        className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.1)] to-transparent skew-x-[-20deg] pointer-events-none"
                                    />
                                    
                                    <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[rgba(255,255,255,0.35)]" style={{ opacity: 0.7 }} />
                                    <span aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.12),transparent_62%)]" />
                                    
                                    {isSubmitting ? (
                                        <div className="relative flex items-center gap-4">
                                            <div className="flex gap-1.5">
                                                {[0, 1, 2].map((i) => (
                                                    <motion.div
                                                        key={i}
                                                        animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                                                        transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.1 }}
                                                        className="w-1.5 h-1.5 bg-white rounded-full"
                                                    />
                                                ))}
                                            </div>
                                            <span className="text-[11px] font-black uppercase tracking-[0.3em]">Processing</span>
                                        </div>
                                    ) : (
                                        <div className="relative flex items-center gap-3">
                                            <span className="text-xs font-black uppercase tracking-[0.22em]">{mfaChallenge ? "Authorize Access" : "Initiate System"}</span>
                                            <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform duration-500 ease-out" />
                                        </div>
                                    )}
                                </Button>
                            </form>
                        </CardContent>

                        <CardFooter className="py-4 bg-[rgba(2,6,23,0.35)] border-t border-[rgba(255,255,255,0.1)] justify-center">
                            <div className="flex items-center gap-2 text-[10px] font-medium tracking-widest text-[rgba(148,163,184,0.85)] uppercase">
                                <Lock size={10} className={isSecure ? "text-emerald-500" : "text-amber-500"} />
                                {isSecure ? "End-to-End Encrypted" : "Local Connection"}
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>

                {/* Secure Footer Channel */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                    className="mt-10 flex flex-col items-center gap-4"
                >
                    <div className="flex items-center gap-4 text-[9px] font-black text-slate-600 uppercase tracking-[0.3em]">
                        <button className="hover:text-cyan-500 transition-colors">Privacy Protocol</button>
                        <span className="w-1 h-1 bg-slate-800 rounded-full" />
                        <button className="hover:text-cyan-500 transition-colors">Terms of Access</button>
                    </div>
                    {/* [RELEASE] Keep the visible version label aligned with the shared release constant. */}
                    <p className="text-[10px] text-slate-700 font-mono tracking-[0.2em]">v{APP_VERSION}</p>
                </motion.div>
            </div>

            {/* Emergency Protocols Overlay */}
            <AnimatePresence>
                {showRestrictedInfo && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6"
                        >
                            <div className="text-center mb-6">
                                <div className="mx-auto w-12 h-12 bg-[rgba(244,63,94,0.1)] rounded-full flex items-center justify-center mb-4 border border-[rgba(244,63,94,0.2)]">
                                    <ShieldCheck className="w-6 h-6 text-rose-500" />
                                </div>
                                <h3 className="text-lg font-bold text-white mb-2">Restricted Access</h3>
                                <p className="text-sm text-slate-400">Authorized personnel only. All access attempts are monitored and logged.</p>
                            </div>
                            <Button onClick={() => setShowRestrictedInfo(false)} variant="outline" className="w-full border-slate-700 hover:bg-slate-800 text-slate-300">Close Protocol</Button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </main>
    );
}