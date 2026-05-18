// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized all form fields, labels, section headers, and modal text in ProfileCreateModal to use strict Title Case and updated group labels
// REASON  : User request: complete visual cleanup, consistency, and alignment with the "Title Case" standard (e.g., Uji Coba) across pages
// IMPACT  : RADIUS Profiles modal form UI and labels consistency
// REF     : UI-UX-PROFESSIONALIZATION, NOC-LINT-FIX

"use client";

import React, { useState } from 'react';
import { cn } from "@/lib/utils";
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import {
    IconBolt as Zap,
    IconCpu as Cpu,
    IconAlertCircle as AlertCircle,
    IconFingerprint as Fingerprint,
    IconPlus as Plus,
    IconEdit as Edit2,
    IconCalendar as Calendar,
    IconSettings as Settings,
} from '@tabler/icons-react';
import type { RadiusProfileCreate, BandwidthProfile } from '@/types';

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
                        <div className="bg-zinc-800 border border-destructive/30 flex items-stretch shadow-2xl">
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

interface ProfileCreateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: RadiusProfileCreate) => Promise<void>;
    initialData: RadiusProfileCreate;
    isEditing: boolean;
    bwProfiles: BandwidthProfile[];
    isSubmitting: boolean;
    onManageTemplates?: () => void;
}

export function ProfileCreateModal({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isEditing,
    bwProfiles,
    isSubmitting,
    onManageTemplates
}: ProfileCreateModalProps) {
    const [formData, setFormData] = useState<RadiusProfileCreate>(initialData);
    const [formError, setFormError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const [prevInitialData, setPrevInitialData] = useState(initialData);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen && (initialData !== prevInitialData || isOpen !== prevIsOpen)) {
        setPrevInitialData(initialData);
        setPrevIsOpen(isOpen);
        setFormData(initialData);
        setFieldErrors({});
        setFormError('');
    }

    if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const handleChange = (key: keyof RadiusProfileCreate, value: unknown) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const toggleDay = (day: string) => {
        const days = formData.schedule_days || [];
        const nextDays = days.includes(day)
            ? days.filter(d => d !== day)
            : [...days, day];
        handleChange('schedule_days', nextDays);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError('');

        if (!formData.name) {
            setFieldErrors({ name: 'Profile identity is required' });
            return;
        }

        try {
            await onSubmit(formData);
        } catch (err: unknown) {
            console.error("[PROFILE_SAVE_ERROR]", err);

            // [2026-05-06]
            // CHANGE  : Improved error parsing for 422 Validation Errors
            // REASON  : Backend returns structured detail array for 422. 
            //           Previously it might show [object Object] or just "Operation failed".
            let message = 'Operation failed';

            const errorData = err as { detail?: unknown; message?: string };

            if (errorData.detail) {
                if (typeof errorData.detail === 'string') {
                    message = errorData.detail;
                } else if (Array.isArray(errorData.detail)) {
                    // Format: "Field: message, Field2: message2"
                    message = errorData.detail.map((detail) => {
                        const entry = detail as { loc?: Array<string | number>; msg?: string };
                        const loc = entry.loc?.join('.') || 'unknown';
                        return `${loc}: ${entry.msg || 'Unknown error'}`;
                    }).join(' | ');
                } else if (typeof errorData.detail === 'object') {
                    message = JSON.stringify(errorData.detail);
                }
            } else if (errorData.message) {
                message = errorData.message;
            }

            setFormError(message);
        }
    };

    const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const hasDeviceLimit = typeof formData.simultaneous_use === "number" && formData.simultaneous_use > 0;
    const hasBandwidthTemplate = typeof formData.bandwidth_profile_id === "number";

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-none bg-zinc-800 border border-border">
                        {isEditing ? <Edit2 className="w-6 h-6 text-foreground" /> : <Plus className="w-6 h-6 text-foreground" />}
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-xl text-foreground">
                            {isEditing ? 'Policy Modification' : 'Policy Initiation'}
                        </span>
                        <span className="text-[10px] text-foreground-muted uppercase font-bold tracking-widest mt-1">
                            {isEditing
                                ? `Updating Group Rules for ${formData.name}`
                                : 'Define New Group-Based RADIUS Access Rules'
                            }
                        </span>
                    </div>
                </div>
            }
            size="xl"
        >
            <form onSubmit={handleSubmit} className="flex flex-col h-full">
                <Modal.Body className="space-y-5 bg-black">
                    {formError && (
                        <div className="p-4 bg-destructive/10 border border-destructive/20 flex items-center gap-3">
                            <AlertCircle className="w-4 h-4 text-destructive" />
                            <p className="text-[10px] font-bold text-destructive uppercase tracking-widest">{formError}</p>
                        </div>
                    )}

                    <div className="space-y-5">
                        {/* Section 1: Identity */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-border space-y-5 group/card hover:border-border-strong transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-border flex items-center justify-center text-foreground">
                                    <Fingerprint className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground leading-tight">Identity Registry</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Core Group Nomenclature and Scope</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Profile Identity" hint="RADIUS group" error={fieldErrors.name}>
                                    <Input
                                        placeholder="e.g. VIP_USERS"
                                        value={formData.name}
                                        onChange={(e) => handleChange('name', e.target.value)}
                                        disabled={isEditing}
                                        className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground uppercase tracking-widest outline-none focus:ring-0"
                                    />
                                </IndustrialField>

                                <IndustrialField label="Description" hint="Optional meta">
                                    <Input
                                        placeholder="Group purpose..."
                                        value={formData.description || ''}
                                        onChange={(e) => handleChange('description', e.target.value)}
                                        className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground outline-none focus:ring-0"
                                    />
                                </IndustrialField>
                            </div>
                        </div>

                        {/* Section 2: QoS & Limits */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-border space-y-5 group/card hover:border-border-strong transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-border flex items-center justify-center text-foreground">
                                    <Zap className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground leading-tight">QoS & Control Plane</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Bandwidth Shaping and Session Limits</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField
                                    label="QoS Template"
                                    hint={onManageTemplates ? "Click label to manage" : "Optional"}
                                >
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1">
                                            <Select
                                                value={formData.bandwidth_profile_id?.toString() || 'none'}
                                                onValueChange={v => handleChange('bandwidth_profile_id', v === 'none' ? null : parseInt(v))}
                                            >
                                                <SelectTrigger className="h-10 bg-zinc-800 border-border rounded-none px-4 text-foreground font-bold text-[11px] uppercase tracking-wide">
                                                    <SelectValue placeholder="Select template" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-800 border-border">
                                                    <SelectItem value="none" className="text-foreground font-bold uppercase text-[10px]">Best effort</SelectItem>
                                                    {bwProfiles.map(bw => (
                                                        <SelectItem key={bw.id} value={bw.id.toString()} className="text-foreground font-bold uppercase text-[10px]">
                                                            {bw.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {onManageTemplates && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => {
                                                    onClose();
                                                    onManageTemplates();
                                                }}
                                                className="h-10 w-10 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700 transition-all rounded-none shrink-0"
                                                title="Manage QoS templates"
                                            >
                                                <Settings size={14} className="text-zinc-500" />
                                            </Button>
                                        )}
                                    </div>
                                </IndustrialField>

                                <div className="grid grid-cols-2 gap-4">
                                    <IndustrialField label="Device Limit" hint="Simultaneous use">
                                        <Input
                                            type="number"
                                            placeholder="1"
                                            value={formData.simultaneous_use || ''}
                                            onChange={(e) => handleChange('simultaneous_use', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground text-center"
                                        />
                                    </IndustrialField>
                                    <IndustrialField label="Timeout" hint="Seconds">
                                        <Input
                                            type="number"
                                            placeholder="∞"
                                            value={formData.session_timeout || ''}
                                            onChange={(e) => handleChange('session_timeout', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground text-center"
                                        />
                                    </IndustrialField>
                                </div>
                            </div>

                            {/* [NEW] Policy Engine Extensions */}
                            <div className="pt-4 border-t border-border/50 grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="flex items-center justify-between p-3 bg-zinc-900/50 border border-border/40 group/toggle transition-colors hover:border-border/80">
                                    <div className="flex flex-col gap-0.5">
                                        <Label htmlFor="auto_disconnect" className="text-[10px] font-bold uppercase tracking-widest text-foreground cursor-pointer">
                                            Auto-Disconnect Oldest
                                        </Label>
                                        <span className="text-[8px] font-medium text-foreground-muted uppercase tracking-tighter">
                                            LIFO session enforcement via CoA
                                        </span>
                                        {!hasDeviceLimit && (
                                            <span className="text-[8px] font-medium text-amber-400 uppercase tracking-tighter">
                                                Set Device Limit First
                                            </span>
                                        )}
                                    </div>
                                    {/* [2026-05-18] engineer@sistem.id
                                        CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                        REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
                                        IMPACT  : Auto-disconnect oldest check UI alignment and colors.
                                        REF     : NOC-OPERATIONAL-REDSIGN */}
                                    <Checkbox
                                        id="auto_disconnect"
                                        size="sm"
                                        checked={formData.auto_disconnect_oldest}
                                        onCheckedChange={(v) => handleChange('auto_disconnect_oldest', !!v)}
                                        disabled={!hasDeviceLimit}
                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                        checkClassName="text-zinc-950 stroke-[3]"
                                    />
                                </div>

                                <div className="flex items-center justify-between p-3 bg-zinc-900/50 border border-border/40 group/toggle transition-colors hover:border-border/80">
                                    <div className="flex flex-col gap-0.5">
                                        <Label htmlFor="dynamic_bandwidth" className="text-[10px] font-bold uppercase tracking-widest text-foreground cursor-pointer">
                                            Dynamic Bandwidth Split
                                        </Label>
                                        <span className="text-[8px] font-medium text-foreground-muted uppercase tracking-tighter">
                                            Proportional fairness enforcement
                                        </span>
                                        {!hasBandwidthTemplate && (
                                            <span className="text-[8px] font-medium text-amber-400 uppercase tracking-tighter">
                                                Select QoS Template First
                                            </span>
                                        )}
                                    </div>
                                    {/* [2026-05-18] engineer@sistem.id
                                        CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                        REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
                                        IMPACT  : Dynamic bandwidth check UI alignment and colors.
                                        REF     : NOC-OPERATIONAL-REDSIGN */}
                                    <Checkbox
                                        id="dynamic_bandwidth"
                                        size="sm"
                                        checked={formData.dynamic_bandwidth_split}
                                        onCheckedChange={(v) => handleChange('dynamic_bandwidth_split', !!v)}
                                        disabled={!hasBandwidthTemplate}
                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                        checkClassName="text-zinc-950 stroke-[3]"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Section 3: Schedule */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-border space-y-5 group/card hover:border-border-strong transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-border flex items-center justify-center text-foreground">
                                    <Calendar className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground leading-tight">Temporal Policy</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Access Window and Operational Days</p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <IndustrialField label="Operational Window">
                                    <div className="grid grid-cols-7 gap-2">
                                        {DAYS.map(day => (
                                            <button
                                                key={day}
                                                type="button"
                                                onClick={() => toggleDay(day)}
                                                className={cn(
                                                    "h-10 border text-[10px] font-black uppercase tracking-widest transition-all",
                                                    formData.schedule_days?.includes(day)
                                                        ? "bg-primary border-primary text-zinc-950"
                                                        : "bg-zinc-800 border-border text-foreground-muted hover:border-zinc-600"
                                                )}
                                            >
                                                {day.substring(0, 1)}
                                            </button>
                                        ))}
                                    </div>
                                </IndustrialField>

                                <div className="grid grid-cols-2 gap-6">
                                    <IndustrialField label="Start Time">
                                        <Input
                                            type="time"
                                            value={formData.schedule_start_time || '00:00'}
                                            onChange={(e) => handleChange('schedule_start_time', e.target.value)}
                                            className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground text-center"
                                        />
                                    </IndustrialField>
                                    <IndustrialField label="End Time">
                                        <Input
                                            type="time"
                                            value={formData.schedule_end_time || '23:59'}
                                            onChange={(e) => handleChange('schedule_end_time', e.target.value)}
                                            className="h-10 bg-zinc-800 border-border px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-foreground text-center"
                                        />
                                    </IndustrialField>
                                </div>
                            </div>
                        </div>

                        {/* Section 4: Vendor Extensions */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-border space-y-5 group/card hover:border-border-strong transition-colors">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-border flex items-center justify-center text-foreground">
                                    <Cpu className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-foreground leading-tight">Infrastructure Plane</h4>
                                    <p className="text-[9px] font-bold text-foreground-muted uppercase tracking-widest leading-none mt-1 opacity-80">Vendor-Specific Attributes and Tagging</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField label="Address List" hint="MikroTik">
                                    <Input
                                        placeholder="e.g. ALLOWED_LIST"
                                        value={formData.mikrotik_address_list || ''}
                                        onChange={(e) => handleChange('mikrotik_address_list', e.target.value || null)}
                                        className="h-10 bg-zinc-800 border-border px-4 focus:border-primary rounded-none font-mono text-[12px] text-foreground uppercase tracking-wider"
                                    />
                                </IndustrialField>
                                <IndustrialField label="User Group" hint="MikroTik">
                                    <Input
                                        placeholder="e.g. STAFF_GRP"
                                        value={formData.mikrotik_group || ''}
                                        onChange={(e) => handleChange('mikrotik_group', e.target.value || null)}
                                        className="h-10 bg-zinc-800 border-border px-4 focus:border-primary rounded-none font-mono text-[12px] text-foreground uppercase tracking-wider"
                                    />
                                </IndustrialField>
                            </div>
                        </div>
                    </div>
                </Modal.Body>

                <Modal.Footer>
                    <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-3">
                            {/* [2026-05-18] engineer@sistem.id
                                CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using an emerald green fill mapping to success token.
                                IMPACT  : Immediate activation checkbox UI alignment and colors.
                                REF     : NOC-OPERATIONAL-REDSIGN */}
                            <Checkbox
                                id="is_active"
                                size="sm"
                                checked={formData.is_active}
                                onCheckedChange={(v) => handleChange('is_active', !!v)}
                                boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-emerald-500 peer-checked:border-emerald-500"
                                checkClassName="text-zinc-950 stroke-[3]"
                            />
                            <Label htmlFor="is_active" className="text-[10px] font-bold uppercase tracking-widest text-foreground-muted cursor-pointer hover:text-foreground">
                                Activate Policy Immediately
                            </Label>
                        </div>
                        <div className="flex items-center gap-3">
                            <Button
                                variant="ghost"
                                type="button"
                                onClick={onClose}
                                disabled={isSubmitting}
                                className="h-11 rounded-none px-8 font-bold uppercase tracking-widest text-[10px] text-zinc-400 hover:text-foreground hover:bg-zinc-800"
                            >
                                Discard
                            </Button>
                            <Button
                                type="submit"
                                isLoading={isSubmitting}
                                className="h-11 bg-foreground hover:bg-foreground/90 text-zinc-950 rounded-none px-12 font-bold uppercase tracking-widest text-[10px] shadow-sm active:scale-[0.98] transition-all"
                            >
                                {isEditing ? "Update policy" : "Initiate policy"}
                            </Button>
                        </div>
                    </div>
                </Modal.Footer>
            </form>
        </Modal>
    );
}
