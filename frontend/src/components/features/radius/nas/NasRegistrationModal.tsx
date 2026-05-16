// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasRegistrationModal from @tabler/icons-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance
// IMPACT  : NAS registration modal icons
// REF     : ADR-008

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
    DataBase,
    Warning,
    Close,
    Security,
    Meter,
    Location,
    View,
    ViewOff,
    Network_2
} from '@carbon/icons-react';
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
    const [isCustomType, setIsCustomType] = useState(false);
    const [showSecret, setShowSecret] = useState(false);
    const [showSnmpAuthPass, setShowSnmpAuthPass] = useState(false);
    const [showSnmpPrivPass, setShowSnmpPrivPass] = useState(false);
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

        // [SNMPv3 VALIDATION]
        if (formData.snmp_version === 'v3') {
            if (!formData.snmp_security_name) errors.snmp_security_name = "Security Name required";
            if (!formData.snmp_auth_password) errors.snmp_auth_password = "Auth Password required";
            // Privacy is optional in some contexts (authNoPriv), but we require it for CNIAP standard
            if (!formData.snmp_priv_password) errors.snmp_priv_password = "Privacy Password required";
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
            const error = err as Error;
            setFormError(error.message || 'Operation failed');
        }
    };

    const navTabs = [
        { id: 'core', label: 'RADIUS Config', icon: <Security size={14} /> },
        { id: 'monitoring', label: 'SNMP & Health', icon: <Meter size={14} /> },
        { id: 'inventory', label: 'Deployment Info', icon: <Location size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">
                    {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add New NAS Registry'}
                </DialogTitle>
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 bg-zinc-800 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
                            isEditing && "animate-heartbeat text-emerald-500 border-emerald-500/20"
                        )}>
                            <Network_2 size={14} />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                            {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add new NAS registry'}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                            <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-[600px]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-52 bg-[#0c0c0e] border-r border-zinc-900/80 p-1.5 flex flex-col gap-0.5">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-3 px-4 py-2.5 text-[11px] font-bold transition-all border-l-2 active:scale-[0.98]",
                                    activeTab === tab.id 
                                        ? "bg-zinc-900/50 border-zinc-300 text-zinc-100" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/30"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 14, stroke: 2.5 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 flex flex-col bg-zinc-950">
                        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                            {formError && (
                                <div className="mb-6 p-3 bg-rose-500/5 border border-rose-500/20 flex items-center gap-3">
                                    <Warning size={16} className="text-rose-500" />
                                    <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
                                </div>
                            )}

                            <TabPanel value="core" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Address (IP/FQDN)" error={fieldErrors.nasname}>
                                            <Input
                                                placeholder="e.g., 10.10.10.254 or core-router-01.local"
                                                value={formData.nasname || ''}
                                                onChange={(e) => handleChange('nasname', e.target.value)}
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Identity (Short Name)" error={fieldErrors.shortname}>
                                            <Input
                                                placeholder="Router-Core-01"
                                                value={formData.shortname || ''}
                                                onChange={(e) => handleChange('shortname', e.target.value)}
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Vendor Profile" error={fieldErrors.type}>
                                            <div className="space-y-2">
                                                <Select
                                                    value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                                                    onValueChange={(val) => handleChange('type', val)}
                                                >
                                                    <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] focus:border-zinc-700 text-zinc-200">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-zinc-900 border-zinc-800">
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
                                                        className="h-8 bg-zinc-950 border-zinc-800 rounded-none font-mono text-[10px] text-amber-500 focus:border-amber-900/50"
                                                    />
                                                )}
                                            </div>
                                        </IndustrialField>
                                        <IndustrialField label="RADIUS Port">
                                            <Input
                                                type="number"
                                                value={formData.ports || 1812}
                                                onChange={(e) => handleChange('ports', Number(e.target.value))}
                                                className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField label="Shared Secret" error={fieldErrors.secret}>
                                        <div className="relative">
                                            <Input
                                                type={showSecret ? "text" : "password"}
                                                placeholder={isEditing ? "••••••••" : "Min. 8 characters"}
                                                value={formData.secret || ''}
                                                onChange={(e) => handleChange('secret', e.target.value)}
                                                className="h-9 bg-zinc-900 border-zinc-800 pr-10 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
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
                                </div>
                            </TabPanel>

                            <TabPanel value="monitoring" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="SNMP Version">
                                            <Select
                                                value={formData.snmp_version || 'v2c'}
                                                onValueChange={(val) => handleChange('snmp_version', val)}
                                            >
                                                <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] focus:border-zinc-700 text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                    <SelectItem value="v1" className="text-[11px] text-zinc-300">Version 1</SelectItem>
                                                    <SelectItem value="v2c" className="text-[11px] text-zinc-300">Version 2c</SelectItem>
                                                    <SelectItem value="v3" className="text-[11px] text-zinc-300">Version 3</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="SNMP Port">
                                            <Input
                                                type="number"
                                                value={formData.snmp_port || 161}
                                                onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                                className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>
                                    <IndustrialField label="Read Community">
                                        <div className="relative">
                                            <Input
                                                value={formData.community || ''}
                                                onChange={(e) => handleChange('community', e.target.value)}
                                                className="h-9 bg-zinc-900 border-zinc-800 pl-10 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                                placeholder={formData.snmp_version === 'v3' ? "Not used in v3" : "e.g., public"}
                                                disabled={formData.snmp_version === 'v3'}
                                            />
                                            <DataBase className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600" size={14} />
                                        </div>
                                    </IndustrialField>

                                    {formData.snmp_version === 'v3' && (
                                        <div className="space-y-6 pt-6 border-t border-zinc-900 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <div className="flex items-center gap-2 mb-2">
                                                <Security size={14} className="text-amber-500" />
                                                <span className="text-[10px] font-black text-amber-500 ">SNMPv3 Security Model (USM)</span>
                                            </div>

                                            <div className="grid grid-cols-1 gap-6">
                                                <IndustrialField label="Security Name (Username)">
                                                    <Input
                                                        placeholder="e.g., snmp-admin"
                                                        value={formData.snmp_security_name || ''}
                                                        onChange={(e) => handleChange('snmp_security_name', e.target.value)}
                                                        className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200"
                                                    />
                                                </IndustrialField>
                                            </div>

                                            <div className="grid grid-cols-2 gap-6">
                                                <IndustrialField label="Authentication Protocol">
                                                    <Select
                                                        value={formData.snmp_auth_protocol || 'SHA'}
                                                        onValueChange={(val) => handleChange('snmp_auth_protocol', val)}
                                                    >
                                                        <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent className="bg-zinc-900 border-zinc-800">
                                                            <SelectItem value="MD5" className="text-[11px]">MD5</SelectItem>
                                                            <SelectItem value="SHA" className="text-[11px]">SHA1</SelectItem>
                                                            <SelectItem value="SHA224" className="text-[11px]">SHA-224</SelectItem>
                                                            <SelectItem value="SHA256" className="text-[11px]">SHA-256</SelectItem>
                                                            <SelectItem value="SHA384" className="text-[11px]">SHA-384</SelectItem>
                                                            <SelectItem value="SHA512" className="text-[11px]">SHA-512</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </IndustrialField>
                                                <IndustrialField label="Authentication Password">
                                                    <div className="relative">
                                                        <Input
                                                            type={showSnmpAuthPass ? "text" : "password"}
                                                            placeholder={isEditing ? "••••••••" : "Auth Key"}
                                                            value={formData.snmp_auth_password || ''}
                                                            onChange={(e) => handleChange('snmp_auth_password', e.target.value)}
                                                            className="h-9 bg-zinc-900 border-zinc-800 pr-10 rounded-none font-bold text-[11px] text-zinc-200"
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
                                            </div>

                                            <div className="grid grid-cols-2 gap-6">
                                                <IndustrialField label="Privacy Protocol (Encryption)">
                                                    <Select
                                                        value={formData.snmp_priv_protocol || 'AES'}
                                                        onValueChange={(val) => handleChange('snmp_priv_protocol', val)}
                                                    >
                                                        <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent className="bg-zinc-900 border-zinc-800">
                                                            <SelectItem value="DES" className="text-[11px]">DES</SelectItem>
                                                            <SelectItem value="AES" className="text-[11px]">AES-128</SelectItem>
                                                            <SelectItem value="AES192" className="text-[11px]">AES-192</SelectItem>
                                                            <SelectItem value="AES256" className="text-[11px]">AES-256</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </IndustrialField>
                                                <IndustrialField label="Privacy Password">
                                                    <div className="relative">
                                                        <Input
                                                            type={showSnmpPrivPass ? "text" : "password"}
                                                            placeholder={isEditing ? "••••••••" : "Priv Key"}
                                                            value={formData.snmp_priv_password || ''}
                                                            onChange={(e) => handleChange('snmp_priv_password', e.target.value)}
                                                            className="h-9 bg-zinc-900 border-zinc-800 pr-10 rounded-none font-bold text-[11px] text-zinc-200"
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

                                    <div className="flex flex-col gap-3 pt-6 border-t border-zinc-900">
                                        <div className="flex items-center gap-3 group/cb">
                                            <Checkbox
                                                id="is_enabled"
                                                checked={formData.is_enabled}
                                                onCheckedChange={(val) => handleChange('is_enabled', !!val)}
                                                className="w-4 h-4 border-zinc-700 data-[state=checked]:bg-zinc-300 data-[state=checked]:border-zinc-300 rounded-none transition-colors"
                                            />
                                            <Label htmlFor="is_enabled" className="text-[11px] font-bold text-zinc-400 group-hover/cb:text-zinc-200 cursor-pointer transition-colors">Enable RADIUS service</Label>
                                        </div>
                                        <div className="flex items-center gap-3 group/cb">
                                            <Checkbox
                                                id="is_monitored"
                                                checked={formData.is_monitored}
                                                onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                                className="w-4 h-4 border-zinc-700 data-[state=checked]:bg-zinc-300 data-[state=checked]:border-zinc-300 rounded-none transition-colors"
                                            />
                                            <Label htmlFor="is_monitored" className="text-[11px] font-bold text-zinc-400 group-hover/cb:text-zinc-200 cursor-pointer transition-colors">Enable health telemetry</Label>
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="inventory" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Deployment Site">
                                            <Select
                                                value={String(formData.site_id || 'null')}
                                                onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] focus:border-zinc-700 text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {sites.map(s => <SelectItem key={s.id} value={String(s.id)} className="text-[11px] text-zinc-300">{s.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="Rack Location">
                                            <Select
                                                value={String(formData.rack_id || 'null')}
                                                onValueChange={(val) => handleChange('rack_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] focus:border-zinc-700 text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {racks.filter((r) => !formData.site_id || r.site_id === formData.site_id).map((r) => (
                                                        <SelectItem key={r.id} value={String(r.id)} className="text-[11px] text-zinc-300">{r.name}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Room / Zone">
                                            <Select
                                                value={String(formData.room_id || 'null')}
                                                onValueChange={(val) => handleChange('room_id', val === 'null' ? null : Number(val))}
                                            >
                                                <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] focus:border-zinc-700 text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                    <SelectItem value="null" className="text-[11px] text-zinc-300">Unassigned</SelectItem>
                                                    {rooms.map((rm) => <SelectItem key={rm.id} value={String(rm.id)} className="text-[11px] text-zinc-300">{rm.name}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                        <IndustrialField label="Operational Role (Description)">
                                            <Input
                                                placeholder="e.g. Core Gateway, Branch AP, etc."
                                                value={formData.description || ''}
                                                onChange={(e) => handleChange('description', e.target.value)}
                                                className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Rack Position (U)">
                                            <Input
                                                type="number"
                                                min={1}
                                                max={48}
                                                placeholder="1-48"
                                                value={formData.rack_position || ''}
                                                onChange={(e) => handleChange('rack_position', e.target.value ? Number(e.target.value) : null)}
                                                className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Rack Face">
                                            <Select
                                                value={formData.rack_face || 'front'}
                                                onValueChange={(val) => handleChange('rack_face', val)}
                                            >
                                                <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                                    <SelectItem value="front" className="text-[11px]">Front</SelectItem>
                                                    <SelectItem value="rear" className="text-[11px]">Rear</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </IndustrialField>
                                    </div>

                                    <div className="grid grid-cols-1 gap-6">
                                        <IndustrialField label="Network Aliases">
                                            <Input
                                                placeholder="Comma separated IP/MAC..."
                                                value={formData.aliases ? formData.aliases.join(', ') : ''}
                                                onChange={(e) => handleChange('aliases', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                                                className="h-9 bg-zinc-900 border-zinc-800 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
                                            />
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField label="Administrative Notes">
                                        <textarea
                                            placeholder="Hardware revision, maintenance history, or operational notes..."
                                            value={formData.comment || ''}
                                            onChange={(e) => handleChange('comment', e.target.value)}
                                            className="w-full h-24 bg-zinc-900 border border-zinc-800 p-3 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:border-zinc-700 outline-none resize-none custom-scrollbar"
                                        />
                                    </IndustrialField>
                                </div>
                            </TabPanel>
                        </div>

                        {/* WinBox Style Action Buttons */}
                        <div className="h-[52px] bg-zinc-900 border-t border-zinc-800 px-6 flex items-center justify-end gap-2">
                            <Button
                                onClick={handleClose}
                                disabled={isSubmitting}
                                className="h-8 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-none font-bold text-[10px] border border-zinc-700/50 transition-all active:scale-95"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={() => handleAction(true)}
                                isLoading={isSubmitting}
                                className="h-8 px-6 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-none font-bold text-[10px] border border-zinc-700/50 transition-all active:scale-95"
                            >
                                Apply
                            </Button>
                            <Button
                                onClick={() => handleAction(false)}
                                disabled={isSubmitting}
                                className="h-8 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded-none font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)] active:scale-95"
                            >
                                OK
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
