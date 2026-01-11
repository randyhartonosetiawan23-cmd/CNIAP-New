"use client";

import React, { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { PremiumInput } from "@/components/ui/PremiumInput";
import { GlassButton } from "@/components/ui/GlassButton";
import { VoucherPreview } from "./VoucherPreview";
import { Ticket, Zap, Printer } from "lucide-react";
import { apiFetch } from "@/utils/api";
import { useToast } from "@/context/ToastContext";

interface VoucherConfig {
    quantity: number;
    profile: string;
    duration: string;
    prefix: string;
    length: number;
}

export const VoucherGenerator = () => {
    const [config, setConfig] = useState<VoucherConfig>({
        quantity: 1,
        profile: "Default",
        duration: "24h",
        prefix: "",
        length: 6
    });

    const [template, setTemplate] = useState({
        color: "var(--color-success)", // Emerald
        theme: "modern" as const,
        showQr: true,
        showLogo: true,
        customText: "Login at wifi.portal"
    });

    const [loading, setLoading] = useState(false);
    const { showSuccess, showError } = useToast();

    // Helper: Random String
    const generateCode = () => {
        const charset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No I, 1, O, 0
        let res = "";
        for (let i = 0; i < config.length; i++) res += charset.charAt(Math.floor(Math.random() * charset.length));
        return config.prefix ? `${config.prefix}-${res}` : res;
    };

    const handleGenerate = async () => {
        setLoading(true);
        try {
            // Emulate batch creation logic
            // In a real scenario, this loops API calls
            const codes = [];
            for (let i = 0; i < config.quantity; i++) {
                const username = generateCode();
                const password = username; // Simple voucher: pass = user

                await apiFetch('/radius/users', {
                    method: 'POST',
                    body: JSON.stringify({
                        username,
                        password,
                        groups: [config.profile],
                        comment: `Voucher Batch ${new Date().toISOString()}`
                    })
                });
                codes.push(username);
            }

            showSuccess("Batch Complete", `Generated ${config.quantity} vouchers.`);
        } catch {
            showError("Generation Failed", "Could not complete batch.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full">
            {/* Left: Configuration */}
            <div className="space-y-6">
                <GlassCard className="p-6 space-y-4">
                    <div className="flex items-center gap-2 mb-4">
                        <Ticket className="w-5 h-5 text-primary" />
                        <h3 className="text-lg font-semibold">Generate Vouchers</h3>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <PremiumInput
                            label="Quantity"
                            type="number"
                            min={1}
                            max={100}
                            value={config.quantity}
                            onChange={(e) => setConfig({ ...config, quantity: parseInt(e.target.value) || 1 })}
                        />
                        <PremiumInput
                            label="Code Length"
                            type="number"
                            min={4}
                            max={12}
                            value={config.length}
                            onChange={(e) => setConfig({ ...config, length: parseInt(e.target.value) || 6 })}
                        />
                    </div>

                    <PremiumInput
                        label="Profile Group"
                        placeholder="e.g. 2Mbps-Guest"
                        value={config.profile}
                        onChange={(e) => setConfig({ ...config, profile: e.target.value })}
                    />

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground-muted">Template Theme</label>
                        <div className="flex gap-2">
                            {['var(--color-success)', 'var(--color-info)', 'var(--color-warning)', 'var(--color-danger)'].map(c => (
                                <button
                                    key={c}
                                    onClick={() => setTemplate({ ...template, color: c })}
                                    className={`w-8 h-8 rounded-full border-2 transition-transform ${template.color === c ? 'border-white scale-110' : 'border-transparent scale-100'}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                    </div>

                    <GlassButton
                        variant="primary"
                        size="lg"
                        className="w-full mt-4"
                        onClick={handleGenerate}
                        isLoading={loading}
                    >
                        <Zap className="mr-2 w-4 h-4" />
                        Generate {config.quantity} Vouchers
                    </GlassButton>
                </GlassCard>
            </div>

            {/* Right: Visualizer */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Live Preview</h3>
                    <GlassButton variant="outline" size="sm">
                        <Printer className="mr-2 w-4 h-4" /> Power Print
                    </GlassButton>
                </div>

                <div className="flex flex-col items-center justify-center p-10 bg-black/20 rounded-2xl border border-white/5 min-h-[400px]">
                    <VoucherPreview
                        template={template}
                        code={`${config.prefix ? config.prefix + '-' : ''}X7K9-M2N4`}
                        profile={config.profile || "Standard"}
                        duration="One Time"
                    />
                    <p className="mt-8 text-sm text-foreground-muted text-center max-w-md">
                        This is a preview of how the printed ticket will look.
                        The QR code allows users to login immediately by scanning.
                    </p>
                </div>
            </div>
        </div>
    );
};
