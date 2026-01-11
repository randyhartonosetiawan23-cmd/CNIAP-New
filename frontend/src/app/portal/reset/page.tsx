"use client";

import { CheckCircle, ChevronLeft, Key, Loader2, Lock, Mail, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

interface Result {
    status: "success" | "failed";
    message: string;
}

function ResetForm() {
    const searchParams = useSearchParams();
    // const router = useRouter();
    const token = searchParams.get("token");

    // State
    const [email, setEmail] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<Result | null>(null);

    const isConfirmMode = !!token;

    const handleRequestReset = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setResult(null);

        try {
            const response = await fetch(`${API_URL}/public/password-reset/request`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            });

            const data = await response.json();
            setResult(data);
        } catch {
            setResult({ status: "failed", message: "Connection error. Please try again." });
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmReset = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setResult({ status: "failed", message: "Passwords do not match" });
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = await fetch(`${API_URL}/public/password-reset/confirm`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    token,
                    new_password: newPassword,
                    confirm_password: confirmPassword,
                }),
            });

            const data = await response.json();
            setResult(data);
        } catch {
            setResult({ status: "failed", message: "Connection error. Please try again." });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="w-full max-w-md">
            {/* Header */}
            <div className="text-center mb-8">
                <div
                    className="inline-flex items-center justify-center w-16 h-16 rounded-2xl shadow-2xl mb-4"
                    style={{ background: "var(--gradient-primary)" }}
                >
                    <Key className="w-8 h-8 text-white" />
                </div>
                <h1
                    className="text-2xl font-bold tracking-tight"
                    style={{ color: "var(--color-foreground)" }}
                >
                    {isConfirmMode ? "Set New Password" : "Reset Password"}
                </h1>
                <p
                    className="text-sm mt-1"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    {isConfirmMode ? "Enter your new credential" : "Enter your email to receive a link"}
                </p>
            </div>

            {/* Card */}
            <div
                className="rounded-2xl p-6 shadow-2xl"
                style={{
                    backgroundColor: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                }}
            >
                <Link
                    href="/portal"
                    className="inline-flex items-center text-xs mb-4 hover:underline"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    <ChevronLeft className="w-3 h-3 mr-1" />
                    Back to Login
                </Link>

                {result?.status === "success" && isConfirmMode ? (
                    <div className="text-center py-8">
                        <div className="mx-auto w-12 h-12 bg-green-500/10 rounded-full flex items-center justify-center mb-4" style={{ color: "var(--color-success)" }}>
                            <CheckCircle className="w-6 h-6" />
                        </div>
                        <h3 className="text-lg font-medium mb-2" style={{ color: "var(--color-foreground)" }}>Password Reset!</h3>
                        <p className="text-sm mb-6" style={{ color: "var(--color-foreground-muted)" }}>
                            Your password has been updated successfully.
                        </p>
                        <Link
                            href="/portal"
                            className="block w-full py-3 rounded-xl font-medium text-sm btn-primary text-center"
                        >
                            Login Now
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={isConfirmMode ? handleConfirmReset : handleRequestReset} className="space-y-4">

                        {isConfirmMode ? (
                            <>
                                <div>
                                    <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>New Password</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--color-foreground-muted)" }} />
                                        <input
                                            type="password"
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                                            style={{ color: "var(--color-foreground)" }}
                                            placeholder="••••••••"
                                            minLength={8}
                                            required
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Confirm Password</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--color-foreground-muted)" }} />
                                        <input
                                            type="password"
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                                            style={{ color: "var(--color-foreground)" }}
                                            placeholder="••••••••"
                                            required
                                        />
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div>
                                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Email Address</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--color-foreground-muted)" }} />
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                                        style={{ color: "var(--color-foreground)" }}
                                        placeholder="john@example.com"
                                        required
                                    />
                                </div>
                            </div>
                        )}

                        {result && (
                            <div className={`flex items-center gap-2 p-3 rounded-xl text-sm ${result.status === "success" ? "bg-green-500/10" : "bg-red-500/10"}`}
                                style={{ color: result.status === "success" ? "var(--color-success)" : "var(--color-danger)" }}>
                                {result.status === "success" ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                {result.message}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 rounded-xl font-medium text-sm btn-primary flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (isConfirmMode ? "Set New Password" : "Send Reset Link")}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

export default function ResetPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <ResetForm />
        </Suspense>
    );
}
