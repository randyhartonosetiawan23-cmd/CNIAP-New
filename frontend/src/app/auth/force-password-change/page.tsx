// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Resolve password-rotation branding assets through Vite's deployment base path.
// REASON  : The production static bundle is served below `/cniap/`, not the origin root.
// IMPACT  : Password-rotation branding asset URLs only; password and session behavior remain unchanged.
// REF     : FRONTEND-STATIC-ASSET-BASE-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-08-17] engineer@sistem.id
// CHANGE  : Standardized Force Password Change to Professional Cyan/Sky Blue Enterprise NOC Palette.
// REASON  : Full visual and UX consistency with the redesigned Login Gateway (no AI slop, uniform enterprise styling).
// IMPACT  : NIST 800-63B password change screen matching the exact midnight/sky theme.
// REF     : NOC-AUTH-CYAN-POLISH-2026-08-17

"use client";

import React, { Suspense, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  KeyRound
} from "@/lib/icons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";

// ─── Types & Strength Algorithm ───────────────────────────────────────────────

interface PasswordStrength {
  score: number;
  label: string;
  colorClass: string;
  barColorClass: string;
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
    0: { label: "Critical Weakness", colorClass: "text-rose-400", barColorClass: "bg-rose-500" },
    1: { label: "Weak Entropy", colorClass: "text-rose-400", barColorClass: "bg-rose-500" },
    2: { label: "Moderate Entropy", colorClass: "text-amber-400", barColorClass: "bg-amber-500" },
    3: { label: "Strong Entropy", colorClass: "text-sky-400", barColorClass: "bg-sky-500" },
    4: { label: "Enterprise Secure", colorClass: "text-cyan-400", barColorClass: "bg-cyan-500" }
  };
  return { score: strength, ...strengthMap[strength as keyof typeof strengthMap] };
}

function ForcePasswordChangeContent() {
  const logoSrc = `${import.meta.env.BASE_URL}logo-cniap-icon.svg`;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; suggestion?: string } | null>(null);
  const [showPassword, setShowPassword] = useState({ current: false, new: false, confirm: false });
  const [formData, setFormData] = useState({
    current_password: "",
    new_password: "",
    confirm_password: ""
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (error) setError(null);
  };

  const passwordRequirements = useMemo(() => {
    const pwd = formData.new_password;
    return [
      { label: "12+ Characters", met: pwd.length >= 12 },
      { label: "Upper & Lowercase", met: /[A-Z]/.test(pwd) && /[a-z]/.test(pwd) },
      { label: "Numerical Entry", met: /\d/.test(pwd) },
      { label: "Special Character", met: /[^a-zA-Z\d]/.test(pwd) }
    ];
  }, [formData.new_password]);

  const passwordStrength = useMemo(
    () => calculatePasswordStrength(formData.new_password),
    [formData.new_password]
  );
  const passwordsMatch =
    formData.new_password === formData.confirm_password && formData.confirm_password.length > 0;
  const allRequirementsMet = passwordRequirements.every(req => req.met);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    setError(null);

    if (!allRequirementsMet) {
      setError({
        message: "Security requirements not satisfied",
        suggestion: "Please ensure all 4 password complexity criteria are met"
      });
      return;
    }

    if (!passwordsMatch) {
      setError({
        message: "Password verification mismatch",
        suggestion: "New password and confirmation must match exactly"
      });
      return;
    }

    setIsSubmitting(true);
    const minTime = new Promise(resolve => setTimeout(resolve, 800));

    try {
      const response = await apiFetch<{ access_token?: string; success: boolean }>(
        "/auth/password/change",
        {
          method: "POST",
          body: JSON.stringify(formData)
        }
      );

      if (response.access_token) setToken(response.access_token);
      await minTime;
      setSuccess("Credentials rotated successfully. Initializing session...");

      const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";
      setTimeout(() => {
        window.location.href = `${basePath}/dashboard`;
      }, 1200);
    } catch (err: unknown) {
      setError({
        message: err instanceof Error ? err.message : "Password rotation failed",
        suggestion: "Please verify your current password and try again"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#07080a] flex flex-col lg:flex-row text-zinc-300 font-sans selection:bg-sky-500/20 selection:text-sky-300">

      {/* ─── LEFT PANE - Security Context (Desktop) ─── */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 relative bg-[#07080a] flex-col justify-between p-12 lg:p-16 border-r border-zinc-800/80">
        {/* Precision Technical Grid Background */}
        <div
          className="absolute inset-0 opacity-35 pointer-events-none"
          style={{
            backgroundImage: `
              radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.05) 0%, transparent 60%),
              linear-gradient(to right, rgba(255, 255, 255, 0.015) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(255, 255, 255, 0.015) 1px, transparent 1px)
            `,
            backgroundSize: '100% 100%, 24px 24px, 24px 24px'
          }}
        />

        {/* Top Header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center shadow-inner">
            <img src={logoSrc} alt="CNIAP" className="w-5 h-5 brightness-125" />
          </div>
          <div>
            <span className="text-sm font-mono font-bold tracking-wider text-zinc-100 uppercase block">
              CNIAP
            </span>
            <span className="text-[10px] font-mono text-zinc-500 tracking-widest uppercase block">
              Unified Core Management Plane
            </span>
          </div>
        </div>

        {/* Center Context Content */}
        <div className="relative z-10 max-w-md my-auto py-12">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-sky-500/10 border border-sky-500/20 rounded text-[11px] font-mono text-sky-400 mb-6">
            <ShieldAlert size={13} />
            <span>NIST 800-63B Compliance Gateway</span>
          </div>

          <h1 className="text-3xl xl:text-4xl font-bold text-zinc-100 tracking-tight mb-4 font-sans">
            Mandatory Credential Rotation
          </h1>

          <p className="text-xs text-zinc-400 leading-relaxed mb-8">
            To enforce zero-trust access governance across campus network infrastructure, your operator account credentials require rotation before proceeding to the management plane.
          </p>

          <div className="space-y-3.5">
            <div className="flex items-center gap-3 text-xs text-zinc-300">
              <div className="w-7 h-7 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center text-sky-400">
                <ShieldCheck size={14} />
              </div>
              <span>Enforced High-Entropy Complexity Standard</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-300">
              <div className="w-7 h-7 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center text-cyan-400">
                <Lock size={14} />
              </div>
              <span>End-to-End Cryptographically Secured Session</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-300">
              <div className="w-7 h-7 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400">
                <KeyRound size={14} />
              </div>
              <span>Automatic Session Token Invalidation on Update</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-zinc-500 pt-6 border-t border-zinc-900/80">
          <span>CNIAP Enterprise • Politeknik Negeri Tanah Laut</span>
          <span className="font-mono text-[11px]">Core v{APP_VERSION}</span>
        </div>
      </div>

      {/* ─── RIGHT PANE - Credential Form ─── */}
      <div className="w-full lg:w-7/12 xl:w-1/2 flex flex-col justify-center items-center p-4 sm:p-8 lg:p-12 relative my-auto">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="w-full max-w-[440px] bg-[#0d0e12] border border-zinc-800/90 rounded-lg p-6 sm:p-8 shadow-2xl shadow-black/80 backdrop-blur-md"
        >
          {/* Mobile Header */}
          <div className="flex items-center gap-3 lg:hidden mb-6 pb-4 border-b border-zinc-800/80">
            <div className="w-9 h-9 bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center">
              <img src={logoSrc} alt="CNIAP" className="w-5 h-5 brightness-125" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-100">CNIAP Security Gateway</h2>
              <p className="text-[10px] font-mono text-zinc-500">Mandatory Password Rotation</p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-base font-bold text-zinc-100 tracking-tight mb-1 font-sans">
              Update Operator Password
            </h2>
            <p className="text-xs text-zinc-400">
              Establish a new high-entropy credential to activate your console session.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Feedback Alerts */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-rose-500/10 border border-rose-500/25 rounded p-3 text-xs text-rose-400 space-y-0.5 font-sans"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{error.message}</span>
                  </div>
                  {error.suggestion && (
                    <p className="text-[11px] text-rose-400/80 pl-5 leading-relaxed font-mono">
                      {error.suggestion}
                    </p>
                  )}
                </motion.div>
              )}
              {success && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-sky-500/10 border border-sky-500/25 rounded p-3 text-xs text-sky-400 space-y-0.5 font-sans"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>{success}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Current Password */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-zinc-400 tracking-wide block">
                Current Temporary Password
              </Label>
              <div className="relative">
                <Input
                  name="current_password"
                  type={showPassword.current ? "text" : "password"}
                  value={formData.current_password}
                  onChange={handleChange}
                  required
                  className="h-11 w-full bg-[#040507] border border-zinc-800 text-zinc-100 placeholder:text-zinc-600 rounded px-3.5 pr-10 text-xs font-mono focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors"
                  placeholder="••••••••••••"
                  disabled={isSubmitting}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => ({ ...p, current: !p.current }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                  tabIndex={-1}
                >
                  {showPassword.current ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <Label className="text-[11px] font-medium text-zinc-400 tracking-wide">
                  New Password
                </Label>
                {formData.new_password && (
                  <span className={`text-[10px] font-mono font-bold ${passwordStrength.colorClass}`}>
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
                  required
                  className="h-11 w-full bg-[#040507] border border-zinc-800 text-zinc-100 placeholder:text-zinc-600 rounded px-3.5 pr-10 text-xs font-mono focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors"
                  placeholder="Establish new password"
                  disabled={isSubmitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => ({ ...p, new: !p.new }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                  tabIndex={-1}
                >
                  {showPassword.new ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              {/* Entropy Meter & Checklist */}
              {formData.new_password && (
                <div className="pt-2 space-y-2.5">
                  {/* Segmented Strength Bar */}
                  <div className="flex gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={`h-1 flex-1 rounded-sm transition-colors duration-300 ${
                          i <= passwordStrength.score - 1
                            ? passwordStrength.barColorClass
                            : 'bg-zinc-800/80'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Requirements Grid */}
                  <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#040507] border border-zinc-800/80 rounded text-[11px] font-mono">
                    {passwordRequirements.map((req, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        {req.met ? (
                          <Check className="w-3 h-3 text-sky-400 shrink-0" />
                        ) : (
                          <div className="w-2.5 h-2.5 border border-zinc-700 rounded-sm shrink-0" />
                        )}
                        <span className={req.met ? "text-zinc-200 font-medium" : "text-zinc-600"}>
                          {req.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Confirm New Password */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-zinc-400 tracking-wide block">
                Confirm New Password
              </Label>
              <div className="relative">
                <Input
                  name="confirm_password"
                  type={showPassword.confirm ? "text" : "password"}
                  value={formData.confirm_password}
                  onChange={handleChange}
                  required
                  className="h-11 w-full bg-[#040507] border border-zinc-800 text-zinc-100 placeholder:text-zinc-600 rounded px-3.5 pr-10 text-xs font-mono focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors"
                  placeholder="Verify new password"
                  disabled={isSubmitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => ({ ...p, confirm: !p.confirm }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                  tabIndex={-1}
                >
                  {showPassword.confirm ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              {formData.confirm_password && !passwordsMatch && (
                <p className="text-[10px] font-mono text-rose-400 flex items-center gap-1 mt-1">
                  <AlertCircle size={11} /> Passwords do not match
                </p>
              )}
            </div>

            {/* Submit Button (Cyan / Sky Theme) */}
            <Button
              type="submit"
              disabled={isSubmitting || !allRequirementsMet || !passwordsMatch}
              className="w-full h-11 bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed mt-4"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                  <span>Updating Credentials...</span>
                </>
              ) : (
                <>
                  <span>Confirm Password Update</span>
                  <ArrowRight size={14} />
                </>
              )}
            </Button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}

export default function ForcePasswordChangePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#07080a] flex items-center justify-center text-xs font-mono text-zinc-500">
          Initializing Security Gateway...
        </div>
      }
    >
      <ForcePasswordChangeContent />
    </Suspense>
  );
}
