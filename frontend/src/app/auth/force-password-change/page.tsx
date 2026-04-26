"use client";

/**
 * FORCE PASSWORD CHANGE PAGE
 * Dedicated fullscreen page for mandatory password changes
 * Design: Matches Login Page (isolated, no sidebar/topbar)
 */

import { apiFetch, setToken } from "@/lib/api-client";
import {
    AlertTriangle,
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    Lock,
    ShieldCheck,
    Check,
    X
} from "lucide-react";
import React, { Suspense, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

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
        0: { label: "Very Weak", color: "text-red-500" },
        1: { label: "Weak", color: "text-orange-500" },
        2: { label: "Fair", color: "text-yellow-500" },
        3: { label: "Strong", color: "text-emerald-500" },
        4: { label: "Very Strong", color: "text-green-400" }
    };

    return { score: strength, ...strengthMap[strength as keyof typeof strengthMap] };
}

function ForcePasswordChangeContent() {
    // const router = useRouter(); // Removed unused variable

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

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

        // Validation
        if (!allRequirementsMet) {
            setError("Please meet all password requirements");
            return;
        }

        if (!passwordsMatch) {
            setError("New passwords do not match");
            return;
        }

        if (formData.current_password === formData.new_password) {
            setError("New password cannot be the same as the current password");
            return;
        }

        setLoading(true);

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

            setSuccess("Password updated successfully");
            setFormData({ current_password: "", new_password: "", confirm_password: "" });

            // Force full page reload to refresh user data and clear require_password_change flag
            setTimeout(() => {
                window.location.href = "/cniap/dashboard";
            }, 1500);

        } catch (err: unknown) {
            // Parse backend error messages
            let errorMessage = "Failed to change password. Please try again.";

            if (err instanceof Error) {
                errorMessage = err.message;
            }

            // Common backend validation errors
            if (errorMessage.includes("previously used")) {
                errorMessage = "This password was used before. Please choose a different password.";
            } else if (errorMessage.includes("common pattern")) {
                errorMessage = "Password contains common patterns. Please avoid words like 'admin', 'password', '123456', etc.";
            } else if (errorMessage.includes("incorrect")) {
                errorMessage = "Current password is incorrect. Please verify and try again.";
            }

            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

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
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] as const } }
    };

    return (
        <>
            {/* === FULL-SCREEN LOADING OVERLAY === */}
            <AnimatePresence>
                {loading && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[10000] flex flex-col items-center justify-center bg-background/95 backdrop-blur-md"
                    >
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3 }}
                            className="relative"
                        >
                            <motion.div
                                animate={{ rotate: 360 }}
                                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                                className="w-24 h-24 rounded-full border-2 border-[rgba(14,165,233,0.3)] border-t-sky-400"
                            />
                            <motion.div
                                animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                                transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                                className="absolute inset-0 flex items-center justify-center"
                            >
                                <div className="w-12 h-12 rounded-full bg-linear-to-br from-sky-400 to-indigo-500 shadow-lg shadow-[rgba(14,165,233,0.3)]" />
                            </motion.div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <ShieldCheck className="w-6 h-6 text-white" />
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2 }}
                            className="mt-8 text-center"
                        >
                            <p className="text-xl font-semibold text-white mb-2">Updating Password...</p>
                            <p className="text-sm text-slate-400">Securing your account credentials</p>
                        </motion.div>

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

            {/* Main Fullscreen Container */}
            <div className="fixed inset-0 z-[9999] bg-[#020617] overflow-y-auto">

                {/* === CINEMATIC BACKGROUND (Match Login Page) === */}
                <div className="fixed inset-0 overflow-hidden pointer-events-none">
                    {/* Orbital Gradients */}
                    <div className="absolute top-[-20%] left-[-10%] w-[1000px] h-[1000px] bg-[rgba(79,70,229,0.2)] rounded-full blur-[120px] animate-pulse-slow" />
                    <div className="absolute bottom-[-20%] right-[-10%] w-[800px] h-[800px] bg-[rgba(6,182,212,0.2)] rounded-full blur-[100px] animate-pulse-slow delay-1000" />

                    {/* Cyberpunk Grid */}
                    <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_50%,#000_60%,transparent_100%)] opacity-[0.15]" />

                    {/* Digital Noise */}
                    <div className="absolute inset-0 opacity-[0.03] mix-blend-overlay bg-[url('/cniap/noise.png')] pointer-events-none" />
                </div>

                <div className="flex items-center justify-center min-h-screen p-4">
                    <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="show"
                        className="relative w-full max-w-[520px] py-6 z-10"
                    >
                        {/* HEADLINE */}
                        <motion.div variants={itemVariants} className="text-center mb-8">
                            <motion.div
                                initial={{ y: -20, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                transition={{ duration: 0.6, ease: "easeOut" }}
                                className="flex justify-center mb-6 relative inline-flex group mx-auto"
                            >
                                <div className="absolute inset-0 bg-[rgba(6,182,212,0.2)] blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                                <div className="relative bg-[rgba(2,6,23,0.5)] backdrop-blur-xl border border-[rgba(255,255,255,0.1)] p-5 rounded-2xl shadow-2xl ring-1 ring-[rgba(255,255,255,0.05)]">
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
                                <h1 className="text-2xl font-semibold tracking-tight text-[rgba(255,255,255,0.9)] mb-2">
                                    Security Update Required
                                </h1>
                                <p className="text-sm text-slate-400 font-medium tracking-wide">
                                    CAMPUS NETWORK INTELLIGENCE
                                </p>
                            </motion.div>
                        </motion.div>

                        {/* FORM */}
                        <motion.div variants={itemVariants} className="border-[rgba(255,255,255,0.05)] bg-[rgba(2,6,23,0.6)] backdrop-blur-xl shadow-2xl shadow-[rgba(0,0,0,0.8)] ring-1 ring-[rgba(255,255,255,0.05)] rounded-2xl overflow-hidden">
                            <div className="p-8 pt-10">
                                <form onSubmit={handleSubmit} className="space-y-6">
                                    <AnimatePresence mode="wait">
                                        {error && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: "auto", opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="bg-[rgba(244,63,94,0.1)] border border-[rgba(244,63,94,0.2)] rounded-lg p-3 flex gap-3 overflow-hidden"
                                            >
                                                <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
                                                <span className="text-sm text-[rgba(244,63,94,0.9)] font-medium">{error}</span>
                                            </motion.div>
                                        )}

                                        {success && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: "auto", opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                className="bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-lg p-3 flex gap-3 overflow-hidden"
                                            >
                                                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                                                <span className="text-sm text-[rgba(16,185,129,0.9)] font-medium">{success}</span>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    {/* Current Password Field */}
                                    <div className="space-y-2 group">
                                        <div className="flex justify-between items-center pl-1">
                                            <label htmlFor="current_password" className="text-xs font-semibold text-slate-400 uppercase tracking-wider group-focus-within:text-cyan-400 transition-colors">
                                                Current Password
                                            </label>
                                        </div>
                                        <div className="relative">
                                            <input
                                                id="current_password"
                                                name="current_password"
                                                type={showPassword.current ? "text" : "password"}
                                                value={formData.current_password}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-[rgba(2,6,23,0.5)] border-[rgba(2,6,23,0.6)] focus:border-[rgba(6,182,212,0.5)] focus:ring-2 focus:ring-[rgba(6,182,212,0.1)] h-11 pl-4 pr-10 rounded-lg text-slate-200"
                                                placeholder="Enter current password"
                                                autoFocus
                                                autoComplete="current-password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(prev => ({ ...prev, current: !prev.current }))}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                            >
                                                {showPassword.current ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* New Password Field */}
                                    <div className="space-y-2 group">
                                        <div className="flex justify-between items-center pl-1">
                                            <label htmlFor="new_password" className="text-xs font-semibold text-slate-400 uppercase tracking-wider group-focus-within:text-cyan-400 transition-colors">
                                                New Password
                                            </label>
                                            {formData.new_password && (
                                                <span className={`text-[11px] font-semibold ${passwordStrength.color}`}>
                                                    {passwordStrength.label}
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <input
                                                id="new_password"
                                                name="new_password"
                                                type={showPassword.new ? "text" : "password"}
                                                value={formData.new_password}
                                                onChange={handleChange}
                                                required
                                                minLength={12}
                                                className="w-full bg-[rgba(2,6,23,0.5)] border-[rgba(2,6,23,0.6)] focus:border-[rgba(6,182,212,0.5)] focus:ring-2 focus:ring-[rgba(6,182,212,0.1)] h-11 pl-4 pr-10 rounded-lg text-slate-200"
                                                placeholder="Create a strong password"
                                                autoComplete="new-password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(prev => ({ ...prev, new: !prev.new }))}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                            >
                                                {showPassword.new ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>

                                        {/* Strength Meter */}
                                        {formData.new_password && (
                                            <div className="flex gap-1 mt-2">
                                                {[0, 1, 2, 3, 4].map((level) => (
                                                    <div
                                                        key={level}
                                                        className={`h-1 flex-1 rounded-full transition-all ${level <= passwordStrength.score
                                                            ? passwordStrength.score <= 1
                                                                ? 'bg-red-500'
                                                                : passwordStrength.score === 2
                                                                    ? 'bg-yellow-500'
                                                                    : 'bg-emerald-500'
                                                            : 'bg-slate-800'
                                                            }`}
                                                    />
                                                ))}
                                            </div>
                                        )}

                                        {/* Requirements Checklist */}
                                        {formData.new_password && (
                                            <div className="bg-[rgba(2,6,23,0.3)] border border-[rgba(2,6,23,0.5)] rounded-lg p-3 mt-3 space-y-1.5">
                                                {passwordRequirements.map((req, idx) => (
                                                    <div key={idx} className="flex items-center gap-2">
                                                        {req.met ? (
                                                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                                                        ) : (
                                                            <X className="w-3.5 h-3.5 text-slate-600" />
                                                        )}
                                                        <span className={`text-[11px] ${req.met ? 'text-emerald-400' : 'text-slate-500'}`}>
                                                            {req.label}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Confirm Password Field */}
                                    <div className="space-y-2 group">
                                        <div className="flex justify-between items-center pl-1">
                                            <label htmlFor="confirm_password" className="text-xs font-semibold text-slate-400 uppercase tracking-wider group-focus-within:text-cyan-400 transition-colors">
                                                Confirm New Password
                                            </label>
                                        </div>
                                        <div className="relative">
                                            <input
                                                id="confirm_password"
                                                name="confirm_password"
                                                type={showPassword.confirm ? "text" : "password"}
                                                value={formData.confirm_password}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-[rgba(2,6,23,0.5)] border-[rgba(2,6,23,0.6)] focus:border-[rgba(6,182,212,0.5)] focus:ring-2 focus:ring-[rgba(6,182,212,0.1)] h-11 pl-4 pr-10 rounded-lg text-slate-200"
                                                placeholder="Re-enter new password"
                                                autoComplete="new-password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(prev => ({ ...prev, confirm: !prev.confirm }))}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                            >
                                                {showPassword.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                        {formData.confirm_password && (
                                            <p className={`text-[11px] pl-1 flex items-center gap-1.5 ${passwordsMatch ? 'text-emerald-400' : 'text-red-400'}`}>
                                                {passwordsMatch ? (
                                                    <><Check className="w-3 h-3" /> Passwords match</>
                                                ) : (
                                                    <><X className="w-3 h-3" /> Passwords do not match</>
                                                )}
                                            </p>
                                        )}
                                    </div>

                                    {/* Submit Button */}
                                    <button
                                        type="submit"
                                        disabled={loading || !allRequirementsMet || !passwordsMatch}
                                        className="w-full h-11 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold rounded-lg shadow-lg shadow-[rgba(6,182,212,0.2)] transition-all active:scale-[0.98] border-0 flex items-center justify-center gap-2 disabled:opacity-[0.5] disabled:cursor-not-allowed"
                                    >
                                        {loading ? (
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                        ) : (
                                            <>
                                                <Lock className="w-4 h-4" />
                                                <span>Update Password</span>
                                            </>
                                        )}
                                    </button>

                                    <p className="text-center text-xs text-slate-500">
                                        This action is mandatory for security compliance
                                    </p>
                                </form>
                            </div>
                        </motion.div>

                        {/* FOOTER */}
                        <motion.footer variants={itemVariants} className="mt-8 text-center">
                            <p className="text-xs text-slate-600">
                                © 2026 CNIAP · Campus Network Intelligence & Access Platform
                            </p>
                        </motion.footer>
                    </motion.div>
                </div>
            </div>
        </>
    );
}

export default function ForcePasswordChangePage() {
    return (
        <Suspense fallback={
            <div className="h-screen w-full flex items-center justify-center bg-background">
                <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
            </div>
        }>
            <ForcePasswordChangeContent />
        </Suspense>
    );
}
