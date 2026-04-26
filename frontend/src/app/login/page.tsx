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
                {/* Mesh Gradient Base */}
                <div className="absolute inset-0 bg-[#020617]" />
                
                {/* Floating Orbs (Animated) */}
                <motion.div 
                    animate={{ 
                        x: [0, 100, -50, 0], 
                        y: [0, -100, 50, 0],
                        scale: [1, 1.2, 0.9, 1] 
                    }}
                    transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                    className="absolute top-[-10%] left-[-10%] w-[800px] h-[800px] bg-indigo-600/15 rounded-full blur-[140px]" 
                />
                <motion.div 
                    animate={{ 
                        x: [0, -120, 80, 0], 
                        y: [0, 150, -100, 0],
                        scale: [1, 0.8, 1.1, 1] 
                    }}
                    transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
                    className="absolute bottom-[-15%] right-[-10%] w-[700px] h-[700px] bg-cyan-600/15 rounded-full blur-[120px]" 
                />
                <motion.div 
                    animate={{ 
                        opacity: [0.1, 0.2, 0.1]
                    }}
                    transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(14,165,233,0.18),transparent_55%)]" 
                />

                {/* Cyberpunk Grid with Perspective */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_85%_70%_at_50%_50%,#000_55%,transparent_100%)] opacity-[0.12]" />

                {/* Particle Overlay (CSS Only) */}
                <div 
                    className="absolute inset-0 opacity-[0.05]"
                    style={{
                        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
                        backgroundRepeat: 'repeat',
                    }}
                />
            </div>

            {/* === CONTENT LAYER === */}
            <div className="relative z-10 w-full max-w-[430px] px-6">

                {/* Logo & Branding */}
                <div className="text-center mb-10 space-y-6">
                    <motion.div
                        initial={{ y: -30, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                        className="relative inline-flex group"
                    >
                        {/* Interactive Aura */}
                        <div className="absolute inset-0 bg-cyan-500/30 blur-[40px] rounded-full opacity-50 group-hover:opacity-80 transition-opacity duration-1000" />
                        <div className="relative bg-slate-900/40 backdrop-blur-3xl border border-white/10 p-6 rounded-[2rem] shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)] ring-1 ring-white/10 group-hover:ring-cyan-500/30 transition-all duration-500">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img 
                                src="/cniap/logo-cniap-icon.svg" 
                                alt="CNIAP" 
                                width={56} 
                                height={56}
                                className="drop-shadow-[0_0_15px_rgba(34,211,238,0.4)] group-hover:scale-110 transition-transform duration-700" 
                            />
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <h1 className="text-3xl font-bold tracking-tight text-white mb-1">
                            {mfaChallenge ? "Security Gate" : "CNIAP Core"}
                        </h1>
                        <div className="flex items-center justify-center gap-3">
                            <span className="h-[1px] w-8 bg-gradient-to-r from-transparent to-cyan-500/40" />
                            <p className="text-[10px] font-bold text-cyan-400/80 tracking-[0.3em] uppercase">
                                Enterprise Intelligence
                            </p>
                            <span className="h-[1px] w-8 bg-gradient-to-l from-transparent to-cyan-500/40" />
                        </div>
                    </motion.div>
                </div>

                {/* Login Card */}
                <motion.div
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                >
                    <Card className="border-white/10 bg-slate-900/40 backdrop-blur-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] ring-1 ring-white/10 overflow-hidden relative">
                        {/* Corner Glows */}
                        <div className="absolute -top-10 -right-10 w-24 h-24 bg-cyan-500/10 blur-3xl rounded-full pointer-events-none" />
                        <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-indigo-500/10 blur-3xl rounded-full pointer-events-none" />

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
                                            id="login-error"
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: "auto", opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            role="alert"
                                            aria-live="assertive"
                                            className="bg-rose-500/12 border border-rose-400/30 rounded-lg p-3 flex gap-3 overflow-hidden"
                                        >
                                            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                                            <div className="space-y-1">
                                                <p className="text-sm text-rose-100/95 font-medium">{error.message}</p>
                                                {error.suggestion && <p className="text-xs text-rose-200/80">{error.suggestion}</p>}
                                            </div>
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
                                                    className="w-11 h-14 text-center text-xl font-mono bg-slate-950/50 border border-slate-700 rounded-lg focus:border-cyan-400/70 focus:ring-4 focus:ring-cyan-400/20 outline-none transition-all placeholder:text-slate-800"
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
                                                <Label htmlFor="login-username" className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.18em] group-focus-within:text-cyan-300 transition-colors">Identity</Label>
                                            </div>
                                            <div className="relative">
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
                                                     className="bg-slate-950/40 border-white/5 focus:border-cyan-500/50 focus:ring-[12px] focus:ring-cyan-500/10 h-14 pl-4 text-slate-100 placeholder:text-slate-600 backdrop-blur-3xl transition-all duration-300 rounded-[1rem] shadow-inner"
                                                     placeholder="admin_core"
                                                     autoFocus
                                                 />
                                                 <div className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-white/5 border border-white/5 opacity-40 group-focus-within:opacity-100 group-focus-within:scale-110 transition-all duration-500">
                                                     <Fingerprint className="w-4 h-4 text-cyan-400" />
                                                 </div>
                                             </div>
                                        </div>

                                        {/* Credentials Field */}
                                        <div className="space-y-2 group">
                                            <div className="flex justify-between items-center pl-1">
                                                <Label htmlFor="login-password" className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.18em] group-focus-within:text-cyan-300 transition-colors">Credentials</Label>
                                                <button type="button" onClick={() => setShowRestrictedInfo(true)} className="text-[9px] text-slate-400 hover:text-cyan-300 transition-colors font-semibold tracking-widest uppercase">Recovery</button>
                                            </div>
                                            <div className="relative">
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
                                                     className="bg-slate-950/40 border-white/5 focus:border-cyan-500/50 focus:ring-[12px] focus:ring-cyan-500/10 h-14 pl-4 pr-12 text-slate-100 placeholder:text-slate-600 backdrop-blur-3xl transition-all duration-300 rounded-[1rem] shadow-inner selection:bg-cyan-500/30"
                                                     placeholder="••••••••••••"
                                                     disabled={isSubmitting}
                                                     spellCheck={false}
                                                 />
                                                 <button 
                                                     type="button" 
                                                     tabIndex={-1}
                                                     onClick={() => setShowPassword(!showPassword)} 
                                                     className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-cyan-400 transition-all duration-300 z-10 hover:scale-125 active:scale-95"
                                                 >
                                                     {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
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
                                                                     : 'bg-white/10'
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

                                <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/25 px-3 py-2 text-[11px] text-slate-400">
                                    <span className="uppercase tracking-[0.12em]">Secure Session</span>
                                    <span className="text-slate-300/90">Activity Monitored</span>
                                </div>

                                <Button
                                    type="submit"
                                    data-testid="login-submit"
                                    disabled={isSubmitting}
                                    className="w-full h-14 bg-gradient-to-br from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold rounded-[1rem] shadow-[0_10px_30px_-10px_rgba(6,182,212,0.5)] transition-all duration-300 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 border-0 flex items-center justify-center gap-3 group"
                                >
                                    {isSubmitting ? (
                                        <Activity className="w-6 h-6 animate-spin" />
                                    ) : (
                                        <>
                                            <span className="text-sm uppercase tracking-[0.15em]">{mfaChallenge ? "Verify Access" : "Initiate Session"}</span>
                                            <ArrowRight className="w-5 h-5 opacity-60 group-hover:translate-x-1 transition-transform" />
                                        </>
                                    )}
                                </Button>
                            </form>
                        </CardContent>

                        <CardFooter className="py-4 bg-slate-950/35 border-t border-white/10 justify-center">
                            <div className="flex items-center gap-2 text-[10px] font-medium tracking-widest text-slate-400/85 uppercase">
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
                    <p className="text-[10px] text-slate-500 font-mono tracking-wide">v9.1.0 • CNIAP ENTERPRISE</p>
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