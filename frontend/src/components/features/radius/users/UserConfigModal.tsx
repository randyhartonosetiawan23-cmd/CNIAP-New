// [2026-05-12] Antigravity
// CHANGE  : Enriched UserConfigModal with Quota/QoS controls and Custom Attribute editor
// REASON  : Close functional gap—users can now provision bandwidth limits and data/time quotas
// IMPACT  : RADIUS Users create/edit flow, provisioning pipeline (radreply, radcheck)
// REF     : NOC-USER-COMPLETENESS

import React, { useState, useEffect } from 'react';
import { 
    IconShieldCheck as Shield,
    IconPlus as PlusIcon,
    IconX as XIcon,
    IconSettings as Settings,
    IconKey as Key,
    IconUser as UserIcon,
    IconNotes as Notes,
    IconGauge as Gauge,
    IconTrash as Trash,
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
    onSubmit: (data: Partial<RadiusUser>) => Promise<void>;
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
        custom_attributes: [] as RadiusAttribute[],
        // QoS / Quota
        bandwidth_limit_kbps: '' as string,
        upload_limit_kbps: '' as string,
        data_quota_mb: '' as string,
        time_quota_hours: '' as string,
    });
    const [newGroup, setNewGroup] = useState('');
    // Custom attr editor state
    const [newAttrKind, setNewAttrKind] = useState<'check' | 'reply'>('reply');
    const [newAttrKey, setNewAttrKey] = useState('');
    const [newAttrOp, setNewAttrOp] = useState(':=');
    const [newAttrValue, setNewAttrValue] = useState('');

    useEffect(() => {
        if (editingUser) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setFormData({
                username: editingUser.username,
                password: '',
                full_name: editingUser.full_name || '',
                comment: editingUser.comment || '',
                groups: editingUser.groups || [],
                custom_attributes: editingUser.custom_attributes || [],
                bandwidth_limit_kbps: editingUser.bandwidth_limit_kbps ? String(editingUser.bandwidth_limit_kbps) : '',
                upload_limit_kbps: editingUser.upload_limit_kbps ? String(editingUser.upload_limit_kbps) : '',
                data_quota_mb: editingUser.data_quota_mb ? String(editingUser.data_quota_mb) : '',
                time_quota_hours: editingUser.time_quota_hours ? String(editingUser.time_quota_hours) : '',
            });
        } else {
            setFormData({
                username: '', password: '', full_name: '', comment: '',
                groups: [], custom_attributes: [],
                bandwidth_limit_kbps: '', upload_limit_kbps: '',
                data_quota_mb: '', time_quota_hours: '',
            });
        }
    }, [editingUser, isOpen]);

    const availableGroups = profiles.map(p => p.name);

    const handleAddAttribute = () => {
        if (!newAttrKey || !newAttrValue) return;
        const attr: RadiusAttribute = {
            kind: newAttrKind,
            attribute: newAttrKey,
            op: newAttrOp as RadiusAttribute['op'],
            value: newAttrValue,
            is_sensitive: false,
        };
        setFormData({ ...formData, custom_attributes: [...formData.custom_attributes, attr] });
        setNewAttrKey('');
        setNewAttrValue('');
    };

    const handleRemoveAttribute = (idx: number) => {
        setFormData({
            ...formData,
            custom_attributes: formData.custom_attributes.filter((_, i) => i !== idx)
        });
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await onSubmit({
            ...formData,
            bandwidth_limit_kbps: formData.bandwidth_limit_kbps ? parseInt(formData.bandwidth_limit_kbps) : undefined,
            upload_limit_kbps: formData.upload_limit_kbps ? parseInt(formData.upload_limit_kbps) : undefined,
            data_quota_mb: formData.data_quota_mb ? parseInt(formData.data_quota_mb) : undefined,
            time_quota_hours: formData.time_quota_hours ? parseInt(formData.time_quota_hours) : undefined,
        });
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

                    {/* 3. Quota & QoS Segment */}
                    <div className="mt-8 pt-8 border-t border-zinc-800">
                        <div className="flex items-center gap-3 mb-6">
                            <Gauge size={14} className="text-emerald-500" />
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">Quota & QoS (Optional Overrides)</span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <IndustrialFormField label="Download Limit (Kbps)">
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.bandwidth_limit_kbps}
                                    onChange={e => setFormData({ ...formData, bandwidth_limit_kbps: e.target.value })}
                                    placeholder="e.g. 5120"
                                    className="bg-transparent border-none rounded-none text-[12px] font-mono tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>
                            <IndustrialFormField label="Upload Limit (Kbps)">
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.upload_limit_kbps}
                                    onChange={e => setFormData({ ...formData, upload_limit_kbps: e.target.value })}
                                    placeholder="e.g. 2048"
                                    className="bg-transparent border-none rounded-none text-[12px] font-mono tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>
                            <IndustrialFormField label="Data Quota (MB/mo)">
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.data_quota_mb}
                                    onChange={e => setFormData({ ...formData, data_quota_mb: e.target.value })}
                                    placeholder="e.g. 50000"
                                    className="bg-transparent border-none rounded-none text-[12px] font-mono tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>
                            <IndustrialFormField label="Time Quota (Hours/mo)">
                                <Input
                                    type="number"
                                    min={0}
                                    value={formData.time_quota_hours}
                                    onChange={e => setFormData({ ...formData, time_quota_hours: e.target.value })}
                                    placeholder="e.g. 720"
                                    className="bg-transparent border-none rounded-none text-[12px] font-mono tracking-tight placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                                />
                            </IndustrialFormField>
                        </div>
                    </div>

                    {/* 4. Custom Attributes Segment */}
                    <div className="mt-8 pt-8 border-t border-zinc-800">
                        <div className="flex items-center gap-3 mb-4">
                            <Settings size={14} className="text-indigo-400" />
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-300">Custom RADIUS Attributes</span>
                        </div>
                        {/* Add new attribute */}
                        <div className="flex gap-2 mb-4">
                            <select
                                value={newAttrKind}
                                onChange={e => setNewAttrKind(e.target.value as 'check' | 'reply')}
                                className="h-8 rounded-none border border-zinc-800 bg-zinc-950 px-2 text-[10px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700"
                            >
                                <option value="reply">REPLY</option>
                                <option value="check">CHECK</option>
                            </select>
                            <select
                                value={newAttrOp}
                                onChange={e => setNewAttrOp(e.target.value)}
                                className="h-8 rounded-none border border-zinc-800 bg-zinc-950 px-2 text-[10px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700 w-20"
                            >
                                {[':=', '=', '+=', '==', '!='].map(op => (
                                    <option key={op} value={op}>{op}</option>
                                ))}
                            </select>
                            <Input
                                value={newAttrKey}
                                onChange={e => setNewAttrKey(e.target.value)}
                                placeholder="Attribute (e.g. Framed-Pool)"
                                className="bg-transparent border border-zinc-800 rounded-none text-[11px] font-mono h-8 px-2 focus-visible:ring-0 flex-1"
                            />
                            <Input
                                value={newAttrValue}
                                onChange={e => setNewAttrValue(e.target.value)}
                                placeholder="Value"
                                className="bg-transparent border border-zinc-800 rounded-none text-[11px] font-mono h-8 px-2 focus-visible:ring-0 flex-1"
                            />
                            <Button
                                type="button"
                                onClick={handleAddAttribute}
                                className="bg-zinc-800 hover:bg-indigo-600 text-zinc-100 rounded-none text-[9px] font-black px-3 h-8 transition-all"
                            >
                                Add
                            </Button>
                        </div>
                        {/* Display current attributes */}
                        <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
                            {formData.custom_attributes.length === 0 ? (
                                <p className="text-[9px] text-zinc-700 font-bold italic uppercase tracking-tighter opacity-40">No custom attributes defined</p>
                            ) : formData.custom_attributes.map((attr, idx) => (
                                <div key={idx} className="flex items-center gap-2 p-1.5 border border-zinc-800/50 bg-zinc-900/30 group">
                                    <Badge variant="outline" className="text-[8px] font-black rounded-none border-indigo-500/30 text-indigo-400 px-1">
                                        {attr.kind}
                                    </Badge>
                                    <span className="text-[10px] font-mono text-zinc-300 flex-1">{attr.attribute}</span>
                                    <span className="text-[9px] font-mono text-zinc-500">{attr.op}</span>
                                    <span className="text-[10px] font-mono text-emerald-400 flex-1 truncate">{attr.value}</span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleRemoveAttribute(idx)}
                                        className="h-5 w-5 p-0 opacity-0 group-hover:opacity-100 hover:text-rose-400 rounded-none"
                                    >
                                        <Trash size={10} />
                                    </Button>
                                </div>
                            ))}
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
