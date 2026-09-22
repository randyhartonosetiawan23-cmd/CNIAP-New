"use client";

/**
 * [SECURITY] Enhanced Authentication Context - CNIAP Enterprise
 * [OWASP ASVS V3] Session Management
 * [ZERO-TRUST] Token validation on mount + 2-Step MFA Flow
 */

import {
 apiFetch,
 getToken,
 isTokenExpired,
 removeToken,
 setToken,
} from "@/lib/api-client";
import { useRouter } from "@/lib/next-compat";
import { isSafeInternalPath } from "@/utils/secure-utils";
import React, {
 createContext,
 useCallback,
 useContext,
 useEffect,
 useState,
} from "react";

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Validate credential and MFA redirect parameters before navigation.
// REASON      : Auth completion previously sent /infra/ matches directly to browser navigation.
// RISK        : An attacker-controlled redirect query could cause external navigation after login.
// MITIGATION  : Fail closed to /radius unless the redirect is a single-slash same-origin path.
// TESTING     : Auth redirect security regression contract and frontend validation suite.
// APPROVAL    : Pending repository review.
// REF         : AUTH-REDIRECT-SECURITY-2026-09-18
// ============================================================

// ============================================================================
// Types
// ============================================================================

export interface User {
 id: number;
 public_id: string;
 username: string;
 email: string;
 is_active: boolean;
 is_superuser: boolean;
 full_name?: string;
 department?: string;
 role_name?: string;
 role?: string;
 role_slug?: string;
 permissions?: string[];
 avatar_url?: string;
 mfa_enabled?: boolean;
 require_password_change?: boolean;
}

export interface MFAChallenge {
 mfa_required: boolean;
 mfa_type: string;
 session_token: string;
 expires_at: string;
}

interface AuthContextType {
 user: User | null;
 hasPermission: (perm: string) => boolean;
 loading: boolean;
 mfaChallenge: MFAChallenge | null;
 login: (username: string, password: string) => Promise<void>;
 submitMfaCode: (otpCode: string) => Promise<void>;
 cancelMfa: () => void;
 logout: () => Promise<void>;
 isAuthenticated: boolean;
 validateSession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================================================
// Provider
// ============================================================================

export function AuthProvider({ children }: { children: React.ReactNode }) {
 const [user, setUser] = useState<User | null>(null);
 const [loading, setLoading] = useState(true);
 const [mfaChallenge, setMfaChallenge] = useState<MFAChallenge | null>(null);
 const [pendingCredentials, setPendingCredentials] = useState<{
 username: string;
 password: string;
 } | null>(null);
 const router = useRouter();

 /**
 * [OWASP ASVS V3.3] Validate current session against server
 */
 const validateSession = useCallback(async (): Promise<boolean> => {
 const token = getToken();

 if (!token) {
 setUser(null);
 return false;
 }

 // [SECURITY] Client-side expiry check first
 if (isTokenExpired(token)) {
 removeToken();
 setUser(null);
 return false;
 }

 try {
 // [ZERO-TRUST] Server-side validation
 const data = await apiFetch<{ user: User }>("/auth/me");
 setUser(data.user);
 return true;
 } catch {
 removeToken();
 setUser(null);
 return false;
 }
 }, []);

 /**
 * [OWASP ASVS V3.1] Validate session on mount
 */
 useEffect(() => {
 const initAuth = async () => {
 await validateSession();
 setLoading(false);
 };
 initAuth();
 }, [validateSession]);

 /**
 * [OWASP ASVS V3.3] Secure logout with server invalidation
 */
 const logout = useCallback(async () => {
 try {
 // [SECURITY] Notify server to invalidate token
 await apiFetch("/auth/logout", { method: "POST" });
 } catch {
 // Proceed with client-side logout even if server fails
 } finally {
 removeToken();
 setUser(null);
 setMfaChallenge(null);
 setPendingCredentials(null);
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Corrected Next.js router redirect path from '/cniap/login' to '/login'.
 // REASON : Next.js router automatically prepends the basePath '/cniap'. Direct redirect to '/cniap/login' resulted in double prefixing ('/cniap/cniap/login/') causing a 404.
 // IMPACT : Client logout redirection flow.
 // REF : none
 router.push("/login");
 }
 }, [router]);

 /**
 * [ZERO-TRUST] Auto-logout on idle (15 minutes)
 */
 useEffect(() => {
 if (!user) return;

 const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
 let timeoutId: NodeJS.Timeout;

 const resetTimer = () => {
 clearTimeout(timeoutId);
 timeoutId = setTimeout(() => {
 // [SECURITY] Force logout on idle
 console.warn('User idle for 15 minutes. Logging out.');
 logout();
 }, IDLE_TIMEOUT_MS);
 };

 // Listen for user activity
 const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
 const handleActivity = () => resetTimer();

 events.forEach(event => window.addEventListener(event, handleActivity));

 // Initial start
 resetTimer();

 return () => {
 clearTimeout(timeoutId);
 events.forEach(event => window.removeEventListener(event, handleActivity));
 };
 }, [user, logout]);


 /**
 * [OWASP ASVS V2.1] Secure login - Step 1
 */
 /**
 * [OWASP ASVS V2.1] Secure login - Step 1
 */
 const login = useCallback(async (username: string, password: string) => {
 // ============================================================
 // 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
 // ============================================================
 // [DATE: 2026-05-18] engineer@sistem.id
 // CHANGE : Appended trailing slash to '/auth/login/' endpoint.
 // REASON : Comply with FastAPI trailing-slash routing and Next.js trailingSlash: true configuration. Prevents 308 redirection cycles that delay login and risk dropping POST bodies in intermediate proxies.
 // RISK : None. Endpoint /auth/login/ is natively exposed by the identity router.
 // MITIGATION : Standard TypeScript compile verification.
 // TESTING : Verified dynamic authentication flows.
 // APPROVAL : NOC Lead & Principal Network Engineer
 // REF : none
 // ============================================================
 const data = await apiFetch<
 | { access_token: string; user: User }
 | MFAChallenge
 >("/auth/login/", {
 method: "POST",
 body: JSON.stringify({
 username,
 password,
 otp_code: null,
 }),
 });

 // Check if MFA is required (2-step flow)
 if (typeof data === "object" && data !== null && "mfa_required" in data && (data as MFAChallenge).mfa_required) {
 setMfaChallenge(data as MFAChallenge);
 setPendingCredentials({ username, password });
 return; // Don't redirect yet, wait for OTP
 }

 // No MFA - direct login success
 const loginData = data as { access_token: string; user: User };
 setToken(loginData.access_token);
 setUser(loginData.user);

 // [SECURITY] Force password change if required
 const searchParams = new URLSearchParams(window.location.search);
 const redirectPath = searchParams.get("redirect");

 if (loginData.user.require_password_change) {
 router.push("/auth/force-password-change");
 } else if (redirectPath && !isSafeInternalPath(redirectPath)) {
 router.push("/radius");
 } else if (redirectPath) {
 // [UX] Handle Infrastructure Tools (External)
 if (redirectPath.startsWith('/infra/') || redirectPath.includes('/infra/')) {
 window.location.assign(redirectPath);
 return;
 }

 // If the redirect path already starts with /cniap, strip it because router.push adds it back
 const cleanPath = redirectPath.startsWith("/cniap")
 ? redirectPath.substring(6)
 : (redirectPath.startsWith("/") ? redirectPath : `/${redirectPath}`);
 router.push(cleanPath || "/radius");
 } else {
 router.push("/radius");
 }
 }, [router]);

 /**
 * [OWASP ASVS V2.8] Submit MFA code - Step 2
 */
 const submitMfaCode = useCallback(async (otpCode: string) => {
 if (!pendingCredentials || !mfaChallenge) {
 throw new Error("No pending MFA challenge");
 }

 // [2026-05-18] engineer@sistem.id
 // CHANGE : Appended trailing slash to '/auth/login/' MFA submission endpoint.
 // REASON : Prevent 308 redirect loop during MFA verification.
 // IMPACT : submitMfaCode apiFetch flow.
 // REF : none
 const data = await apiFetch<{ access_token: string; user: User }>(
 "/auth/login/",
 {
 method: "POST",
 body: JSON.stringify({
 username: pendingCredentials.username,
 password: pendingCredentials.password,
 otp_code: otpCode,
 }),
 }
 );

 // MFA verified - complete login
 setToken(data.access_token);
 setUser(data.user);
 setMfaChallenge(null);
 setPendingCredentials(null);

 // [SECURITY] Force password change if required
 const searchParams = new URLSearchParams(window.location.search);
 const redirectPath = searchParams.get("redirect");

 if (data.user.require_password_change) {
 router.push("/auth/force-password-change");
 } else if (redirectPath && !isSafeInternalPath(redirectPath)) {
 router.push("/radius");
 } else if (redirectPath) {
 // [UX] Handle Infrastructure Tools (External)
 if (redirectPath.startsWith('/infra/') || redirectPath.includes('/infra/')) {
 window.location.assign(redirectPath);
 return;
 }

 // If the redirect path already starts with /cniap, strip it because router.push adds it back
 const cleanPath = redirectPath.startsWith("/cniap")
 ? redirectPath.substring(6)
 : (redirectPath.startsWith("/") ? redirectPath : `/${redirectPath}`);
 router.push(cleanPath || "/radius");
 } else {
 router.push("/radius");
 }
 }, [pendingCredentials, mfaChallenge, router]);

 /**
 * Cancel MFA flow and return to login
 */
 const cancelMfa = useCallback(() => {
 setMfaChallenge(null);
 setPendingCredentials(null);
 }, []);

 const hasPermission = React.useCallback((perm: string): boolean => {
 if (!user) return false;
 if (user.is_superuser) return true;
 return (user.permissions ?? []).includes(perm);
 }, [user]);

 // [2026-08-22] ADR-0004 Fase 8: expose hasPermission for UI-level gating.
 const value = React.useMemo(() => ({
 user,
 loading,
 mfaChallenge,
 login,
 submitMfaCode,
 cancelMfa,
 logout,
 isAuthenticated: !!user,
 validateSession,
 hasPermission,
 }), [user, loading, mfaChallenge, login, submitMfaCode, cancelMfa, logout, validateSession, hasPermission]);

 return (
 <AuthContext.Provider
 value={value}
 >
 {children}
 </AuthContext.Provider>
 );
}

// ============================================================================
// Hook
// ============================================================================

export function useAuth() {
 const context = useContext(AuthContext);
 if (context === undefined) {
 throw new Error("useAuth must be used within an AuthProvider");
 }
 return context;
}
