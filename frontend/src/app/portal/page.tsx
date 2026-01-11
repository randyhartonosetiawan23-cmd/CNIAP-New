"use client";

/**
 * Captive Portal Login Page - CNIAP
 * Public page for hotspot authentication
 *
 * Features:
 * - Username/Password login
 * - Voucher code input
 * - Google OAuth
 * - Terms & Conditions
 */

import { CheckCircle, Chrome, Key, Loader2, Ticket, User, XCircle } from "lucide-react";
import { AppLogo } from "@/components/AppLogo";
import Link from "next/link";
import { useEffect, useState } from "react";


const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

interface Terms {
    title: string;
    content: string;
    version: string;
}

interface LoginResult {
    status: "success" | "failed";
    message: string;
    redirect_url?: string;
}

export default function PortalPage() {
    const [tab, setTab] = useState<"login" | "voucher">("login");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [voucher, setVoucher] = useState("");
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [terms, setTerms] = useState<Terms | null>(null);
    const [showTerms, setShowTerms] = useState(false);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<LoginResult | null>(null);

    // Get MAC from URL params (set by MikroTik)
    const [macAddress, setMacAddress] = useState("");

    useEffect(() => {
        // Read params from URL (MikroTik passes these)
        const params = new URLSearchParams(window.location.search);
        setMacAddress(params.get("mac") || "");

        // Fetch terms
        fetch(`${API_URL}/portal/terms`)
            .then(r => r.json())
            .then(setTerms)
            .catch(() => { });
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!termsAccepted) {
            setResult({ status: "failed", message: "Please accept the terms & conditions" });
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = await fetch(`${API_URL}/portal/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: tab === "login" ? username : voucher,
                    password: tab === "login" ? password : voucher,
                    mac: macAddress,
                }),
            });

            const data: LoginResult = await response.json();
            setResult(data);

            if (data.status === "success" && data.redirect_url) {
                setTimeout(() => {
                    window.location.href = data.redirect_url!;
                }, 1500);
            }
        } catch {
            setResult({ status: "failed", message: "Connection error. Please try again." });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full max-w-md">
            {/* Logo Card */}
            <div className="text-center mb-8">
                <div className="inline-block mb-4">
                    <AppLogo size={64} animate={true} />
                </div>
                <h1
                    className="text-2xl font-bold tracking-tight"
                    style={{ color: "var(--color-foreground)" }}
                >
                    Campus Network
                </h1>
                <p
                    className="text-sm mt-1"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    Connect to the internet
                </p>
            </div>

            {/* Login Card */}
            <div
                className="rounded-2xl p-6 shadow-2xl"
                style={{
                    backgroundColor: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                }}
            >
                {/* Tabs */}
                <div className="flex mb-6 rounded-xl p-1" style={{ backgroundColor: "var(--color-input)" }}>
                    <button
                        onClick={() => setTab("login")}
                        className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${tab === "login" ? "shadow" : ""
                            }`}
                        style={{
                            backgroundColor: tab === "login" ? "var(--color-primary)" : "transparent",
                            color: tab === "login" ? "var(--color-primary-foreground)" : "var(--color-foreground-muted)",
                        }}
                    >
                        <User className="w-4 h-4 inline mr-2" />
                        Login
                    </button>
                    <button
                        onClick={() => setTab("voucher")}
                        className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${tab === "voucher" ? "shadow" : ""
                            }`}
                        style={{
                            backgroundColor: tab === "voucher" ? "var(--color-primary)" : "transparent",
                            color: tab === "voucher" ? "var(--color-primary-foreground)" : "var(--color-foreground-muted)",
                        }}
                    >
                        <Ticket className="w-4 h-4 inline mr-2" />
                        Voucher
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleLogin} className="space-y-4">
                    {tab === "login" ? (
                        <>
                            <div>
                                <label
                                    className="block text-xs font-medium mb-1.5"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    Username or Email
                                </label>
                                <div className="relative">
                                    <User
                                        className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                                        style={{ color: "var(--color-foreground-muted)" }}
                                    />
                                    <input
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                                        style={{ color: "var(--color-foreground)" }}
                                        placeholder="your.email@campus.ac.id"
                                        required
                                    />
                                </div>
                            </div>
                            <div>
                                <label
                                    className="block text-xs font-medium mb-1.5"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                >
                                    Password
                                </label>
                                <div className="relative">
                                    <Key
                                        className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                                        style={{ color: "var(--color-foreground-muted)" }}
                                    />
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                                        style={{ color: "var(--color-foreground)" }}
                                        placeholder="••••••••"
                                        required
                                    />
                                </div>
                                <div className="text-right mt-1">
                                    <Link href="/terms" className="text-brand-primary hover:underline" style={{ color: "var(--color-primary)" }}>Terms &amp; Conditions</Link>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div>
                            <label
                                className="block text-xs font-medium mb-1.5"
                                style={{ color: "var(--color-foreground-muted)" }}
                            >
                                Voucher Code
                            </label>
                            <div className="relative">
                                <Ticket
                                    className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                                    style={{ color: "var(--color-foreground-muted)" }}
                                />
                                <input
                                    type="text"
                                    value={voucher}
                                    onChange={(e) => setVoucher(e.target.value.toUpperCase())}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm uppercase tracking-widest"
                                    style={{ color: "var(--color-foreground)" }}
                                    placeholder="XXXX-XXXX-XXXX"
                                    maxLength={14}
                                    required
                                />
                            </div>
                        </div>
                    )}

                    {/* Terms */}
                    <div className="flex items-start gap-2">
                        <input
                            type="checkbox"
                            id="terms"
                            checked={termsAccepted}
                            onChange={(e) => setTermsAccepted(e.target.checked)}
                            className="mt-1 rounded"
                        />
                        <label
                            htmlFor="terms"
                            className="text-xs"
                            style={{ color: "var(--color-foreground-muted)" }}
                        >
                            I accept the{" "}
                            <button
                                type="button"
                                onClick={() => setShowTerms(true)}
                                className="underline"
                                style={{ color: "var(--color-primary)" }}
                            >
                                Terms &amp; Conditions
                            </button>
                        </label>
                    </div>

                    {/* Result */}
                    {result && (
                        <div
                            className={`flex items-center gap-2 p-3 rounded-xl text-sm ${result.status === "success" ? "bg-green-500/10" : "bg-red-500/10"
                                }`}
                            style={{
                                color: result.status === "success" ? "var(--color-success)" : "var(--color-danger)",
                            }}
                        >
                            {result.status === "success" ? (
                                <CheckCircle className="w-4 h-4" />
                            ) : (
                                <XCircle className="w-4 h-4" />
                            )}
                            {result.message}
                        </div>
                    )}

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 rounded-xl font-medium text-sm btn-primary flex items-center justify-center gap-2"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Connecting...
                            </>
                        ) : (
                            "Connect"
                        )}
                    </button>
                </form>

                {/* Divider */}
                <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px" style={{ backgroundColor: "var(--color-border)" }} />
                    <span className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                        or
                    </span>
                    <div className="flex-1 h-px" style={{ backgroundColor: "var(--color-border)" }} />
                </div>

                <div className="text-center mb-6">
                    <Link
                        href="/portal/register"
                        className="text-sm font-medium hover:underline"
                        style={{ color: "var(--color-primary)" }}
                    >
                        Create Guest Account
                    </Link>
                </div>

                {/* OAuth */}
                <button
                    type="button"
                    className="w-full py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-colors hover:bg-white/5"
                    style={{
                        backgroundColor: "var(--color-input)",
                        color: "var(--color-foreground)",
                        border: "1px solid var(--color-border)",
                    }}
                >
                    <Chrome className="w-4 h-4" />
                    Google (@politala.ac.id)
                </button>
            </div>

            {/* MAC Address */}
            {macAddress && (
                <p
                    className="text-center text-xs mt-4"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    Device: {macAddress}
                </p>
            )}

            {/* Terms Modal */}
            {showTerms && terms && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
                    onClick={() => setShowTerms(false)}
                >
                    <div
                        className="max-w-lg w-full rounded-2xl p-6 max-h-[80vh] overflow-y-auto"
                        style={{
                            backgroundColor: "var(--color-card)",
                            border: "1px solid var(--color-border)",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h2
                            className="text-lg font-bold mb-4"
                            style={{ color: "var(--color-foreground)" }}
                        >
                            {terms.title}
                        </h2>
                        <pre
                            className="text-sm whitespace-pre-wrap"
                            style={{ color: "var(--color-foreground-muted)" }}
                        >
                            {terms.content}
                        </pre>
                        <button
                            onClick={() => {
                                setTermsAccepted(true);
                                setShowTerms(false);
                            }}
                            className="w-full mt-6 py-2.5 rounded-xl font-medium text-sm btn-primary"
                        >
                            Accept &amp; Close
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
