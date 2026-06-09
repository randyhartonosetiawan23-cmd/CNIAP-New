"use client";

import { PortalAuthShell } from "@/components/features/portal/PortalAuthShell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { CheckCircle } from "lucide-react";
import { Link } from "react-router";
import { useSearchParams } from "@/lib/next-compat";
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
        <PortalAuthShell
            title={isConfirmMode ? "Set New Password" : "Reset Password"}
            subtitle={isConfirmMode ? "Enter your new credential" : "Enter your email to receive a link"}
        >
            {result?.status === "success" && isConfirmMode ? (
                <div className="text-center py-4 space-y-4">
                    <div className="mx-auto w-12 h-12 bg-[rgba(16,185,129,0.1)] rounded-full flex items-center justify-center">
                        <CheckCircle className="w-6 h-6 text-emerald-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground">Password Updated</h3>
                    <p className="text-sm text-muted-foreground">Your password has been updated successfully.</p>
                    <Button asChild className="w-full">
                        <Link to="/portal">Login Now</Link>
                    </Button>
                </div>
            ) : (
                <form onSubmit={isConfirmMode ? handleConfirmReset : handleRequestReset} className="space-y-4">
                    {isConfirmMode ? (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor="newPassword">New Password</Label>
                                <Input
                                    id="newPassword"
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="••••••••"
                                    minLength={8}
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="confirmPassword">Confirm Password</Label>
                                <Input
                                    id="confirmPassword"
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                        </>
                    ) : (
                        <div className="space-y-1.5">
                            <Label htmlFor="email">Email Address</Label>
                            <Input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="john@example.com"
                                required
                            />
                        </div>
                    )}

                    {result && (
                        <Alert variant={result.status === "success" ? "success" : "destructive"}>
                            <AlertTitle>{result.status === "success" ? "Request Submitted" : "Reset Failed"}</AlertTitle>
                            <AlertDescription>{result.message}</AlertDescription>
                        </Alert>
                    )}

                    <Button type="submit" disabled={loading} className="w-full" isLoading={loading}>
                        {isConfirmMode ? "Set New Password" : "Send Reset Link"}
                    </Button>
                </form>
            )}
        </PortalAuthShell>
    );
}

export default function ResetPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <ResetForm />
        </Suspense>
    );
}
