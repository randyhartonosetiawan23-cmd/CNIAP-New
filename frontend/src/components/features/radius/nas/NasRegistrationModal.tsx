// [2026-05-10] Antigravity
// CHANGE  : Redesigned Node Registration into a centered 'WinBox-style' Modal
// REASON  : User feedback: Sidebar layout was restrictive; WinBox style provides better density and focus
// IMPACT  : NAS Registration & Edit flow; improved operational UX
// REF     : WINBOX-UX-REDESIGN, NOC-GRADE-UI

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
    IconDatabase as Database,
    IconAlertCircle as AlertCircle,
    IconGauge as Gauge,
    IconServer as Server,
    IconX as X
} from '@tabler/icons-react';
import type { NasCreate, Site } from '@/types';

interface IndustrialFieldProps {
    label: string;
    error?: string;
    children: React.ReactNode;
    className?: string;
}

const IndustrialField = ({ label, error, children, className }: IndustrialFieldProps) => {
    return (
        <div className={cn("flex flex-col gap-1", className)}>
            <div className="flex items-center justify-between px-1">
                <label className="text-[10px] font-bold text-zinc-400 tracking-tight">
                    {label}
                </label>
                {error && (
                    <span className="text-[9px] font-bold text-rose-500">
                        Error
                    </span>
                )}
            </div>
            <div className="relative group/field">
                {children}
                {error && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-rose-500">
                        <AlertCircle size={14} />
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

const STANDARD_VENDORS = ['mikrotik', 'cisco', 'ruijie', 'ubiquiti', 'huawei', 'aruba', 'juniper', 'hp', 'fortinet', 'other'];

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
    const [isCustomType, setIsCustomType] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const { activeTab, setActiveTab } = useTabs('general');
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    // Form data synchronization - reset when modal opens
    if (isOpen && !prevIsOpen) {
        setPrevIsOpen(true);
        setFormData(initialData);
        setFieldErrors({});
        setFormError('');
        setIsDirty(false);
        const currentType = initialData.type || 'mikrotik';
        setIsCustomType(!STANDARD_VENDORS.includes(currentType));
        setActiveTab('core');
    } else if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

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
        if (!formData.nasname) errors.nasname = "IP/FQDN required";
        if (!formData.shortname) errors.shortname = "Identity required";
        if (!isEditing && !formData.secret) errors.secret = "Secret required";
        if (!formData.type) errors.type = "Vendor required";
        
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
            await onSubmit(formData);
            if (!applyOnly) onClose();
        } catch (err: unknown) {
            const error = err as Error;
            setFormError(error.message || 'Operation failed');
        }
    };

    const navTabs = [
        { id: 'core', label: 'Core Configuration', icon: <Server size={14} /> },
        { id: 'monitoring', label: 'Monitoring & Telemetry', icon: <Gauge size={14} /> },
        { id: 'inventory', label: 'Asset Inventory', icon: <Database size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-4xl bg-surface-0 border-border-strong p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">
                    {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add New NAS Registry'}
                </DialogTitle>
                {/* WinBox Title Bar */}
                <div className="bg-surface-1 px-4 py-2.5 flex items-center justify-between border-b border-border-strong select-none">
                    <div className="flex items-center gap-3">
                        <div className={cn(
                            "w-6 h-6 flex items-center justify-center rounded-[2px] border transition-all duration-500",
                            isEditing ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_10px_rgba(0,111,255,0.2)]" : "bg-zinc-800 border-zinc-700 text-zinc-500"
                        )}>
                            <Server size={14} strokeWidth={2.5} />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[11px] font-black text-zinc-200 tracking-tight uppercase">
                                {isEditing ? 'Modify Active Infrastructure' : 'Provision New Infrastructure'}
                            </span>
                            <span className="text-[9px] font-bold text-zinc-500 tracking-widest uppercase">
                                {isEditing ? `ID: ${(formData as any).id || '---'} / Registry: ${formData.shortname || formData.nasname}` : 'NAS Node Registration Pipeline'}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1.5 transition-all group rounded-sm border border-transparent hover:border-rose-500/30">
                            <X size={14} strokeWidth={2.5} className="text-zinc-500 group-hover:text-rose-500 transition-colors" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-[620px]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-56 bg-surface-1 border-r border-border-strong p-2 flex flex-col gap-1">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-3.5 px-4 py-3.5 text-[10px] font-black transition-all border-l-[3px] uppercase tracking-widest active:scale-[0.98] group",
                                    activeTab === tab.id 
                                        ? "bg-surface-0 border-primary text-white shadow-[0_0_15px_rgba(0,111,255,0.05)]" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-surface-highlight"
                                )}
                            >
                                <span className={cn("transition-colors duration-300", activeTab === tab.id ? "text-primary shadow-[0_0_8px_rgba(0,111,255,0.3)]" : "text-zinc-600 group-hover:text-zinc-400")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 14, strokeWidth: 2.5 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 flex flex-col bg-surface-0">
                        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar">
                            {formError && (
                                <div className="mb-8 p-4 bg-rose-500/5 border border-rose-500/20 flex items-center gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <div className="w-8 h-8 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
                                        <AlertCircle size={18} strokeWidth={2.5} className="text-rose-500" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black text-rose-500 tracking-widest uppercase">Configuration Error</span>
                                        <span className="text-[11px] font-bold text-rose-500/80 tracking-tight">{formError}</span>
                                    </div>
                                </div>
                            )}

                            <TabPanel value="core" activeTab={activeTab}>
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    <div className="grid grid-cols-2 gap-8">
                                        <IndustrialField label="Network Address (IP/FQDN)" error={fieldErrors.nasname}>
                                            <Input
                                                placeholder="e.g., 10.20.30.254"
                                                value={formData.nasname || ''}
                                                onChange={(e) => handleChange('nasname', e.target.value)}
                                                className="h-10 bg-surface-1 border-border focus:border-primary transition-all rounded-none font-black text-[12px] placeholder:text-zinc-600 text-zinc-100 tracking-tight shadow-inner"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Operational Identity" error={fieldErrors.shortname}>
                                            <Input
                                                placeholder="e.g., ROUTER-CORE-HUB-01"
                                                value={formData.shortname || ''}
                                                onChange={(e) => handleChange('shortname', e.target.value)}
                                                className="h-10 bg-surface-1 border-border focus:border-primary transition-all rounded-none font-black text-[12px] placeholder:text-zinc-600 text-zinc-100 tracking-tight shadow-inner uppercase"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-8">
                                        <IndustrialField label="Infrastructure Vendor" error={fieldErrors.type}>
                                            <Select
                                                value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                                                onValueChange={(val) => handleChange('type', val)}
                                            >
                                                <SelectTrigger className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] focus:border-primary text-zinc-100 tracking-tight shadow-inner uppercase">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-surface-1 border-border-strong rounded-none">
                                                    <SelectItem value="mikrotik" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">MikroTik RouterOS</SelectItem>
                                                    <SelectItem value="cisco" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Cisco IOS-XE</SelectItem>
                                                    <SelectItem value="ruijie" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Ruijie Networks</SelectItem>
                                                    <SelectItem value="ubiquiti" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Ubiquiti EdgeMax</SelectItem>
                                                    <SelectItem value="huawei" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Huawei CloudEngine</SelectItem>
                                                    <SelectItem value="aruba" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">ArubaOS-Switch</SelectItem>
                                                    <SelectItem value="juniper" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Juniper JunOS</SelectItem>
                                                    <SelectItem value="hp" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">HP Enterprise</SelectItem>
                                                    <SelectItem value="fortinet" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Fortinet FortiGate</SelectItem>
                                                    <SelectItem value="custom" className="border-t border-border mt-1 text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">Manual Override</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="RADIUS Auth Port">
                                            <Input
                                                type="number"
                                                value={formData.ports || 1812}
                                                onChange={(e) => handleChange('ports', Number(e.target.value))}
                                                className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] text-zinc-100 tracking-widest shadow-inner"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField label="Cryptographic Shared Secret" error={fieldErrors.secret}>
                                        <Input
                                            type="password"
                                            placeholder={isEditing ? "PROTECTED (UNCHANGED)" : "Minimum 12 character string recommended"}
                                            value={formData.secret || ''}
                                            onChange={(e) => handleChange('secret', e.target.value)}
                                            className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] text-zinc-100 placeholder:text-zinc-600 tracking-widest shadow-inner"
                                        />
                                    </IndustrialField>
                                </div>
                            </TabPanel>

                            <TabPanel value="monitoring" activeTab={activeTab}>
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    <div className="grid grid-cols-2 gap-8">
                                        <IndustrialField label="Telemetry Protocol (SNMP)">
                                            <Select
                                                value={formData.snmp_version || 'v2c'}
                                                onValueChange={(val) => handleChange('snmp_version', val)}
                                            >
                                                <SelectTrigger className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] focus:border-primary text-zinc-100 tracking-tight shadow-inner uppercase">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-surface-1 border-border-strong rounded-none">
                                                    <SelectItem value="v1" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">v1 (Legacy)</SelectItem>
                                                    <SelectItem value="v2c" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">v2c (Recommended)</SelectItem>
                                                    <SelectItem value="v3" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">v3 (Encrypted)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="SNMP Port">
                                            <Input
                                                type="number"
                                                value={formData.snmp_port || 161}
                                                onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                                className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] text-zinc-100 tracking-widest shadow-inner"
                                            />
                                        </IndustrialField>
                                    </div>
                                    <IndustrialField label="Read-Only Community String">
                                        <div className="relative group/input">
                                            <Input
                                                value={formData.community || ''}
                                                onChange={(e) => handleChange('community', e.target.value)}
                                                className="h-10 bg-surface-1 border-border pl-12 focus:border-primary transition-all rounded-none font-black text-[12px] text-zinc-100 tracking-widest shadow-inner"
                                            />
                                            <Database className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-primary transition-colors" size={16} strokeWidth={2.5} />
                                        </div>
                                    </IndustrialField>

                                    <div className="flex flex-col gap-5 pt-8 border-t border-border-strong">
                                        <div className="flex items-center gap-4 group/cb cursor-pointer">
                                            <Checkbox
                                                id="is_enabled"
                                                checked={formData.is_enabled}
                                                onCheckedChange={(val) => handleChange('is_enabled', !!val)}
                                                className="w-5 h-5 border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary rounded-sm transition-all shadow-sm"
                                            />
                                            <Label htmlFor="is_enabled" className="text-[11px] font-black text-zinc-500 group-hover/cb:text-zinc-200 cursor-pointer transition-colors uppercase tracking-widest">Active Operational State</Label>
                                        </div>
                                        <div className="flex items-center gap-4 group/cb cursor-pointer">
                                            <Checkbox
                                                id="is_monitored"
                                                checked={formData.is_monitored}
                                                onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                                className="w-5 h-5 border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary rounded-sm transition-all shadow-sm"
                                            />
                                            <Label htmlFor="is_monitored" className="text-[11px] font-black text-zinc-500 group-hover/cb:text-zinc-200 cursor-pointer transition-colors uppercase tracking-widest">Global Telemetry Harvesting</Label>
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="inventory" activeTab={activeTab}>
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    <div className="grid grid-cols-2 gap-8">
                                        <IndustrialField label="Physical Deployment Hub">
                                            <Select
                                                value={String(formData.site_id || 'null')}
                                                onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] focus:border-primary text-zinc-100 tracking-tight shadow-inner uppercase">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-surface-1 border-border-strong rounded-none">
                                                    <SelectItem value="null" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">UNASSIGNED_ZONE</SelectItem>
                                                    {sites.map(s => <SelectItem key={s.id} value={String(s.id)} className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">{s.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="Rack Mount Position">
                                            <Select
                                                value={String(formData.rack_id || 'null')}
                                                onValueChange={(val) => handleChange('rack_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] focus:border-primary text-zinc-100 tracking-tight shadow-inner uppercase">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-surface-1 border-border-strong rounded-none">
                                                    <SelectItem value="null" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">UNASSIGNED_RACK</SelectItem>
                                                    {racks.filter((r) => !formData.site_id || r.site_id === formData.site_id).map((r) => (
                                                        <SelectItem key={r.id} value={String(r.id)} className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">{r.name}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-8">
                                        <IndustrialField label="Data Center Zone">
                                            <Select
                                                value={String(formData.room_id || 'null')}
                                                onValueChange={(val) => handleChange('room_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-10 bg-surface-1 border-border rounded-none font-black text-[12px] focus:border-primary text-zinc-100 tracking-tight shadow-inner uppercase">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-surface-1 border-border-strong rounded-none">
                                                    <SelectItem value="null" className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">UNASSIGNED_ROOM</SelectItem>
                                                    {rooms.map((rm) => <SelectItem key={rm.id} value={String(rm.id)} className="text-[11px] font-black tracking-widest text-zinc-300 hover:text-white uppercase">{rm.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="Network Logic Aliases">
                                            <Input
                                                placeholder="Comma separated IP/MAC aliases..."
                                                value={formData.aliases ? formData.aliases.join(', ') : ''}
                                                onChange={(e) => handleChange('aliases', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                                                className="h-10 bg-surface-1 border-border focus:border-primary transition-all rounded-none font-black text-[12px] text-zinc-100 placeholder:text-zinc-600 tracking-widest shadow-inner uppercase"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField label="Operational Audit Notes">
                                        <textarea
                                            placeholder="Document hardware revisions, decommissioning plans, or critical dependencies..."
                                            value={formData.comment || ''}
                                            onChange={(e) => handleChange('comment', e.target.value)}
                                            className="w-full h-32 bg-surface-1 border border-border p-4 rounded-none font-black text-[12px] text-zinc-100 placeholder:text-zinc-600 focus:border-primary transition-all outline-none resize-none custom-scrollbar uppercase tracking-tight shadow-inner"
                                        />
                                    </IndustrialField>
                                </div>
                            </TabPanel>
                        </div>

                        {/* WinBox Style Action Buttons */}
                        <div className="h-[64px] bg-surface-1 border-t border-border-strong px-8 flex items-center justify-end gap-3 shadow-panel-strong">
                            <Button
                                onClick={handleClose}
                                disabled={isSubmitting}
                                className="h-10 px-6 bg-surface-1 hover:bg-surface-highlight text-zinc-400 hover:text-zinc-100 rounded-none font-black text-[11px] border border-border-strong transition-all active:scale-95 uppercase tracking-widest"
                            >
                                Abort
                            </Button>
                            <Button
                                onClick={() => handleAction(true)}
                                isLoading={isSubmitting}
                                className="h-10 px-8 bg-surface-1 hover:bg-primary/10 text-primary rounded-none font-black text-[11px] border border-primary/20 transition-all active:scale-95 uppercase tracking-widest shadow-[0_0_15px_rgba(0,111,255,0.05)]"
                            >
                                Apply
                            </Button>
                            <Button
                                onClick={() => handleAction(false)}
                                disabled={isSubmitting}
                                className="h-10 px-10 bg-zinc-200 hover:bg-white text-zinc-950 rounded-none font-black text-[11px] border border-transparent transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] active:scale-95 uppercase tracking-widest"
                            >
                                Commit
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
