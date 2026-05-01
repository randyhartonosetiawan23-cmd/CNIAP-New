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
                    <div className="p-2.5 rounded-xl bg-zinc-800 border border-zinc-700">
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
                    <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-900/30 flex items-center gap-3 text-rose-400">
                        <AlertTriangle className="w-5 h-5" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">{formError}</span>
                    </div>
                )}

                {/* Identity Section */}
                <div className="p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-5 relative overflow-hidden group/card">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                        <div className="w-4 h-px bg-zinc-700" /> Core Identity
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">IP Address / FQDN</label>
                            <div className="relative group/input">
                                <Input
                                    placeholder="e.g., 10.0.0.1"
                                    value={formData.nasname}
                                    onChange={(e) => handleChange('nasname', e.target.value)}
                                    required
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <Globe className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Identity (Short Name)</label>
                            <div className="relative group/input">
                                <Input
                                    placeholder="e.g., Core-Router-01"
                                    value={formData.shortname || ''}
                                    onChange={(e) => handleChange('shortname', e.target.value)}
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <MapPin className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Security & Access Section */}
                <div className="p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-5 relative overflow-hidden group/card">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                        <div className="w-4 h-px bg-zinc-700" /> Security & RADIUS
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Vendor Architecture</label>
                            <Select 
                                value={formData.type || 'other'} 
                                onValueChange={(val) => handleChange('type', val)}
                            >
                                <SelectTrigger className="h-11 bg-zinc-950 border-zinc-800 rounded-xl hover:bg-zinc-900 transition-colors text-zinc-300 font-bold">
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                    <SelectItem value="mikrotik" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">MikroTik RouterOS</SelectItem>
                                    <SelectItem value="cisco" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">Cisco IOS</SelectItem>
                                    <SelectItem value="ubiquiti" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">Ubiquiti UniFi</SelectItem>
                                    <SelectItem value="other" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">Other / Generic</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Auth Port</label>
                            <div className="relative group/input">
                                <Input
                                    type="number"
                                    placeholder="1812"
                                    value={formData.ports || ''}
                                    onChange={(e) => handleChange('ports', e.target.value ? Number(e.target.value) : null)}
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <Network className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                        <div className="space-y-2 lg:col-span-1 md:col-span-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Shared Secret</label>
                            <div className="relative group/input">
                                <Input
                                    type="password"
                                    placeholder={isEditing ? "Leave empty to keep current" : "Secret key"}
                                    value={formData.secret || ''}
                                    onChange={(e) => handleChange('secret', e.target.value)}
                                    required={!isEditing}
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <Key className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Management & SNMP Section */}
                <div className="p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-5 relative overflow-hidden group/card">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                        <div className="w-4 h-px bg-zinc-700" /> Management & Monitoring
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                        <div className="space-y-2 lg:col-span-2 md:col-span-1">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Deployment Zone</label>
                            <Select 
                                value={String(formData.site_id || 'null')} 
                                onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                            >
                                <SelectTrigger className="h-11 bg-zinc-950 border-zinc-800 rounded-xl text-zinc-300 font-bold">
                                    <SelectValue placeholder="Select zone" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                    <SelectItem value="null" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">Core Infrastructure</SelectItem>
                                    {sites.map(site => (
                                        <SelectItem key={site.id} value={String(site.id)} className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">{site.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">SNMP Version</label>
                            <Select 
                                value={formData.snmp_version || 'v2c'} 
                                onValueChange={(val) => handleChange('snmp_version', val)}
                            >
                                <SelectTrigger className="h-11 bg-zinc-950 border-zinc-800 rounded-xl text-zinc-300 font-bold">
                                    <SelectValue placeholder="v2c" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-900 border-zinc-800">
                                    <SelectItem value="v1" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">SNMP v1</SelectItem>
                                    <SelectItem value="v2c" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">SNMP v2c</SelectItem>
                                    <SelectItem value="v3" className="text-zinc-300 font-bold uppercase tracking-tight text-[11px]">SNMP v3</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">SNMP Port</label>
                            <div className="relative group/input">
                                <Input
                                    type="number"
                                    placeholder="161"
                                    value={formData.snmp_port || ''}
                                    onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <Settings className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                        <div className="space-y-2 lg:col-span-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">SNMP Community</label>
                            <div className="relative group/input">
                                <Input
                                    placeholder="public"
                                    value={formData.community || ''}
                                    onChange={(e) => handleChange('community', e.target.value)}
                                    className="h-11 bg-zinc-950 border-zinc-800 pl-11 focus:border-zinc-600 transition-all rounded-xl font-bold text-zinc-100"
                                />
                                <Database className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600 group-focus-within/input:text-zinc-300 transition-colors" />
                            </div>
                        </div>
                        <div className="lg:col-span-2 flex items-center gap-3 pt-6 px-2">
                            <Checkbox 
                                id="monitored" 
                                checked={formData.is_monitored} 
                                onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                className="border-zinc-700 data-[state=checked]:bg-zinc-100 data-[state=checked]:border-zinc-100 data-[state=checked]:text-zinc-950"
                            />
                            <Label htmlFor="monitored" className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 cursor-pointer hover:text-zinc-300 transition-colors">
                                Enable Real-time Health Probes
                            </Label>
                        </div>
                    </div>
                </div>

                {/* Additional Context Section */}
                <div className="p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-5 relative overflow-hidden group/card">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                        <div className="w-4 h-px bg-zinc-700" /> Detailed Context
                    </h4>
                    
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Asset Description</label>
                        <div className="relative group/input">
                            <textarea
                                placeholder="Operational details, physical location, etc."
                                value={formData.description || ''}
                                onChange={(e) => handleChange('description', e.target.value)}
                                className="w-full min-h-[100px] bg-zinc-950 border border-zinc-800 p-4 focus:border-zinc-600 transition-all rounded-xl font-bold text-sm text-zinc-100 custom-scrollbar outline-none"
                            />
                        </div>
                    </div>
                </div>

                <div className="pt-6 border-t border-zinc-800 flex justify-end gap-3">
                    <Button 
                        variant="ghost" 
                        type="button" 
                        onClick={onClose} 
                        disabled={isSubmitting}
                        className="h-11 rounded-xl px-6 font-bold uppercase tracking-widest text-[10px] text-zinc-500 hover:text-zinc-100"
                    >
                        Cancel
                    </Button>
                    <Button 
                        type="submit" 
                        isLoading={isSubmitting}
                        className="h-11 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl px-8 font-bold uppercase tracking-widest text-[10px] shadow-sm active:scale-[0.98] transition-all"
                    >
                        {isEditing ? "Save Changes" : "Register Asset"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

