import { useAuth } from "@/context/AuthContext";
import { apiPost } from "@/lib/api-client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { X, ShieldCheck, RefreshCw } from "lucide-react";

interface MfaSetupModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    mode?: "setup" | "regenerate";
}

type Step = "intro" | "password" | "scan" | "backup";

export default function MfaSetupModal({ isOpen, onClose, onSuccess, mode = "setup" }: MfaSetupModalProps) {
    const { validateSession } = useAuth(); // Use validateSession instead of refreshProfile
    const [step, setStep] = useState<Step>("intro");

    // Password Verification State
    const [password, setPassword] = useState("");

    const [secret, setSecret] = useState<string>("");
    const [qrUri, setQrUri] = useState<string>("");
    const [otpCode, setOtpCode] = useState<string>("");
    const [isLoading, setIsLoading] = useState(false);
    const [backupCodes, setBackupCodes] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);

    // 0. Intro -> Password Prompt
    const handleIntroNext = () => {
        setStep("password");
        setError(null);
        setPassword("");
    };

    // 1. Verify Password -> Start Setup (or Regenerate)
    const handleVerifyPassword = async () => {
        setIsLoading(true);
        setError(null);
        try {
            await apiPost("/auth/verify-password", {
                current_password: password,
            });

            if (mode === "regenerate") {
                await fetchBackupCodes();
                setStep("backup");
            } else {
                // If success, proceed to setup
                await handleStartSetup();
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Invalid password");
        } finally {
            setIsLoading(false);
        }
    };

    // 2. Start Setup (Get Secret)
    const handleStartSetup = async () => {
        try {
            const res = await apiPost<{ secret: string; qr_uri: string }>("/auth/mfa/setup", {});
            setSecret(res.secret);
            setQrUri(res.qr_uri);
            setStep("scan");
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to start MFA setup");
        } finally {
            setIsLoading(false);
        }
    };

    // 3. Verify OTP -> Enable MFA
    const handleVerify = async () => {
        if (otpCode.length !== 6) return;
        setIsLoading(true);
        setError(null);
        try {
            await apiPost("/auth/mfa/enable", {
                secret: secret,
                otp_code: otpCode
            });

            await fetchBackupCodes();

            // Refresh session to update user.mfa_enabled state
            await validateSession();

            setStep("backup");
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Invalid Code. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    // 4. Fetch Backup Codes
    const fetchBackupCodes = async () => {
        try {
            const res = await apiPost<{ recovery_codes: string[] }>("/auth/mfa/recovery-codes", {});
            setBackupCodes(res.recovery_codes);
        } catch (err) {
            console.error("Failed to fetch recovery codes", err);
        }
    };

    const handleClose = () => {
        if (step === "backup") {
            onSuccess();
        }
        setStep("intro");
        setSecret("");
        setQrUri("");
        setOtpCode("");
        setPassword("");
        setError(null);
        onClose();
    };

    const copyCodes = () => {
        navigator.clipboard.writeText(backupCodes.join("\n"));
        alert("Codes copied to clipboard! Save them securely.");
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm">
            <div className="relative w-full max-w-md bg-[#0b101b] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-slate-800">
                    <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-sky-500" />
                        {mode === "regenerate" ? "Regenerate Backup Codes" : "Setup 2-Step Verification"}
                    </h2>
                    <button onClick={handleClose} className="text-slate-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6">
                    {/* Error Display */}
                    {error && (
                        <div className="mb-6 p-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg">
                            {error}
                        </div>
                    )}

                    {/* Step 1: Intro */}
                    {step === "intro" && (
                        <div className="space-y-4">
                            <p className="text-slate-400 text-sm leading-relaxed">
                                {mode === "regenerate"
                                    ? "This will invalidate all previous backup codes. You must verify your password to generate a new set of codes."
                                    : "Protect your account by requiring a 6-digit code from your authenticator app (Google Auth, Authy, etc.) in addition to your password."
                                }
                            </p>
                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    onClick={handleClose}
                                    className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleIntroNext}
                                    className="px-4 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors shadow-lg shadow-[rgba(14,165,233,0.2)]"
                                >
                                    Get Started
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Step 1.5: Password Verification */}
                    {step === "password" && (
                        <div className="space-y-4">
                            <p className="text-sm text-slate-400">
                                For security, please verify your password to continue.
                            </p>
                            <input
                                type="password"
                                placeholder="Current Password"
                                className="w-full bg-[#050912] border border-slate-800 rounded-lg px-4 py-3 text-white outline-none focus:border-[rgba(14,165,233,0.5)] focus:ring-1 focus:ring-[rgba(14,165,233,0.5)] transition-all"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoFocus
                                onKeyDown={(e) => e.key === "Enter" && handleVerifyPassword()}
                            />
                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    onClick={() => setStep("intro")}
                                    className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
                                    disabled={isLoading}
                                >
                                    Back
                                </button>
                                <button
                                    onClick={handleVerifyPassword}
                                    disabled={!password || isLoading}
                                    className="px-4 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors shadow-lg shadow-[rgba(14,165,233,0.2)] disabled:opacity-[0.5] disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    {isLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                                    Verify
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Step 2: Scan QR */}
                    {step === "scan" && (
                        <div className="space-y-6 text-center">
                            <div className="flex justify-center p-4 bg-white rounded-xl w-fit mx-auto ring-4 ring-[rgba(255,255,255,0.1)]">
                                <QRCodeSVG value={qrUri} size={160} />
                            </div>

                            <div className="text-sm text-slate-400">
                                Scan with your authenticator app.
                            </div>

                            <div className="space-y-3">
                                <input
                                    type="text"
                                    maxLength={6}
                                    placeholder="000000"
                                    className="text-center text-3xl tracking-[0.5em] font-mono w-full bg-[#050912] border border-slate-800 rounded-lg py-3 text-white focus:border-[rgba(14,165,233,0.5)] focus:ring-1 focus:ring-[rgba(14,165,233,0.5)] outline-none transition-all placeholder:text-slate-800"
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                                    onKeyDown={(e) => e.key === "Enter" && handleVerify()}
                                    autoFocus
                                />
                                <p className="text-xs text-slate-500">Enter the 6-digit code</p>
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    onClick={handleClose}
                                    className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleVerify}
                                    disabled={otpCode.length !== 6 || isLoading}
                                    className="px-4 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors shadow-lg shadow-[rgba(14,165,233,0.2)] disabled:opacity-[0.5] disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    {isLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                                    Scan the QR code &amp; Enable
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Step 3: Backup Codes */}
                    {step === "backup" && (
                        <div className="space-y-6">
                            <div className="p-3 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-lg text-emerald-400 text-sm font-medium text-center">
                                {mode === "regenerate" ? "✓ New Codes Generated" : "✓ MFA Enabled Successfully"}
                            </div>

                            <div className="bg-[rgba(0,0,0,0.4)] border border-[rgba(255,255,255,0.1)] rounded-xl p-4 font-mono text-sm grid grid-cols-2 gap-3 text-center">
                                {backupCodes.map((code) => (
                                    <div key={code} className="text-slate-300 tracking-wider select-all cursor-text hover:text-white transition-colors">
                                        {code}
                                    </div>
                                ))}
                            </div>

                            <p className="text-xs text-slate-500 text-center">
                                Save these backup codes securely. You will not see them again.
                            </p>

                            <div className="flex justify-between items-center pt-2">
                                <button
                                    onClick={copyCodes}
                                    className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white border border-slate-700 rounded-lg hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                                >
                                    Copy Codes
                                </button>
                                <button
                                    onClick={handleClose}
                                    className="px-6 py-2 text-sm font-medium text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors shadow-lg shadow-[rgba(14,165,233,0.2)]"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
