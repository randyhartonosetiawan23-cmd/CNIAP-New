// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized dialog wrapper, inputs, triggers, textareas, checkboxes, buttons to rounded, and tab headers to rounded-t.
// REASON  : Satisfy border styling consistency request (transitioning sharp none corners to premium round 1/rounded).
// IMPACT  : NAS registration/edit modal components, inputs, and button controls.
// REF     : ICON-UNIQUENESS-STEALTH, BORDER-RADIUS-HARMONIZATION

// [2026-05-17] engineer@sistem.id
// CHANGE  : Updated tab/field icons to unique Carbon icons (UserAccess, Events, Workspace, Password, BareMetalServer) and optimized content padding to p-5.
// REASON  : Eliminate icon overlap with sidebar; enhance visual density and professional enterprise alignment.
// IMPACT  : NAS registration/edit modal tabs, field layouts, and overall layout density.
// REF     : ICON-UNIQUENESS-STEALTH

// [2026-05-18] engineer@sistem.id
// CHANGE  : Removed bouncy animate-in layout transitions from the dynamic SNMPv3 fields container.
// REASON  : Satisfies user request to remove any bouncy transitions when toggling SNMPv3 configurations in NAS registration modal.
// IMPACT  : NAS registration modal layout behavior.
// REF     : none

// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored isCustomType state and useTabs hooks to initialize dynamically from initialData.
// REASON  : Eliminate the double-render layout shift/pop-in (jitter/shaking) when the NAS registration modal mounts initially (awal masuk).
// IMPACT  : NAS registration modal mounting and rendering flow.
// REF     : NAS-MOUNT-JITTER-RESOLUTION

// [2026-05-25] Codex
// CHANGE  : Moved modal reset logic out of render and tightened the form chrome for calmer, more predictable editing.
// REASON  : Eliminate jitter from render-phase state updates and make the registration flow feel more stable.
// IMPACT  : NasRegistrationModal initialization, footer actions, and dialog surfaces.
// REF     : NAS-REGISTRATION-MODAL-POLISH-2026-05-25

"use client";

import React, { useState } from 'react';
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import {
    Warning,
    Close,
    UserAccess,
    Workspace,
    Information,
    View,
    ViewOff,
    BareMetalServer,
    Password
} from '@carbon/icons-react';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { NasCreate, Site } from '@/types';

interface IndustrialFieldProps {
    label: string;
    error?: string;
    children: React.ReactNode;
    className?: string;
    tooltip?: string;
}

const IndustrialField = ({ label, error, children, className, tooltip }: IndustrialFieldProps) => {
    return (
        <div className={cn("flex flex-col gap-0.5", className)}>
            <div className="flex items-center justify-between px-1 mb-0.5">
                <div className="flex items-center gap-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 tracking-wide">
                        {label}
                    </label>
                    {tooltip && (
                        <InfoTooltip content={tooltip}>
                            <span className="text-zinc-500 hover:text-zinc-300 cursor-help transition-colors select-none">
                                <Information size={12} />
                            </span>
                        </InfoTooltip>
                    )}
                </div>
                {error && (
                    <span className="text-[9px] font-bold text-rose-500 tracking-wide">
                        Error
                    </span>
                )}
            </div>
            <div className="relative group/field">
                {children}
                {error && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-rose-500">
                        <Warning size={14} />
                    </div>
                )}
            </div>
            {error && (
                <p className="text-[9px] font-medium text-rose-500/80 px-1 mt-0.5 leading-none">
                    {error}
                </p>
            )}
        </div>
    );
};

interface Rack { id: number; name: string; site_id?: number | null; }
interface Room { id: number; name: string; floor?: string; }

interface NasRegistrationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: NasCreate) => Promise<void>;
    initialData: NasCreate;
    isEditing: boolean;
    sites: Site[];
    racks: Rack[];
    rooms: Room[];
    isSubmitting: boolean;
}

const STANDARD_VENDORS = ['mikrotik', 'cisco', 'ruijie', 'ubiquiti', 'huawei', 'aruba', 'juniper', 'hp', 'fortinet', 'netgear', 'tplink', 'dlink', 'other'];

export function NasRegistrationModal({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isEditing,
    sites,
    racks,
    rooms,
    isSubmitting
}: NasRegistrationModalProps) {
    const [formData, setFormData] = useState<NasCreate>(initialData);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState('');
    const [isCustomType, setIsCustomType] = useState(() => !STANDARD_VENDORS.includes(initialData.type || 'mikrotik'));
    const [showSecret, setShowSecret] = useState(false);
    const [showSnmpAuthPass, setShowSnmpAuthPass] = useState(false);
    const [showSnmpPrivPass, setShowSnmpPrivPass] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const { activeTab, setActiveTab } = useTabs('core');
    const { confirmWarning } = useConfirmAction();

    /* eslint-disable react-hooks/set-state-in-effect */
    React.useEffect(() => {
        if (!isOpen) return;
        // [2026-06-29] Kiro
        // On edit, do not prefill the masked credentials the API returns as "********". Showing them
        // blank (with a "••••••••" placeholder) lets the operator leave them untouched to keep the
        // stored values, or type a replacement — and avoids accidentally re-submitting the mask.
        setFormData(isEditing
            ? { ...initialData, secret: '', snmp_auth_password: null, snmp_priv_password: null }
            : initialData);
        setFieldErrors({});
        setFormError('');
        setIsDirty(false);
        setShowSecret(false);
        setShowSnmpAuthPass(false);
        setShowSnmpPrivPass(false);
        const currentType = initialData.type || 'mikrotik';
        setIsCustomType(!STANDARD_VENDORS.includes(currentType));
        setActiveTab('core');
    }, [initialData, isOpen, isEditing, setActiveTab]);
    /* eslint-enable react-hooks/set-state-in-effect */

    const handleChange = (key: keyof NasCreate, value: unknown) => {
        if (key === 'type' && value === 'custom') {
            setIsCustomType(true);
            setFormData(prev => ({ ...prev, type: '' }));
            setIsDirty(true);
            return;
        } else if (key === 'type') {
            setIsCustomType(false);
        }
        setFormData(prev => ({ ...prev, [key]: value }));
        setIsDirty(true);
    };

    const handleClose = () => {
        // [2026-06-29] Kiro
        // CHANGE  : Replace the native window.confirm with the app's branded confirmation dialog.
        // REASON  : window.confirm is visually inconsistent with the rest of the NAS workspace (custom
        //           dialogs/toasts) and cannot be themed. Reuse the shared confirmWarning flow for parity.
        // IMPACT  : Discard-unsaved-changes prompt on the NAS registration/edit modal.
        // REF     : NAS-UI-CONSISTENCY
        if (isDirty) {
            confirmWarning(
                'Discard unsaved changes?',
                'Your edits to this NAS registry have not been saved and will be lost.',
                () => onClose(),
                'Discard',
            );
        } else {
            onClose();
        }
    };

    const validate = () => {
        const errors: Record<string, string> = {};
        if (!formData.nasname) errors.nasname = "IP/FQDN required";
        if (!formData.shortname) errors.shortname = "Identity required";
        // [2026-06-08] Codex
        // CHANGE  : Added client-side shortname character validation.
        // REASON  : Backend rejects shortname with @, #, !, etc (alphanumeric + space . _ - only).
        //           Without this check the submit silently fails — user sees a generic error.
        // IMPACT  : NAS registration modal shortname field validation.
        // REF     : NasBase.validate_shortname in backend/app/domains/radius/schemas/nas.py
        else if (formData.shortname && !/^[a-zA-Z0-9 _.\-]+$/.test(formData.shortname)) {
            errors.shortname = "Letters, numbers, spaces, dots, underscores, dashes only";
        }
        if (!isEditing && !formData.secret) errors.secret = "Secret required";
        if (!formData.type) errors.type = "Vendor required";

        // [SNMPv3 VALIDATION]
        if (formData.snmp_version === 'v3') {
            if (!formData.snmp_security_name) errors.snmp_security_name = "Security Name required";
            // [2026-06-29] Kiro: passwords are write-only and shown blank on edit — only require them
            // when registering a new NAS. On edit, a blank field means "keep the stored credential".
            if (!isEditing && !formData.snmp_auth_password) errors.snmp_auth_password = "Auth Password required";
            if (!isEditing && !formData.snmp_priv_password) errors.snmp_priv_password = "Privacy Password required";
        }
        
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleAction = async (applyOnly = false) => {
        if (!validate()) {
            setFormError('Required fields are missing');
            return;
        }
        setFormError('');
        try {
            // [2026-05-16] Antigravity
            // CHANGE  : Ensure default SNMPv3 protocols are injected into payload if falsy.
            // REASON  : The UI Select component visually defaults to 'SHA' and 'AES',
            //           but if the user never clicked them, formData kept them as null,
            //           resulting in null being saved to the database.
            // IMPACT  : NAS SNMPv3 update stability
            const payload = { ...formData };
            if (payload.snmp_version === 'v3') {
                if (!payload.snmp_auth_protocol) payload.snmp_auth_protocol = 'SHA';
                if (!payload.snmp_priv_protocol) payload.snmp_priv_protocol = 'AES';
            }

            await onSubmit(payload);
            if (!applyOnly) onClose();
        } catch (err: unknown) {
            // [2026-06-08] Codex
            // CHANGE  : Parse 422 validation errors from backend and surface them
            //           as field-specific errors instead of a generic message.
            // REASON  : Backend returns {errors: [{loc: ["body", "fieldname"], msg: "..."}]}
            //           on 422. Without this parsing the modal showed "Validation error"
            //           with no indication of which field was wrong.
            // IMPACT  : NAS registration and edit modal error visibility.
            // REF     : NasBase validators in backend/app/domains/radius/schemas/nas.py
            const error = err as Error & { status?: number; meta?: unknown };
            if (error.status === 422 && error.meta) {
                // Try to extract per-field errors from FastAPI validation response
                try {
                    type ValidationItem = { loc?: string[]; msg?: string };
                    const meta = error.meta as { errors?: ValidationItem[] };
                    if (meta.errors && Array.isArray(meta.errors)) {
                        const newErrors: Record<string, string> = {};
                        for (const item of meta.errors) {
                            const field = item.loc?.at(-1) ?? '';
                            const msg = item.msg?.replace('Value error, ', '') ?? 'Invalid value';
                            if (field) newErrors[field] = msg;
                        }
                        if (Object.keys(newErrors).length > 0) {
                            setFieldErrors(prev => ({ ...prev, ...newErrors }));
                            setFormError('Please fix the highlighted fields above.');
                            return;
                        }
                    }
                } catch { /* fall through to generic message */ }
            }
            setFormError(error.message || 'Operation failed');
        }
    };

    const navTabs = [
        { id: 'core', label: 'RADIUS & SNMP Config', icon: <UserAccess size={14} /> },
        { id: 'inventory', label: 'Deployment Info', icon: <Workspace size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="w-full max-w-2xl sm:max-w-2xl mx-auto max-h-screen overflow-hidden rounded-none sm:rounded border border-zinc-800/80 bg-[#0c0c0e] p-0 shadow-lg shadow-black/60 duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-top-1/2 data-[state=open]:slide-in-from-left-1/2 data-[state=closed]:slide-out-to-top-1/2 data-[state=closed]:slide-out-to-left-1/2 [&>button]:hidden sm:my-8 sm:max-h-[90vh]">
                <DialogTitle className="sr-only">
                    {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add New NAS Registry'}
                </DialogTitle>
                {/* WinBox Title Bar */}
                <div className="flex items-center justify-between border-b border-zinc-900 bg-[#17171b] px-4 py-2 select-none">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 bg-zinc-900 flex items-center justify-center rounded-[2px] border shadow-inner",
                            isEditing ? "text-emerald-500 border-emerald-500/30" : "text-zinc-500 border-zinc-800"
                        )}>
                            <BareMetalServer size={12} />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                            {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add new NAS registry'}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded-[2px]">
                            <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-screen max-h-screen flex-col sm:h-[600px] sm:max-h-[calc(90vh-40px)]">
                    {/* Top Tab Bar - Premium Folder Tab Geometry */}
                    <div className="bg-[#131316] border-b border-zinc-800/80 px-6 pt-2.5 pb-0 flex items-end gap-1 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10 select-none">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-2.5 px-4 text-[11px] font-bold tracking-wide transition-colors rounded-t shrink-0 relative outline-none select-none",
                                    activeTab === tab.id
                                        ? "bg-[#0c0c0e] border border-zinc-800 border-b-transparent text-zinc-100 h-[32px] z-20 -mb-[1px]"
                                        : "border border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20 h-[32px] -mb-[1px]"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
                        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                            {formError && (
                                <div className="mb-6 flex items-center gap-3 rounded border border-rose-500/20 bg-rose-500/5 p-3">
                                    <Warning size={16} className="text-rose-500" />
                                    <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
                                </div>
                            )}

                            <TabPanel value="core" activeTab={activeTab}>
                                <div className="space-y-4 pb-6">
                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="Address (IP/FQDN)" 
                                            error={fieldErrors.nasname}
                                            tooltip="IP address or fully qualified domain name of the NAS device (e.g. 10.10.10.254 or core-router-01.local)."
                                        >
                                            <Input
                                                placeholder="e.g., 10.10.10.254 or core-router-01.local"
                                                value={formData.nasname || ''}
                                                onChange={(e) => handleChange('nasname', e.target.value)}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50  transition-colors rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="Identity (Short Name)" 
                                            error={fieldErrors.shortname}
                                            tooltip="A unique, short identifier for the NAS used in RADIUS logs and metrics (e.g. Router-Core-01)."
                                        >
                                            <Input
                                                placeholder="Router-Core-01"
                                                value={formData.shortname || ''}
                                                onChange={(e) => handleChange('shortname', e.target.value)}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50  transition-colors rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="Vendor Profile" 
                                            error={fieldErrors.type}
                                            tooltip="The dictionary profile matching your hardware vendor. Used for custom RADIUS attributes."
                                        >
                                            <div className="space-y-2">
                                                <Select
                                                    value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                                                    onValueChange={(val) => handleChange('type', val)}
                                                >
                                                    <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px]  text-zinc-200">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                        <SelectItem value="mikrotik" className="text-[11px] text-zinc-300">MikroTik RouterOS</SelectItem>
                                                        <SelectItem value="cisco" className="text-[11px] text-zinc-300">Cisco IOS</SelectItem>
                                                        <SelectItem value="ruijie" className="text-[11px] text-zinc-300">Ruijie Networks</SelectItem>
                                                        <SelectItem value="ubiquiti" className="text-[11px] text-zinc-300">Ubiquiti UniFi</SelectItem>
                                                        <SelectItem value="huawei" className="text-[11px] text-zinc-300">Huawei VRP</SelectItem>
                                                        <SelectItem value="aruba" className="text-[11px] text-zinc-300">ArubaOS</SelectItem>
                                                        <SelectItem value="juniper" className="text-[11px] text-zinc-300">Juniper Junos</SelectItem>
                                                        <SelectItem value="hp" className="text-[11px] text-zinc-300">HP / Aruba</SelectItem>
                                                        <SelectItem value="fortinet" className="text-[11px] text-zinc-300">Fortinet FortiGate</SelectItem>
                                                        <SelectItem value="netgear" className="text-[11px] text-zinc-300">Netgear</SelectItem>
                                                        <SelectItem value="tplink" className="text-[11px] text-zinc-300">TP-Link</SelectItem>
                                                        <SelectItem value="dlink" className="text-[11px] text-zinc-300">D-Link</SelectItem>
                                                        <SelectItem value="other" className="text-[11px] text-zinc-300">Other / Generic</SelectItem>
                                                        <SelectItem value="custom" className="border-t border-zinc-800 mt-1 text-[11px] text-zinc-300">Manual entry</SelectItem>
                                                    </SelectContent>
                                                </Select>

                                                {isCustomType && (
                                                    <Input
                                                        placeholder="Enter manual vendor type (lowercase)"
                                                        value={formData.type || ''}
                                                        onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value.toLowerCase() }))}
                                                        className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-mono text-[10px] text-amber-500 "
                                                    />
                                                )}
                                            </div>
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="RADIUS Port"
                                            tooltip="The UDP port for RADIUS authentication. Default standard is 1812."
                                        >
                                            <Input
                                                type="number"
                                                value={formData.ports || 1812}
                                                onChange={(e) => handleChange('ports', Number(e.target.value))}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-5 items-end">
                                        <IndustrialField 
                                            label="Shared Secret" 
                                            error={fieldErrors.secret}
                                            tooltip="The cryptographic secret key shared between this NAS and the RADIUS server. Must be identical on both sides."
                                        >
                                            <div className="relative">
                                                <Input
                                                    type={showSecret ? "text" : "password"}
                                                    placeholder={isEditing ? "••••••••" : "Min. 8 characters"}
                                                    value={formData.secret || ''}
                                                    onChange={(e) => handleChange('secret', e.target.value)}
                                                    className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 pr-10 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                                    autoComplete="new-password"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowSecret(!showSecret)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors"
                                                >
                                                    {showSecret ? <ViewOff size={14} /> : <View size={14} />}
                                                </button>
                                            </div>
                                        </IndustrialField>
                                        <div className="flex h-8 items-center pl-2">
                                            <div className="flex items-center gap-3 group/cb">
                                                {/* [2026-05-18] engineer@sistem.id
                                                    CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                                    REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
                                                    IMPACT  : NAS Enable check UI alignment and colors.
                                                    REF     : NOC-OPERATIONAL-REDSIGN */}
                                                <Checkbox
                                                    id="is_enabled"
                                                    size="sm"
                                                    checked={formData.is_enabled}
                                                    onCheckedChange={(val) => handleChange('is_enabled', Boolean(val))}
                                                    boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                                    checkClassName="text-zinc-950 stroke-[3]"
                                                />
                                                <Label htmlFor="is_enabled" className="text-[11px] font-bold text-zinc-400 group-hover/cb:text-zinc-200 cursor-pointer transition-colors">Enable RADIUS service</Label>
                                            </div>
                                        </div>
                                    </div>
                                    {/* SNMP Section (Combined) */}
                                    <div className="border-t border-zinc-900 pt-2"></div>
                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="SNMP Version"
                                            tooltip="SNMP version for querying system health and metrics. SNMPv3 is highly recommended for secure production environments."
                                        >
                                            <Select
                                                value={formData.snmp_version || 'v2c'}
                                                onValueChange={(val) => handleChange('snmp_version', val)}
                                            >
                                                <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px]  text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                    <SelectItem value="v1" className="text-[11px] text-zinc-300">Version 1</SelectItem>
                                                    <SelectItem value="v2c" className="text-[11px] text-zinc-300">Version 2c</SelectItem>
                                                    <SelectItem value="v3" className="text-[11px] text-zinc-300">Version 3</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="SNMP Port"
                                            tooltip="The UDP port used for sending SNMP query requests. The industrial standard port is 161."
                                        >
                                            <Input
                                                type="number"
                                                value={formData.snmp_port || 161}
                                                onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>
                                    <div className="grid grid-cols-2 gap-5 items-end">
                                        <IndustrialField 
                                            label="Read Community"
                                            tooltip="SNMP v1/v2c Read-Only community password string. Standard default is usually 'public'."
                                        >
                                            <div className="relative">
                                                <Input
                                                    value={formData.community || ''}
                                                    onChange={(e) => handleChange('community', e.target.value)}
                                                    className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 pl-10 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                                    placeholder={formData.snmp_version === 'v3' ? "Not used in v3" : "e.g., public"}
                                                    disabled={formData.snmp_version === 'v3'}
                                                />
                                                <Password className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" size={14} />
                                            </div>
                                        </IndustrialField>
                                        <div className="flex h-8 items-center pl-2">
                                            <div className="flex items-center gap-3 group/cb">
                                                {/* [2026-05-18] engineer@sistem.id
                                                    CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                                    REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
                                                    IMPACT  : NAS Monitor check UI alignment and colors.
                                                    REF     : NOC-OPERATIONAL-REDSIGN */}
                                                <Checkbox
                                                    id="is_monitored"
                                                    size="sm"
                                                    checked={formData.is_monitored}
                                                    onCheckedChange={(val) => handleChange('is_monitored', Boolean(val))}
                                                    boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                                    checkClassName="text-zinc-950 stroke-[3]"
                                                />
                                                <Label htmlFor="is_monitored" className="text-[11px] font-bold text-zinc-400 group-hover/cb:text-zinc-200 cursor-pointer transition-colors">Enable health telemetry</Label>
                                            </div>
                                        </div>
                                    </div>

                                    {formData.snmp_version === 'v3' && (
                                        <div className="pt-4 border-t border-zinc-900">
                                            <div className="flex items-center gap-2 mb-5">
                                                <UserAccess size={14} className="text-amber-500" />
                                                <span className="text-[10px] font-black text-amber-500 ">SNMPv3 Security Model (USM)</span>
                                            </div>

                                            <div className="grid grid-cols-2 gap-5">
                                                <div className="col-span-2">
                                                    <IndustrialField 
                                                        label="Security Name (Username)"
                                                        tooltip="SNMPv3 USM username/security name configured on the target NAS hardware."
                                                    >
                                                        <Input
                                                            placeholder="e.g., snmp-admin"
                                                            value={formData.snmp_security_name || ''}
                                                            onChange={(e) => handleChange('snmp_security_name', e.target.value)}
                                                            className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200"
                                                        />
                                                    </IndustrialField>
                                                </div>

                                                <IndustrialField 
                                                    label="Authentication Protocol"
                                                    tooltip="Hash algorithm used for authentication packets in SNMPv3. SHA is the standard recommended protocol."
                                                >
                                                    <Select
                                                        value={formData.snmp_auth_protocol || 'SHA'}
                                                        onValueChange={(val) => handleChange('snmp_auth_protocol', val)}
                                                    >
                                                        <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                            <SelectItem value="MD5" className="text-[11px] text-zinc-300">MD5</SelectItem>
                                                            <SelectItem value="SHA" className="text-[11px] text-zinc-300">SHA1</SelectItem>
                                                            <SelectItem value="SHA224" className="text-[11px] text-zinc-300">SHA-224</SelectItem>
                                                            <SelectItem value="SHA256" className="text-[11px] text-zinc-300">SHA-256</SelectItem>
                                                            <SelectItem value="SHA384" className="text-[11px] text-zinc-300">SHA-384</SelectItem>
                                                            <SelectItem value="SHA512" className="text-[11px] text-zinc-300">SHA-512</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </IndustrialField>
                                                <IndustrialField 
                                                    label="Authentication Password"
                                                    tooltip="The secret key/password used to verify authenticity under the USM model."
                                                >
                                                    <div className="relative">
                                                        <Input
                                                            type={showSnmpAuthPass ? "text" : "password"}
                                                            placeholder={isEditing ? "••••••••" : "Auth Key"}
                                                            value={formData.snmp_auth_password || ''}
                                                            onChange={(e) => handleChange('snmp_auth_password', e.target.value)}
                                                            className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 pr-10 rounded font-bold text-[11px] text-zinc-200"
                                                            autoComplete="new-password"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowSnmpAuthPass(!showSnmpAuthPass)}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
                                                        >
                                                            {showSnmpAuthPass ? <ViewOff size={14} /> : <View size={14} />}
                                                        </button>
                                                    </div>
                                                </IndustrialField>
                                                <IndustrialField 
                                                    label="Privacy Protocol (Encryption)"
                                                    tooltip="Symmetric encryption algorithm used to encrypt SNMPv3 packet payload. AES-128 is highly recommended."
                                                >
                                                    <Select
                                                        value={formData.snmp_priv_protocol || 'AES'}
                                                        onValueChange={(val) => handleChange('snmp_priv_protocol', val)}
                                                    >
                                                        <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                            <SelectItem value="DES" className="text-[11px] text-zinc-300">DES</SelectItem>
                                                            <SelectItem value="AES" className="text-[11px] text-zinc-300">AES-128</SelectItem>
                                                            <SelectItem value="AES192" className="text-[11px] text-zinc-300">AES-192</SelectItem>
                                                            <SelectItem value="AES256" className="text-[11px] text-zinc-300">AES-256</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </IndustrialField>
                                                <IndustrialField 
                                                    label="Privacy Password"
                                                    tooltip="The symmetric encryption key used for privacy."
                                                >
                                                    <div className="relative">
                                                        <Input
                                                            type={showSnmpPrivPass ? "text" : "password"}
                                                            placeholder={isEditing ? "••••••••" : "Priv Key"}
                                                            value={formData.snmp_priv_password || ''}
                                                            onChange={(e) => handleChange('snmp_priv_password', e.target.value)}
                                                            className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 pr-10 rounded font-bold text-[11px] text-zinc-200"
                                                            autoComplete="new-password"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowSnmpPrivPass(!showSnmpPrivPass)}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
                                                        >
                                                            {showSnmpPrivPass ? <ViewOff size={14} /> : <View size={14} />}
                                                        </button>
                                                    </div>
                                                </IndustrialField>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </TabPanel>

                            <TabPanel value="inventory" activeTab={activeTab}>
                                <div className="space-y-4 pb-6">
                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="Deployment Site"
                                            tooltip="The physical campus site or data center branch where this NAS hardware is physically deployed."
                                        >
                                            <Select
                                                value={String(formData.site_id || 'null')}
                                                onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px]  text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {sites.map(s => <SelectItem key={s.id} value={String(s.id)} className="text-[11px] text-zinc-300">{s.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="Rack Location"
                                            tooltip="The physical cabinet/rack unit inside the server room housing this hardware."
                                        >
                                            <Select
                                                value={String(formData.rack_id || 'null')}
                                                onValueChange={(val) => handleChange('rack_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px]  text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {racks.filter((r) => !formData.site_id || r.site_id === formData.site_id).map((r) => (
                                                        <SelectItem key={r.id} value={String(r.id)} className="text-[11px] text-zinc-300">{r.name}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="Room / Zone"
                                            tooltip="The specific network closet room or logical firewall/distribution zone."
                                        >
                                            <Select
                                                value={String(formData.room_id || 'null')}
                                                onValueChange={(val) => handleChange('room_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px]  text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {rooms.map((rm) => <SelectItem key={rm.id} value={String(rm.id)} className="text-[11px] text-zinc-300">{rm.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="Operational Role (Description)"
                                            tooltip="Descriptive note outlining the primary role of this device (e.g. Core Gateway, Branch Distribution AP)."
                                        >
                                            <Input
                                                placeholder="e.g. Core Gateway, Branch AP, etc."
                                                value={formData.description || ''}
                                                onChange={(e) => handleChange('description', e.target.value)}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-5">
                                        <IndustrialField 
                                            label="Rack Position (U)"
                                            tooltip="The precise vertical server Rack Unit slot where this device is installed (commonly 1 to 48)."
                                        >
                                            <Input
                                                type="number"
                                                min={1}
                                                max={48}
                                                placeholder="1-48"
                                                value={formData.rack_position || ''}
                                                onChange={(e) => handleChange('rack_position', e.target.value ? Number(e.target.value) : null)}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField 
                                            label="Rack Face"
                                            tooltip="Indicates whether the primary ports/control panel face the front or the rear of the network rack."
                                        >
                                            <Select
                                                value={formData.rack_face || 'front'}
                                                onValueChange={(val) => handleChange('rack_face', val)}
                                            >
                                                <SelectTrigger className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
                                                    <SelectItem value="front" className="text-[11px]">Front</SelectItem>
                                                    <SelectItem value="rear" className="text-[11px]">Rear</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-1 gap-5">
                                        <IndustrialField 
                                            label="Network Aliases"
                                            tooltip="A comma-separated list of secondary IP addresses or management MAC addresses mapped to this device."
                                        >
                                            <Input
                                                placeholder="Comma separated IP/MAC..."
                                                value={formData.aliases ? formData.aliases.join(', ') : ''}
                                                onChange={(e) => handleChange('aliases', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                                                className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField 
                                        label="Administrative Notes"
                                        tooltip="General administrative commentary, hardware revisions, or manual notes for engineers."
                                    >
                                        <textarea
                                            placeholder="Hardware revision, maintenance history, or operational notes..."
                                            value={formData.comment || ''}
                                            onChange={(e) => handleChange('comment', e.target.value)}
                                            className="w-full h-24 bg-black/40 border border-zinc-700 focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 outline-none p-3 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500  outline-none resize-none custom-scrollbar"
                                        />
                                    </IndustrialField>
                                </div>
                            </TabPanel>
                        </div>

                        {/* Corporate Action Buttons */}
                        <div className="flex h-[52px] items-center justify-end gap-3 border-t border-zinc-800 bg-[#111113] px-5">
                            <Button
                                onClick={handleClose}
                                disabled={isSubmitting}
                                className="h-8 rounded bg-transparent px-4 text-[11px] font-bold text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={() => handleAction(false)}
                                isLoading={isSubmitting}
                                className="h-8 rounded bg-zinc-200 px-5 text-[11px] font-bold text-zinc-950 shadow-[0_0_8px_rgba(255,255,255,0.05)] transition-colors hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                            >
                                {isEditing ? 'Save changes' : 'Add NAS registry'}
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
