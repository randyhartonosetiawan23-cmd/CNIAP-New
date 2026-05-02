// [2026-05-01] Antigravity
// CHANGE  : Professionalized NasCreateModal by removing 'AI Slop' (glows, blurs) and ensuring WCAG contrast
// REASON  : Meet Enterprise Grade standards and accessibility compliance
// IMPACT  : NasCreateModal UI consistency
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { 
    IconAlertTriangle as AlertTriangle, 
    IconRouter as Router, 
    IconKey as Key, 
    IconMapPin as MapPin, 
    IconSettings as Settings,
    IconPlus as Plus,
    IconEdit as Edit2,
    IconGlobe as Globe,
    IconNetwork as Network,
    IconDatabase as Database,
    IconInfoCircle as InfoCircle
} from '@tabler/icons-react';
import type { NasCreate, Site } from '@/types';

interface NasCreateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: NasCreate) => Promise<void>;
    initialData: NasCreate;
    isEditing: boolean;
    sites: Site[];
    isSubmitting: boolean;
}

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

    useEffect(() => {
        setFormData(initialData);
    }, [initialData]);

    const handleChange = (key: keyof NasCreate, value: string | number | boolean | null) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError('');
        try {
            await onSubmit(formData);
        } catch (err) {
            setFormError((err as Error).message || 'Operation failed. Please check your inputs.');
        }
    };

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-none bg-zinc-800 border border-zinc-700">
                        {isEditing ? <Edit2 className="w-5 h-5 text-zinc-100" /> : <Plus className="w-5 h-5 text-zinc-100" />}
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-lg text-zinc-100">
                            {isEditing ? 'Asset Modification' : 'Asset Registration'}
                        </span>
                        <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">
                            {isEditing ? `Modifying: ${formData.shortname || formData.nasname}` : 'Provision new infrastructure endpoint'}
                        </span>
                    </div>
                </div>
            }
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-6 max-h-[80vh] overflow-y-auto px-1 py-4 custom-scrollbar">
                {formError && (
                    <div className="p-4 rounded-none bg-rose-950/20 border border-rose-900/30 flex items-center gap-3 text-rose-400">
                        <AlertTriangle className="w-5 h-5" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">{formError}</span>
                    </div>
                )}

                {/* Unified Form Container */}
                <div className="space-y-5">
                    {/* Identity Section */}
                    <div className="p-5 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative overflow-hidden group/card transition-colors hover:border-zinc-700">
                        <div className="flex flex-col gap-1">
                            <h4 className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-50 leading-tight">01. Identity</h4>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Network addressing and asset nomenclature</p>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">IP Address / FQDN</label>
                                <div className="relative group/input">
                                    <Input
                                        placeholder="e.g., 10.0.0.1"
                                        value={formData.nasname}
                                        onChange={(e) => handleChange('nasname', e.target.value)}
                                        required
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <Globe className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">Short Name</label>
                                <div className="relative group/input">
                                    <Input
                                        placeholder="e.g., Core-Router-01"
                                        value={formData.shortname || ''}
                                        onChange={(e) => handleChange('shortname', e.target.value)}
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <MapPin className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Security Section */}
                    <div className="p-5 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative overflow-hidden group/card transition-colors hover:border-zinc-700">
                        <div className="flex flex-col gap-1">
                            <h4 className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-50 leading-tight">02. Security</h4>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest leading-none">RADIUS authentication and vendor profile</p>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">Vendor Profile</label>
                                <Select 
                                    value={formData.type || 'other'} 
                                    onValueChange={(val) => handleChange('type', val)}
                                >
                                    <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none hover:bg-zinc-100 hover:text-zinc-950 focus:bg-zinc-100 focus:text-zinc-950 transition-colors text-zinc-100 font-bold text-[11px] uppercase tracking-wide">
                                        <SelectValue placeholder="Select type" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-950 border-zinc-800">
                                        <SelectItem value="mikrotik" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">MikroTik RouterOS</SelectItem>
                                        <SelectItem value="cisco" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Cisco IOS</SelectItem>
                                        <SelectItem value="ubiquiti" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Ubiquiti UniFi</SelectItem>
                                        <SelectItem value="other" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Other / Generic</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">RADIUS Port</label>
                                <div className="relative group/input">
                                    <Input
                                        type="number"
                                        placeholder="1812"
                                        value={formData.ports || ''}
                                        onChange={(e) => handleChange('ports', e.target.value ? Number(e.target.value) : null)}
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <Network className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-2 lg:col-span-1 md:col-span-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">Shared Secret</label>
                                <div className="relative group/input">
                                    <Input
                                        type="password"
                                        placeholder={isEditing ? "Leave empty to keep current" : "Secret key"}
                                        value={formData.secret || ''}
                                        onChange={(e) => handleChange('secret', e.target.value)}
                                        required={!isEditing}
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <Key className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Management Section */}
                    <div className="p-5 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative overflow-hidden group/card transition-colors hover:border-zinc-700">
                        <div className="flex flex-col gap-1">
                            <h4 className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-50 leading-tight">03. Management</h4>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Topology zone and health monitoring</p>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                            <div className="space-y-2 lg:col-span-2 md:col-span-1">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">Deployment Zone</label>
                                <Select 
                                    value={String(formData.site_id || 'null')} 
                                    onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                                >
                                    <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none text-zinc-100 font-bold text-[11px] uppercase tracking-wide hover:bg-zinc-100 hover:text-zinc-950 transition-colors">
                                        <SelectValue placeholder="Select zone" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-950 border-zinc-800">
                                        <SelectItem value="null" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">Core Infrastructure</SelectItem>
                                        {sites.map(site => (
                                            <SelectItem key={site.id} value={String(site.id)} className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">{site.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">SNMP Version</label>
                                <Select 
                                    value={formData.snmp_version || 'v2c'} 
                                    onValueChange={(val) => handleChange('snmp_version', val)}
                                >
                                    <SelectTrigger className="h-9 bg-zinc-900 border-zinc-800 rounded-none text-zinc-100 font-bold text-[11px] uppercase tracking-wide hover:bg-zinc-100 hover:text-zinc-950 transition-colors">
                                        <SelectValue placeholder="v2c" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-950 border-zinc-800">
                                        <SelectItem value="v1" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v1</SelectItem>
                                        <SelectItem value="v2c" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v2c</SelectItem>
                                        <SelectItem value="v3" className="text-zinc-100 font-bold uppercase tracking-tight text-[10px]">SNMP v3</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">SNMP Port</label>
                                <div className="relative group/input">
                                    <Input
                                        type="number"
                                        placeholder="161"
                                        value={formData.snmp_port || ''}
                                        onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <Settings className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-2 lg:col-span-2">
                                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">SNMP Community</label>
                                <div className="relative group/input">
                                    <Input
                                        placeholder="public"
                                        value={formData.community || ''}
                                        onChange={(e) => handleChange('community', e.target.value)}
                                        className="h-9 bg-zinc-900 border-zinc-800 pl-9 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-[13px] text-zinc-100 placeholder:text-zinc-700"
                                    />
                                    <Database className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-800 transition-colors" />
                                </div>
                            </div>
                            <div className="lg:col-span-2 flex items-center gap-4 pt-2 px-1">
                                <Checkbox 
                                    id="monitored" 
                                    checked={formData.is_monitored} 
                                    onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                    size="sm"
                                />
                                <Label htmlFor="monitored" className="text-[11px] font-black uppercase tracking-widest text-zinc-500 cursor-pointer hover:text-white transition-colors select-none">
                                    Enable Real-time Health Probes
                                </Label>
                            </div>
                        </div>
                    </div>

                    {/* Notes Section */}
                    <div className="p-5 rounded-none bg-zinc-950 border border-zinc-800 space-y-5 relative overflow-hidden group/card transition-colors hover:border-zinc-700">
                        <div className="flex flex-col gap-1">
                            <h4 className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-50 leading-tight">04. Documentation</h4>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest leading-none">Operational notes and physical location</p>
                        </div>
                        
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest ml-0.5">Asset Description</label>
                            <div className="relative group/input">
                                <textarea
                                    placeholder="Operational details, physical location, etc."
                                    value={formData.description || ''}
                                    onChange={(e) => handleChange('description', e.target.value)}
                                    className="w-full min-h-[80px] bg-zinc-900 border border-zinc-800 p-3 focus:border-zinc-500 focus:bg-zinc-100 focus:text-zinc-950 transition-all rounded-none font-bold text-sm text-zinc-100 placeholder:text-zinc-700 custom-scrollbar outline-none"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="pt-6 border-t border-zinc-800 flex justify-end gap-3">
                    <Button 
                        variant="ghost" 
                        type="button" 
                        onClick={onClose} 
                        disabled={isSubmitting}
                        className="h-11 rounded-none px-6 font-bold uppercase tracking-widest text-[10px] text-zinc-500 hover:text-zinc-100"
                    >
                        Cancel
                    </Button>
                    <Button 
                        type="submit" 
                        isLoading={isSubmitting}
                        className="h-11 bg-zinc-100 hover:bg-white text-zinc-950 rounded-none px-8 font-bold uppercase tracking-widest text-[10px] shadow-sm active:scale-[0.98] transition-all"
                    >
                        {isEditing ? "Save Changes" : "Register Asset"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

