"use client";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Captive Portal Login Page
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Public page for hotspot authentication with multi-method support:
 * - Username/Password (RADIUS-backed)
 * - Voucher code (one-time use)
 * - Google OAuth (Enterprise domains)
 * - Managed Terms & Conditions acceptance
 * 
 * @module pages/portal
 * @author CNIAP Team
 */

import { CheckCircle, Globe, Key, Ticket, User, XCircle } from "lucide-react";
import { AppLogo } from "@/components/layout/AppLogo";
import { Link } from "react-router";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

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
    const [macAddress] = useState(() => {
        if (typeof window === "undefined") {
            return "";
        }
        return new URLSearchParams(window.location.search).get("mac") || "";
    });

    useEffect(() => {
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
                    className="text-2xl font-bold tracking-tight text-foreground"
                >
                    Campus Network
                </h1>
                <p
                    className="text-sm mt-1 text-muted-foreground"
                >
                    Connect to the internet
                </p>
            </div>

            {/* Login Card */}
            <div
                className="rounded-2xl p-6 shadow-2xl bg-card border border-border"
            >
                {/* Tabs */}
                <div className="flex mb-6 rounded-xl p-1 bg-surface-highlight">
                    <Button
                        variant={tab === "login" ? "default" : "ghost"}
                        onClick={() => setTab("login")}
                        className={`flex-1 rounded-lg text-sm font-medium transition-all ${tab === "login" ? "shadow-md shadow-[rgba(6,182,212,0.2)]" : ""}`}
                    >
                        <User className="w-4 h-4 inline mr-2" />
                        Login
                    </Button>
                    <Button
                        variant={tab === "voucher" ? "default" : "ghost"}
                        onClick={() => setTab("voucher")}
                        className={`flex-1 rounded-lg text-sm font-medium transition-all ${tab === "voucher" ? "shadow-md shadow-[rgba(6,182,212,0.2)]" : ""}`}
                    >
                        <Ticket className="w-4 h-4 inline mr-2" />
                        Voucher
                    </Button>
                </div>

                {/* Form */}
                <form onSubmit={handleLogin} className="space-y-4">
                    {tab === "login" ? (
                        <>
                            <div className="space-y-1">
                                <label className="block text-sm font-medium text-foreground">Username or Email</label>
                                <div className="relative">
                                    <Input
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        className="pl-9 bg-background/50 text-sm"
                                        placeholder="your.email@campus.ac.id"
                                        required
                                    />
                                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="block text-sm font-medium text-foreground">Password</label>
                                <div className="relative">
                                    <Input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="pl-9 bg-background/50 text-sm"
                                        placeholder="••••••••"
                                        required
                                    />
                                    <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                </div>
                                <div className="text-right mt-1">
                                    <Link to="/terms" className="text-xs text-primary hover:underline">Terms &amp; Conditions</Link>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="space-y-1">
                            <label className="block text-sm font-medium text-foreground">Voucher Code</label>
                            <div className="relative">
                                <Input
                                    type="text"
                                    value={voucher}
                                    onChange={(e) => setVoucher(e.target.value.toUpperCase())}
                                    className="pl-9 bg-background/50 text-sm uppercase tracking-widest"
                                    placeholder="XXXX-XXXX-XXXX"
                                    maxLength={14}
                                    required
                                />
                                <Ticket className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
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
                            className="mt-1 rounded border-border bg-background text-primary focus:ring-[rgba(6,182,212,0.2)]"
                        />
                        <label
                            htmlFor="terms"
                            className="text-xs text-muted-foreground"
                        >
                            I accept the{" "}
                            <button
                                type="button"
                                onClick={() => setShowTerms(true)}
                                className="underline text-primary"
                            >
                                Terms &amp; Conditions
                            </button>
                        </label>
                    </div>

                    {/* Result */}
                    {result && (
                        <div
                            className={`flex items-center gap-2 p-3 rounded-xl text-sm ${result.status === "success" ? "bg-success/10 text-success border border-success/20" : "bg-destructive/10 text-destructive border border-destructive/20"
                                }`}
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
                    <Button
                        type="submit"
                        disabled={loading}
                        className="w-full py-6 rounded-xl font-bold text-sm shadow-lg shadow-[rgba(6,182,212,0.2)]"
                        isLoading={loading}
                        variant="default"
                    >
                        Connect Now
                    </Button>
                </form>

                {/* Divider */}
                <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
                        or continue with
                    </span>
                    <div className="flex-1 h-px bg-border" />
                </div>

                <div className="text-center mb-6">
                    <Link
                        to="/portal/register"
                        className="text-xs font-bold text-primary hover:underline"
                    >
                        Create Guest Account
                    </Link>
                </div>

                {/* OAuth */}
                <Button
                    variant="outline"
                    className="w-full py-5 rounded-xl font-medium text-xs flex items-center justify-center gap-2 transition-all bg-surface hover:bg-surface-highlight"
                >
                    <Globe className="w-4 h-4" />
                    Google SSO (@politala.ac.id)
                </Button>
            </div>

            {/* MAC Address */}
            {macAddress && (
                <p
                    className="text-center text-[10px] mt-4 font-mono text-muted-foreground opacity-50"
                >
                    Device Node: {macAddress}
                </p>
            )}

            {/* Terms Modal */}
            <Modal
                open={showTerms}
                onOpenChange={setShowTerms}
                title={terms?.title || "Terms & Conditions"}
                size="md"
            >
                <div className="space-y-4">
                    {terms ? (
                        <pre
                            className="text-sm whitespace-pre-wrap font-sans text-muted-foreground leading-relaxed"
                        >
                            {terms.content}
                        </pre>
                    ) : (
                        <div className="flex justify-center p-8">
                            <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                        </div>
                    )}
                    <Button
                        onClick={() => {
                            setTermsAccepted(true);
                            setShowTerms(false);
                        }}
                        className="w-full mt-4"
                    >
                        Accept &amp; Continue
                    </Button>
                </div>
            </Modal>
        </div>
    );
}
