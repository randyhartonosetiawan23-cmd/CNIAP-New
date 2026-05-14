// [2026-05-14] Antigravity
// CHANGE  : Redesigned UserConfigModal into a centered 'WinBox-style' Modal
// REASON  : User feedback: Standardize identity management with NAS infrastructure; improved density and focus
// IMPACT  : RADIUS Users create/edit flow; improved operational UX
// REF     : WINBOX-UX-REDESIGN, NOC-GRADE-UI

"use client";

import React, { useState, useEffect } from 'react';
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import {
    IconShieldCheck as Shield,
    IconPlus as Plus,
    IconX as X,
    IconSettings as Settings,
    IconKey as Key,
    IconUser as UserIcon,
    IconNotes as Notes,
    IconGauge as Gauge,
    IconTrash as Trash,
    IconEye as Eye,
    IconEyeOff as EyeOff,
    IconAlertCircle as AlertCircle,
    IconList as List
} from '@tabler/icons-react';
import { Badge } from '@/components/ui/Badge';
import type { RadiusUser, RadiusProfile, RadiusAttribute } from '@/services/radius-api';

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
        bandwidth_limit_kbps: '' as string,
        upload_limit_kbps: '' as string,
        data_quota_mb: '' as string,
        time_quota_hours: '' as string,
        is_active: true,
    });
    
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const [newGroup, setNewGroup] = useState('');
    const { activeTab, setActiveTab } = useTabs('general');
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    // Custom attr editor state
    const [newAttrKind, setNewAttrKind] = useState<'check' | 'reply'>('reply');
    const [newAttrKey, setNewAttrKey] = useState('');
    const [newAttrOp, setNewAttrOp] = useState(':=');
    const [newAttrValue, setNewAttrValue] = useState('');

    useEffect(() => {
        if (isOpen && !prevIsOpen) {
            setPrevIsOpen(true);
            setFieldErrors({});
            setFormError('');
            setIsDirty(false);
            setActiveTab('general');
            
            if (editingUser) {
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
                    is_active: editingUser.is_active ?? true,
                });
            } else {
                setFormData({
                    username: '', password: '', full_name: '', comment: '',
                    groups: [], custom_attributes: [],
                    bandwidth_limit_kbps: '', upload_limit_kbps: '',
                    data_quota_mb: '', time_quota_hours: '',
                    is_active: true,
                });
            }
        } else if (!isOpen && prevIsOpen) {
            setPrevIsOpen(false);
        }
    }, [isOpen, prevIsOpen, editingUser, setActiveTab]);

    const handleChange = (key: string, value: unknown) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        setIsDirty(true);
    };

    const handleAddAttribute = () => {
        if (!newAttrKey || !newAttrValue) return;
        const attr: RadiusAttribute = {
            kind: newAttrKind,
            attribute: newAttrKey,
            op: newAttrOp as RadiusAttribute['op'],
            value: newAttrValue,
            is_sensitive: false,
        };
        setFormData(prev => ({ ...prev, custom_attributes: [...prev.custom_attributes, attr] }));
        setNewAttrKey('');
        setNewAttrValue('');
        setIsDirty(true);
    };

    const handleRemoveAttribute = (idx: number) => {
        setFormData(prev => ({
            ...prev,
            custom_attributes: prev.custom_attributes.filter((_, i) => i !== idx)
        }));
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
        if (!formData.username) errors.username = "Handle is required";
        if (!editingUser && !formData.password) errors.password = "Passphrase required";
        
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
            const payload = {
                ...formData,
                bandwidth_limit_kbps: formData.bandwidth_limit_kbps ? parseInt(formData.bandwidth_limit_kbps) : undefined,
                upload_limit_kbps: formData.upload_limit_kbps ? parseInt(formData.upload_limit_kbps) : undefined,
                data_quota_mb: formData.data_quota_mb ? parseInt(formData.data_quota_mb) : undefined,
                time_quota_hours: formData.time_quota_hours ? parseInt(formData.time_quota_hours) : undefined,
            };
            await onSubmit(payload);
            setIsDirty(false);
            if (!applyOnly) onClose();
        } catch (err: unknown) {
            setFormError((err as Error).message || 'Operation failed');
        }
    };

    const availableGroups = profiles.map(p => p.name);

    const navTabs = [
        { id: 'general', label: 'Identity Profile', icon: <UserIcon size={14} /> },
        { id: 'policies', label: 'Network Policies', icon: <Shield size={14} /> },
        { id: 'quota', label: 'Quota & QoS', icon: <Gauge size={14} /> },
        { id: 'attributes', label: 'RADIUS Attributes', icon: <List size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">
                    {editingUser ? `Edit Identity: ${editingUser.username}` : 'Provision New Identity'}
                </DialogTitle>
                
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 bg-zinc-900 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
                            editingUser && "animate-heartbeat text-emerald-500 border-emerald-500/20"
                        )}>
                            <Shield size={14} className="stroke-[2.5px]" />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                            {editingUser ? `Identity Config: ${editingUser.username}` : 'Provision new identity registry'}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                            <X size={14} className="text-zinc-400 group-hover:text-rose-500" />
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
                                        ? "bg-zinc-900/50 border-zinc-300 text-zinc-100 shadow-[inset_0_0_20px_rgba(255,255,255,0.02)]" 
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
                                    <AlertCircle size={16} className="text-rose-500" />
                                    <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
                                </div>
                            )}

                            <TabPanel value="general" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Identity Handle" error={fieldErrors.username}>
                                            <Input
                                                disabled={!!editingUser}
                                                placeholder="e.g. noc-admin"
                                                value={formData.username}
                                                onChange={(e) => handleChange('username', e.target.value.toLowerCase().replace(/\s/g, ''))}
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] placeholder:text-zinc-700 text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label={editingUser ? "Credential Rotation" : "Primary Passphrase"} error={fieldErrors.password}>
                                            <div className="relative">
                                                <Input
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder={editingUser ? "•••••••• (No change if empty)" : "Min. 8 characters"}
                                                    value={formData.password}
                                                    onChange={(e) => handleChange('password', e.target.value)}
                                                    className="h-9 bg-zinc-900 border-zinc-800 pr-10 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-700"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors"
                                                >
                                                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                                </button>
                                            </div>
                                        </IndustrialField>
                                    </div>

                                    <IndustrialField label="Full Operational Name">
                                        <Input
                                            placeholder="Individual Name / Service Role"
                                            value={formData.full_name}
                                            onChange={(e) => handleChange('full_name', e.target.value)}
                                            className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] placeholder:text-zinc-700 text-zinc-200"
                                        />
                                    </IndustrialField>

                                    <IndustrialField label="Audit Comment">
                                        <textarea
                                            placeholder="Reason for access, department, or operational context..."
                                            value={formData.comment}
                                            onChange={(e) => handleChange('comment', e.target.value)}
                                            className="w-full h-24 bg-zinc-900 border border-zinc-800 p-3 rounded-none font-bold text-[11px] text-zinc-200 placeholder:text-zinc-700 focus:border-zinc-700 outline-none resize-none custom-scrollbar"
                                        />
                                    </IndustrialField>

                                    <div className="flex items-center gap-3 pt-6 border-t border-zinc-900">
                                        <Checkbox
                                            id="is_active"
                                            checked={formData.is_active}
                                            onCheckedChange={(val) => handleChange('is_active', !!val)}
                                            className="w-4 h-4 border-zinc-700 data-[state=checked]:bg-zinc-300 data-[state=checked]:border-zinc-300 rounded-none transition-colors"
                                        />
                                        <Label htmlFor="is_active" className="text-[11px] font-bold text-zinc-400 cursor-pointer">Identity is active and authorized</Label>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="policies" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <IndustrialField label="Policy Assignment (Groups)">
                                        <div className="flex gap-2">
                                            <select
                                                value={newGroup}
                                                onChange={e => setNewGroup(e.target.value)}
                                                className="flex h-9 w-full rounded-none border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] font-bold text-zinc-200 shadow-sm focus:ring-1 focus:ring-zinc-700 outline-none"
                                            >
                                                <option value="" disabled>-- SELECT RADIUS PROFILE --</option>
                                                {availableGroups.filter(g => !formData.groups.includes(g)).map(g => (
                                                    <option key={g} value={g}>{g}</option>
                                                ))}
                                            </select>
                                            <Button 
                                                type="button" 
                                                onClick={() => {
                                                    if (newGroup) {
                                                        handleChange('groups', [...formData.groups, newGroup]);
                                                        setNewGroup('');
                                                    }
                                                }}
                                                className="bg-zinc-800 hover:bg-zinc-100 hover:text-zinc-950 text-zinc-100 rounded-none text-[9px] font-black px-6 h-9 transition-all"
                                            >
                                                Assign
                                            </Button>
                                        </div>
                                    </IndustrialField>

                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Active Assignments</Label>
                                        <div className="min-h-[100px] bg-zinc-900/30 border border-zinc-900 p-4 flex flex-wrap gap-2">
                                            {formData.groups.length > 0 ? formData.groups.map(g => (
                                                <Badge key={g} variant="secondary" className="gap-2 bg-zinc-900 border-zinc-700 text-zinc-300 rounded-none text-[9px] font-black uppercase tracking-widest py-1.5 border-r-2 border-r-zinc-500">
                                                    {g}
                                                    <X 
                                                        className="w-3 h-3 cursor-pointer text-zinc-600 hover:text-rose-500 transition-colors" 
                                                        onClick={() => handleChange('groups', formData.groups.filter(x => x !== g))} 
                                                    />
                                                </Badge>
                                            )) : (
                                                <div className="flex-1 flex items-center justify-center text-[9px] text-zinc-700 font-bold italic uppercase tracking-tighter opacity-40">
                                                    Default implicit policy applied
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="quota" activeTab={activeTab}>
                                <div className="space-y-8">
                                    <div className="flex items-center gap-3 pb-2 border-b border-zinc-900">
                                        <Gauge size={14} className="text-emerald-500" />
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">Operational Limits</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-6">
                                        <IndustrialField label="Download Limit (Kbps)">
                                            <Input
                                                type="number"
                                                min={0}
                                                value={formData.bandwidth_limit_kbps}
                                                onChange={e => handleChange('bandwidth_limit_kbps', e.target.value)}
                                                placeholder="e.g. 5120"
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Upload Limit (Kbps)">
                                            <Input
                                                type="number"
                                                min={0}
                                                value={formData.upload_limit_kbps}
                                                onChange={e => handleChange('upload_limit_kbps', e.target.value)}
                                                placeholder="e.g. 2048"
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Data Quota (MB/mo)">
                                            <Input
                                                type="number"
                                                min={0}
                                                value={formData.data_quota_mb}
                                                onChange={e => handleChange('data_quota_mb', e.target.value)}
                                                placeholder="e.g. 50000"
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                        <IndustrialField label="Time Quota (Hours/mo)">
                                            <Input
                                                type="number"
                                                min={0}
                                                value={formData.time_quota_hours}
                                                onChange={e => handleChange('time_quota_hours', e.target.value)}
                                                placeholder="e.g. 720"
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                            />
                                        </IndustrialField>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="attributes" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3 pb-2 border-b border-zinc-900">
                                        <Settings size={14} className="text-indigo-400" />
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-300">Custom RADIUS Parameters</span>
                                    </div>

                                    {/* Add new attribute */}
                                    <div className="p-4 bg-zinc-900/20 border border-zinc-900 flex flex-col gap-4">
                                        <div className="grid grid-cols-2 gap-4">
                                            <IndustrialField label="Kind">
                                                <select
                                                    value={newAttrKind}
                                                    onChange={e => setNewAttrKind(e.target.value as 'check' | 'reply')}
                                                    className="h-9 rounded-none border border-zinc-800 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700"
                                                >
                                                    <option value="reply">REPLY (RadReply)</option>
                                                    <option value="check">CHECK (RadCheck)</option>
                                                </select>
                                            </IndustrialField>
                                            <IndustrialField label="Operator">
                                                <select
                                                    value={newAttrOp}
                                                    onChange={e => setNewAttrOp(e.target.value)}
                                                    className="h-9 rounded-none border border-zinc-800 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700"
                                                >
                                                    {[':=', '=', '+=', '==', '!='].map(op => (
                                                        <option key={op} value={op}>{op}</option>
                                                    ))}
                                                </select>
                                            </IndustrialField>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <IndustrialField label="Attribute Key">
                                                <Input
                                                    value={newAttrKey}
                                                    onChange={e => setNewAttrKey(e.target.value)}
                                                    placeholder="e.g. Framed-Pool"
                                                    className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                                />
                                            </IndustrialField>
                                            <IndustrialField label="Value">
                                                <Input
                                                    value={newAttrValue}
                                                    onChange={e => setNewAttrValue(e.target.value)}
                                                    placeholder="e.g. guest-pool"
                                                    className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded-none font-bold text-[11px] text-zinc-200"
                                                />
                                            </IndustrialField>
                                        </div>
                                        <Button
                                            type="button"
                                            onClick={handleAddAttribute}
                                            className="w-full bg-zinc-800 hover:bg-indigo-600 text-zinc-100 rounded-none text-[9px] font-black h-9 transition-all uppercase tracking-widest"
                                        >
                                            Register Attribute
                                        </Button>
                                    </div>

                                    {/* Display current attributes */}
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Active Registry</Label>
                                        <div className="space-y-1 max-h-60 overflow-y-auto custom-scrollbar">
                                            {formData.custom_attributes.length === 0 ? (
                                                <div className="h-20 flex items-center justify-center text-[9px] text-zinc-700 font-bold italic uppercase tracking-tighter opacity-40 bg-zinc-900/20 border border-zinc-900">
                                                    No custom attributes in registry
                                                </div>
                                            ) : formData.custom_attributes.map((attr, idx) => (
                                                <div key={idx} className="flex items-center gap-4 p-2 border border-zinc-900 bg-zinc-900/10 group">
                                                    <Badge variant="outline" className="text-[8px] font-black rounded-none border-indigo-500/30 text-indigo-400 px-1 uppercase">
                                                        {attr.kind}
                                                    </Badge>
                                                    <span className="text-[10px] font-mono font-bold text-zinc-400 flex-1">{attr.attribute}</span>
                                                    <span className="text-[10px] font-mono text-zinc-600 font-black">{attr.op}</span>
                                                    <span className="text-[10px] font-mono font-bold text-emerald-500 flex-1 truncate">{attr.value}</span>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleRemoveAttribute(idx)}
                                                        className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 hover:text-rose-500 transition-all rounded-none"
                                                    >
                                                        <Trash size={12} />
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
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
