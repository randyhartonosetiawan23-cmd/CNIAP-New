// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized form text, section headers, and close action to use strict Title Case and match ProfileCreateModal design standards
// REASON  : User request: complete visual cleanup, consistency, and alignment with the "Title Case" standard across pages
// IMPACT  : Bandwidth Profiles Registry modal form UI and labels consistency
// REF     : BANDWIDTH-MGMT-IMPL

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { 
    IconBolt as Bolt,
    IconSettings as Settings,
    IconQrcode as QrCode,
    IconActivity as Activity,
    IconDatabase as Database,
    IconAlertCircle as AlertCircle,
    IconBraces as Braces,
    IconClock as Clock
} from '@tabler/icons-react';
import type { BandwidthProfile, BandwidthProfileCreate } from '@/types';
import { cn } from '@/lib/utils';

/**
 * Industrial Form Field Atomic Component
 */
interface IndustrialFieldProps {
    label: string;
    hint?: string;
    error?: string;
    children: React.ReactNode;
    className?: string;
}

const IndustrialField = ({ label, hint, error, children, className }: IndustrialFieldProps) => {
    return (
        <div className={cn("flex flex-col gap-1.5 group/field relative min-w-0", className)}>
            <div className="flex items-baseline justify-between min-h-[14px] px-0.5 mb-1 gap-4">
                <label className="text-[10px] font-bold text-foreground/95 uppercase tracking-widest leading-none truncate pr-4">
                    {label}
                </label>
                {hint && !error && (
                    <span className="text-[8px] font-bold text-foreground-muted/90 uppercase tracking-tighter leading-none whitespace-nowrap">
                        {hint}
                    </span>
                )}
            </div>

            <div className="relative">
                <div className={cn(
                    "absolute left-0 top-0 bottom-0 w-[2px] z-20 transition-colors",
                    error ? "bg-destructive" : "bg-border group-focus-within/field:bg-primary"
                )} />

                <div className="relative overflow-visible">
                    {children}
                </div>

                {error && (
                    <div className="absolute top-full left-0 right-0 z-50 pt-1 animate-in slide-in-from-top-1 duration-150">
                        <div className="bg-zinc-800 border border-destructive/30 flex items-stretch shadow-[0_12px_24px_rgba(0,0,0,0.6)]">
                            <div className="w-1 bg-destructive shrink-0" />
                            <div className="flex items-center gap-2.5 px-3 py-2">
                                <AlertCircle className="w-3.5 h-3.5 text-destructive shrink-0" />
                                <span className="text-[9px] font-bold text-destructive-foreground uppercase tracking-[0.15em] leading-tight">
                                    {error}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

interface BandwidthProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: BandwidthProfileCreate) => Promise<void>;
    initialData?: BandwidthProfile | null;
    isSubmitting: boolean;
}

const CONVERSION_FACTOR = 1000000; // 1 Mbps = 1,000,000 bps for consistency with Table

export const BandwidthProfileModal: React.FC<BandwidthProfileModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isSubmitting
}) => {
    const [formData, setFormData] = useState<BandwidthProfileCreate>({
        name: '',
        description: '',
        upload_limit: CONVERSION_FACTOR,
        download_limit: CONVERSION_FACTOR * 10,
        upload_burst_limit: null,
        download_burst_limit: null,
        upload_burst_threshold: null,
        download_burst_threshold: null,
        upload_burst_time: null,
        download_burst_time: null,
        priority: 8,
        upload_min_limit: null,
        download_min_limit: null,
        max_data_mb: null
    });

    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [prevInitialData, setPrevInitialData] = useState(initialData);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen && (initialData !== prevInitialData || isOpen !== prevIsOpen)) {
        setPrevInitialData(initialData);
        setPrevIsOpen(isOpen);
        if (initialData) {
            setFormData({
                name: initialData.name,
                description: initialData.description || '',
                upload_limit: initialData.upload_limit,
                download_limit: initialData.download_limit,
                upload_burst_limit: initialData.upload_burst_limit,
                download_burst_limit: initialData.download_burst_limit,
                upload_burst_threshold: initialData.upload_burst_threshold,
                download_burst_threshold: initialData.download_burst_threshold,
                upload_burst_time: initialData.upload_burst_time,
                download_burst_time: initialData.download_burst_time,
                priority: initialData.priority,
                upload_min_limit: initialData.upload_min_limit,
                download_min_limit: initialData.download_min_limit,
                max_data_mb: initialData.max_data_mb
            });
        } else {
            setFormData({
                name: '',
                description: '',
                upload_limit: CONVERSION_FACTOR,
                download_limit: CONVERSION_FACTOR * 10,
                upload_burst_limit: null,
                download_burst_limit: null,
                upload_burst_threshold: null,
                download_burst_threshold: null,
                upload_burst_time: null,
                download_burst_time: null,
                priority: 8,
                upload_min_limit: null,
                download_min_limit: null,
                max_data_mb: null
            });
        }
        setFieldErrors({});
    }
    
    if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const handleChange = (key: keyof BandwidthProfileCreate, value: string | number | boolean | null) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        // Precise field error clearing
        if (fieldErrors[key]) {
            setFieldErrors(prev => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
        }
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        // Basic validation
        const errors: Record<string, string> = {};
        if (!formData.name.trim()) errors.name = "Template Identity Required";
        if (formData.download_limit <= 0) errors.download_limit = "Invalid Baseline Limit";
        
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        try {
            await onSubmit(formData);
        } catch (err: unknown) {
            // Precise error mapping for industrial validation feedback
            const axiosError = err as { status?: number; response?: { data?: { detail?: Array<{ loc: string[]; msg: string }> } } };
            if (axiosError.status === 422 && axiosError.response?.data?.detail) {
                const apiErrors: Record<string, string> = {};
                axiosError.response.data.detail.forEach((d) => {
                    const field = d.loc[d.loc.length - 1];
                    apiErrors[field] = d.msg;
                });
                setFieldErrors(apiErrors);
            }
        }
    };

    const convertToMbps = (bps: number | null) => bps === null ? '' : (bps / CONVERSION_FACTOR).toFixed(1);
    const convertFromMbps = (mbps: string) => mbps === '' ? null : Math.round(parseFloat(mbps) * CONVERSION_FACTOR);

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-none bg-zinc-800 border border-border">
                        <Bolt className="w-5 h-5 text-foreground" />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-xl text-foreground">
                            {initialData ? "Update QoS Template" : "Standardize QoS Template"}
                        </span>
                        <span className="text-[10px] text-foreground-muted/90 uppercase font-bold tracking-widest mt-1">
                            Traffic policing and prioritization manifest
                        </span>
                    </div>
                </div>
            }
            size="xl"
        >
            <form onSubmit={handleFormSubmit}>
                <Modal.Body className="bg-black p-0 border-t border-border">
                    <div className="flex flex-col gap-px bg-border max-h-[80vh] overflow-y-auto custom-scrollbar">
                        
                        {/* Identity Management Plate */}
                        <div className="p-8 bg-zinc-950 space-y-6 relative group/card">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-foreground">
                                    <QrCode className="w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground leading-tight">Template Identity</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Core Template Identification</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Template Name" hint="Required" error={fieldErrors.name}>
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="GOLD-10M-1M"
                                            value={formData.name}
                                            onChange={(e) => handleChange('name', e.target.value)}
                                            className={cn(
                                                "h-10 bg-zinc-900 border-border pl-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100",
                                                fieldErrors.name && "border-destructive focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Braces className="w-3.5 h-3.5 text-zinc-600 group-focus-within/input:text-zinc-200" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="Functional Role" hint="Optional" error={fieldErrors.description}>
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="Standard Campus High Speed"
                                            value={formData.description || ''}
                                            onChange={(e) => handleChange('description', e.target.value)}
                                            className="h-10 bg-zinc-900 border-border pl-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100"
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Settings className="w-3.5 h-3.5 text-zinc-600 group-focus-within/input:text-zinc-200" />
                                        </div>
                                    </div>
                                </IndustrialField>
                            </div>
                        </div>

                        {/* Traffic Baseline Plane */}
                        <div className="p-8 bg-zinc-950 space-y-6 relative group/card">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-foreground">
                                    <Activity className="w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground leading-tight">Traffic Baseline</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Sustained throughput limits</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Downlink Baseline" hint="Mbps" error={fieldErrors.download_limit}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={convertToMbps(formData.download_limit)}
                                            onChange={(e) => handleChange('download_limit', convertFromMbps(e.target.value))}
                                            className="h-10 bg-zinc-900 border-border pl-10 font-mono font-bold text-[13px] text-zinc-100 rounded-none focus:border-cyan-500"
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center bg-cyan-900/10 border-r border-border">
                                            <span className="text-[10px] font-black text-cyan-500">DL</span>
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="Uplink Baseline" hint="Mbps" error={fieldErrors.upload_limit}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={convertToMbps(formData.upload_limit)}
                                            onChange={(e) => handleChange('upload_limit', convertFromMbps(e.target.value))}
                                            className="h-10 bg-zinc-900 border-border pl-10 font-mono font-bold text-[13px] text-zinc-100 rounded-none focus:border-emerald-500"
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center bg-emerald-900/10 border-r border-border">
                                            <span className="text-[10px] font-black text-emerald-500">UL</span>
                                        </div>
                                    </div>
                                </IndustrialField>
                            </div>
                        </div>

                        {/* Burst Intelligence Plane */}
                        <div className="p-8 bg-black space-y-6 relative group/card border-y border-zinc-800">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.1)]">
                                    <Bolt className="w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground leading-tight">Burst Intelligence</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Transient high-speed acceleration</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <IndustrialField label="Burst DL Limit" error={fieldErrors.download_burst_limit}>
                                    <Input
                                        type="number"
                                        placeholder="None"
                                        value={convertToMbps(formData.download_burst_limit)}
                                        onChange={(e) => handleChange('download_burst_limit', convertFromMbps(e.target.value))}
                                        className="h-10 bg-zinc-900 border-border font-mono text-[12px] rounded-none px-2"
                                    />
                                </IndustrialField>
                                <IndustrialField label="Burst UL Limit" error={fieldErrors.upload_burst_limit}>
                                    <Input
                                        type="number"
                                        placeholder="None"
                                        value={convertToMbps(formData.upload_burst_limit)}
                                        onChange={(e) => handleChange('upload_burst_limit', convertFromMbps(e.target.value))}
                                        className="h-10 bg-zinc-900 border-border font-mono text-[12px] rounded-none px-2"
                                    />
                                </IndustrialField>
                                <IndustrialField label="Threshold DL" error={fieldErrors.download_burst_threshold}>
                                    <Input
                                        type="number"
                                        placeholder="None"
                                        value={convertToMbps(formData.download_burst_threshold)}
                                        onChange={(e) => handleChange('download_burst_threshold', convertFromMbps(e.target.value))}
                                        className="h-10 bg-zinc-900 border-border font-mono text-[12px] rounded-none opacity-80 px-2"
                                    />
                                </IndustrialField>
                                <IndustrialField label="Threshold UL" error={fieldErrors.upload_burst_threshold}>
                                    <Input
                                        type="number"
                                        placeholder="None"
                                        value={convertToMbps(formData.upload_burst_threshold)}
                                        onChange={(e) => handleChange('upload_burst_threshold', convertFromMbps(e.target.value))}
                                        className="h-10 bg-zinc-900 border-border font-mono text-[12px] rounded-none opacity-80 px-2"
                                    />
                                </IndustrialField>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Calculation Window" hint="Seconds" error={fieldErrors.download_burst_time}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            placeholder="Standard (10s)"
                                            value={formData.download_burst_time || ''}
                                            onChange={(e) => {
                                                const val = e.target.value ? parseInt(e.target.value) : null;
                                                setFormData(prev => ({ ...prev, download_burst_time: val, upload_burst_time: val }));
                                            }}
                                            className="h-10 bg-zinc-900 border-border pl-10 font-bold text-[13px] rounded-none"
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Clock className="w-3.5 h-3.5 text-zinc-600" />
                                        </div>
                                    </div>
                                </IndustrialField>
                                <div className="p-4 bg-amber-500/5 border border-amber-500/10 flex items-start gap-3">
                                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                    <p className="text-[10px] text-amber-500/80 leading-relaxed font-bold uppercase tracking-tight">
                                        Burst time specifies the average period. If average speed is below threshold, burst limit is triggered.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Operational Plane */}
                        <div className="p-8 bg-zinc-950 space-y-6 relative group/card">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-foreground">
                                    <Database className="w-5 h-5" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground leading-tight">Operational Plane</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Strict QoS and Quota policies</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Quality of Service" hint="Priority Level" error={fieldErrors.priority}>
                                    <select 
                                        value={formData.priority}
                                        onChange={(e) => handleChange('priority', parseInt(e.target.value))}
                                        className="w-full h-10 bg-zinc-900 border border-zinc-800 px-4 text-[13px] font-bold text-zinc-100 focus:border-primary outline-none transition-all rounded-none appearance-none"
                                    >
                                        <option value={1} title="L1 (CRIT): Highest priority. Uninterrupted flow for CRIT (ICMP, Protocols, DNS).">Level 1 - Critical (CRIT)</option>
                                        <option value={2} title="L2 (HIGH): High priority. Guaranteed flow for Real-time traffic (VoIP, Video Conf).">Level 2 - High Priority (HIGH)</option>
                                        <option value={3} title="L3: Elevated priority. Important standard transactions and fast-response data.">Level 3 - Elevated</option>
                                        <option value={4} title="L4 (MED): Medium priority. Focused interaction for standard web browsing (HTTP/HTTPS).">Level 4 - Focused Interaction (MED)</option>
                                        <option value={5} title="L5: Normal priority. General moderate background traffic and standard operations.">Level 5 - Normal</option>
                                        <option value={6} title="L6: Sub-normal priority. For background data with no time-sensitivity.">Level 6 - Sub-Normal</option>
                                        <option value={7} title="L7 (LOW): Low priority. Standard streaming or heavy data that should yield to higher priorities.">Level 7 - Low Priority (LOW)</option>
                                        <option value={8} title="L8 (BEST): Best Effort (Default). Uses remaining available bandwidth. P2P, Bulk Downloads.">Level 8 - Best Effort (STD)</option>
                                    </select>
                                    <div className="mt-2 p-3 bg-zinc-900/50 border border-zinc-800 flex items-start gap-3">
                                        <Activity className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                                        <p className="text-[10px] text-zinc-400 leading-relaxed font-bold uppercase tracking-tight">
                                            {formData.priority === 1 && "Highest priority. Uninterrupted flow for CRIT (ICMP, Protocols, DNS). Zero-latency tolerance."}
                                            {formData.priority === 2 && "High priority. Guaranteed flow for Real-time traffic (VoIP, Video Conf). Low-latency."}
                                            {formData.priority === 3 && "Elevated priority. Important standard transactions and fast-response data."}
                                            {formData.priority === 4 && "Medium priority. Focused interaction for standard web browsing (HTTP/HTTPS)."}
                                            {formData.priority === 5 && "Normal priority. General moderate background traffic and standard operations."}
                                            {formData.priority === 6 && "Sub-normal priority. For background data with no time-sensitivity."}
                                            {formData.priority === 7 && "Low priority. Standard streaming or heavy data that should yield to higher priorities."}
                                            {formData.priority === 8 && "Best Effort (Default). Uses remaining available bandwidth. P2P, Bulk Downloads, Updates."}
                                        </p>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="Access Quota" hint="MB / Absolute" error={fieldErrors.max_data_mb}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            placeholder="Unlimited"
                                            value={formData.max_data_mb || ''}
                                            onChange={(e) => handleChange('max_data_mb', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-10 bg-zinc-900 border-border pl-10 font-mono font-bold text-[13px] rounded-none"
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center bg-zinc-900 border-r border-zinc-800">
                                            <Database className="w-3.5 h-3.5 text-zinc-600" />
                                        </div>
                                    </div>
                                </IndustrialField>
                            </div>
                        </div>

                    </div>
                </Modal.Body>

                <Modal.Footer className="bg-black border-t border-border p-6 flex justify-end gap-4">
                    <Button
                        variant="ghost"
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="h-11 px-8 rounded-none text-[11px] font-bold uppercase tracking-widest text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-all"
                    >
                        Discard
                    </Button>
                    <Button
                        type="submit"
                        isLoading={isSubmitting}
                        className="h-11 bg-zinc-100 hover:bg-white text-black rounded-none px-12 font-black uppercase tracking-[0.2em] text-[11px] transition-all active:scale-[0.98] shadow-[0_0_20px_rgba(255,255,255,0.05)]"
                    >
                        {initialData ? "Synchronize Template" : "Commit Template"}
                    </Button>
                </Modal.Footer>
            </form>
        </Modal>
    );
};
