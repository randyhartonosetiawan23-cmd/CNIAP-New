// [2026-05-11] Antigravity
// CHANGE  : Created UserConfigModal to modernize RADIUS Identity management
// REASON  : Improve modularity and apply NOC-grade industrial aesthetics to identity provisioning
// IMPACT  : RADIUS Users management flow
// REF     : NOC-OPERATIONAL-REDESIGN

import React, { useState, useEffect } from 'react';
import { 
    IconShieldCheck as Shield,
    IconPlus as PlusIcon,
    IconX as XIcon,
    IconSettings as Settings,
    IconKey as Key,
    IconUser as UserIcon,
    IconNotes as Notes
} from '@tabler/icons-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IndustrialForm, IndustrialFormField, IndustrialFormAction } from '@/components/ui/IndustrialForm';
import type { RadiusUser, RadiusProfile, RadiusAttribute } from '@/services/radiusApi';

interface UserConfigModalProps {
    isOpen: boolean;
    onClose: () => void;
    editingUser: RadiusUser | null;
    profiles: RadiusProfile[];
    onSubmit: (data: any) => Promise<void>;
    isSubmitting: boolean;
}

export function UserConfigModal({
    isOpen,
    onClose,
    editingUser,
    profiles,
    onSubmit,
    isSubmitting
}: UserConfigModalProps) {
    const [formData, setFormData] = useState({
        username: '',
        password: '',
        full_name: '',
        comment: '',
        groups: [] as string[],
        custom_attributes: [] as RadiusAttribute[]
    });
    const [newGroup, setNewGroup] = useState('');

    useEffect(() => {
        if (editingUser) {
            setFormData({
                username: editingUser.username,
                password: '',
                full_name: editingUser.full_name || '',
                comment: editingUser.comment || '',
                groups: editingUser.groups || [],
                custom_attributes: editingUser.custom_attributes || []
            });
        } else {
            setFormData({
                username: '',
                password: '',
                full_name: '',
                comment: '',
                groups: [],
                custom_attributes: []
            });
        }
    }, [editingUser, isOpen]);

    const availableGroups = profiles.map(p => p.name);

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await onSubmit(formData);
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={(
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center shadow-inner">
                        <Shield className="w-4 h-4 text-zinc-100" />
                    </div>
                    <div className="flex flex-col">
                        <span className="uppercase tracking-widest text-[11px] font-black leading-none">
                            {editingUser ? "Identity Configuration" : "Provision New Identity"}
                        </span>
                        {editingUser && (
                            <span className="text-[9px] text-zinc-500 font-mono mt-1 font-bold">
                                UUID: {editingUser.username}
                            </span>
                        )}
                    </div>
                </div>
            )}
            size="lg"
        >
            <div className="bg-[#0c0c0e] border border-zinc-800/50 p-6 mt-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-zinc-100/[0.02] rotate-45 translate-x-12 -translate-y-12 pointer-events-none border border-zinc-100/5" />
                
                <IndustrialForm onSubmit={handleFormSubmit}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                        {/* 1. Core Identity Segment */}
                        <div className="space-y-8">
                            <div className="flex items-center gap-3 border-b border-zinc-800 pb-3">
                                <UserIcon size={14} className="text-zinc-500" />
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-100">Core Identity</span>
                            </div>

                            <IndustrialFormField 
                                label="Identity Handle"
                                icon={<PlusIcon size={12} />}
                            >
                                <Input
                                    disabled={!!editingUser}
                                    value={formData.username}
                                    onChange={e => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })}
                                    placeholder="e.g. noc-admin"
                                    className="bg-transparent border-none rounded-none text-[12px] font-black tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>

                            <IndustrialFormField 
                                label={editingUser ? "Credential Rotation" : "Primary Passphrase"}
                                icon={<Key size={12} />}
                            >
                                <Input
                                    type="password"
                                    value={formData.password}
                                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                                    placeholder={editingUser ? "LEAVE EMPTY IF NO CHANGE" : "OPERATIONAL-PASSPHRASE"}
                                    className="bg-transparent border-none rounded-none text-[12px] placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>

                            <IndustrialFormField 
                                label="Audit Comment"
                                icon={<Notes size={12} />}
                            >
                                <Input
                                    value={formData.comment}
                                    onChange={e => setFormData({ ...formData, comment: e.target.value })}
                                    placeholder="REASON FOR ACCESS / DEPT"
                                    className="bg-transparent border-none rounded-none text-[11px] font-bold tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>
                        </div>

                        {/* 2. Service Configuration Segment */}
                        <div className="space-y-8">
                            <div className="flex items-center gap-3 border-b border-zinc-800 pb-3">
                                <Settings size={14} className="text-zinc-500" />
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-100">Service Configuration</span>
                            </div>

                            <IndustrialFormField 
                                label="Full Operational Name"
                                icon={<Shield size={12} />}
                            >
                                <Input
                                    value={formData.full_name}
                                    onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                                    placeholder="INDIVIDUAL NAME / SERVICE ROLE"
                                    className="bg-transparent border-none rounded-none text-[11px] font-bold tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>

                            <IndustrialFormField label="Network Policy Assignment (Groups)">
                                <div className="flex gap-2">
                                    <select
                                        value={newGroup}
                                        onChange={e => setNewGroup(e.target.value)}
                                        className="flex h-8 w-full rounded-none border border-zinc-800 bg-zinc-950 px-3 py-1 text-[11px] font-bold text-zinc-200 shadow-sm focus:ring-1 focus:ring-zinc-700 outline-none"
                                    >
                                        <option value="" disabled>-- SELECT PROFILE --</option>
                                        {availableGroups.filter(g => !formData.groups.includes(g)).map(g => (
                                            <option key={g} value={g}>{g}</option>
                                        ))}
                                    </select>
                                    <Button 
                                        type="button" 
                                        onClick={() => {
                                            if (newGroup) {
                                                setFormData({ ...formData, groups: [...formData.groups, newGroup] });
                                                setNewGroup('');
                                            }
                                        }}
                                        className="bg-zinc-800 hover:bg-zinc-100 hover:text-zinc-950 text-zinc-100 rounded-none text-[9px] font-black px-4 h-8 transition-all"
                                    >
                                        Assign
                                    </Button>
                                </div>
                                <div className="flex flex-wrap gap-2 pt-3 mt-3 border-t border-zinc-800/30">
                                    {formData.groups.length > 0 ? formData.groups.map(g => (
                                        <Badge key={g} variant="secondary" className="gap-2 bg-zinc-900 border-zinc-700 text-zinc-300 rounded-none text-[9px] font-black uppercase tracking-widest py-1 border-r-2 border-r-zinc-500">
                                            {g}
                                            <XIcon 
                                                className="w-3 h-3 cursor-pointer text-zinc-600 hover:text-rose-500 transition-colors" 
                                                onClick={() => setFormData({
                                                    ...formData,
                                                    groups: formData.groups.filter(x => x !== g)
                                                })} 
                                            />
                                        </Badge>
                                    )) : (
                                        <span className="text-[9px] text-zinc-700 font-bold italic uppercase tracking-tighter opacity-40">Default implicit policy</span>
                                    )}
                                </div>
                            </IndustrialFormField>
                        </div>
                    </div>

                    <IndustrialFormAction className="mt-12">
                        <Button 
                            type="submit" 
                            disabled={isSubmitting}
                            className="w-full bg-zinc-100 text-zinc-950 hover:bg-zinc-200 rounded-none text-[12px] font-black tracking-[0.2em] h-16 border-none shadow-2xl transition-all active:scale-[0.98] uppercase relative overflow-hidden"
                        >
                            {isSubmitting && (
                                <div className="absolute inset-0 bg-zinc-200 animate-pulse opacity-50" />
                            )}
                            <span className="relative z-10">
                                {isSubmitting ? "Orchestrating Vault Sync..." : editingUser ? 'Modify Identity Repository' : 'Commit New Identity to Registry'}
                            </span>
                        </Button>
                    </IndustrialFormAction>
                </IndustrialForm>
            </div>
        </Modal>
    );
}
