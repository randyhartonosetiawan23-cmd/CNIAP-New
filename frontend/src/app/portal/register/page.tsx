"use client";

import { CheckCircle, ChevronLeft, Loader2, UserPlus, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

interface RegisterResult {
    status: "success" | "failed";
    message: string;
}

export default function RegisterPage() {
    const [formData, setFormData] = useState({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        confirm_password: "",
        accept_terms: false,
    });

    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<RegisterResult | null>(null);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value,
        }));
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        if (formData.password !== formData.confirm_password) {
            setResult({ status: "failed", message: "Passwords do not match" });
            return;
        }

        if (!formData.accept_terms) {
            setResult({ status: "failed", message: "You must accept the terms & conditions" });
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = await fetch(`${API_URL}/public/portal/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    full_name: formData.full_name,
                    email: formData.email,
                    phone: formData.phone || null,
                    password: formData.password,
                    accept_terms: formData.accept_terms,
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
                    <UserPlus className="w-8 h-8 text-white" />
                </div>
                <h1
                    className="text-2xl font-bold tracking-tight"
                    style={{ color: "var(--color-foreground)" }}
                >
                    Guest Registration
                </h1>
                <p
                    className="text-sm mt-1"
                    style={{ color: "var(--color-foreground-muted)" }}
                >
                    Create a temporary account
                </p>
            </div>

            {/* Register Card */}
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

                {result?.status === "success" ? (
                    <div className="text-center py-8">
                        <div className="mx-auto w-12 h-12 bg-green-500/10 rounded-full flex items-center justify-center mb-4" style={{ color: "var(--color-success)" }}>
                            <CheckCircle className="w-6 h-6" />
                        </div>
                        <h3 className="text-lg font-medium mb-2" style={{ color: "var(--color-foreground)" }}>Registration Successful!</h3>
                        <p className="text-sm mb-6" style={{ color: "var(--color-foreground-muted)" }}>
                            {result.message}
                        </p>
                        <Link
                            href="/portal"
                            className="block w-full py-3 rounded-xl font-medium text-sm btn-primary text-center"
                        >
                            Go to Login
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleRegister} className="space-y-4">
                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Full Name</label>
                            <input
                                type="text"
                                name="full_name"
                                value={formData.full_name}
                                onChange={handleChange}
                                className="w-full px-4 py-2.5 rounded-xl glass-input text-sm"
                                style={{ color: "var(--color-foreground)" }}
                                placeholder="John Doe"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Email Address</label>
                            <input
                                type="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                className="w-full px-4 py-2.5 rounded-xl glass-input text-sm"
                                style={{ color: "var(--color-foreground)" }}
                                placeholder="john@example.com"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Phone (Optional)</label>
                            <input
                                type="tel"
                                name="phone"
                                value={formData.phone}
                                onChange={handleChange}
                                className="w-full px-4 py-2.5 rounded-xl glass-input text-sm"
                                style={{ color: "var(--color-foreground)" }}
                                placeholder="+62..."
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Password</label>
                                <input
                                    type="password"
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    className="w-full px-4 py-2.5 rounded-xl glass-input text-sm"
                                    style={{ color: "var(--color-foreground)" }}
                                    placeholder="••••••••"
                                    minLength={8}
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--color-foreground-muted)" }}>Confirm</label>
                                <input
                                    type="password"
                                    name="confirm_password"
                                    value={formData.confirm_password}
                                    onChange={handleChange}
                                    className="w-full px-4 py-2.5 rounded-xl glass-input text-sm"
                                    style={{ color: "var(--color-foreground)" }}
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                        </div>

                        <div className="flex items-start gap-2">
                            <input
                                type="checkbox"
                                name="accept_terms"
                                id="accept_terms"
                                checked={formData.accept_terms}
                                onChange={handleChange}
                                className="mt-1 rounded"
                            />
                            <label htmlFor="accept_terms" className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                I agree to the <Link href="/terms" className="text-brand-primary hover:underline">Terms &amp; Conditions</Link> and <Link href="/privacy" className="text-brand-primary hover:underline">Data Privacy Policy</Link>.
                            </label>
                        </div>

                        {result && result.status === "failed" && (
                            <div className="flex items-center gap-2 p-3 rounded-xl text-sm bg-red-500/10" style={{ color: "var(--color-danger)" }}>
                                <XCircle className="w-4 h-4" />
                                {result.message}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 rounded-xl font-medium text-sm btn-primary flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Register"}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
