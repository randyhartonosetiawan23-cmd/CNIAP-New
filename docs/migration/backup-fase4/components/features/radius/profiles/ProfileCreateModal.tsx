// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored ProfileCreateModal to use folder-style tabs, WinBox title bar, Dialog container, and Carbon icons.
// REASON  : Satisfy user request for visual consistency and parity with NAS registration/edit modal.
// IMPACT  : RADIUS Profiles management modal forms UI and visual hierarchy.
// REF     : none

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
import { InfoTooltip } from '@/components/ui/Tooltip';
import { TooltipProvider } from '@/components/ui/Tooltip';
import {
    Warning,
    Close,
    UserAccess as Shield,
    Flash as Zap,
    Settings,
    Calendar,
    BareMetalServer as Cpu,
    Information
} from '@carbon/icons-react';
import type { RadiusProfileCreate, BandwidthProfile } from '@/types';

interface IndustrialFieldProps {
    label: string;
    error?: string;
    children: React.ReactNode;
    className?: string;
    tooltip?: string;
}

const IndustrialField = ({ label, error, children, className, tooltip }: IndustrialFieldProps) => {
    return (
        <div className={cn("flex flex-col gap-0.5 min-w-0", className)}>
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
    const [isDirty, setIsDirty] = useState(false);
    const { activeTab, setActiveTab } = useTabs('core');
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    // Form data synchronization - reset when modal opens
    if (isOpen && !prevIsOpen) {
        setPrevIsOpen(true);
        setFormData(initialData);
        setFieldErrors({});
        setFormError('');
        setIsDirty(false);
        setActiveTab('core');
    } else if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const handleChange = (key: keyof RadiusProfileCreate, value: unknown) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        setIsDirty(true);
    };

    const toggleDay = (day: string) => {
        const days = formData.schedule_days || [];
        const nextDays = days.includes(day)
            ? days.filter(d => d !== day)
            : [...days, day];
        handleChange('schedule_days', nextDays);
    };

    const handleClose = () => {
        if (isDirty) {
            if (window.confirm('Discard unsaved changes?')) {
                onClose();
            }
        } else {
            onClose();
        }
    };

    const validate = () => {
        const errors: Record<string, string> = {};
        if (!formData.name) errors.name = "Profile identity is required";
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleAction = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) {
            setFormError('Required fields are missing');
            return;
        }
        setFormError('');
        try {
            await onSubmit(formData);
            onClose();
        } catch (err: unknown) {
            console.error("[PROFILE_SAVE_ERROR]", err);
            let message = 'Operation failed';
            const errorData = err as { detail?: unknown; message?: string };

            if (errorData.detail) {
                if (typeof errorData.detail === 'string') {
                    message = errorData.detail;
                } else if (Array.isArray(errorData.detail)) {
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

    const navTabs = [
        { id: 'core', label: 'Identity & Scope', icon: <Shield size={14} /> },
        { id: 'qos', label: 'QoS & Limits', icon: <Zap size={14} /> },
        { id: 'extensions', label: 'Schedule & Infrastructure', icon: <Cpu size={14} /> }
    ];

    return (
        <TooltipProvider delayDuration={100}>
            <Dialog open={isOpen} onOpenChange={handleClose}>
                <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded [&>button]:hidden">
                    <DialogTitle className="sr-only">
                        {isEditing ? `Edit Policy: ${formData.name}` : 'Initiate new group policy'}
                    </DialogTitle>
                    {/* WinBox Title Bar */}
                    <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                        <div className="flex items-center gap-2">
                            <div className={cn(
                                "w-5 h-5 bg-zinc-900 flex items-center justify-center rounded-[2px] border shadow-inner",
                                isEditing ? "text-emerald-500 border-emerald-500/30" : "text-zinc-500 border-zinc-800"
                            )}>
                                <Shield size={12} />
                            </div>
                            <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                                {isEditing ? `Edit Policy: ${formData.name}` : 'Initiate new group policy'}
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                                <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                            </DialogClose>
                        </div>
                    </div>

                    <form onSubmit={handleAction} className="flex flex-col h-[520px] max-h-[calc(90vh-40px)]">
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
                                    <span className={cn("transition-colors", activeTab === tab.id ? "text-sky-400" : "text-zinc-600")}>
                                        {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12 })}
                                    </span>
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        {/* Content Area */}
                        <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                                {formError && (
                                    <div className="mb-6 p-3 bg-rose-500/5 border border-rose-500/20 flex items-center gap-3">
                                        <Warning size={16} className="text-rose-500" />
                                        <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
                                    </div>
                                )}

                                <TabPanel value="core" activeTab={activeTab}>
                                    <div className="space-y-6">
                                        <div className="p-6 bg-zinc-900/20 border border-zinc-800/80 rounded space-y-5">
                                            <div className="flex items-center gap-4 border-b border-zinc-800/40 pb-4">
                                                <div className="flex-none w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 rounded">
                                                    <Shield size={16} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-200">Identity Details</h4>
                                                    <p className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Core Group Nomenclature and Scope</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <IndustrialField 
                                                    label="Profile Identity" 
                                                    error={fieldErrors.name}
                                                    tooltip="The unique name identifying this RADIUS profile group (e.g. STAFF_MEMBERS, DORM_PLAN)."
                                                >
                                                    <Input
                                                        placeholder="e.g. VIP_USERS"
                                                        value={formData.name || ''}
                                                        onChange={(e) => handleChange('name', e.target.value)}
                                                        disabled={isEditing}
                                                        className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 uppercase tracking-widest outline-none focus:ring-0"
                                                    />
                                                </IndustrialField>

                                                <IndustrialField 
                                                    label="Description" 
                                                    tooltip="Administrative note summarizing the purpose or eligibility requirements of this group policy."
                                                >
                                                    <Input
                                                        placeholder="Group purpose..."
                                                        value={formData.description || ''}
                                                        onChange={(e) => handleChange('description', e.target.value)}
                                                        className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 outline-none focus:ring-0"
                                                    />
                                                </IndustrialField>
                                            </div>
                                        </div>
                                    </div>
                                </TabPanel>

                                <TabPanel value="qos" activeTab={activeTab}>
                                    <div className="space-y-6">
                                        <div className="p-6 bg-zinc-900/20 border border-zinc-800/80 rounded space-y-5">
                                            <div className="flex items-center gap-4 border-b border-zinc-800/40 pb-4">
                                                <div className="flex-none w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 rounded">
                                                    <Zap size={16} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-200">QoS & Control Plane</h4>
                                                    <p className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Bandwidth Shaping and Session Limits</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <IndustrialField 
                                                    label="QoS Template" 
                                                    tooltip="Link a pre-configured Bandwidth profile that limits download and upload rates. Select Best Effort for unrestricted routing."
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex-1">
                                                            <Select
                                                                value={formData.bandwidth_profile_id?.toString() || 'none'}
                                                                onValueChange={v => handleChange('bandwidth_profile_id', v === 'none' ? null : parseInt(v))}
                                                            >
                                                                <SelectTrigger className="h-10 bg-zinc-900 border-zinc-800 rounded px-4 text-zinc-200 font-bold text-[11px] uppercase tracking-wide">
                                                                    <SelectValue placeholder="Select template" />
                                                                </SelectTrigger>
                                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                                    <SelectItem value="none" className="text-zinc-200 font-bold uppercase text-[10px]">Best effort</SelectItem>
                                                                    {bwProfiles.map(bw => (
                                                                        <SelectItem key={bw.id} value={bw.id.toString()} className="text-zinc-200 font-bold uppercase text-[10px]">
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
                                                                className="h-10 w-10 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700 transition-all rounded shrink-0 flex items-center justify-center"
                                                                title="Manage QoS templates"
                                                            >
                                                                <Settings size={14} className="text-zinc-500" />
                                                            </Button>
                                                        )}
                                                    </div>
                                                </IndustrialField>

                                                <div className="grid grid-cols-2 gap-4">
                                                    <IndustrialField 
                                                        label="Device Limit" 
                                                        tooltip="Maximum number of simultaneous active devices allowed per user identity in this profile."
                                                    >
                                                        <Input
                                                            type="number"
                                                            placeholder="1"
                                                            value={formData.simultaneous_use || ''}
                                                            onChange={(e) => handleChange('simultaneous_use', e.target.value ? parseInt(e.target.value) : null)}
                                                            className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 text-center"
                                                        />
                                                    </IndustrialField>
                                                    <IndustrialField 
                                                        label="Timeout (sec)" 
                                                        tooltip="The absolute session limit in seconds. Users will be automatically disconnected when their active session reaches this duration."
                                                    >
                                                        <Input
                                                            type="number"
                                                            placeholder="∞"
                                                            value={formData.session_timeout || ''}
                                                            onChange={(e) => handleChange('session_timeout', e.target.value ? parseInt(e.target.value) : null)}
                                                            className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 text-center"
                                                        />
                                                    </IndustrialField>
                                                </div>
                                            </div>

                                            <div className="pt-4 border-t border-zinc-800/40 grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <div className="flex items-center justify-between p-3 bg-zinc-900/30 border border-zinc-800/80 rounded group/toggle hover:border-zinc-700/80 transition-colors">
                                                    <div className="flex flex-col gap-0.5">
                                                        <Label htmlFor="auto_disconnect" className="text-[10px] font-bold uppercase tracking-widest text-zinc-300 cursor-pointer">
                                                            Auto-Disconnect Oldest
                                                        </Label>
                                                        <span className="text-[8px] font-medium text-zinc-500 uppercase tracking-tighter">
                                                            LIFO session enforcement via CoA
                                                        </span>
                                                        {!hasDeviceLimit && (
                                                            <span className="text-[8px] font-medium text-amber-500 uppercase tracking-tighter">
                                                                Set Device Limit First
                                                            </span>
                                                        )}
                                                    </div>
                                                    <Checkbox
                                                        id="auto_disconnect"
                                                        size="sm"
                                                        checked={formData.auto_disconnect_oldest || false}
                                                        onCheckedChange={(v) => handleChange('auto_disconnect_oldest', !!v)}
                                                        disabled={!hasDeviceLimit}
                                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                                        checkClassName="text-zinc-950 stroke-[3]"
                                                    />
                                                </div>

                                                <div className="flex items-center justify-between p-3 bg-zinc-900/30 border border-zinc-800/80 rounded group/toggle hover:border-zinc-700/80 transition-colors">
                                                    <div className="flex flex-col gap-0.5">
                                                        <Label htmlFor="dynamic_bandwidth" className="text-[10px] font-bold uppercase tracking-widest text-zinc-300 cursor-pointer">
                                                            Dynamic Bandwidth Split
                                                        </Label>
                                                        <span className="text-[8px] font-medium text-zinc-500 uppercase tracking-tighter">
                                                            Proportional fairness enforcement
                                                        </span>
                                                        {!hasBandwidthTemplate && (
                                                            <span className="text-[8px] font-medium text-amber-500 uppercase tracking-tighter">
                                                                Select QoS Template First
                                                            </span>
                                                        )}
                                                    </div>
                                                    <Checkbox
                                                        id="dynamic_bandwidth"
                                                        size="sm"
                                                        checked={formData.dynamic_bandwidth_split || false}
                                                        onCheckedChange={(v) => handleChange('dynamic_bandwidth_split', !!v)}
                                                        disabled={!hasBandwidthTemplate}
                                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                                        checkClassName="text-zinc-950 stroke-[3]"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </TabPanel>

                                <TabPanel value="extensions" activeTab={activeTab}>
                                    <div className="space-y-6">
                                        {/* Temporal Window Card */}
                                        <div className="p-6 bg-zinc-900/20 border border-zinc-800/80 rounded space-y-5">
                                            <div className="flex items-center gap-4 border-b border-zinc-800/40 pb-4">
                                                <div className="flex-none w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 rounded">
                                                    <Calendar size={16} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-200">Temporal Policy</h4>
                                                    <p className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Access Window and Operational Days</p>
                                                </div>
                                            </div>

                                            <div className="space-y-4">
                                                <IndustrialField 
                                                    label="Operational Window"
                                                    tooltip="Operational days of the week when this group is permitted to authenticate onto the network."
                                                >
                                                    <div className="grid grid-cols-7 gap-2">
                                                        {DAYS.map(day => (
                                                            <button
                                                                key={day}
                                                                type="button"
                                                                onClick={() => toggleDay(day)}
                                                                className={cn(
                                                                    "h-10 border text-[10px] font-black uppercase tracking-widest transition-all rounded",
                                                                    formData.schedule_days?.includes(day)
                                                                        ? "bg-primary border-primary text-zinc-950"
                                                                        : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600"
                                                                )}
                                                            >
                                                                {day.substring(0, 1)}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </IndustrialField>

                                                <div className="grid grid-cols-2 gap-6">
                                                    <IndustrialField 
                                                        label="Start Time"
                                                        tooltip="Daily policy activation time. Access attempts before this time will be denied."
                                                    >
                                                        <Input
                                                            type="time"
                                                            value={formData.schedule_start_time || '00:00'}
                                                            onChange={(e) => handleChange('schedule_start_time', e.target.value)}
                                                            className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 text-center"
                                                        />
                                                    </IndustrialField>
                                                    <IndustrialField 
                                                        label="End Time"
                                                        tooltip="Daily policy deactivation time. Active sessions will be cleared at this threshold."
                                                    >
                                                        <Input
                                                            type="time"
                                                            value={formData.schedule_end_time || '23:59'}
                                                            onChange={(e) => handleChange('schedule_end_time', e.target.value)}
                                                            className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary transition-all rounded font-bold text-[13px] text-zinc-200 text-center"
                                                        />
                                                    </IndustrialField>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Infrastructure Plane Card */}
                                        <div className="p-6 bg-zinc-900/20 border border-zinc-800/80 rounded space-y-5">
                                            <div className="flex items-center gap-4 border-b border-zinc-800/40 pb-4">
                                                <div className="flex-none w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 rounded">
                                                    <Cpu size={16} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-200">Infrastructure Plane</h4>
                                                    <p className="text-[9px] font-medium text-zinc-500 uppercase tracking-wide">Vendor-Specific Attributes and Tagging</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <IndustrialField 
                                                    label="Address List" 
                                                    tooltip="Injects MikroTik-Address-List attribute into access-accept packets. Used for dynamic firewall routing."
                                                >
                                                    <Input
                                                        placeholder="e.g. ALLOWED_LIST"
                                                        value={formData.mikrotik_address_list || ''}
                                                        onChange={(e) => handleChange('mikrotik_address_list', e.target.value || null)}
                                                        className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary rounded font-mono text-[12px] text-zinc-200 uppercase tracking-wider"
                                                    />
                                                </IndustrialField>
                                                <IndustrialField 
                                                    label="User Group" 
                                                    tooltip="Injects MikroTik-Group attribute for mapping users directly onto MikroTik User Manager access classes."
                                                >
                                                    <Input
                                                        placeholder="e.g. STAFF_GRP"
                                                        value={formData.mikrotik_group || ''}
                                                        onChange={(e) => handleChange('mikrotik_group', e.target.value || null)}
                                                        className="h-10 bg-zinc-900 border-zinc-800 px-4 focus:border-primary rounded font-mono text-[12px] text-zinc-200 uppercase tracking-wider"
                                                    />
                                                </IndustrialField>
                                            </div>
                                        </div>
                                    </div>
                                </TabPanel>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="bg-[#101012] border-t border-zinc-900 px-6 py-4 flex items-center justify-between shrink-0 select-none">
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    id="is_active"
                                    size="sm"
                                    checked={formData.is_active || false}
                                    onCheckedChange={(v) => handleChange('is_active', !!v)}
                                    boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-emerald-500 peer-checked:border-emerald-500"
                                    checkClassName="text-zinc-950 stroke-[3]"
                                />
                                <Label htmlFor="is_active" className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 cursor-pointer hover:text-zinc-200 transition-colors">
                                    Activate Policy Immediately
                                </Label>
                            </div>
                            <div className="flex items-center gap-3">
                                <Button
                                    variant="ghost"
                                    type="button"
                                    onClick={handleClose}
                                    disabled={isSubmitting}
                                    className="h-9 rounded px-6 font-bold uppercase tracking-widest text-[10px] text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60"
                                >
                                    Discard
                                </Button>
                                <Button
                                    type="submit"
                                    isLoading={isSubmitting}
                                    className="h-9 bg-zinc-100 hover:bg-zinc-200 text-zinc-950 rounded px-10 font-bold uppercase tracking-widest text-[10px] shadow-sm active:scale-[0.98] transition-all"
                                >
                                    {isEditing ? "Update Policy" : "Initiate Policy"}
                                </Button>
                            </div>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </TooltipProvider>
    );
}
