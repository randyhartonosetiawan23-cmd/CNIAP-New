"use client";

/**
 * ============================================================================
 * CNIAP ENTERPRISE - MANDATORY SECURITY PROTOCOL
 * Force Password Change Gateway
 * Version: 2.3.1-PRODUCTION
 * 
 * [DESIGN CONSISTENCY]
 * Ported from LoginPage to maintain a unified, high-fidelity experience.
 * ============================================================================
 */

import { apiFetch, setToken } from "@/lib/api-client";
import {
    AlertCircle,
    Check,
    CheckCircle2,
    Eye,
    EyeOff,
    Lock,
    ShieldCheck,
    X,
    ArrowRight,
    Fingerprint,
    ShieldAlert
} from "lucide-react";
import React, { Suspense, useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardFooter } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";

// === TYPES ===
interface PasswordStrength {
    score: number; // 0-4
    label: string;
    color: string;
}

function calculatePasswordStrength(password: string): PasswordStrength {
    let score = 0;

    if (password.length >= 12) score++;
    if (password.length >= 16) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z\d]/.test(password)) score++;

    const strength = Math.min(score, 4);

    const strengthMap = {
        0: { label: "Very Weak", color: "text-rose-500" },
        1: { label: "Weak", color: "text-amber-500" },
        2: { label: "Fair", color: "text-yellow-500" },
        3: { label: "Strong", color: "text-emerald-500" },
        4: { label: "Very Strong", color: "text-green-400" }
    };

    return { score: strength, ...strengthMap[strength as keyof typeof strengthMap] };
}

function ForcePasswordChangeContent() {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<{message: string, suggestion?: string} | null>(null);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const [showPassword, setShowPassword] = useState({
        current: false,
        new: false,
        confirm: false
    });

    const [formData, setFormData] = useState({
        current_password: "",
        new_password: "",
        confirm_password: "",
    });

    // Environment Check
    const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.getModifierState) setCapsLockOn(e.getModifierState('CapsLock'));
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        if (error) setError(null);
    };

    // Password validation rules
    const passwordRequirements = useMemo(() => {
        const pwd = formData.new_password;
        return [
            { label: "At least 12 characters", met: pwd.length >= 12 },
            { label: "Contains uppercase letter", met: /[A-Z]/.test(pwd) },
            { label: "Contains lowercase letter", met: /[a-z]/.test(pwd) },
            { label: "Contains number", met: /\d/.test(pwd) },
            { label: "Contains special character", met: /[^a-zA-Z\d]/.test(pwd) },
        ];
    }, [formData.new_password]);

    const passwordStrength = useMemo(() =>
        calculatePasswordStrength(formData.new_password),
        [formData.new_password]
    );

    const passwordsMatch = formData.new_password === formData.confirm_password && formData.confirm_password.length > 0;
    const allRequirementsMet = passwordRequirements.every(req => req.met);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSuccess(null);
        setError(null);

        if (!allRequirementsMet) {
            setError({ message: "Security requirements not met", suggestion: "Please follow all password rules" });
            return;
        }

        if (!passwordsMatch) {
            setError({ message: "Password mismatch", suggestion: "Ensure confirm password matches new password" });
            return;
        }

        if (formData.current_password === formData.new_password) {
            setError({ message: "Invalid new password", suggestion: "New password cannot be the same as current" });
            return;
        }

        setIsSubmitting(true);
        const minTime = new Promise(resolve => setTimeout(resolve, 800));

        try {
            const response = await apiFetch<{ access_token?: string, success: boolean }>("/auth/password/change", {
                method: "POST",
                body: JSON.stringify({
                    current_password: formData.current_password,
                    new_password: formData.new_password,
                    confirm_password: formData.confirm_password,
                }),
            });

            if (response.access_token) {
                setToken(response.access_token);
            }

            await minTime;
            setSuccess("Credential Updated Successfully");
            setFormData({ current_password: "", new_password: "", confirm_password: "" });

            setTimeout(() => {
                window.location.href = "/cniap/dashboard";
            }, 1500);

        } catch (err: unknown) {
            let errorMessage = "Update Protocol Failed";
            let suggestion = "Please verify your current password";

            if (err instanceof Error) {
                errorMessage = err.message;
            }

            if (errorMessage.includes("previously used")) {
                suggestion = "Choose a password you haven't used before";
            } else if (errorMessage.includes("common pattern")) {
                suggestion = "Avoid simple patterns like '123' or common words";
            }

            setError({ message: errorMessage, suggestion });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <main 
            className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-[#020617] text-slate-50 selection:bg-[rgba(6,182,212,0.3)]" 
            style={{ colorScheme: 'dark' }}
        >
            {/* === CINEMATIC BACKGROUND ENGINE === */}
            <div className="fixed inset-0 z-0">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.10),transparent_36%),linear-gradient(180deg,#020617_0%,#020617_62%,#030712_100%)]" />
                
                <motion.div 
                    animate={{ x: [0, 80, -40, 0], y: [0, -80, 40, 0], scale: [1, 1.1, 0.95, 1] }}
                    transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                    className="absolute top-[-5%] left-[-5%] w-[700px] h-[700px] bg-[rgba(79,70,229,0.12)] rounded-full blur-[120px]" 
                />
                <motion.div 
                    animate={{ x: [0, -100, 60, 0], y: [0, 120, -80, 0], scale: [1, 0.85, 1.05, 1] }}
                    transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
                    className="absolute bottom-[-10%] right-[-5%] w-[600px] h-[600px] bg-[rgba(8,145,178,0.12)] rounded-full blur-[110px]" 
                />

                <div
                    className="absolute inset-0 bg-[linear-gradient(to_right,rgba(30,41,59,0.4)_1px,transparent_1px),linear-gradient(to_bottom,rgba(30,41,59,0.4)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_85%_70%_at_50%_50%,#000,transparent)]"
                    style={{ opacity: 0.06 }}
                />
            </div>

            {/* === INTERFACE CONTENT === */}
            <div className="relative z-10 w-full max-w-[500px] px-6 py-12">

                {/* Brand Identity Header */}
                <div className="text-center mb-10 space-y-6">
                    <motion.div
                        initial={{ y: -30, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                        className="relative inline-flex group"
                    >
                        <motion.div
                            animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3] }}
                            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                            className="absolute inset-0 bg-[rgba(244,63,94,0.3)] blur-[45px] rounded-full"
                        />
                        <div className="relative bg-[rgba(2,6,23,0.6)] backdrop-blur-3xl border border-[rgba(255,255,255,0.1)] p-5 rounded-3xl shadow-2xl ring-1 ring-[rgba(255,255,255,0.1)]">
                            <ShieldAlert className="w-10 h-10 text-rose-500 drop-shadow-[0_0_15px_rgba(244,63,94,0.5)]" />
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3, duration: 1, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-4"
                    >
                        <h1 className="text-3xl font-extrabold tracking-tight text-white">
                            Security Update Required
                        </h1>
                        <div className="flex flex-col items-center gap-2">
                             <p className="mx-auto max-w-sm text-sm font-medium leading-relaxed text-[rgba(148,163,184,0.8)]">
                                Mandatory password rotation for system integrity.
                            </p>
                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[rgba(244,63,94,0.05)] border border-[rgba(244,63,94,0.1)] backdrop-blur-md">
                                <div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
                                <span className="text-[9px] font-black text-[rgba(251,113,133,0.9)] uppercase tracking-widest">Protocol Enforced</span>
                            </div>
                        </div>
                    </motion.div>
                </div>

                {/* Master Form Card */}
                <motion.div
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                >
                    <Card className="border-[rgba(255,255,255,0.05)] bg-[rgba(2,6,23,0.85)] backdrop-blur-3xl shadow-[0_32px_100px_rgba(0,0,0,0.8)] ring-1 ring-[rgba(255,255,255,0.1)] overflow-hidden relative group/card">
                        
                        {isSubmitting && (
                            <motion.div
                                className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-rose-500 to-transparent z-50"
                                initial={{ x: "-100%" }}
                                animate={{ x: "100%" }}
                                transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                            />
                        )}

                        <CardContent className="p-8 pt-10">
                            <form onSubmit={handleSubmit} className="space-y-6">

                                {/* Messaging Channel */}
                                <AnimatePresence mode="wait">
                                    {error && (
                                        <motion.div
                                            initial={{ x: -10, opacity: 0 }}
                                            animate={{ x: [0, -5, 5, -5, 5, 0], opacity: 1 }}
                                            exit={{ scale: 0.95, opacity: 0 }}
                                            className="bg-[rgba(244,63,94,0.12)] border border-[rgba(251,113,133,0.2)] rounded-2xl p-4 flex gap-4 shadow-[0_8px_20px_-6px_rgba(244,63,94,0.2)]"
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

                                    {success && (
                                        <motion.div
                                            initial={{ scale: 0.9, opacity: 0 }}
                                            animate={{ scale: 1, opacity: 1 }}
                                            className="bg-[rgba(16,185,129,0.12)] border border-[rgba(52,211,153,0.2)] rounded-2xl p-4 flex gap-4 shadow-[0_8px_20px_-6px_rgba(16,185,129,0.2)]"
                                        >
                                            <div className="flex-shrink-0 w-10 h-10 bg-[rgba(16,185,129,0.2)] rounded-xl flex items-center justify-center border border-[rgba(16,185,129,0.2)]">
                                                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                                            </div>
                                            <div className="space-y-1 py-0.5">
                                                <p className="text-sm text-[rgba(236,253,245,0.95)] font-bold tracking-tight">{success}</p>
                                                <p className="text-xs text-[rgba(167,243,208,0.6)] font-medium">Redirecting to dashboard...</p>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div className="space-y-6">
                                    {/* Current Password */}
                                    <div className="space-y-3 group">
                                        <Label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] group-focus-within:text-rose-400 transition-all duration-300 px-1">
                                            Current Secret
                                        </Label>
                                        <div className="relative">
                                            <Input
                                                name="current_password"
                                                type={showPassword.current ? "text" : "password"}
                                                value={formData.current_password}
                                                onChange={handleChange}
                                                className="bg-[rgba(2,6,23,0.7)] border-[rgba(255,255,255,0.05)] focus:border-[rgba(244,63,94,0.4)] focus:ring-[18px] focus:ring-[rgba(244,63,94,0.05)] h-14 pl-5 pr-12 text-[15px] text-slate-100 placeholder:text-slate-600 backdrop-blur-3xl transition-all duration-500 rounded-2xl"
                                                placeholder="••••••••••••"
                                                autoFocus
                                            />
                                            <button 
                                                type="button" 
                                                onClick={() => setShowPassword(p => ({...p, current: !p.current}))}
                                                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-rose-400 transition-all duration-500"
                                            >
                                                {showPassword.current ? <EyeOff size={18} /> : <Eye size={18} />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* New Password */}
                                    <div className="space-y-3 group">
                                        <div className="flex justify-between items-center px-1">
                                            <Label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] group-focus-within:text-cyan-400 transition-all duration-300">
                                                New Credential
                                            </Label>
                                            {formData.new_password && (
                                                <span className={`text-[9px] font-black uppercase tracking-widest ${passwordStrength.color} animate-in fade-in slide-in-from-right-2 duration-500`}>
                                                    {passwordStrength.label}
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <Input
                                                name="new_password"
                                                type={showPassword.new ? "text" : "password"}
                                                value={formData.new_password}
                                                onChange={handleChange}
                                                className="bg-[rgba(2,6,23,0.7)] border-[rgba(255,255,255,0.05)] focus:border-[rgba(6,182,212,0.4)] focus:ring-[18px] focus:ring-[rgba(6,182,212,0.05)] h-14 pl-5 pr-12 text-[15px] text-slate-100 placeholder:text-slate-600 backdrop-blur-3xl transition-all duration-500 rounded-2xl"
                                                placeholder="Enter new password"
                                            />
                                            <button 
                                                type="button" 
                                                onClick={() => setShowPassword(p => ({...p, new: !p.new}))}
                                                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-cyan-400 transition-all duration-500"
                                            >
                                                {showPassword.new ? <EyeOff size={18} /> : <Eye size={18} />}
                                            </button>
                                        </div>

                                        {/* Premium Strength Meter */}
                                        {formData.new_password && (
                                            <div className="px-1 space-y-3">
                                                <div className="flex gap-1.5">
                                                    {[0, 1, 2, 3, 4].map((i) => (
                                                        <motion.div
                                                            key={i}
                                                            initial={{ scaleX: 0 }}
                                                            animate={{ scaleX: 1 }}
                                                            className={`h-1.5 flex-1 rounded-full transition-all duration-700 ${
                                                                i <= passwordStrength.score 
                                                                ? i <= 1 ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]' : i === 2 ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]' : 'bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.5)]'
                                                                : 'bg-[rgba(255,255,255,0.05)]'
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                                
                                                {/* Requirements Grid */}
                                                <div className="grid grid-cols-2 gap-2 bg-[rgba(2,6,23,0.3)] border border-[rgba(255,255,255,0.05)] rounded-2xl p-4">
                                                    {passwordRequirements.map((req, idx) => (
                                                        <div key={idx} className="flex items-center gap-2.5">
                                                            <div className={`w-4 h-4 rounded-full flex items-center justify-center transition-all duration-500 ${req.met ? 'bg-cyan-500/20' : 'bg-slate-800'}`}>
                                                                {req.met ? <Check className="w-2.5 h-2.5 text-cyan-400" /> : <X className="w-2.5 h-2.5 text-slate-600" />}
                                                            </div>
                                                            <span className={`text-[10px] font-bold tracking-tight transition-colors duration-500 ${req.met ? 'text-slate-200' : 'text-slate-600'}`}>
                                                                {req.label}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Confirm Password */}
                                    <div className="space-y-3 group">
                                        <div className="flex justify-between items-center px-1">
                                            <Label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] group-focus-within:text-emerald-400 transition-all duration-300">
                                                Verification
                                            </Label>
                                            {formData.confirm_password && (
                                                <span className={`text-[9px] font-black uppercase tracking-widest ${passwordsMatch ? 'text-emerald-400' : 'text-rose-400'} animate-in fade-in duration-500`}>
                                                    {passwordsMatch ? "Match Confirmed" : "Mismatch Detected"}
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <Input
                                                name="confirm_password"
                                                type={showPassword.confirm ? "text" : "password"}
                                                value={formData.confirm_password}
                                                onChange={handleChange}
                                                className={`bg-[rgba(2,6,23,0.7)] border-[rgba(255,255,255,0.05)] focus:ring-[18px] h-14 pl-5 pr-12 text-[15px] text-slate-100 placeholder:text-slate-600 backdrop-blur-3xl transition-all duration-500 rounded-2xl ${
                                                    passwordsMatch ? 'focus:border-[rgba(16,185,129,0.4)] focus:ring-[rgba(16,185,129,0.05)]' : 'focus:border-[rgba(244,63,94,0.4)] focus:ring-[rgba(244,63,94,0.05)]'
                                                }`}
                                                placeholder="Re-enter new password"
                                            />
                                            <button 
                                                type="button" 
                                                onClick={() => setShowPassword(p => ({...p, confirm: !p.confirm}))}
                                                className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-emerald-400 transition-all duration-500"
                                            >
                                                {showPassword.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Security Footer */}
                                <div className="flex items-center justify-between rounded-xl border border-[rgba(255,255,255,0.1)] bg-[rgba(2,6,23,0.25)] px-4 py-3 text-[11px] text-slate-400">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck size={14} className="text-emerald-500" />
                                        <span className="uppercase tracking-[0.12em] font-bold">NIST 800-63B Compliant</span>
                                    </div>
                                    <span className="text-[rgba(203,213,225,0.7)] font-medium">Session Monitored</span>
                                </div>

                                <Button
                                    type="submit"
                                    disabled={isSubmitting || !allRequirementsMet || !passwordsMatch}
                                    className="relative w-full h-15 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#0ea5e9_0%,#0284c7_50%,#0369a1_100%)] text-white font-bold shadow-[0_12px_30px_-12px_rgba(14,165,233,0.5)] ring-1 ring-[rgba(255,255,255,0.1)] transition-all duration-400 hover:-translate-y-0.5 hover:scale-[1.01] hover:shadow-[0_20px_40px_-12px_rgba(14,165,233,0.6)] disabled:opacity-50 disabled:cursor-not-allowed border-0 flex items-center justify-center gap-3 group"
                                >
                                    <motion.div
                                        animate={{ x: ['-100%', '200%'] }}
                                        transition={{ duration: 4, repeat: Infinity, ease: "linear", repeatDelay: 2 }}
                                        className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.15)] to-transparent skew-x-[-25deg] pointer-events-none"
                                    />
                                    
                                    {isSubmitting ? (
                                        <div className="flex items-center gap-4">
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
                                            <span className="text-[11px] font-black uppercase tracking-[0.3em]">Updating Profile</span>
                                        </div>
                                    ) : (
                                        <div className="relative flex items-center gap-3">
                                            <span className="text-xs font-black uppercase tracking-[0.22em]">Confirm Identity Update</span>
                                            <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform duration-500 ease-out" />
                                        </div>
                                    )}
                                </Button>
                            </form>
                        </CardContent>

                        <CardFooter className="py-5 bg-[rgba(2,6,23,0.35)] border-t border-[rgba(255,255,255,0.1)] justify-center">
                            <div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-slate-500 uppercase">
                                <Lock size={10} className={isSecure ? "text-emerald-500" : "text-amber-500"} />
                                {isSecure ? "Cryptographically Secure Channel" : "Non-Secure Development Mode"}
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>

                {/* Footer Metadata */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                    className="mt-12 flex flex-col items-center gap-5"
                >
                    <div className="flex items-center gap-5 text-[9px] font-black text-slate-700 uppercase tracking-[0.4em]">
                        <button className="hover:text-rose-500 transition-colors">Emergency Reset</button>
                        <span className="w-1 h-1 bg-slate-800 rounded-full" />
                        <button className="hover:text-cyan-500 transition-colors">Support Portal</button>
                    </div>
                    <p className="text-[11px] text-slate-800 font-mono tracking-[0.3em] font-bold">CNIAP ENTERPRISE v{APP_VERSION}</p>
                </motion.div>
            </div>
        </main>
    );
}

export default function ForcePasswordChangePage() {
    return (
        <Suspense fallback={
            <div className="h-screen w-full flex flex-col items-center justify-center bg-[#020617] gap-6">
                <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                    className="w-10 h-10 border-2 border-slate-800 border-t-cyan-500 rounded-full"
                />
                <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.4em] animate-pulse">Initializing Security Gateway</p>
            </div>
        }>
            <ForcePasswordChangeContent />
        </Suspense>
    );
}
