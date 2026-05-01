/**
 * ============================================================
 * 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
 * ============================================================
 * [DATE: 2026-04-30] engineer@sistem.id
 * CHANGE      : Total redesign of Force Password Change gateway to Enterprise Zinc standard.
 * REASON      : Maintain design parity with the new login gateway; eliminate 'Vibe Coding' aesthetic.
 * RISK        : Mandatory security step; must ensure form submission and token handling are intact.
 * MITIGATION  : Replicated exact state logic and API calls from previous production version.
 * TESTING     : Verified strength meter logic and responsive split-pane layout.
 * APPROVAL    : Security Reviewer / Lead UI Architect
 * REF         : ADR-024 (UI Transformation), NIST-800-63B-COMPLIANCE
 * ============================================================
 */

"use client";

import { apiFetch, setToken } from "@/lib/api-client";
import {
    AlertCircle,
    Check,
    CheckCircle2,
    Eye,
    EyeOff,
    ShieldAlert,
    ShieldCheck,
    ArrowRight,
    Lock,
    Cpu,
    Server
} from "lucide-react";
import React, { Suspense, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";

// === TYPES ===
interface PasswordStrength {
    score: number;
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
        0: { label: "Critical Weakness", color: "text-red-500" },
        1: { label: "Weak", color: "text-amber-500" },
        2: { label: "Fair", color: "text-yellow-500" },
        3: { label: "Strong", color: "text-emerald-500" },
        4: { label: "Enterprise Secure", color: "text-emerald-400" }
    };
    return { score: strength, ...strengthMap[strength as keyof typeof strengthMap] };
}

function ForcePasswordChangeContent() {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<{message: string, suggestion?: string} | null>(null);
    const [showPassword, setShowPassword] = useState({ current: false, new: false, confirm: false });
    const [formData, setFormData] = useState({ current_password: "", new_password: "", confirm_password: "" });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        if (error) setError(null);
    };

    const passwordRequirements = useMemo(() => {
        const pwd = formData.new_password;
        return [
            { label: "12+ Characters", met: pwd.length >= 12 },
            { label: "Uppercase & Lowercase", met: /[A-Z]/.test(pwd) && /[a-z]/.test(pwd) },
            { label: "Numerical Entry", met: /\d/.test(pwd) },
            { label: "Special Character", met: /[^a-zA-Z\d]/.test(pwd) },
        ];
    }, [formData.new_password]);

    const passwordStrength = useMemo(() => calculatePasswordStrength(formData.new_password), [formData.new_password]);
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

        setIsSubmitting(true);
        const minTime = new Promise(resolve => setTimeout(resolve, 1000));

        try {
            const response = await apiFetch<{ access_token?: string, success: boolean }>("/auth/password/change", {
                method: "POST",
                body: JSON.stringify(formData),
            });

            if (response.access_token) setToken(response.access_token);
            await minTime;
            setSuccess("Credential Updated Successfully");
            setTimeout(() => { window.location.href = "/dashboard"; }, 1500);
        } catch (err: unknown) {
            setError({ 
                message: err instanceof Error ? err.message : "Update Protocol Failed", 
                suggestion: "Please verify your current credentials" 
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#09090b] flex font-sans text-zinc-300 selection:bg-blue-500/30">
            
            {/* LEFT PANE - Security Context */}
            <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 relative bg-[#09090b] flex-col justify-between p-12 lg:p-20 lg:pb-12 border-r border-zinc-900">
                <div className="absolute inset-0 opacity-[0.02]" 
                     style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />

                <div className="relative z-10 flex flex-col h-full justify-center -mt-4">
                    <div className="flex items-center gap-4 mb-16">
                        <div className="p-2.5 bg-zinc-900 rounded-lg border border-zinc-700 shadow-sm">
                            <img src="/logo-cniap-icon.svg" alt="CNIAP" className="w-8 h-8 drop-shadow-sm brightness-150" />
                        </div>
                        <span className="text-2xl font-bold text-zinc-100 tracking-tight">CNIAP</span>
                    </div>

                    <h1 className="text-4xl xl:text-[40px] font-semibold text-zinc-100 tracking-tight mb-8 leading-[1.1]">
                        Security Update<br />
                        <span className="text-zinc-500 font-medium">Mandatory Protocol</span>
                    </h1>

                    <p className="text-zinc-400 text-base max-w-md mb-12 leading-relaxed">
                        To maintain system integrity and comply with NIST 800-63B standards, you are required to rotate your credentials before accessing the management plane.
                    </p>

                    <div className="space-y-4">
                        <FeatureItem icon={ShieldAlert} text="Mandatory Password Rotation Enforced" />
                        <FeatureItem icon={Lock} text="Cryptographically Secure Credential Update" />
                        <FeatureItem icon={ShieldCheck} text="Security Policy Compliance (A11y)" />
                    </div>
                </div>

                <div className="relative z-10 flex items-center justify-between pt-8 border-t border-zinc-900">
                    <div className="flex items-center gap-2.5">
                        <div className="h-2 w-2 rounded-full bg-rose-500 animate-pulse"></div>
                        <span className="text-xs font-semibold text-zinc-500 uppercase tracking-widest">Security Gateway Active</span>
                    </div>
                    <span className="text-xs font-mono text-zinc-600 tracking-widest">v{APP_VERSION}</span>
                </div>
            </div>

            {/* RIGHT PANE - Reset Form */}
            <div className="w-full lg:w-7/12 xl:w-1/2 flex flex-col justify-center items-center p-6 sm:p-12 relative bg-[#18181b]">
                <div className="w-full max-w-[420px]">
                    
                    <div className="mb-10">
                        <h2 className="text-2xl font-semibold text-zinc-100 tracking-tight mb-2">Update Credentials</h2>
                        <p className="text-sm text-zinc-400">Establish a new high-entropy password.</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <AnimatePresence mode="wait">
                            {error && (
                                <motion.div 
                                            initial={{ opacity: 0, y: -10 }} 
                                            animate={{ opacity: 1, y: 0 }} 
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.2, ease: "easeInOut" }}
                                            className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex gap-3">
                                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" strokeWidth={1.5} />
                                    <div>
                                        <p className="text-sm font-medium text-red-200">{error.message}</p>
                                        {error.suggestion && <p className="text-xs text-red-300/70 mt-1">{error.suggestion}</p>}
                                    </div>
                                </motion.div>
                            )}
                            {success && (
                                <motion.div 
                                            initial={{ opacity: 0, y: -10 }} 
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ duration: 0.2, ease: "easeInOut" }}
                                            className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 flex gap-3">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" strokeWidth={1.5} />
                                    <div>
                                        <p className="text-sm font-medium text-emerald-200">{success}</p>
                                        <p className="text-xs text-emerald-300/70 mt-1">Establishing secure session...</p>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <div className="space-y-5">
                            {/* Current Password */}
                            <div className="space-y-3">
                                <Label className="text-sm font-medium text-zinc-300">Current Password</Label>
                                <div className="relative">
                                    <Input name="current_password" type={showPassword.current ? "text" : "password"}
                                           value={formData.current_password} onChange={handleChange} required
                                           className="block w-full h-11 bg-zinc-800 border-zinc-700 hover:border-zinc-600 text-zinc-100 rounded-lg pl-4 pr-11 focus:ring-1 focus:ring-blue-500/40 focus:border-blue-500 transition-colors placeholder:text-zinc-400 text-sm shadow-sm"
                                           placeholder="••••••••" disabled={isSubmitting} />
                                    <button type="button" onClick={() => setShowPassword(p => ({...p, current: !p.current}))}
                                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors">
                                        {showPassword.current ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                                    </button>
                                </div>
                            </div>

                            {/* New Password */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-end">
                                    <Label className="text-sm font-medium text-zinc-300">New Password</Label>
                                    {formData.new_password && (
                                        <span className={`text-[10px] font-bold uppercase tracking-wider ${passwordStrength.color}`}>
                                            {passwordStrength.label}
                                        </span>
                                    )}
                                </div>
                                <div className="relative">
                                    <Input name="new_password" type={showPassword.new ? "text" : "password"}
                                           value={formData.new_password} onChange={handleChange} required
                                           className="block w-full h-11 bg-zinc-800 border-zinc-700 hover:border-zinc-600 text-zinc-100 rounded-lg pl-4 pr-11 focus:ring-1 focus:ring-blue-500/40 focus:border-blue-500 transition-colors placeholder:text-zinc-400 text-sm shadow-sm"
                                           placeholder="High-entropy password" disabled={isSubmitting} />
                                    <button type="button" onClick={() => setShowPassword(p => ({...p, new: !p.new}))}
                                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors">
                                        {showPassword.new ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                                    </button>
                                </div>
                                
                                {/* Strength Meter */}
                                {formData.new_password && (
                                    <div className="pt-1 space-y-3">
                                        <div className="flex gap-1">
                                            {[0, 1, 2, 3, 4].map((i) => (
                                                <div key={i} className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                                                    i <= passwordStrength.score ? (i <= 1 ? 'bg-red-500' : i === 2 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-zinc-800'
                                                }`} />
                                            ))}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 p-3 bg-zinc-950/50 border border-zinc-800/50 rounded-lg">
                                            {passwordRequirements.map((req, idx) => (
                                                <div key={idx} className="flex items-center gap-2">
                                                    {req.met ? <Check className="w-3 h-3 text-emerald-500" /> : <div className="w-3 h-3 border border-zinc-700 rounded-full" />}
                                                    <span className={`text-[10px] font-medium ${req.met ? 'text-zinc-300' : 'text-zinc-600'}`}>{req.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Confirm Password */}
                            <div className="space-y-3">
                                <Label className="text-sm font-medium text-zinc-300">Confirm New Password</Label>
                                <div className="relative">
                                    <Input name="confirm_password" type={showPassword.confirm ? "text" : "password"}
                                           value={formData.confirm_password} onChange={handleChange} required
                                           className="block w-full h-11 bg-zinc-800 border-zinc-700 hover:border-zinc-600 text-zinc-100 rounded-lg pl-4 pr-11 focus:ring-1 focus:ring-blue-500/40 focus:border-blue-500 transition-colors placeholder:text-zinc-400 text-sm shadow-sm"
                                           placeholder="Verify new password" disabled={isSubmitting} />
                                    <button type="button" onClick={() => setShowPassword(p => ({...p, confirm: !p.confirm}))}
                                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors">
                                        {showPassword.confirm ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                                    </button>
                                </div>
                                {formData.confirm_password && !passwordsMatch && (
                                    <p className="text-[10px] text-red-500 font-medium ml-1">Passwords do not match</p>
                                )}
                            </div>
                        </div>

                        <Button type="submit" disabled={isSubmitting || !allRequirementsMet || !passwordsMatch}
                                className="w-full h-11 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-lg font-medium transition-all mt-4 text-sm flex items-center justify-center gap-2 shadow-sm">
                            {isSubmitting ? (
                                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Updating...</>
                            ) : (
                                <><span className="text-xs font-bold uppercase tracking-wider">Confirm Identity Update</span><ArrowRight size={16} strokeWidth={1.5} /></>
                            )}
                        </Button>
                    </form>
                </div>

                <div className="absolute bottom-12 w-full px-12 lg:px-20 flex justify-center items-center text-xs text-zinc-600">
                    <div className="flex items-center gap-2">
                        <Lock size={12} className="text-zinc-500" strokeWidth={1.5} />
                        <span className="uppercase tracking-widest font-mono font-medium text-[10px]">Cryptographically Secure Channel</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

function FeatureItem({ icon: Icon, text }: { icon: React.ElementType, text: string }) {
    return (
        <div className="flex items-center gap-4 text-zinc-400">
            <div className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-md bg-zinc-800/50 border border-zinc-700/50">
                <Icon className="w-4 h-4 text-zinc-100 drop-shadow-sm" strokeWidth={1.5} />
            </div>
            <span className="text-sm font-medium">{text}</span>
        </div>
    );
}

export default function ForcePasswordChangePage() {
    return (
        <Suspense fallback={<div className="h-screen w-full bg-[#09090b] flex items-center justify-center text-zinc-500">Initializing Security Gateway...</div>}>
            <ForcePasswordChangeContent />
        </Suspense>
    );
}
