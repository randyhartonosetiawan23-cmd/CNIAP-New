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
    IconGlobe as Globe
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

    // Use a key to force re-render/reset when initialData changes if needed, 
    // or wrap in a condition. Here we just ensure we only update if they actually differ.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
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
                    <div className="p-2 rounded-xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/10">
                        {isEditing ? <Edit2 className="w-5 h-5 text-primary" /> : <Plus className="w-5 h-5 text-primary" />}
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-base leading-none text-foreground">
                            {isEditing ? 'Asset Modification' : 'Asset Registration'}
                        </span>
                        <span className="text-[9px] text-white/30 uppercase font-bold tracking-[0.2em] mt-1">
                            {isEditing ? `Modifying: ${formData.shortname || formData.nasname}` : 'Provision new infrastructure endpoint'}
                        </span>
                    </div>
                </div>
            }
        >
            <form onSubmit={handleSubmit} className="space-y-6 max-h-[75vh] overflow-y-auto px-1 py-2 custom-scrollbar">
                {formError && (
                    <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center gap-3 text-destructive animate-pulse">
                        <AlertTriangle className="w-5 h-5" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">{formError}</span>
                    </div>
                )}

                {/* Identity Section */}
                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                        <Router className="w-12 h-12 text-primary" />
                    </div>
                    <h4 className="text-[10px] font-bold uppercase tracking-wide text-primary flex items-center gap-2">
                        <div className="w-4 h-px bg-primary/30" /> Core Identity
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-wider ml-1">IP Address / FQDN</label>
                            <div className="relative group/input">
                                <Input
                                    placeholder="e.g., 10.0.0.1"
                                    value={formData.nasname}
                                    onChange={(e) => handleChange('nasname', e.target.value)}
                                    required
                                    className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold"
                                />
                                <Globe className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-wider ml-1">Identity (Short Name)</label>
                            <div className="relative group/input">
                                <Input
                                    placeholder="e.g., Core-Router-01"
                                    value={formData.shortname || ''}
                                    onChange={(e) => handleChange('shortname', e.target.value)}
                                    className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold"
                                />
                                <MapPin className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Security Section */}
                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                        <Key className="w-12 h-12 text-info" />
                    </div>
                    <h4 className="text-[10px] font-bold uppercase tracking-wide text-info flex items-center gap-2">
                        <div className="w-4 h-px bg-info/30" /> Security & Architecture
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-wider ml-1">Vendor Architecture</label>
                            <Select 
                                value={formData.type || 'other'} 
                                onValueChange={(val) => handleChange('type', val)}
                            >
                                <SelectTrigger className="h-11 bg-black/40 border-white/5 rounded-xl hover:bg-black/60 transition-colors">
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent className="bg-slate-950/95 border-white/10">
                                    <SelectItem value="mikrotik">MikroTik RouterOS</SelectItem>
                                    <SelectItem value="cisco">Cisco IOS</SelectItem>
                                    <SelectItem value="ubiquiti">Ubiquiti UniFi</SelectItem>
                                    <SelectItem value="other">Other / Generic</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-wider ml-1">RADIUS Shared Secret</label>
                            <div className="relative group/input">
                                <Input
                                    type="password"
                                    placeholder={isEditing ? "Leave empty to keep current" : "Secret key"}
                                    value={formData.secret || ''}
                                    onChange={(e) => handleChange('secret', e.target.value)}
                                    required={!isEditing}
                                    className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold"
                                />
                                <Key className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Management Section */}
                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                    <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                        <Settings className="w-12 h-12 text-amber-500" />
                    </div>
                    <h4 className="text-[10px] font-bold uppercase tracking-wide text-amber-500 flex items-center gap-2">
                        <div className="w-4 h-px bg-amber-500/30" /> Management Scope
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-white/40 uppercase tracking-wider ml-1">Deployment Zone</label>
                            <Select 
                                value={String(formData.site_id || 'null')} 
                                onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                            >
                                <SelectTrigger className="h-11 bg-black/40 border-white/5 rounded-xl">
                                    <SelectValue placeholder="Select zone" />
                                </SelectTrigger>
                                <SelectContent className="bg-slate-950/95 border-white/10">
                                    <SelectItem value="null">Core Infrastructure</SelectItem>
                                    {sites.map(site => (
                                        <SelectItem key={site.id} value={String(site.id)}>{site.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center gap-3 pt-6 px-2">
                            <Checkbox 
                                id="monitored" 
                                checked={formData.is_monitored} 
                                onCheckedChange={(val) => handleChange('is_monitored', !!val)}
                                className="border-white/20 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                            />
                            <Label htmlFor="monitored" className="text-[10px] font-bold uppercase tracking-widest text-white/60 cursor-pointer hover:text-white transition-colors">
                                Enable Real-time Health Probes
                            </Label>
                        </div>
                    </div>
                </div>

                <div className="pt-6 border-t border-white/5 flex justify-end gap-3">
                    <Button 
                        variant="ghost" 
                        type="button" 
                        onClick={onClose} 
                        disabled={isSubmitting}
                        className="h-11 rounded-xl px-6 font-bold uppercase tracking-widest text-[10px]"
                    >
                        Cancel
                    </Button>
                    <Button 
                        type="submit" 
                        isLoading={isSubmitting}
                        className="h-11 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl px-8 font-bold uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20"
                    >
                        {isEditing ? "Save Changes" : "Register Asset"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
