"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { apiFetch, setToken } from "@/utils/api";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    KeyRound,
    Loader2,
    ShieldCheck
} from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useState } from "react";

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
            // Backend expects JSON body with PasswordChangeRequest schema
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

            setSuccess("Password changed successfully. Redirecting...");
            setFormData({ current_password: "", new_password: "", confirm_password: "" });

            setTimeout(() => {
                router.push("/dashboard");
            }, 2000);

        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to change password");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-2xl mx-auto">
            <button
                onClick={() => router.back()}
                className="flex items-center gap-2 text-gray-400 hover:text-white mb-6 transition-colors"
            >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Settings</span>
            </button>

            <GlassCard>
                <div className="flex items-center gap-4 mb-6 pb-6 border-b border-white/5">
                    <div className="p-3 rounded-xl bg-blue-500/20 text-blue-400">
                        <KeyRound className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white">Change Password</h1>
                        <p className="text-sm text-gray-400">Update your account password</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Error / Success Messages */}
                    {error && (
                        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400">
                            <AlertTriangle className="w-5 h-5 shrink-0" />
                            <p className="text-sm">{error}</p>
                        </div>
                    )}

                    {success && (
                        <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center gap-3 text-green-400">
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <p className="text-sm">{success}</p>
                        </div>
                    )}

                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-1.5">
                                Current Password
                            </label>
                            <input
                                type="password"
                                name="current_password"
                                value={formData.current_password}
                                onChange={handleChange}
                                required
                                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                                placeholder="Enter your current password"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-1.5">
                                New Password
                            </label>
                            <input
                                type="password"
                                name="new_password"
                                value={formData.new_password}
                                onChange={handleChange}
                                required
                                minLength={12}
                                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                                placeholder="Enter new password (min. 12 characters)"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-1.5">
                                Confirm New Password
                            </label>
                            <input
                                type="password"
                                name="confirm_password"
                                value={formData.confirm_password}
                                onChange={handleChange}
                                required
                                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                                placeholder="Re-enter new password"
                            />
                        </div>
                    </div>

                    <div className="pt-4 border-t border-white/5">
                        <div className="flex items-start gap-3 mb-6 p-4 rounded-lg bg-blue-500/5 border border-blue-500/10">
                            <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                            <div className="text-sm text-gray-400 space-y-1">
                                <p className="font-medium text-blue-400">Password Requirements</p>
                                <ul className="list-disc pl-4 space-y-0.5">
                                    <li>Minimum 12 characters long</li>
                                    <li>Must be different from current password</li>
                                    <li>Will logout all other active sessions</li>
                                </ul>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => router.back()}
                                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-all"
                            >
                                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                                {loading ? "Updating..." : "Update Password"}
                            </button>
                        </div>
                    </div>
                </form>
            </GlassCard>
        </div>
    );
}
