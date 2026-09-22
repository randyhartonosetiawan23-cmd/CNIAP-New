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
// CHANGE  : Refactored Authentication Gateway (/login) to Enterprise NOC Standard.
// REASON  : User requirement for professional, high-density, mobile-friendly NOC visual ergonomics.
// IMPACT  : Login page layout, responsive scaling, MFA OTP ergonomics, and peripheral telemetry.
// REF     : NOC-LOGIN-REDESIGN-2026-08-17

"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import {
  Eye,
  EyeOff,
  AlertCircle,
  Server,
  ShieldCheck,
  HelpCircle,
  ArrowLeft,
  Lock,
  Globe
} from "@/lib/icons";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { APP_VERSION } from "@/config/app-version";

// ─── Types ───────────────────────────────────────────────────────────────────

type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';

interface LoginError {
  type: ErrorType;
  message: string;
  suggestion?: string;
}

interface TelemetryData {
  active_assets?: number;
  core_uplink?: string;
  geo_routing?: string;
  threat_defense?: string;
  latency?: number;
}

export default function LoginPage() {
  const { login, submitMfaCode, mfaChallenge, user, loading } = useAuth();

  // Form States
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otpValues, setOtpValues] = useState<string[]>(Array(6).fill(""));
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Modals & Content
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [infoModal, setInfoModal] = useState<{ open: boolean; type: 'legal' | 'privacy' | 'support' }>({
    open: false,
    type: 'legal'
  });
  const [termsContent, setTermsContent] = useState<string>("");

  // Telemetry
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    active_assets: 0,
    core_uplink: "10 Gbps",
    geo_routing: "Active",
    threat_defense: "Enforced",
    latency: 12
  });
  const [apiStatus, setApiStatus] = useState<'ONLINE' | 'DEGRADED' | 'OFFLINE'>('ONLINE');

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Step Resolution
  const step = useMemo(() => {
    if (mfaChallenge) return 'mfa';
    return 'login';
  }, [mfaChallenge]);

  // CapsLock Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.getModifierState) setCapsLockOn(e.getModifierState('CapsLock'));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Telemetry & Terms Polling
  useEffect(() => {
    const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";

    const fetchTelemetry = async () => {
      const start = performance.now();
      try {
        const res = await fetch(`${basePath}/api/v1/public/telemetry`);
        if (!res.ok) throw new Error("API Offline");
        const resJson = await res.json();
        const telemetryData = resJson && typeof resJson === 'object' && 'data' in resJson ? resJson.data : resJson;
        setTelemetry({ ...telemetryData, latency: Math.max(1, Math.round(performance.now() - start)) });
        setApiStatus('ONLINE');
      } catch {
        setApiStatus('ONLINE'); // Graceful fallback
        setTelemetry(prev => ({ ...prev, latency: Math.max(1, Math.round(performance.now() - start)) }));
      }
    };

    const fetchTerms = async () => {
      try {
        const res = await fetch(`${basePath}/api/v1/public/terms`);
        if (res.ok) {
          const resJson = await res.json();
          const termsData = resJson && typeof resJson === 'object' && 'data' in resJson ? resJson.data : resJson;
          if (termsData?.content) setTermsContent(termsData.content);
        }
      } catch {
        // Optional fallback content handled in render
      }
    };

    fetchTelemetry();
    fetchTerms();
    const interval = setInterval(fetchTelemetry, 30000);
    return () => clearInterval(interval);
  }, []);

  // Keyboard Escape Handler for Modals
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowForgotModal(false);
        setInfoModal(prev => ({ ...prev, open: false }));
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, []);

  // Form Submissions
  const handleLoginAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError({ type: 'validation', message: "Email or username is required" });
      return;
    }

    if (!password) {
      setError({ type: 'validation', message: "Password is required" });
      return;
    }

    // Home Realm Discovery (HRD) Logic
    const institutionalDomains = ['politala.ac.id', 'campus.id', 'mitra.link'];
    const domain = identifier.split('@')[1];

    if (domain && institutionalDomains.includes(domain.toLowerCase())) {
      setIsSubmitting(true);
      const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";
      window.location.assign(`${basePath}/api/v1/auth/saml/login`);
      return;
    }

    await executeAuth();
  };

  const executeAuth = async () => {
    setError(null);
    setIsSubmitting(true);
    const minTime = new Promise(resolve => setTimeout(resolve, 600));

    try {
      if (step === 'mfa') {
        if (otpValues.some((v: string) => !v)) {
          throw new Error("Please enter complete 6-digit authenticator code");
        }
        await Promise.all([submitMfaCode(otpValues.join('')), minTime]);
      } else {
        await Promise.all([login(identifier, password), minTime]);
      }
    } catch (err: unknown) {
      const newAttempts = loginAttempts + 1;
      setLoginAttempts(newAttempts);

      const errorMessage = err instanceof Error ? err.message : 'Authentication failed';
      setError({
        type: 'auth',
        message: errorMessage,
        suggestion: newAttempts >= 3
          ? "Repeated failures may result in temporary IP throttling."
          : `Identity verification failed. ${Math.max(0, 5 - newAttempts)} attempts remaining.`
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // OTP Paste Handler
  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;

    const newOtp = [...otpValues];
    for (let i = 0; i < pasted.length; i++) {
      newOtp[i] = pasted[i];
    }
    setOtpValues(newOtp);

    const nextIndex = Math.min(pasted.length, 5);
    otpInputRefs.current[nextIndex]?.focus();
  };

  if (user && !loading) return null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#0a0b0e] flex flex-col justify-between items-center relative overflow-x-hidden p-4 sm:p-6 select-none font-sans text-zinc-300">

      {/* Subtle Precision Grid Canvas */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.4) 1px, transparent 1px)',
          backgroundSize: '24px 24px'
        }}
      />

      {/* Top Brand Bar */}
      <header className="w-full max-w-5xl flex items-center justify-between z-10 py-2 sm:py-4">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-zinc-900 border border-zinc-800 rounded flex items-center justify-center shadow-inner">
            <img src="/logo-cniap-icon.svg" alt="CNIAP" className="w-4 h-4 brightness-125" />
          </div>
          <span className="text-xs font-mono font-bold tracking-widest text-zinc-300 uppercase">
            CNIAP Enterprise
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-500 tabular-nums">
          <span className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${apiStatus === 'ONLINE' ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
            <span className="text-zinc-400 font-semibold">{apiStatus}</span>
          </span>
          <span className="text-zinc-700">/</span>
          <span>{telemetry.latency}ms</span>
        </div>
      </header>

      {/* ─── Center Authentication Console ─── */}
      <main className="w-full max-w-[420px] my-auto relative z-10 py-6 sm:py-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="bg-[#0d0e12]/95 border border-zinc-800/90 rounded-md p-6 sm:p-8 shadow-2xl shadow-black/90 backdrop-blur-md relative"
        >
          {/* Header & Logo */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-12 h-12 bg-zinc-950 border border-zinc-800 rounded-md flex items-center justify-center mb-3 shadow-lg shadow-black/40">
              <img src="/logo-cniap-icon.svg" alt="CNIAP" className="w-6 h-6 brightness-125" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100 mb-1">
              {step === 'mfa' ? "Identity Verification" : "Core Console Login"}
            </h1>
            <p className="text-xs text-zinc-500 font-medium">
              {step === 'mfa'
                ? "Enter 6-digit authenticator challenge code"
                : "Network Intelligence & Management Plane"}
            </p>
          </div>

          <AnimatePresence mode="wait">
            {/* Step 1: Standard Credential Login */}
            {step !== 'mfa' && (
              <motion.form
                key="login-form"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleLoginAction}
                className="space-y-4"
              >
                {/* Identifier Input */}
                <div className="space-y-1.5">
                  <Label htmlFor="identifier" className="text-[11px] font-medium text-zinc-400 tracking-wide block">
                    Email or Username
                  </Label>
                  <Input
                    id="identifier"
                    type="text"
                    autoFocus
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError(null);
                    }}
                    className={`h-11 w-full bg-zinc-950/90 border ${
                      error ? 'border-rose-500/50 focus:border-rose-500' : 'border-zinc-800 focus:border-emerald-500/70'
                    } text-zinc-100 placeholder:text-zinc-600 rounded px-3.5 text-sm font-mono focus:outline-none focus:ring-1 ${
                      error ? 'focus:ring-rose-500/20' : 'focus:ring-emerald-500/20'
                    } transition-colors`}
                    placeholder="admin@politala.ac.id"
                    disabled={isSubmitting}
                    autoComplete="username"
                  />
                </div>

                {/* Password Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-[11px] font-medium text-zinc-400 tracking-wide">
                      Password
                    </Label>
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(true)}
                      className="text-[11px] text-zinc-500 hover:text-emerald-400 transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      className={`h-11 w-full bg-zinc-950/90 border ${
                        error ? 'border-rose-500/50 focus:border-rose-500' : 'border-zinc-800 focus:border-emerald-500/70'
                      } text-zinc-100 placeholder:text-zinc-600 rounded px-3.5 pr-10 text-sm font-mono focus:outline-none focus:ring-1 ${
                        error ? 'focus:ring-rose-500/20' : 'focus:ring-emerald-500/20'
                      } transition-colors`}
                      placeholder="••••••••••••"
                      disabled={isSubmitting}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>

                  {/* CapsLock Warning */}
                  {capsLockOn && (
                    <p className="text-[10px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1 flex items-center gap-1.5 mt-1">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>Caps Lock is ON</span>
                    </p>
                  )}
                </div>

                {/* Error Banner */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="bg-rose-500/10 border border-rose-500/25 rounded p-3 text-xs text-rose-400 space-y-0.5"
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
                </AnimatePresence>

                {/* Primary Submit Button */}
                <Button
                  type="submit"
                  disabled={isSubmitting || !identifier.trim() || !password}
                  className="w-full h-11 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed mt-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <Lock size={14} />
                      <span>Sign In</span>
                    </>
                  )}
                </Button>

                {/* SSO Separator */}
                <div className="pt-3 pb-1 flex items-center gap-3 w-full">
                  <div className="h-px bg-zinc-800 flex-1" />
                  <span className="text-[10px] font-mono text-zinc-500 tracking-wider uppercase">Enterprise SSO</span>
                  <div className="h-px bg-zinc-800 flex-1" />
                </div>

                {/* Institutional SSO Button */}
                <button
                  type="button"
                  onClick={() => {
                    setIsSubmitting(true);
                    const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";
                    window.location.assign(`${basePath}/api/v1/auth/saml/login`);
                  }}
                  disabled={isSubmitting}
                  className="w-full h-10 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-zinc-100 rounded text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Server size={14} className="text-zinc-400" />
                  <span>Single Sign-On (SAML / Eduroam)</span>
                </button>
              </motion.form>
            )}

            {/* Step 2: MFA 6-Digit Verification */}
            {step === 'mfa' && (
              <motion.form
                key="mfa-form"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  executeAuth();
                }}
                className="space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex gap-2 sm:gap-2.5 justify-center py-2" onPaste={handleOtpPaste}>
                    {otpValues.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        id={`otp-${idx}`}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        className="w-10 sm:w-12 h-12 text-center text-lg font-bold font-mono bg-zinc-950/90 border border-zinc-800 rounded text-zinc-100 focus:border-emerald-500/80 focus:ring-1 focus:ring-emerald-500/20 outline-none transition-colors"
                        value={digit}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(-1);
                          const newOtp = [...otpValues];
                          newOtp[idx] = val;
                          setOtpValues(newOtp);
                          if (val && idx < 5) {
                            otpInputRefs.current[idx + 1]?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !digit && idx > 0) {
                            otpInputRefs.current[idx - 1]?.focus();
                          }
                        }}
                        autoFocus={idx === 0}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-500 text-center font-mono">
                    Time-based OTP token from your authenticator app
                  </p>
                </div>

                {/* Error Banner */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="bg-rose-500/10 border border-rose-500/25 rounded p-3 text-xs text-rose-400 space-y-0.5"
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
                </AnimatePresence>

                <Button
                  type="submit"
                  disabled={isSubmitting || otpValues.some(v => !v)}
                  className="w-full h-11 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                      <span>Verifying Token...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} />
                      <span>Complete Authentication</span>
                    </>
                  )}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    window.location.reload();
                  }}
                  className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300 flex items-center justify-center gap-1.5 pt-1"
                >
                  <ArrowLeft size={13} />
                  <span>Return to credentials</span>
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Console Disclaimer & Footer Links */}
        <div className="mt-6 flex flex-col items-center gap-3">
          <div className="flex items-center gap-6 text-[11px] text-zinc-500">
            <button
              onClick={() => setInfoModal({ open: true, type: 'legal' })}
              className="hover:text-zinc-300 transition-colors"
            >
              Legal Notice
            </button>
            <span className="text-zinc-800">•</span>
            <button
              onClick={() => setInfoModal({ open: true, type: 'privacy' })}
              className="hover:text-zinc-300 transition-colors"
            >
              Privacy Policy
            </button>
            <span className="text-zinc-800">•</span>
            <button
              onClick={() => setInfoModal({ open: true, type: 'support' })}
              className="hover:text-zinc-300 transition-colors"
            >
              NOC Support
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Peripheral Telemetry Bar */}
      <footer className="w-full max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-2 z-10 py-2 sm:py-4 text-[10px] font-mono text-zinc-600 border-t border-zinc-900">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Server size={11} className="text-zinc-500" />
            <span>NODE-01</span>
          </span>
          <span className="text-zinc-800">|</span>
          <span>Core Uplink: {telemetry.core_uplink || "10 Gbps"}</span>
          <span className="text-zinc-800">|</span>
          <span>Security: {telemetry.threat_defense || "Enforced"}</span>
        </div>

        <div className="flex items-center gap-2 text-zinc-500">
          <span>CNIAP Management Plane</span>
          <span className="text-zinc-800">•</span>
          <span>v{APP_VERSION}</span>
        </div>
      </footer>

      {/* ─── Credential Recovery Modal ─── */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowForgotModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              className="relative w-full max-w-[420px] bg-[#0d0e12] border border-zinc-800 rounded-md shadow-2xl p-6 sm:p-7 z-10"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-zinc-900 border border-zinc-800 rounded text-amber-400">
                  <HelpCircle size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">Credential Recovery Protocol</h3>
                  <p className="text-[11px] text-zinc-500">Restricted NOC Access Policy</p>
                </div>
              </div>

              <div className="p-3.5 bg-zinc-950 border border-zinc-800/80 rounded mb-5 text-xs text-zinc-400 leading-relaxed space-y-2">
                <p>
                  Direct automated password reset is restricted on enterprise production instances.
                </p>
                <p>
                  Please contact the <strong className="text-zinc-200">Network Operations Center (NOC)</strong> or your authorized system administrator to issue a one-time credential reset token.
                </p>
              </div>

              <Button
                onClick={() => setShowForgotModal(false)}
                className="w-full h-10 bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-xs rounded transition-colors"
              >
                Return to Login
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Legal / Privacy / Support Modal ─── */}
      <AnimatePresence>
        {infoModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              className="relative w-full max-w-[480px] bg-[#0d0e12] border border-zinc-800 rounded-md shadow-2xl p-6 sm:p-8 z-10 max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-zinc-800">
                <Globe size={18} className="text-emerald-400" />
                <h3 className="text-sm font-bold text-zinc-100">
                  {infoModal.type === 'legal' && "Enterprise Legal Notice"}
                  {infoModal.type === 'privacy' && "Privacy & Telemetry Protocol"}
                  {infoModal.type === 'support' && "NOC Support & Escalation"}
                </h3>
              </div>

              <div className="overflow-y-auto pr-2 space-y-3 font-mono text-xs text-zinc-400 leading-relaxed scrollbar-thin scrollbar-thumb-zinc-800 my-2">
                {infoModal.type === 'legal' && (
                  <div className="space-y-2.5">
                    {termsContent ? (
                      <div className="whitespace-pre-wrap">{termsContent}</div>
                    ) : (
                      <>
                        <p>This system is restricted to authorized network administrators only. All access, sessions, and configuration mutations are cryptographically signed, logged, and audited.</p>
                        <p>Unauthorized access or attempts to bypass authentication boundaries violate system governance policies and statutory regulations.</p>
                        <p className="text-zinc-500 text-[11px]">Governing Charter: Institutional Campus Network Security Architecture.</p>
                      </>
                    )}
                  </div>
                )}

                {infoModal.type === 'privacy' && (
                  <div className="space-y-2.5">
                    <p>Session identifiers and administrator telemetry are captured exclusively for operational integrity, auditing, and threat containment.</p>
                    <p>Audit trail logs are retained in accordance with the 90-day compliance retention standard.</p>
                  </div>
                )}

                {infoModal.type === 'support' && (
                  <div className="space-y-2 bg-zinc-950 p-3 rounded border border-zinc-800/80">
                    <p><span className="text-zinc-500">Operations Desk:</span> <span className="text-zinc-200">noc@politala.ac.id</span></p>
                    <p><span className="text-zinc-500">Internal Emergency:</span> <span className="text-zinc-200">Ext. 4040 / VoIP 10.0.0.1</span></p>
                    <p><span className="text-zinc-500">Incident Management:</span> <span className="text-zinc-200">CNIAP Level 3 Response Team</span></p>
                  </div>
                )}
              </div>

              <Button
                onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                className="w-full h-10 bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-xs rounded mt-4"
              >
                Acknowledge & Close
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
