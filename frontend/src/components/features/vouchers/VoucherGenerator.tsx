"use client";

import React, { useState, useEffect } from "react";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Button } from "@/components/ui/Button";
import { VoucherPreview } from "./VoucherPreview";
import { Ticket, Zap, Printer, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/ToastContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";

interface VoucherConfig {
    quantity: number;
    profile: string;
    profileId?: number;
    duration: string;
    prefix: string;
    length: number;
}

interface VoucherTemplate {
    id: number;
    name: string;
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

    const [templates, setTemplates] = useState<VoucherTemplate[]>([]);
    const [loading, setLoading] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [currentBatchId, setCurrentBatchId] = useState<string>(crypto.randomUUID());
    const { showSuccess, showError } = useToast();

    const getErrorMessage = (error: unknown): string => {
        if (error instanceof Error && error.message) {
            return error.message;
        }
        return "Could not complete batch.";
    };

    // Load Voucher Templates from API
    useEffect(() => {
        apiFetch<VoucherTemplate[]>("/hotspot/templates")
            .then(data => {
                setTemplates(data);
                if (data.length > 0) {
                    setConfig(prev => ({ ...prev, profileId: data[0].id, profile: data[0].name }));
                }
            })
            .catch(() => {
                showError("Error", "Could not load voucher templates.");
            });
    }, [showError]);

    const handleGenerate = async () => {
        const quantity = Number.isFinite(config.quantity) ? config.quantity : 0;
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
            const message = "Quantity must be between 1 and 100.";
            setValidationError(message);
            showError("Validation Failed", message);
            return;
        }

        if (!Number.isInteger(config.length) || config.length < 4 || config.length > 12) {
            const message = "Code length must be between 4 and 12.";
            setValidationError(message);
            showError("Validation Failed", message);
            return;
        }

        if (!config.profileId && templates.length === 0) {
            const message = "No voucher template available. Please create a template first.";
            setValidationError(message);
            showError("Validation Failed", message);
            return;
        }

        setValidationError(null);

        let templateId = config.profileId;
        if (!templateId && templates.length > 0) {
            templateId = templates[0].id;
            setConfig({ ...config, profileId: templates[0].id });
        }

        setLoading(true);
        try {
            await apiFetch('/hotspot/vouchers/generate', {
                method: 'POST',
                body: JSON.stringify({
                    template_id: templateId,
                    count: quantity,
                    batch_id: currentBatchId
                })
            });

            showSuccess("Batch Started", `Generating ${quantity} vouchers in the background.`);
            // Reset batch ID for next generation
            setCurrentBatchId(crypto.randomUUID());
        } catch (err: unknown) {
            showError("Generation Failed", getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full animate-fade-in">
            {/* Left: Configuration */}
            <div className="space-y-6">
                <Card className="p-8 space-y-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-[0.05] pointer-events-none">
                        <Ticket className="w-32 h-32 text-primary" />
                    </div>
                    
                    <div className="flex items-center gap-3 relative z-10">
                        <div className="w-10 h-10 rounded-xl bg-[rgba(6,182,212,0.2)] flex items-center justify-center border border-[rgba(6,182,212,0.2)]">
                            <Ticket className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">Generate Vouchers</h3>
                            <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">Batch Provisioning System</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Quantity</Label>
                            <Input
                                type="number"
                                min={1}
                                max={100}
                                value={config.quantity}
                                onChange={(e) => {
                                    const next = Number.parseInt(e.target.value, 10);
                                    setConfig({ ...config, quantity: Number.isNaN(next) ? 0 : next });
                                    if (validationError) setValidationError(null);
                                }}
                                className={config.quantity < 1 || config.quantity > 100 ? 'border-danger/60' : ''}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Code Length</Label>
                            <Input
                                type="number"
                                min={4}
                                max={12}
                                value={config.length}
                                onChange={(e) => {
                                    const next = Number.parseInt(e.target.value, 10);
                                    setConfig({ ...config, length: Number.isNaN(next) ? 0 : next });
                                    if (validationError) setValidationError(null);
                                }}
                                className={config.length < 4 || config.length > 12 ? 'border-danger/60' : ''}
                            />
                        </div>
                    </div>

                    {validationError && (
                        <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                            {validationError}
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label>Profile Group</Label>
                        {templates.length > 0 ? (
                            <Select
                                value={config.profileId?.toString() || templates[0].id.toString()}
                                onValueChange={(val) => {
                                    const t = templates.find(templateItem => templateItem.id.toString() === val);
                                    setConfig({ ...config, profileId: parseInt(val), profile: t?.name || "" });
                                }}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select profile" />
                                </SelectTrigger>
                                <SelectContent>
                                    {templates.map(templateItem => (
                                        <SelectItem key={templateItem.id} value={templateItem.id.toString()}>{templateItem.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <Input
                                placeholder="e.g. 2Mbps-Guest"
                                value={config.profile}
                                onChange={(e) => setConfig({ ...config, profile: e.target.value })}
                            />
                        )}
                    </div>

                    <div className="space-y-3 relative z-10">
                        <Label className="text-[10px] font-black text-primary uppercase tracking-widest">Template Theme</Label>
                        <div className="flex gap-3">
                            {['var(--color-success)', 'var(--color-info)', 'var(--color-warning)', 'var(--color-danger)'].map(c => (
                                <button
                                    key={c}
                                    onClick={() => setTemplate({ ...template, color: c })}
                                    className={`w-10 h-10 rounded-xl border-2 transition-all duration-300 relative overflow-hidden ${template.color === c ? 'border-primary scale-110 shadow-lg shadow-[rgba(6,182,212,0.2)]' : 'border-[rgba(255,255,255,0.05)] scale-100 hover:border-[rgba(255,255,255,0.2)]'}`}
                                    style={{ backgroundColor: c }}
                                    aria-label={`Select color ${c}`}
                                >
                                    {template.color === c && (
                                        <div className="absolute inset-0 bg-[rgba(255,255,255,0.2)] flex items-center justify-center">
                                            <Zap className="w-4 h-4 text-white" />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    <Button
                        variant="default"
                        size="lg"
                        className="w-full mt-6 shadow-xl shadow-[rgba(6,182,212,0.3)] font-black uppercase tracking-widest py-6 relative z-10"
                        onClick={handleGenerate}
                        disabled={loading || config.quantity < 1 || config.quantity > 100 || config.length < 4 || config.length > 12}
                    >
                        {loading ? (
                            <Loader2 className="mr-2 w-5 h-5 animate-spin" />
                        ) : (
                            <Zap className="mr-2 w-5 h-5 fill-current" />
                        )}
                        {loading ? "COMMITTING BATCH..." : `PROVISION ${config.quantity} VOUCHERS`}
                    </Button>
                </Card>
            </div>

            {/* Right: Visualizer */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Live Preview</h3>
                    <Button variant="outline" size="sm">
                        <Printer className="mr-2 w-4 h-4" /> Power Print
                    </Button>
                </div>

                <div className="flex flex-col items-center justify-center p-12 bg-white/[0.03] backdrop-blur-md rounded-3xl border border-[rgba(255,255,255,0.05)] min-h-[450px] relative overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-br from-[rgba(6,182,212,0.05)] via-transparent to-purple-500/5 opacity-[0.5]" />
                    <div className="relative z-10 flex flex-col items-center">
                        <VoucherPreview
                            template={template}
                            code={`${config.prefix ? config.prefix + '-' : ''}X7K9-M2N4`}
                            profile={config.profile || "Standard"}
                            duration="One Time"
                        />
                        <div className="mt-10 p-4 rounded-xl bg-[rgba(0,0,0,0.2)] backdrop-blur-sm border border-[rgba(255,255,255,0.05)] max-w-sm text-center">
                            <p className="text-xs text-gray-400 font-medium leading-relaxed">
                                <span className="text-primary font-black uppercase tracking-widest block mb-1">Production Preview</span>
                                This is a high-fidelity preview of the printed ticket.
                                Scan the QR code for instant authentication on the captive portal.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
