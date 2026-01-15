"use client";

/**
 * CNIAP Login Page - Enterprise Grade v6
 * 
 * Improvements:
 * - Copywriting: "Secure access to CNIAP" + "Sign in" CTA
 * - Form UX: Helper text, Caps Lock detection, Remember Me tooltip
 * - Footer: Version/copyright + security badge
 */

import { useAuth } from "@/context/AuthContext";
import { Loader2, Eye, EyeOff, ShieldCheck, AlertTriangle, XCircle, WifiOff, Lock, AlertCircle } from "lucide-react";
import React, { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";

// === ERROR TAXONOMY ===
type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';

interface LoginError {
    type: ErrorType;
    message: string;
    suggestion?: string;
}

const ERROR_CONFIG: Record<ErrorType, { icon: React.ElementType; color: string }> = {
    auth: { icon: XCircle, color: 'text-rose-400' },
    network: { icon: WifiOff, color: 'text-amber-400' },
    validation: { icon: AlertTriangle, color: 'text-amber-400' },
    rate_limit: { icon: ShieldCheck, color: 'text-orange-400' },
    server: { icon: AlertTriangle, color: 'text-rose-400' },
};

export default function LoginPage() {
    const { login, submitMfaCode, mfaChallenge, user, loading } = useAuth();

    // Form State
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [otpValues, setOtpValues] = useState<string[]>(Array(6).fill(""));
    const [showPassword, setShowPassword] = useState(false);
    // REMOVED: rememberMe state (Zero Trust)
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<LoginError | null>(null);
    const [attempts, setAttempts] = useState(0);

    // Modal State
    const [showForgotModal, setShowForgotModal] = useState(false);

    // Combine real and demo state
    const isMfaActive = mfaChallenge !== null;

    // Caps Lock Detection
    const [capsLockOn, setCapsLockOn] = useState(false);

    // HTTPS Detection
    const [isSecure, setIsSecure] = useState(false);

    useEffect(() => {
        // Detect HTTPS
        setIsSecure(window.location.protocol === 'https:');
    }, []);

    // Detect Caps Lock on keydown
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.getModifierState) {
                setCapsLockOn(e.getModifierState('CapsLock'));
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // === ERROR HANDLER ===
    const handleError = useCallback((err: unknown): LoginError => {
        if (err instanceof TypeError && err.message.includes('fetch')) {
            return { type: 'network', message: 'Connection refused', suggestion: 'Check your internet connection' };
        }
        if (attempts >= 3) {
            return { type: 'rate_limit', message: 'Too many attempts', suggestion: 'Please wait a moment before trying again' };
        }
        return { type: 'auth', message: 'Invalid credentials', suggestion: 'Please verify your username and password' };
    }, [attempts]);

    const validateForm = (): LoginError | null => {
        if (!username.trim()) return { type: 'validation', message: 'Username is required' };
        if (!password) return { type: 'validation', message: 'Password is required' };
        return null;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const valError = isMfaActive ? null : validateForm();
        if (valError) { setError(valError); return; }

        setIsSubmitting(true);
        try {
            if (isMfaActive) {
                const finalCode = otpValues.join('');
                // Normal flow: verify with backend
                if (finalCode.length !== 6) throw new Error("Please enter all 6 digits");
                try {
                    await submitMfaCode(finalCode);
                } catch (err) {
                    throw err;
                }
            }
            else await login(username, password);
            setAttempts(0);
        } catch (err: unknown) {
            setAttempts(p => p + 1);
            const errorMessage = err instanceof Error ? err.message : '';
            if (errorMessage === "Please enter all 6 digits") {
                setError({ type: 'validation', message: 'Incomplete Code', suggestion: 'Please fill all 6 boxes' });
            } else {
                setError(handleError(err));
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    if (user && !loading) return null;

    const ErrorIcon = error ? ERROR_CONFIG[error.type].icon : null;

    // Animation Variants
    const containerVariants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: { staggerChildren: 0.1, delayChildren: 0.1 }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 15 },
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } }
    };

    return (
        <>
            {/* === FULL-SCREEN LOADING OVERLAY === */}
            <AnimatePresence>
                {isSubmitting && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/95 backdrop-blur-md"
                    >
                        {/* Animated Logo/Icon */}
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3 }}
                            className="relative"
                        >
                            {/* Outer Ring */}
                            <motion.div
                                animate={{ rotate: 360 }}
                                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                                className="w-24 h-24 rounded-full border-2 border-sky-500/30 border-t-sky-400"
                            />
                            {/* Inner Pulse */}
                            <motion.div
                                animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                                transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                                className="absolute inset-0 flex items-center justify-center"
                            >
                                <div className="w-12 h-12 rounded-full bg-linear-to-br from-sky-400 to-indigo-500 shadow-lg shadow-sky-500/30" />
                            </motion.div>
                            {/* Shield Icon */}
                            <div className="absolute inset-0 flex items-center justify-center">
                                <ShieldCheck className="w-6 h-6 text-white" />
                            </div>
                        </motion.div>

                        {/* Text */}
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2 }}
                            className="mt-8 text-center"
                        >
                            <p className="text-xl font-semibold text-white mb-2">Authenticating...</p>
                            <p className="text-sm text-slate-400">Verifying your credentials securely</p>
                        </motion.div>

                        {/* Progress Dots */}
                        <motion.div className="flex gap-2 mt-6">
                            {[0, 1, 2].map((i) => (
                                <motion.div
                                    key={i}
                                    animate={{ y: [0, -8, 0] }}
                                    transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                                    className="w-2 h-2 rounded-full bg-sky-400"
                                />
                            ))}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <main className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-background">
                {/* === BACKGROUND (v4 Enterprise Ambient) === */}
                <div className="fixed inset-0 bg-linear-to-b from-background via-surface to-background" />

                {/* Animated Blobs - Subtle & Mature */}
                <motion.div
                    animate={{
                        opacity: [0.03, 0.06, 0.03],
                        scale: [1, 1.1, 1],
                        rotate: [0, 5, 0]
                    }}
                    transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
                    className="fixed top-[-10%] left-[5%] w-150 h-150 rounded-full blur-[120px] bg-cyan-500/20"
                />

                <motion.div
                    animate={{
                        opacity: [0.03, 0.05, 0.03],
                        scale: [1, 1.2, 1],
                        x: [0, -20, 0]
                    }}
                    transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 2 }}
                    className="fixed bottom-[-10%] right-[10%] w-125 h-125 rounded-full blur-[100px] bg-indigo-500/20"
                />

                <div className="fixed inset-0 bg-[url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIAAAAyBAMAAADsEZWCAAAAGFBMVEUAAAA5OTkAAABMTExERERmZmYzMzMyMjIxMTE3CN0CAAAABXLhQTMAAAAjSURBVDjLY2AYBaNgFIyCUTAKRsEoGAWjYBSMglEwCkYBCAAA85QAgb5kU+gAAAAASUVORK5CYII=')] opacity-[0.03] mix-blend-overlay pointer-events-none" />

                {/* === LOGIN CARD === */}
                <motion.div
                    variants={containerVariants}
                    initial="hidden"
                    animate="show"
                    className="relative w-full max-w-100 px-6 py-6 sm:pt-8 sm:pb-8 z-10"
                >
                    {/* HEADLINE */}
                    <motion.div variants={itemVariants} className="text-center mb-8">
                        <div className="flex justify-center mb-8">
                            <div className="p-4 bg-white/5 rounded-[24px] border border-white/10 shadow-2xl shadow-sky-500/10 backdrop-blur-md ring-1 ring-white/5">
                                <Image
                                    src="/logo-cniap-icon.svg"
                                    alt="CNIAP Logo"
                                    width={44}
                                    height={44}
                                    priority
                                    className="opacity-100 drop-shadow-lg"
                                />
                            </div>
                        </div>

                        <h1 className="text-[28px] font-bold text-white tracking-tight mb-3">
                            {isMfaActive ? "Security Verification" : "Secure access to CNIAP"}
                        </h1>
                        <p className="text-[15px] text-slate-400 font-medium leading-relaxed max-w-80 mx-auto">
                            {isMfaActive
                                ? "Enter the code from your authenticator app"
                                : "Campus Network Intelligence & Automation Platform"
                            }
                        </p>
                    </motion.div>

                    {/* FORM */}
                    <motion.div variants={itemVariants} className="bg-slate-900/40 border border-white/10 rounded-2xl p-1 shadow-2xl backdrop-blur-xl ring-1 ring-white/5">
                        <div className="bg-surface/60 rounded-[14px] p-7 border border-white/5">
                            <form onSubmit={handleSubmit} className="space-y-5">
                                <AnimatePresence mode="popLayout">
                                    {error && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="bg-red-500/10 border border-red-500/10 rounded-xl px-4 py-3 flex items-start gap-3"
                                        >
                                            {ErrorIcon && <ErrorIcon className={`w-4 h-4 mt-0.5 shrink-0 ${ERROR_CONFIG[error.type].color}`} />}
                                            <div className="space-y-0.5">
                                                <p className="text-[13px] font-medium text-white">{error.message}</p>
                                                <p className="text-[12px] text-slate-400">{error.suggestion}</p>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* OTP Fields */}
                                {!isMfaActive ? null : (
                                    <div className="space-y-6 pt-2 pb-4">
                                        <div className="flex gap-2 justify-center">
                                            {otpValues.map((digit, index) => (
                                                <input
                                                    key={index}
                                                    id={`otp-${index}`}
                                                    type="text"
                                                    inputMode="numeric"
                                                    pattern="[0-9]*"
                                                    maxLength={1}
                                                    value={digit}
                                                    onChange={(e) => {
                                                        const val = e.target.value.replace(/\D/g, '');

                                                        // STRICT ISOLATION: Create copy, update ONLY index
                                                        const newValues = [...otpValues];

                                                        if (!val) {
                                                            // Case: Clearing current box
                                                            newValues[index] = "";
                                                            setOtpValues(newValues);
                                                            return;
                                                        }

                                                        // Case: Typing/Replacing in current box
                                                        const char = val.slice(-1);
                                                        newValues[index] = char;
                                                        setOtpValues(newValues);

                                                        // Auto-focus next ONLY if we added a value
                                                        if (index < 5 && char) {
                                                            const nextInput = document.getElementById(`otp-${index + 1}`);
                                                            nextInput?.focus();
                                                        }
                                                    }}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Backspace') {
                                                            if (!otpValues[index] && index > 0) {
                                                                // Only move focus back if CURRENT is empty
                                                                e.preventDefault();
                                                                const prev = document.getElementById(`otp-${index - 1}`);
                                                                prev?.focus();
                                                            }
                                                            // If current has value, standard behavior clears it. 
                                                            // onChange handles the state update. NO shifting.
                                                        } else if (e.key === 'ArrowLeft' && index > 0) {
                                                            e.preventDefault();
                                                            document.getElementById(`otp-${index - 1}`)?.focus();
                                                        } else if (e.key === 'ArrowRight' && index < 5) {
                                                            e.preventDefault();
                                                            document.getElementById(`otp-${index + 1}`)?.focus();
                                                        }
                                                    }}
                                                    onPaste={(e) => {
                                                        e.preventDefault();
                                                    }}
                                                    placeholder="0"
                                                    aria-label={`Digit ${index + 1}`}
                                                    className="w-12 h-14 bg-background border border-slate-800 rounded-lg text-center text-xl text-white font-mono placeholder:text-slate-800/50 focus:outline-none focus:border-sky-500/50 focus:ring-4 focus:ring-sky-500/10 transition-all shadow-inner caret-sky-500"
                                                    autoFocus={index === 0}
                                                    autoComplete="off"
                                                />
                                            ))}
                                        </div>
                                        <p className="text-center text-[13px] text-slate-500">
                                            Enter the 6-digit code from your authenticator app
                                        </p>
                                    </div>
                                )}

                                {!isMfaActive && (
                                    <>
                                        {/* Username Field */}
                                        <div className="space-y-2 group">
                                            <label htmlFor="username" className="block text-[13px] font-semibold text-slate-400 ml-1 transition-colors group-focus-within:text-sky-400">Username</label>
                                            <div className="relative">
                                                <input
                                                    id="username"
                                                    name="username"
                                                    type="text"
                                                    value={username}
                                                    onChange={(e) => setUsername(e.target.value)}
                                                    className="w-full h-12 px-4 bg-slate-900/50 backdrop-blur-sm border border-slate-800 rounded-xl text-white text-[15px] placeholder:text-slate-600 focus:outline-none focus:border-sky-500/50 focus:ring-4 focus:ring-sky-500/10 transition-all shadow-inner"
                                                    placeholder="name@organization.com"
                                                    autoFocus
                                                    autoComplete="username"
                                                />
                                            </div>
                                            <p className="text-[11px] text-slate-500 ml-1">Use your admin username</p>
                                        </div>

                                        {/* Password Field */}
                                        <div className="space-y-2 group">
                                            <div className="flex justify-between items-center ml-1">
                                                <label htmlFor="password" className="block text-[13px] font-semibold text-slate-400 transition-colors group-focus-within:text-sky-400">Password</label>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowForgotModal(true)}
                                                    className="text-[12px] font-medium text-sky-400 hover:text-sky-300 transition-colors"
                                                >
                                                    Forgot?
                                                </button>
                                            </div>
                                            <div className="relative">
                                                <input
                                                    id="password"
                                                    name="password"
                                                    type={showPassword ? "text" : "password"}
                                                    value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                    className="w-full h-12 px-4 pr-12 bg-slate-900/50 backdrop-blur-sm border border-slate-800 rounded-xl text-white text-[15px] placeholder:text-slate-600 focus:outline-none focus:border-sky-500/50 focus:ring-4 focus:ring-sky-500/10 transition-all shadow-inner"
                                                    placeholder="••••••••••••"
                                                    autoComplete="current-password"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                                >
                                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                                </button>
                                            </div>
                                            {/* Caps Lock Warning */}
                                            <AnimatePresence>
                                                {capsLockOn && (
                                                    <motion.div
                                                        initial={{ opacity: 0, height: 0 }}
                                                        animate={{ opacity: 1, height: 'auto' }}
                                                        exit={{ opacity: 0, height: 0 }}
                                                        className="flex items-center gap-1.5 ml-1 overflow-hidden"
                                                    >
                                                        <AlertCircle size={12} className="text-amber-400" />
                                                        <span className="text-[11px] text-amber-400">Caps Lock is on</span>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>

                                        {/* ZERO TRUST: "Remember Me" Removed. Sessions must not persist indefinitely. */}
                                    </>
                                )}

                                {/* Submit Button */}
                                <motion.button
                                    whileHover={{ scale: 1.01 }}
                                    whileTap={{ scale: 0.99 }}
                                    type="submit"
                                    disabled={isSubmitting || loading}
                                    className="w-full h-12 bg-linear-to-b from-sky-400 to-sky-500 hover:from-sky-300 hover:to-sky-400 text-sky-950 font-bold text-[15px] rounded-xl shadow-[0_4px_20px_-4px_rgba(14,165,233,0.5)] hover:shadow-[0_4px_25px_-4px_rgba(14,165,233,0.6)] transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
                                >
                                    {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                                        <>
                                            <span>{isMfaActive ? "Verify" : "Sign in"}</span>
                                            {/* Hover Arrow Effect */}
                                            <svg className="w-4 h-4 transition-transform group-hover:translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                                            </svg>
                                        </>
                                    )}
                                </motion.button>
                            </form>
                        </div>
                    </motion.div>

                    {/* FOOTER */}
                    <motion.footer variants={itemVariants} className="mt-8 text-center space-y-4">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/3 border border-white/[0.05] shadow-lg backdrop-blur-md cursor-default hover:bg-white/5 transition-colors group">
                            <Lock size={12} className={`${isSecure ? 'text-emerald-500/80 group-hover:text-emerald-400' : 'text-slate-500/80 group-hover:text-slate-400'} transition-colors`} />
                            <span className="text-[12px] font-medium text-slate-400 group-hover:text-slate-300 transition-colors">
                                {isSecure ? 'Secure connection' : 'Internal network access'}
                            </span>
                        </div>

                        <p className="text-[10px] text-slate-600 relative group/version">
                            © CNIAP {process.env.NEXT_PUBLIC_APP_VERSION || 'v1.0'} · Internal
                        </p>
                    </motion.footer>
                </motion.div>

                {/* === SECURITY MODAL === */}
                <AnimatePresence>
                    {showForgotModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setShowForgotModal(false)}
                                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                            />
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                                className="relative w-full max-w-md bg-surface border border-slate-800 rounded-2xl p-6 shadow-2xl overflow-hidden"
                            >
                                <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-red-500 to-orange-500" />

                                <div className="flex flex-col items-center text-center space-y-4">
                                    <div className="p-3 bg-red-500/10 rounded-full border border-red-500/20 mb-2">
                                        <ShieldCheck size={32} className="text-red-400" />
                                    </div>

                                    <h3 className="text-lg font-bold text-white">Restricted Access</h3>

                                    <div className="space-y-3">
                                        <p className="text-[13px] text-slate-300 leading-relaxed">
                                            Unauthorized access is strictly prohibited. For credential assistance or to request system access, please reach out to the <strong className="text-white">Network Operations Center (NOC)</strong>.
                                        </p>
                                        <div className="p-3 bg-slate-900/50 rounded-lg border border-slate-800">
                                            <p className="text-[13px] font-medium text-sky-400 select-all">pbl-ict@poiltala.ac.id</p>
                                        </div>
                                        <p className="text-[11px] text-slate-500 italic">
                                            Identity verification is mandatory for all recovery requests.
                                        </p>
                                    </div>

                                    <button
                                        onClick={() => setShowForgotModal(false)}
                                        className="mt-2 text-[13px] font-medium text-slate-400 hover:text-white transition-colors"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
            </main>
        </>
    );
}