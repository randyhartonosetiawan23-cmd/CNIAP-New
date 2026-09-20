// ============================================================
// CRITICAL CHANGE - AUTHENTICATION SURFACE ACCESSIBILITY
// ============================================================
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add semantic authentication tabs, keyboard navigation, and visible focus states.
// REASON      : Login method controls were visually tab-like but lacked tab semantics and hid the password toggle from keyboard users.
// RISK        : Authentication UI interaction markup changes; login requests and session behavior are unchanged.
// MITIGATION  : Login contract tests cover both authentication choices; type, lint, and focused tests gate the change.
// TESTING     : Existing login tests plus semantic tab and keyboard-focus regression assertions are required.
// APPROVAL    : User explicitly requested continuation of the frontend consistency audit in the current session.
// IMPACT      : Login frontend presentation and accessibility only; auth API contracts are unchanged.
// REF         : UI-CONSISTENCY-AUDIT-2026-09-20
// ============================================================

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Resolve the login branding asset through Vite's deployment base path.
// REASON  : The production static bundle is served below `/cniap/`, not the origin root.
// IMPACT  : Login branding asset URL only; authentication and session behavior remain unchanged.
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
// CHANGE  : Finalized 3-Column Unified Footer Bar and consolidated sub-card links into the footer.
// REASON  : Professional visual balance, unified navigation, and elimination of fragmented link bars.
// IMPACT  : Clean, authoritative, 3-column NOC bottom footer with institutional branding, modal triggers, and security notice.
// REF     : NOC-FOOTER-POLISH-2026-08-17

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
  ArrowRight,
  Check,
  X,
  ExternalLink,
  Mail,
  Phone,
  FileText,
  KeyRound,
  ArrowLeft
} from "@/lib/icons";
import { APP_VERSION } from "@/config/app-version";

// ─── Types ───────────────────────────────────────────────────────────────────

type AuthTab = 'credentials' | 'sso';
type ErrorType = 'auth' | 'network' | 'validation' | 'rate_limit' | 'server';

interface LoginError {
  type: ErrorType;
  message: string;
  suggestion?: string;
}

export default function LoginPage() {
  const { login, submitMfaCode, cancelMfa, mfaChallenge, user, loading } = useAuth();
  const logoSrc = `${import.meta.env.BASE_URL}logo-cniap-icon.svg`;

  // Active Tab
  const [activeTab, setActiveTab] = useState<AuthTab>('credentials');

  // Form States
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otpValues, setOtpValues] = useState<string[]>(Array(6).fill(""));
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Modals
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [infoModal, setInfoModal] = useState<{ open: boolean; type: 'legal' | 'privacy' | 'support' }>({
    open: false,
    type: 'legal'
  });
  const [termsContent, setTermsContent] = useState<string>("");

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Step Resolution
  const isMfaStep = useMemo(() => Boolean(mfaChallenge), [mfaChallenge]);

  // CapsLock Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.getModifierState) setCapsLockOn(e.getModifierState('CapsLock'));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch Terms on Mount
  // [DATE: 2026-09-14] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Use the backend's unversioned public portal contract for legal terms.
  // REASON  : /api/v1/public/terms is not registered and returns 404; the authoritative route is /api/public/portal/terms.
  // IMPACT  : Restores legal-content loading without changing authentication or session behavior.
  // REF     : FRONTEND-DEGRADATION-RECOVERY-2026-09-14
  useEffect(() => {
    const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";
    const fetchTerms = async () => {
      try {
        const res = await fetch(`${basePath}/api/public/portal/terms`);
        if (res.ok) {
          const resJson = await res.json();
          const termsData = resJson && typeof resJson === 'object' && 'data' in resJson ? resJson.data : resJson;
          if (termsData?.content) setTermsContent(termsData.content);
        }
      } catch {
        // Fallback handled in render
      }
    };
    fetchTerms();
  }, []);

  // Modal Escape Listener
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

  // Auto-focus first OTP input on MFA step enter
  useEffect(() => {
    if (isMfaStep) {
      const timer = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isMfaStep]);

  // Submit Handler
  const handleLoginAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError({ type: 'validation', message: "Username or email is required" });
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

    await executeLogin();
  };

  const executeLogin = async () => {
    setError(null);
    setIsSubmitting(true);
    const minTime = new Promise(resolve => setTimeout(resolve, 500));

    try {
      if (isMfaStep) {
        if (otpValues.some((v: string) => !v)) {
          throw new Error("Please enter all 6 digits of the authenticator code");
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
          ? "Repeated failed attempts may trigger temporary IP throttling."
          : `Invalid credentials. ${Math.max(0, 5 - newAttempts)} attempts remaining.`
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

  const handleCancelMfa = () => {
    cancelMfa();
    setError(null);
    setOtpValues(Array(6).fill(""));
  };

  const handleAuthTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;

    event.preventDefault();
    const nextTab = activeTab === 'credentials' ? 'sso' : 'credentials';
    setActiveTab(nextTab);
    setError(null);
    document.getElementById(`auth-tab-${nextTab}`)?.focus();
  };

  if (user && !loading) return null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#07080a] text-zinc-300 font-sans flex flex-col justify-between selection:bg-sky-500/20 selection:text-sky-300 antialiased relative overflow-x-hidden">

      {/* Precision Technical Grid Background with Subtle Cyan Glow */}
      <div
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          backgroundColor: '#07080a',
          backgroundImage: `
            radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.06) 0%, transparent 65%),
            linear-gradient(to right, rgba(255, 255, 255, 0.015) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255, 255, 255, 0.015) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 24px 24px, 24px 24px'
        }}
      />

      {/* ─── Main Content Container ─── */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 my-auto z-10 w-full">
        <div className="w-full max-w-[420px] flex flex-col items-center">

          {/* Brand Logo & Header */}
          <div className="flex flex-col items-center mb-6 text-center">
            <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 shadow-lg group">
              <img src={logoSrc} alt="CNIAP" className="w-6 h-6 brightness-125" />
            </div>

            <h1 className="text-2xl font-bold tracking-wider text-zinc-100 font-mono">CNIAP</h1>
            <p className="text-[11px] text-zinc-400 mt-0.5 uppercase tracking-widest font-mono">
              Unified Core Management Plane
            </p>
          </div>

          {/* Auth Form Card */}
          <div className="w-full bg-[#0d0e12] border border-zinc-800/90 rounded-lg p-5 sm:p-6 shadow-2xl relative backdrop-blur-md">

            {/* Authentication Mode Tabs (Hidden during MFA step) */}
            {!isMfaStep && (
              <div role="tablist" aria-label="Authentication methods" className="grid grid-cols-2 gap-1 p-1 bg-[#050608] border border-zinc-800/80 rounded mb-5 text-[11px] font-mono">
                <button
                  type="button"
                  id="auth-tab-credentials"
                  role="tab"
                  aria-selected={activeTab === 'credentials'}
                  aria-controls="auth-panel-credentials"
                  tabIndex={activeTab === 'credentials' ? 0 : -1}
                  onClick={() => {
                    setActiveTab('credentials');
                    setError(null);
                  }}
                  onKeyDown={handleAuthTabKeyDown}
                  className={`py-1.5 px-2 rounded font-medium text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12] ${
                    activeTab === 'credentials'
                      ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Local / LDAP
                </button>
                <button
                  type="button"
                  id="auth-tab-sso"
                  role="tab"
                  aria-selected={activeTab === 'sso'}
                  aria-controls="auth-panel-sso"
                  tabIndex={activeTab === 'sso' ? 0 : -1}
                  onClick={() => {
                    setActiveTab('sso');
                    setError(null);
                  }}
                  onKeyDown={handleAuthTabKeyDown}
                  className={`py-1.5 px-2 rounded font-medium text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12] ${
                    activeTab === 'sso'
                      ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Campus SSO (SAML)
                </button>
              </div>
            )}

            {/* Form Subheader / Context */}
            <div className="pb-3 mb-4 border-b border-zinc-800/60 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-zinc-300 tracking-wide font-sans flex items-center gap-2">
                {isMfaStep ? (
                  <KeyRound className="w-4 h-4 text-sky-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                )}
                <span>
                  {isMfaStep
                    ? "Two-Factor Verification (TOTP)"
                    : activeTab === 'credentials'
                    ? "Operator Authentication"
                    : "Institutional Single Sign-On"}
                </span>
              </h2>

              {isMfaStep && (
                <button
                  type="button"
                  onClick={handleCancelMfa}
                  className="text-[11px] text-zinc-500 hover:text-sky-400 font-mono flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12]"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
              )}
            </div>

            {/* TAB 1: Standard Credentials Form */}
            {!isMfaStep && activeTab === 'credentials' && (
              <form id="auth-panel-credentials" role="tabpanel" aria-labelledby="auth-tab-credentials" tabIndex={0} onSubmit={handleLoginAction} className="min-h-[220px] flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  {/* Username / Email Field */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="username" className="text-[11px] font-medium text-zinc-400">
                        Username or Email
                      </label>
                      <span className="text-[10px] font-mono text-zinc-500">UID / EMAIL</span>
                    </div>
                    <input
                      type="text"
                      id="username"
                      name="username"
                      required
                      autoFocus
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="admin@politala.ac.id"
                      disabled={isSubmitting}
                      className="w-full bg-[#040507] border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-100 font-mono placeholder-zinc-600 focus:outline-none focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors duration-150"
                    />
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label htmlFor="password" className="text-[11px] font-medium text-zinc-400">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowForgotModal(true)}
                        className="text-[11px] text-zinc-500 hover:text-sky-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12]"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        id="password"
                        name="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="••••••••••••"
                        disabled={isSubmitting}
                        className="w-full bg-[#040507] border border-zinc-800 rounded px-3 py-2 text-xs text-zinc-100 font-mono placeholder-zinc-600 focus:outline-none focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors duration-150 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#040507]"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {capsLockOn && (
                      <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 flex items-center gap-1 mt-1.5 w-fit">
                        <AlertCircle className="w-3 h-3" /> CAPS LOCK IS ACTIVE
                      </span>
                    )}
                  </div>

                  {/* Error Banner */}
                  <AnimatePresence>
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-rose-500/10 border border-rose-500/25 rounded p-2.5 text-xs text-rose-400 space-y-0.5 font-sans"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{error.message}</span>
                        </div>
                        {error.suggestion && (
                          <p className="text-[10px] text-rose-400/80 pl-4 leading-relaxed font-mono">
                            {error.suggestion}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Submit Button (Cyan / Sky Theme) */}
                <button
                  type="submit"
                  disabled={isSubmitting || !identifier.trim() || !password}
                  className="w-full bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-zinc-950 font-semibold text-xs py-2.5 px-4 rounded transition-colors duration-150 flex items-center justify-center gap-2 shadow-sm uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed mt-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Console</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* TAB 2: Campus SSO / SAML View (Zero Layout Shift) */}
            {!isMfaStep && activeTab === 'sso' && (
              <div id="auth-panel-sso" role="tabpanel" aria-labelledby="auth-tab-sso" tabIndex={0} className="min-h-[220px] flex flex-col justify-between py-1">
                <div className="space-y-3">
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Authenticate using your institutional SAML identity provider for single sign-on access across campus network infrastructure.
                  </p>

                  <div className="p-3 bg-[#040507] border border-zinc-800/80 rounded space-y-1">
                    <div className="text-[11px] font-mono text-zinc-300 flex items-center gap-2">
                      <Server className="w-3.5 h-3.5 text-sky-400" />
                      <span>Politeknik Negeri Tanah Laut</span>
                    </div>
                    <p className="text-[10px] text-zinc-500">
                      Standard SAML 2.0 / Campus Federation Profile
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsSubmitting(true);
                    const basePath = import.meta.env.VITE_BASE_PATH || "/cniap";
                    window.location.assign(`${basePath}/api/v1/auth/saml/login`);
                  }}
                  disabled={isSubmitting}
                  className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold py-2.5 px-3.5 rounded text-xs transition-colors flex items-center justify-center gap-2 group disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12]"
                >
                  <Server className="w-3.5 h-3.5 text-sky-400" />
                  <span>Authenticate with Campus SSO</span>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300" />
                </button>
              </div>
            )}

            {/* Step 2: MFA / TOTP Challenge (Cyan / Sky Theme) */}
            {isMfaStep && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeLogin();
                }}
                className="space-y-4 min-h-[220px] flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <p className="text-xs text-zinc-400 text-center">
                    Enter the 6-digit verification code generated by your authenticator app for <span className="text-sky-400 font-mono font-bold">{identifier || "operator"}</span>:
                  </p>

                  <div className="flex justify-between gap-1.5 sm:gap-2 my-2" onPaste={handleOtpPaste}>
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
                        className="w-10 sm:w-11 h-11 text-center bg-[#040507] border border-zinc-800 rounded text-sm text-zinc-100 font-mono font-bold focus:outline-none focus:border-sky-500/80 focus:ring-1 focus:ring-sky-500/20 transition-colors"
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

                  {/* Error Banner */}
                  <AnimatePresence>
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-rose-500/10 border border-rose-500/25 rounded p-2.5 text-xs text-rose-400 space-y-0.5 font-sans"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{error.message}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="space-y-2">
                  <button
                    type="submit"
                    disabled={isSubmitting || otpValues.some(v => !v)}
                    className="w-full bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold text-xs py-2.5 px-4 rounded transition-colors flex items-center justify-center gap-2 uppercase tracking-wider disabled:opacity-40"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <span>Verify TOTP Token</span>
                        <Check className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCancelMfa}
                    className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0e12]"
                  >
                    Return to login credentials
                  </button>
                </div>
              </form>
            )}

          </div>

          {/* Sub-Card Institutional & Support Links */}
          <div className="mt-5 text-center">
            <div className="flex items-center justify-center gap-3 text-xs text-zinc-500 font-sans">
              <button
                type="button"
                onClick={() => setInfoModal({ open: true, type: 'support' })}
                className="hover:text-sky-400 transition-colors flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07080a]"
              >
                <Server className="w-3.5 h-3.5" /> NOC Helpdesk
              </button>
              <span className="text-zinc-800">•</span>
              <button
                type="button"
                onClick={() => setInfoModal({ open: true, type: 'legal' })}
                className="hover:text-sky-400 transition-colors flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07080a]"
              >
                <FileText className="w-3.5 h-3.5" /> System Terms
              </button>
              <span className="text-zinc-800">•</span>
              <button
                type="button"
                onClick={() => setInfoModal({ open: true, type: 'privacy' })}
                className="hover:text-sky-400 transition-colors flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07080a]"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Privacy Policy
              </button>
            </div>
          </div>

        </div>
      </main>

      {/* ─── Bottom Clean Minimal Footer ─── */}
      <footer className="w-full border-t border-zinc-800/80 bg-[#050608]/90 backdrop-blur-md px-4 sm:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-400 gap-2 sm:gap-0 z-10 font-sans">
        {/* Left: Campus & Platform Affiliation */}
        <div className="flex items-center gap-2">
          <span className="text-zinc-300 font-medium">CNIAP Enterprise</span>
          <span className="text-zinc-700">•</span>
          <span className="text-zinc-400">Politeknik Negeri Tanah Laut</span>
        </div>

        {/* Right: Core Version */}
        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-500">
          <span>Core v{APP_VERSION}</span>
        </div>
      </footer>

      {/* ─── Credential Recovery Modal ─── */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-[#0d0e12] border border-zinc-800 rounded-lg max-w-sm w-full p-6 shadow-2xl relative font-sans"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-800">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <HelpCircle className="w-4 h-4 text-amber-400" />
                  <span>Credential Recovery Protocol</span>
                </div>
                <button
                  onClick={() => setShowForgotModal(false)}
                  className="text-zinc-500 hover:text-zinc-300 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 bg-[#040507] border border-zinc-800/80 rounded mb-4 text-xs text-zinc-300 leading-relaxed space-y-2">
                <p>
                  Direct self-service password reset is disabled to enforce enterprise security governance.
                </p>
                <p>
                  Please contact the <strong className="text-zinc-100">Network Operations Center (NOC)</strong> or your system administrator to issue an authorized credential reset ticket.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="w-full bg-zinc-100 hover:bg-white text-zinc-950 font-semibold py-2 px-4 rounded text-xs transition-colors"
              >
                Return to Login
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Legal / Privacy / Support Modal ─── */}
      <AnimatePresence>
        {infoModal.open && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-[#0d0e12] border border-zinc-800 rounded-lg max-w-md w-full p-6 shadow-2xl relative font-sans flex flex-col max-h-[85vh]"
            >
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  {infoModal.type === 'legal' && <FileText className="w-4 h-4 text-sky-400" />}
                  {infoModal.type === 'privacy' && <ShieldCheck className="w-4 h-4 text-sky-400" />}
                  {infoModal.type === 'support' && <Server className="w-4 h-4 text-sky-400" />}
                  <span>
                    {infoModal.type === 'legal' && "System Terms of Service"}
                    {infoModal.type === 'privacy' && "Privacy & Audit Protocol"}
                    {infoModal.type === 'support' && "NOC Support & Contact"}
                  </span>
                </div>
                <button
                  onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                  className="text-zinc-500 hover:text-zinc-300 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto pr-2 space-y-3 text-xs text-zinc-300 leading-relaxed scrollbar-thin scrollbar-thumb-zinc-800 my-2">
                {infoModal.type === 'legal' && (
                  <div className="space-y-2.5">
                    {termsContent ? (
                      <div className="whitespace-pre-wrap">{termsContent}</div>
                    ) : (
                      <>
                        <p>
                          Access to this core network management plane is strictly restricted to authorized network administrators and operators.
                        </p>
                        <p>
                          All configuration mutations, session events, and operational queries are cryptographically logged for security audit compliance.
                        </p>
                        <div className="p-2.5 bg-[#040507] border border-zinc-800/80 rounded text-zinc-400 text-[11px]">
                          Governing Entity: Information & Communication Technology Unit, Politeknik Negeri Tanah Laut.
                        </div>
                      </>
                    )}
                  </div>
                )}

                {infoModal.type === 'privacy' && (
                  <div className="space-y-2.5">
                    <p>
                      Operator identifiers, IP addresses, and session telemetry are collected solely for security auditing, network forensics, and role-based access enforcement.
                    </p>
                    <p>
                      Audit logs are retained in accordance with standard 90-day retention policies and are not shared with external third parties without administrative authorization.
                    </p>
                  </div>
                )}

                {infoModal.type === 'support' && (
                  <div className="space-y-2.5">
                    <div className="p-3 bg-[#040507] rounded border border-zinc-800/80 space-y-2">
                      <div className="flex items-center gap-2 text-zinc-200">
                        <Mail className="w-3.5 h-3.5 text-sky-400" />
                        <span>noc@politala.ac.id</span>
                      </div>
                      <div className="flex items-center gap-2 text-zinc-200">
                        <Phone className="w-3.5 h-3.5 text-blue-400" />
                        <span>Campus Hotline / VoIP: Ext. 404 (Internal)</span>
                      </div>
                      <div className="flex items-center gap-2 text-zinc-200">
                        <Server className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Directorate Building 2nd Floor — NOC & Server Room</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setInfoModal(prev => ({ ...prev, open: false }))}
                className="w-full mt-4 bg-zinc-100 hover:bg-white text-zinc-950 font-semibold py-2 px-4 rounded text-xs transition-colors"
              >
                Close
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
