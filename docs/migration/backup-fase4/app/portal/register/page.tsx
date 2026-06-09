"use client";

import { PortalAuthShell } from "@/components/features/portal/PortalAuthShell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { CheckCircle, Loader2 } from "lucide-react";
import { Link } from "react-router";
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
        <PortalAuthShell
            title="Guest Registration"
            subtitle="Create a temporary account"
        >
            {result?.status === "success" ? (
                <div className="text-center py-4 space-y-4">
                    <div className="mx-auto w-12 h-12 bg-[rgba(16,185,129,0.1)] rounded-full flex items-center justify-center">
                        <CheckCircle className="w-6 h-6 text-emerald-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground">Registration Successful</h3>
                    <p className="text-sm text-muted-foreground">{result.message}</p>
                    <Button asChild className="w-full">
                        <Link to="/portal">Go to Login</Link>
                    </Button>
                </div>
            ) : (
                <form onSubmit={handleRegister} className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="full_name">Full Name</Label>
                        <Input
                            id="full_name"
                            type="text"
                            name="full_name"
                            value={formData.full_name}
                            onChange={handleChange}
                            placeholder="John Doe"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="email">Email Address</Label>
                        <Input
                            id="email"
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            placeholder="john@example.com"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="phone">Phone (Optional)</Label>
                        <Input
                            id="phone"
                            type="tel"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            placeholder="+62..."
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="password">Password</Label>
                            <Input
                                id="password"
                                type="password"
                                name="password"
                                value={formData.password}
                                onChange={handleChange}
                                placeholder="••••••••"
                                minLength={8}
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="confirm_password">Confirm Password</Label>
                            <Input
                                id="confirm_password"
                                type="password"
                                name="confirm_password"
                                value={formData.confirm_password}
                                onChange={handleChange}
                                placeholder="••••••••"
                                required
                            />
                        </div>
                    </div>

                    <Checkbox
                        name="accept_terms"
                        checked={formData.accept_terms}
                        onCheckedChange={(checked) => {
                            setFormData((prev) => ({ ...prev, accept_terms: checked }));
                        }}
                        size="sm"
                        label="I agree to the Terms and Privacy Policy"
                        description={
                            "By registering, you accept the service terms and data policy."
                        }
                    />

                    {result?.status === "failed" && (
                        <Alert variant="destructive">
                            <AlertTitle>Registration Failed</AlertTitle>
                            <AlertDescription>{result.message}</AlertDescription>
                        </Alert>
                    )}

                    <Button type="submit" disabled={loading} className="w-full" isLoading={loading}>
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Register"}
                    </Button>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                        By continuing, you agree to the <Link to="/terms" className="text-primary hover:underline">Terms</Link> and <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>.
                    </p>
                </form>
            )}
        </PortalAuthShell>
    );
}
