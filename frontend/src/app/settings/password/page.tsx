"use client";

/**
 * SETTINGS PASSWORD CHANGE PAGE
 * Simple inline form integrated into settings menu
 * This is NOT for force password changes (see /auth/force-password-change)
 */

import { apiFetch, setToken } from "@/lib/api-client";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    KeyRound,
    Loader2,
} from "lucide-react";
import { useRouter } from "@/lib/next-compat";
import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageContainer } from "@/components/ui/PageContainer";

export default function PasswordSettingsPage() {
    const router = useRouter();

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        current_password: "",
        new_password: "",
        confirm_password: "",
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        if (error) setError(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSuccess(null);
        setError(null);

        // Validation
        if (formData.new_password.length < 12) {
            setError("New password must be at least 12 characters long");
            return;
        }

        if (formData.new_password !== formData.confirm_password) {
            setError("New passwords do not match");
            return;
        }

        if (formData.current_password === formData.new_password) {
            setError("New password cannot be the same as the current password");
            return;
        }

        setLoading(true);

        try {
            const response = await apiFetch<{ access_token?: string, success: boolean }>("/auth/password/change", {
                method: "POST",
                body: JSON.stringify({
                    current_password: formData.current_password,
                    new_password: formData.new_password,
                }),
            });

            if (response.access_token) {
                setToken(response.access_token);
            }

            setSuccess("Password updated successfully");
            setFormData({ current_password: "", new_password: "", confirm_password: "" });

        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to change password. Please verify your credentials.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <PageContainer className="w-full max-w-3xl py-6">
            <PageHeader
                title="Change Password"
                subtitle="Update your account password and apply it across all active sessions."
                icon={KeyRound}
                breadcrumbs={[
                    { label: "Settings", href: "/settings" },
                    { label: "Password" }
                ]}
            />

            {/* Back Button */}
            <Button
                variant="ghost"
                onClick={() => router.back()}
                className="mb-6 pl-0 hover:bg-transparent text-muted-foreground hover:text-foreground group"
            >
                <div className="p-1.5 rounded-lg bg-surface-highlight/50 group-hover:bg-surface-highlight transition-colors mr-2">
                    <ArrowLeft className="w-4 h-4" />
                </div>
                Back to Settings
            </Button>

            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-3 bg-info/10 rounded-xl ring-1 ring-info/20">
                        <KeyRound className="w-6 h-6 text-info" />
                    </div>
                    <h1 className="text-2xl font-bold text-foreground tracking-tight">
                        Change Password
                    </h1>
                </div>
                <p className="text-sm text-muted-foreground ml-[60px]">
                    Update your account password to keep it secure
                </p>
            </div>

            {/* Form Card */}
            <Card className="bg-surface/40 backdrop-blur-xl border-border/50 p-6 shadow-glass">
                <form onSubmit={handleSubmit} className="space-y-5">
                    <AnimatePresence mode="wait">
                        {error && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 flex items-start gap-3"
                            >
                                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" />
                                <p className="text-sm text-destructive-foreground">{error}</p>
                            </motion.div>
                        )}

                        {success && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="bg-success/10 border border-success/20 rounded-lg px-4 py-3 flex items-start gap-3"
                            >
                                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-success" />
                                <p className="text-sm text-success-foreground">{success}</p>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Current Password */}
                    <div className="space-y-2">
                        <label htmlFor="current_password" className="block text-sm font-semibold text-foreground">
                            Current Password
                        </label>
                        <Input
                            id="current_password"
                            name="current_password"
                            type="password"
                            value={formData.current_password}
                            onChange={handleChange}
                            required
                            placeholder="Enter your current password"
                            autoComplete="current-password"
                        />
                    </div>

                    {/* New Password */}
                    <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <label htmlFor="new_password" className="block text-sm font-semibold text-foreground">
                                New Password
                            </label>
                            <span className="text-xs text-muted-foreground">Minimum 12 characters</span>
                        </div>
                        <Input
                            id="new_password"
                            name="new_password"
                            type="password"
                            value={formData.new_password}
                            onChange={handleChange}
                            required
                            minLength={12}
                            placeholder="Enter your new password"
                            autoComplete="new-password"
                        />
                    </div>

                    {/* Confirm Password */}
                    <div className="space-y-2">
                        <label htmlFor="confirm_password" className="block text-sm font-semibold text-foreground">
                            Confirm New Password
                        </label>
                        <Input
                            id="confirm_password"
                            name="confirm_password"
                            type="password"
                            value={formData.confirm_password}
                            onChange={handleChange}
                            required
                            placeholder="Confirm your new password"
                            autoComplete="new-password"
                        />
                    </div>

                    {/* Submit Button */}
                    <div className="pt-2">
                        <Button
                            type="submit"
                            disabled={loading}
                            className="w-full h-11 shadow-lg shadow-[rgba(6,182,212,0.2)]"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                    Updating...
                                </>
                            ) : (
                                "Update Password"
                            )}
                        </Button>
                    </div>

                    <p className="text-xs text-center text-muted-foreground">
                        Your password will be updated immediately across all devices
                    </p>
                </form>
            </Card>

            {/* Security Tips */}
            <div className="mt-6 p-4 bg-info/5 border border-info/10 rounded-lg">
                <h3 className="text-sm font-semibold text-foreground mb-2">Password Security Tips</h3>
                <ul className="text-xs text-muted-foreground space-y-1">
                    <li>• Use a combination of uppercase, lowercase, numbers, and symbols</li>
                    <li>• Avoid using personal information or common words</li>
                    <li>• Don&apos;t reuse passwords from other accounts</li>
                    <li>• Consider using a password manager</li>
                </ul>
            </div>
        </PageContainer>
    );
}
