// [2026-05-04] Antigravity
// CHANGE  : Refactored NasCreateModal state management and extracted vendor constants
// REASON  : Satisfying Rule 11 (Zero-Warning Standard) and improving architectural modularity
// IMPACT  : NAS Registration Module; improved lifecycle stability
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
    IconKey as Key,
    IconMapPin as MapPin,
    IconSettings as Settings,
    IconPlus as Plus,
    IconEdit as Edit2,
    IconGlobe as Globe,
    IconNetwork as Network,
    IconDatabase as Database,
    IconAlertCircle as AlertCircle,
    IconFingerprint as Fingerprint,
    IconShieldLock as ShieldLock,
    IconActivity as Activity,
    IconFileDescription as FileDescription
} from '@tabler/icons-react';
import type { NasCreate, Site } from '@/types';

/**
 * Industrial Form Field Atomic Component
 * Standardizes label, hint, input, and error logic with a high-density NOC aesthetic.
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
                <label className="text-[10px] font-bold text-zinc-100/95 uppercase tracking-widest leading-none truncate pr-4">
                    {label}
                </label>
                {hint && !error && (
                    <span className="text-[8px] font-bold text-zinc-500/90 uppercase tracking-tighter leading-none whitespace-nowrap">
                        {hint}
                    </span>
                )}
            </div>

            <div className="relative">
                {/* Industrial Status Bar */}
                <div className={cn(
                    "absolute left-0 top-0 bottom-0 w-[2px] z-20 transition-colors",
                    error ? "bg-destructive" : "bg-border group-focus-within/field:bg-primary"
                )} />

                <div className="relative overflow-visible">
                    {children}
                </div>

                {/* Industrial Error Plane (High-Fidelity) */}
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

interface NasCreateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: NasCreate) => Promise<void>;
    initialData: NasCreate;
    isEditing: boolean;
    sites: Site[];
    isSubmitting: boolean;
}

// Standard vendor keys for UI detection
const STANDARD_VENDORS = ['mikrotik', 'cisco', 'ruijie', 'ubiquiti', 'huawei', 'aruba', 'juniper', 'hp', 'fortinet', 'other'];

export function NasCreateModal({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isEditing,
    sites,
    isSubmitting
}: NasCreateModalProps) {
    const [formData, setFormData] = useState<NasCreate>(initialData);
    const [formError, setFormError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [isCustomType, setIsCustomType] = useState(false);


    const [prevInitialData, setPrevInitialData] = useState(initialData);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen && (initialData !== prevInitialData || isOpen !== prevIsOpen)) {
        setPrevInitialData(initialData);
        setPrevIsOpen(isOpen);
        setFormData(initialData);
        setFieldErrors({});
        setFormError('');
        
        // Detect if current type is custom/manual
        const currentType = initialData.type || 'mikrotik';
        const isManual = !STANDARD_VENDORS.includes(currentType);
        setIsCustomType(isManual);
    }
    
    if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const validateField = (key: string, value: string | number | boolean | null | string[]) => {
        let error = "";
        switch (key) {
            case 'nasname':
                if (!value) error = "IP Address or FQDN is required";
                else if (typeof value === 'string' && !/^[a-zA-Z0-9.-]+$/.test(value)) error = "Invalid format (use IP or domain)";
                break;
            case 'shortname':
                if (!value) error = "Short Name is required for registry identity";
                else if (typeof value === 'string' && value.length > 32) error = "Identity string too long (max 32)";
                break;
            case 'secret':
                if (!isEditing && typeof value === 'string' && value && value.length < 8) error = "Security policy requires min. 8 characters";
                break;
            case 'ports':
                if (typeof value === 'number' && (value < 1 || value > 65535)) error = "Invalid port range (1-65535)";
                break;
            case 'snmp_port':
                if (typeof value === 'number' && (value < 1 || value > 65535)) error = "Invalid SNMP port range";
                break;
        }

        setFieldErrors(prev => {
            const next = { ...prev };
            if (error) next[key] = error;
            else delete next[key];
            return next;
        });
        return !error;
    };

    const handleChange = (key: keyof NasCreate, value: string | number | boolean | null | string[]) => {
        // [CUSTOM VENDOR LOGIC] Toggle manual entry mode if 'custom' is selected
        if (key === 'type') {
            if (value === 'custom') {
                setIsCustomType(true);
                // Don't update the actual value to 'custom' yet, keep it empty for the user to type
                setFormData(prev => ({ ...prev, type: '' }));
                return;
            } else {
                setIsCustomType(false);
            }
        }
        
        setFormData(prev => ({ ...prev, [key]: value }));
        validateField(key, value);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError('');

        // [PRE-SUBMISSION VALIDATION] Sweep all fields before hitting the wire
        const keys: (keyof NasCreate)[] = ['nasname', 'shortname', 'ports', 'type', 'site_id'];
        if (!isEditing) keys.push('secret');
        let hasErrors = false;
        const currentErrors: Record<string, string> = {};

        keys.forEach(key => {
            const val = formData[key];
            let error = "";
            switch (key) {
                case 'nasname': if (!val) error = "Addressing is required"; break;
                case 'shortname': if (!val) error = "Identity is required"; break;
                case 'secret': if (!isEditing && !val) error = "Security key is required"; break;
                case 'type': if (!val) error = "Vendor type required"; break;
            }
            if (error) {
                currentErrors[key as string] = error;
                hasErrors = true;
            }
        });

        if (hasErrors) {
            setFieldErrors(currentErrors);
            setFormError('Configuration incomplete. Please correct highlighted fields.');
            return;
        }

        setFieldErrors({});

        try {
            // [VALIDATION] Cleanse data for submission
            const submissionData: Partial<NasCreate> & { secret?: string } = { ...formData };
            if (isEditing && !submissionData.secret) {
                delete submissionData.secret;
            }
            await onSubmit(submissionData as NasCreate);
        } catch (err: unknown) {
            const errorObj = err as { status?: number; meta?: { details?: Array<{ loc: string[]; msg: string }> }; detail?: string; message?: string };
            // Handle FastAPI validation errors (422) via StandardJSONResponse meta
            if (errorObj.status === 422 && errorObj.meta && Array.isArray(errorObj.meta.details)) {
                const errors: Record<string, string> = {};
                errorObj.meta.details.forEach((error) => {
                    // loc[0] is body, loc[1] is the field name
                    const field = error.loc[error.loc.length - 1];
                    errors[field] = error.msg;
                });
                setFieldErrors(errors);
                setFormError('Validation failed. Please correct the highlighted fields.');
            } else {
                setFormError(errorObj.detail || errorObj.message || 'Operation failed. Please check your inputs.');
            }
        }
    };

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-none bg-zinc-800 border border-zinc-800">
                        {isEditing ? <Edit2 className="w-6 h-6 text-zinc-100" /> : <Plus className="w-6 h-6 text-zinc-100" />}
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-xl text-zinc-100">
                            {isEditing ? 'Asset Modification' : 'Asset Registration'}
                        </span>
                        <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">
                            {isEditing
                                ? `Updating configuration for ${formData.shortname || formData.nasname}`
                                : 'Initialize network access server registration protocol'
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

                    {/* Unified Form Container */}
                    <div className="space-y-5">
                        {/* Identity Section */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative group/card transition-colors hover:border-zinc-800-strong">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10  bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-100">
                                    <Fingerprint className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-100 leading-tight">Identity Registry</h4>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none mt-1 opacity-80">Network addressing and nomenclature</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <IndustrialField
                                    label="Primary IP / FQDN"
                                    hint="Core Address"
                                    error={fieldErrors.nasname}
                                >
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="e.g., 10.0.0.1"
                                            value={formData.nasname}
                                            onChange={(e) => handleChange('nasname', e.target.value)}
                                            required
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 px-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.nasname && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Globe className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField
                                    label="Network Aliases"
                                    hint="Comma-separated IPs"
                                    error={fieldErrors.aliases}
                                >
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="e.g., 10.0.0.2, 172.16.0.5"
                                            value={formData.aliases ? formData.aliases.join(', ') : ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                const aliasList = val.split(',').map(s => s.trim()).filter(Boolean);
                                                handleChange('aliases', aliasList);
                                            }}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 px-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.aliases && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Network className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField
                                    label="Registry Identity"
                                    hint="Short Name"
                                    error={fieldErrors.shortname}
                                    className="md:col-span-2"
                                >
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="e.g., Core-Router-01"
                                            value={formData.shortname || ''}
                                            onChange={(e) => handleChange('shortname', e.target.value)}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 px-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.shortname && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <MapPin className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>
                            </div>
                        </div>

                        {/* Security Section */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative group/card transition-colors hover:border-zinc-800-strong">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-100">
                                    <ShieldLock className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-100 leading-tight">Security Plane</h4>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none mt-1 opacity-80">Authentication policy and shared secrets</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <IndustrialField label="Vendor Profile" error={fieldErrors.type}>
                                    <div className="space-y-2">
                                        <div className="relative">
                                            <Select
                                                value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                                                onValueChange={(val) => handleChange('type', val)}
                                            >
                                                <SelectTrigger className={cn(
                                                    "h-10 bg-zinc-800 border-zinc-800 rounded-none px-3.5 flex items-center hover:bg-zinc-700/50 focus:border-primary transition-colors text-zinc-100 font-bold text-[11px] uppercase tracking-wide outline-none",
                                                    fieldErrors.type && "border-destructive bg-destructive/10 focus:border-destructive"
                                                )}>
                                                    <SelectValue placeholder="Select Profile" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-800 border-zinc-800">
                                                    <SelectItem value="mikrotik" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">MikroTik RouterOS</SelectItem>
                                                    <SelectItem value="cisco" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Cisco IOS</SelectItem>
                                                    <SelectItem value="ruijie" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Ruijie Networks</SelectItem>
                                                    <SelectItem value="ubiquiti" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Ubiquiti UniFi</SelectItem>
                                                    <SelectItem value="huawei" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Huawei VRP</SelectItem>
                                                    <SelectItem value="aruba" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">ArubaOS</SelectItem>
                                                    <SelectItem value="juniper" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Juniper Junos</SelectItem>
                                                    <SelectItem value="hp" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">HP/H3C Comware</SelectItem>
                                                    <SelectItem value="fortinet" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Fortinet FortiOS</SelectItem>
                                                    <SelectItem value="other" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Other / Generic</SelectItem>
                                                    <SelectItem value="custom" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px] border-t border-zinc-800/40 mt-1 pt-1">Custom / Manual Entry</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        {isCustomType && (
                                            <div className="animate-in fade-in slide-in-from-top-1 duration-200">
                                                <Input
                                                    placeholder="Enter custom vendor name..."
                                                    value={formData.type}
                                                    onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value }))}
                                                    className="h-9 bg-zinc-900 border-zinc-800 focus:border-primary rounded-none font-bold text-[11px] text-zinc-100 placeholder:text-zinc-500/40 uppercase tracking-widest"
                                                />
                                            </div>
                                        )}
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="RADIUS Port" hint="Standard 1812" error={fieldErrors.ports}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            placeholder="1812"
                                            value={formData.ports || ''}
                                            onChange={(e) => handleChange('ports', e.target.value ? Number(e.target.value) : null)}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 px-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.ports && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Network className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField
                                    label="Shared Secret"
                                    hint={isEditing ? "Keep Current" : "Auto-gen"}
                                    error={fieldErrors.secret}
                                    className="lg:col-span-2"
                                >
                                    <div className="relative group/input">
                                        <Input
                                            type="password"
                                            placeholder={isEditing ? "••••••••" : "Min. 8 characters"}
                                            value={formData.secret || ''}
                                            onChange={(e) => handleChange('secret', e.target.value)}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 px-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.secret && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Key className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>
                            </div>
                        </div>

                        {/* Management Section */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative group/card transition-colors hover:border-zinc-800-strong">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-100">
                                    <Activity className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-100 leading-tight">Management Layer</h4>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none mt-1 opacity-80">Topology zone and health monitoring</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <IndustrialField label="Deployment Zone" error={fieldErrors.site_id} className="lg:col-span-2 md:col-span-1">
                                    <div className="relative">
                                        <Select
                                            value={String(formData.site_id || 'null')}
                                            onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                                        >
                                            <SelectTrigger className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 rounded-none text-zinc-100 font-bold text-[11px] uppercase tracking-wide hover:bg-zinc-700/50 focus:border-primary transition-colors",
                                                fieldErrors.site_id && "border-destructive bg-destructive/10"
                                            )}>
                                                <SelectValue placeholder="Select zone" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-zinc-800 border-zinc-800">
                                                <SelectItem value="null" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Unassigned</SelectItem>
                                                {sites.map(site => (
                                                    <SelectItem key={site.id} value={String(site.id)} className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">{site.name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="SNMP Version" error={fieldErrors.snmp_version}>
                                    <div className="relative">
                                        <Select
                                            value={formData.snmp_version || 'v2c'}
                                            onValueChange={(val) => handleChange('snmp_version', val)}
                                        >
                                            <SelectTrigger className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 rounded-none text-zinc-100 font-bold text-[11px] uppercase tracking-wide hover:bg-zinc-700/50 focus:border-primary transition-colors",
                                                fieldErrors.snmp_version && "border-destructive bg-destructive/10"
                                            )}>
                                                <SelectValue placeholder="v2c" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-zinc-800 border-zinc-800">
                                                <SelectItem value="v1" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v1</SelectItem>
                                                <SelectItem value="v2c" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v2c</SelectItem>
                                                <SelectItem value="v3" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v3</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="SNMP Port" error={fieldErrors.snmp_port}>
                                    <div className="relative group/input">
                                        <Input
                                            type="number"
                                            placeholder="161"
                                            value={formData.snmp_port || ''}
                                            onChange={(e) => handleChange('snmp_port', e.target.value ? Number(e.target.value) : null)}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 pl-10 pr-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.snmp_port && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Settings className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <IndustrialField label="SNMP Community" error={fieldErrors.community} className="lg:col-span-2">
                                    <div className="relative group/input">
                                        <Input
                                            placeholder="public"
                                            value={formData.community || ''}
                                            onChange={(e) => handleChange('community', e.target.value)}
                                            className={cn(
                                                "h-10 bg-zinc-800 border-zinc-800 pl-10 pr-10 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0",
                                                fieldErrors.community && "border-destructive bg-destructive/10 focus:border-destructive"
                                            )}
                                        />
                                        <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center">
                                            <Database className="w-3.5 h-3.5 text-zinc-500 group-focus-within/input:text-zinc-100 transition-colors" />
                                        </div>
                                    </div>
                                </IndustrialField>

                                <div className="lg:col-span-2 flex flex-col gap-3 pt-2">
                                    <div className="flex items-center gap-4 relative">
                                        <Checkbox
                                            id="enabled"
                                            checked={formData.is_enabled}
                                            onCheckedChange={(val) => handleChange('is_enabled', !!val)}
                                            className={cn(
                                                "border-zinc-800 data-[state=checked]:bg-primary data-[state=checked]:text-background rounded-none",
                                                fieldErrors.is_enabled && "border-destructive"
                                            )}
                                        />
                                        <Label htmlFor="enabled" className="text-[11px] font-bold uppercase tracking-widest text-zinc-100 cursor-pointer hover:text-primary transition-colors select-none">
                                            Enable RADIUS Authentication
                                        </Label>
                                    </div>

                                    <div className="flex items-center gap-4 relative">
                                        <Checkbox
                                            id="monitored"
                                            checked={formData.is_monitored}
                                            onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                            className={cn(
                                                "border-zinc-800 data-[state=checked]:bg-foreground data-[state=checked]:text-background rounded-none",
                                                fieldErrors.is_monitored && "border-destructive"
                                            )}
                                        />
                                        <Label htmlFor="monitored" className="text-[11px] font-bold uppercase tracking-widest text-zinc-100 cursor-pointer hover:text-zinc-100 transition-colors select-none">
                                            Enable Real-time Health Probes
                                        </Label>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Notes Section */}
                        <div className="p-6 rounded-none bg-zinc-950 border border-zinc-800 space-y-6 relative group/card transition-colors hover:border-zinc-800-strong">
                            <div className="flex items-center gap-4">
                                <div className="flex-none w-10 h-10 bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-100">
                                    <FileDescription className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col">
                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-100 leading-tight">Documentation</h4>
                                    <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest leading-none mt-1 opacity-80">Operational notes and physical location</p>
                                </div>
                            </div>

                            <IndustrialField label="Asset Description" hint="Optional Meta" error={fieldErrors.description}>
                                <div className="relative group/input">
                                    <textarea
                                        placeholder="Operational details, physical location, or asset tags..."
                                        value={formData.description || ''}
                                        onChange={(e) => handleChange('description', e.target.value)}
                                        className={cn(
                                            "w-full min-h-[100px] bg-zinc-900 border border-zinc-800 p-4 focus:border-primary transition-all rounded-none font-bold text-sm text-zinc-100 placeholder:text-zinc-500/50 custom-scrollbar outline-none focus:ring-0",
                                            fieldErrors.description && "border-destructive/40 bg-destructive/10 focus:border-destructive"
                                        )}
                                    />
                                </div>
                            </IndustrialField>

                            <IndustrialField label="Admin Comment" hint="Internal Notes" error={fieldErrors.comment}>
                                <div className="relative group/input">
                                    <textarea
                                        placeholder="PIC, contact info, maintenance notes, change history..."
                                        value={formData.comment || ''}
                                        onChange={(e) => handleChange('comment', e.target.value)}
                                        className={cn(
                                            "w-full min-h-[80px] bg-zinc-900 border border-zinc-800 p-4 focus:border-primary transition-all rounded-none font-bold text-sm text-zinc-100 placeholder:text-zinc-500/50 custom-scrollbar outline-none focus:ring-0",
                                            fieldErrors.comment && "border-destructive/40 bg-destructive/10 focus:border-destructive"
                                        )}
                                    />
                                </div>
                            </IndustrialField>

                            <IndustrialField label="Tags" hint="Comma-separated labels">
                                <div className="relative group/input">
                                    <Input
                                        placeholder="e.g., core, lab, production"
                                        value={formData.tags ? formData.tags.join(', ') : ''}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            const tagList = val.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
                                            handleChange('tags', tagList);
                                        }}
                                        className="h-10 bg-zinc-800 border-zinc-800 px-4 focus:border-primary transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-500/50 outline-none focus:ring-0"
                                    />
                                </div>
                            </IndustrialField>

                            <div className="flex gap-6">
                                <div className="flex items-center gap-3">
                                    <Checkbox
                                        id="is_monitored"
                                        checked={formData.is_monitored !== false}
                                        onCheckedChange={(checked) => handleChange('is_monitored', checked)}
                                    />
                                    <label htmlFor="is_monitored" className="text-[10px] font-bold text-zinc-100 uppercase tracking-widest cursor-pointer">
                                        Enable Monitoring
                                    </label>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Checkbox
                                        id="is_enabled"
                                        checked={formData.is_enabled !== false}
                                        onCheckedChange={(checked) => handleChange('is_enabled', checked)}
                                    />
                                    <label htmlFor="is_enabled" className="text-[10px] font-bold text-zinc-100 uppercase tracking-widest cursor-pointer">
                                        Enable for RADIUS
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                </Modal.Body>

                <Modal.Footer>
                    <Button
                        variant="ghost"
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="h-11 rounded-none px-8 font-bold uppercase tracking-widest text-[11px] text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        isLoading={isSubmitting}
                        className="h-11 bg-foreground hover:bg-foreground/90 text-background rounded-none px-12 font-bold uppercase tracking-widest text-[11px] shadow-sm active:scale-[0.98] transition-all"
                    >
                        {isEditing ? "Save Changes" : "Register Asset"}
                    </Button>
                </Modal.Footer>

            </form>
        </Modal>
    );
}

