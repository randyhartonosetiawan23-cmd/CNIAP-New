// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Merged Identity Profile and Network Policies tabs into a cohesive single tab, sanitized all labels/options to strict sentence-case, and optimized layout spacing.
// REASON : User requested combining both tabs to reduce provisioning click-path and further polish the UI/UX aesthetics for operational efficiency.
// IMPACT : RADIUS User creation and edit modal workflow.
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN, TAB-CONSOLIDATION-PARITY

"use client";

import React, { useState } from 'react';
import { cn } from "@/lib/utils";
import {
 Dialog,
 DialogContent,
 DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import {
 Warning,
 Close,
 UserAccess,
 Workspace,
 MeterAlt,
 Settings,
 TrashCan as Trash,
 View,
 ViewOff,
 Information
} from '@/lib/icons/carbon';
import { Badge } from '@/components/ui/Badge';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { RadiusUser, RadiusProfile, RadiusAttribute } from '@/services/radius-api';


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

interface UserConfigModalProps {
 isOpen: boolean;
 onClose: () => void;
 editingUser: RadiusUser | null;
 profiles: RadiusProfile[];
 onSubmit: (data: Partial<RadiusUser>) => Promise<void>;
 isSubmitting: boolean;
}

/**
 * Main wrapper component that manages the lifecycle of the modal content via 'key'.
 * This ensures that when the modal opens, the internal state is cleanly initialized.
 */
export function UserConfigModal({
 isOpen,
 onClose,
 editingUser,
 profiles,
 onSubmit,
 isSubmitting
}: UserConfigModalProps) {
 const [formData, setFormData] = useState(() => ({
 username: editingUser?.username || '',
 password: '',
 full_name: editingUser?.full_name || '',
 department: editingUser?.department || '',
 comment: editingUser?.comment || '',
 groups: editingUser?.groups || [],
 custom_attributes: editingUser?.custom_attributes || [],
 bandwidth_limit_kbps: editingUser?.bandwidth_limit_kbps ? String(editingUser.bandwidth_limit_kbps) : '',
 upload_limit_kbps: editingUser?.upload_limit_kbps ? String(editingUser.upload_limit_kbps) : '',
 data_quota_mb: editingUser?.data_quota_mb ? String(editingUser.data_quota_mb) : '',
 time_quota_hours: editingUser?.time_quota_hours ? String(editingUser.time_quota_hours) : '',
 is_active: editingUser?.is_active ?? true,
 }));
 
 const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
 const [formError, setFormError] = useState('');
 const [showPassword, setShowPassword] = useState(false);
 const [isDirty, setIsDirty] = useState(false);
 const [newGroup, setNewGroup] = useState('');
 const { activeTab, setActiveTab } = useTabs('general');
 const { confirmWarning } = useConfirmAction();

 // Custom attr editor state
 const [newAttrKind, setNewAttrKind] = useState<'check' | 'reply'>('reply');
 const [newAttrKey, setNewAttrKey] = useState('');
 const [newAttrOp, setNewAttrOp] = useState(':=');
 const [newAttrValue, setNewAttrValue] = useState('');

 /* eslint-disable react-hooks/set-state-in-effect */
 React.useEffect(() => {
 if (!isOpen) return;
 setFormData({
 username: editingUser?.username || '',
 password: '',
 full_name: editingUser?.full_name || '',
 department: editingUser?.department || '',
 comment: editingUser?.comment || '',
 groups: editingUser?.groups || [],
 custom_attributes: editingUser?.custom_attributes || [],
 bandwidth_limit_kbps: editingUser?.bandwidth_limit_kbps ? String(editingUser.bandwidth_limit_kbps) : '',
 upload_limit_kbps: editingUser?.upload_limit_kbps ? String(editingUser.upload_limit_kbps) : '',
 data_quota_mb: editingUser?.data_quota_mb ? String(editingUser.data_quota_mb) : '',
 time_quota_hours: editingUser?.time_quota_hours ? String(editingUser.time_quota_hours) : '',
 is_active: editingUser?.is_active ?? true,
 });
 setFieldErrors({});
 setFormError('');
 setIsDirty(false);
 setShowPassword(false);
 setNewGroup('');
 setActiveTab('general');
 }, [editingUser, isOpen, setActiveTab]);
 /* eslint-enable react-hooks/set-state-in-effect */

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

  const handleClose = (openOrEvent?: boolean | React.MouseEvent) => {
    if (openOrEvent === true) return;
    if (isDirty) {
      confirmWarning(
        'Discard unsaved changes?',
        'Your edits to this identity config have not been saved and will be lost.',
        () => {
          setIsDirty(false);
          onClose();
        },
        'Discard',
      );
    } else {
      setIsDirty(false);
      onClose();
    }
  };

 const validate = () => {
 const errors: Record<string, string> = {};
 if (!formData.username) errors.username = "Identity handle is required";
 if (!editingUser && !formData.password) errors.password = "Primary passphrase is required";
 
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
 { id: 'general', label: 'Identity & policies', icon: <UserAccess size={12} /> },
 { id: 'quota', label: 'Quotas & QoS', icon: <MeterAlt size={12} /> },
 { id: 'attributes', label: 'RADIUS parameters', icon: <Settings size={12} /> }
 ];

 return (
 <Dialog open={isOpen} onOpenChange={handleClose}>
 <DialogContent className="w-full max-w-4xl mx-auto max-h-screen overflow-hidden rounded-none sm:rounded border border-zinc-800/80 bg-[#0c0c0e] p-0 shadow-lg shadow-black/60 duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-top-1/2 data-[state=open]:slide-in-from-left-1/2 data-[state=closed]:slide-out-to-top-1/2 data-[state=closed]:slide-out-to-left-1/2 [&>button]:hidden sm:my-8 sm:max-h-[90vh]">
 <div className="flex flex-col w-full h-screen sm:h-[520px] max-h-screen sm:max-h-[calc(90vh-40px)]">
 <DialogTitle className="sr-only">
 {editingUser ? `Edit identity: ${editingUser.username}` : 'Provision new identity'}
 </DialogTitle>
 
 {/* WinBox Title Bar */}
 <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-800/50 select-none shrink-0">
 <div className="flex items-center gap-2">
 <div className={cn(
 "w-5 h-5 bg-zinc-900 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
 editingUser && "text-emerald-500 border-emerald-500/20"
 )}>
 <UserAccess size={12} />
 </div>
 <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
 {editingUser ? `Identity config: ${editingUser.username}` : 'Provision new identity registry'}
 </span>
 </div>
 <div className="flex items-center gap-1">
 <button onClick={handleClose} className="hover:bg-rose-500/20 p-1 transition-colors group rounded cursor-pointer">
 <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
 </button>
 </div>
 </div>
 
 {/* Top Tab Bar - Folder Tab Style */}
 <div className="bg-[#131316] border-b border-zinc-800/80 px-6 pt-2 pb-0 flex items-end gap-1 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10 select-none">
 {navTabs.map(tab => (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={cn(
 "flex items-center gap-2 px-3 text-[11px] font-bold tracking-wide transition-colors rounded-t shrink-0 relative outline-none select-none cursor-pointer",
 activeTab === tab.id
 ? "bg-[#0c0c0e] border border-zinc-800 border-b-transparent text-zinc-100 h-[28px] z-20 -mb-[1px]"
 : "border border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20 h-[28px] -mb-[1px]"
 )}
 >
 <span className={cn("transition-colors", activeTab === tab.id ? "text-amber-500" : "text-zinc-600")}>
 {React.cloneElement(tab.icon as React.ReactElement<{ size?: number }>, { size: 12 })}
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

 <TabPanel value="general" activeTab={activeTab}>
 <div className="space-y-6">
 <div className="grid grid-cols-2 gap-6">
 <IndustrialField 
 label="Identity handle" 
 error={fieldErrors.username}
 tooltip="Unique authentication username used by client to log in (e.g. employee-01 or test_account)."
 >
 <Input
 id="identity-handle"
 name="identity-handle-no-autofill"
 disabled={!!editingUser}
 placeholder="e.g. noc-admin"
 value={formData.username}
 onChange={(e) => handleChange('username', e.target.value.toLowerCase().replace(/\s/g, ''))}
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
 autoComplete="off"
 data-lpignore="true"
 />
 </IndustrialField>
 <IndustrialField 
 label={editingUser ? "Credential rotation" : "Primary passphrase"} 
 error={fieldErrors.password}
 tooltip="Password associated with this account. Leave blank during edits if rotation is not desired."
 >
 <div className="relative">
 {/* Hidden honeypot to absorb aggressive browser autofill */}
 <input type="text" name="username" value={formData.username} readOnly className="hidden" aria-hidden="true" autoComplete="username" />
 <Input
 id="credential-passphrase"
 name="credential-passphrase-new"
 type={showPassword ? "text" : "password"}
 placeholder={editingUser ? "•••••••• (No change if empty)" : "Min. 8 characters"}
 value={formData.password}
 onChange={(e) => handleChange('password', e.target.value)}
 className="h-9 bg-zinc-900 border-zinc-800 pr-10 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 autoComplete="new-password"
 data-lpignore="true"
 />
 <button
 type="button"
 onClick={() => setShowPassword(!showPassword)}
 className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors cursor-pointer"
 >
 {showPassword ? <ViewOff size={14} /> : <View size={14} />}
 </button>
 </div>
 </IndustrialField>
 </div>

 <div className="grid grid-cols-2 gap-6">
 <IndustrialField 
 label="Full operational name"
 tooltip="The full human name or logical group associated with this credential."
 >
 <Input
 placeholder="Individual name / Service role"
 value={formData.full_name}
 onChange={(e) => handleChange('full_name', e.target.value)}
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
 />
 </IndustrialField>
 <IndustrialField 
 label="Operational department"
 tooltip="The department, division, or organizational unit this credential belongs to."
 >
 <Input
 placeholder="e.g. Teknologi Informasi"
 value={formData.department}
 onChange={(e) => handleChange('department', e.target.value)}
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
 />
 </IndustrialField>
 </div>

 <IndustrialField 
 label="Audit comment"
 tooltip="Brief documentation explaining the ownership, ticketing reference, or creation context of this account."
 >
 <textarea
 placeholder="Reason for access, department, or operational context..."
 value={formData.comment}
 onChange={(e) => handleChange('comment', e.target.value)}
 className="w-full h-20 bg-zinc-900 border border-zinc-800 p-3 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:border-zinc-700 outline-none resize-none custom-scrollbar"
 />
 </IndustrialField>

 {/* Access Policies Section - Merged and Tidied Up */}
 <div className="pt-6 border-t border-zinc-900 space-y-4">
 <div className="flex items-center gap-3">
 <Workspace size={14} className="text-amber-500" />
 <span className="text-[10px] font-black tracking-wider text-amber-500">Access policies</span>
 </div>
 
 <IndustrialField 
 label="Policy assignment (Groups)"
 tooltip="Select from established RADIUS profiles to apply groups of attributes and operational limits dynamically."
 >
 <div className="flex gap-2">
 <select
 value={newGroup}
 onChange={e => setNewGroup(e.target.value)}
 className="flex h-9 w-full rounded border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] font-bold text-zinc-200 shadow-sm focus:ring-1 focus:ring-zinc-700 outline-none"
 >
 <option value="" disabled>-- Select RADIUS profile --</option>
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
 className="bg-zinc-800 hover:bg-zinc-100 hover:text-zinc-950 text-zinc-100 rounded text-[9px] font-black px-6 h-9 transition-colors cursor-pointer"
 >
 Assign
 </Button>
 </div>
 </IndustrialField>

 <div className="space-y-2">
 <Label className="text-[10px] font-bold text-zinc-500 tracking-wider">Active profile assignments</Label>
 <div className="min-h-[70px] bg-[#111113] border border-zinc-900 p-3 flex flex-wrap gap-2 rounded">
 {formData.groups.length > 0 ? formData.groups.map(g => (
 <Badge key={g} variant="secondary" className="gap-2 bg-zinc-900 border border-zinc-800 text-zinc-300 rounded text-[9px] font-black tracking-wider py-1">
 {g}
 <Close 
 className="w-3 h-3 cursor-pointer text-zinc-600 hover:text-rose-500 transition-colors" 
 onClick={() => handleChange('groups', formData.groups.filter(x => x !== g))} 
 />
 </Badge>
 )) : (
 <div className="flex-1 flex items-center justify-center text-[9px] text-zinc-700 font-bold italic tracking-tighter opacity-40">
 Default implicit policy applied
 </div>
 )}
 </div>
 </div>
 </div>

 <div className="flex items-center gap-3 pt-6 border-t border-zinc-900">
 <Checkbox
 id="is_active"
 size="sm"
 checked={formData.is_active}
 onCheckedChange={(val) => handleChange('is_active', !!val)}
 boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
 checkClassName="text-zinc-950 stroke-[3]"
 />
 <Label htmlFor="is_active" className="text-[11px] font-bold text-zinc-400 cursor-pointer select-none">Identity is active and authorized</Label>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="quota" activeTab={activeTab}>
 <div className="space-y-8">
 <div className="flex items-center gap-3 pb-2 border-b border-zinc-900">
 <MeterAlt size={14} className="text-emerald-500" />
 <span className="text-[10px] font-black tracking-wider text-emerald-300">Operational limits</span>
 </div>
 <div className="grid grid-cols-2 gap-6">
 <IndustrialField 
 label="Download limit (Kbps)"
 tooltip="Maximum dynamic download bandwidth speed in kilobits per second."
 >
 <Input
 type="number"
 min={0}
 value={formData.bandwidth_limit_kbps}
 onChange={e => handleChange('bandwidth_limit_kbps', e.target.value)}
 placeholder="e.g. 5120"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 <IndustrialField 
 label="Upload limit (Kbps)"
 tooltip="Maximum dynamic upload bandwidth speed in kilobits per second."
 >
 <Input
 type="number"
 min={0}
 value={formData.upload_limit_kbps}
 onChange={e => handleChange('upload_limit_kbps', e.target.value)}
 placeholder="e.g. 2048"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 <IndustrialField 
 label="Data quota (MB/mo)"
 tooltip="Maximum data usage limit allowed in Megabytes per billing cycle."
 >
 <Input
 type="number"
 min={0}
 value={formData.data_quota_mb}
 onChange={e => handleChange('data_quota_mb', e.target.value)}
 placeholder="e.g. 50000"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 <IndustrialField 
 label="Time quota (Hours/mo)"
 tooltip="Maximum absolute time duration allowed for sessions in Hours per billing cycle."
 >
 <Input
 type="number"
 min={0}
 value={formData.time_quota_hours}
 onChange={e => handleChange('time_quota_hours', e.target.value)}
 placeholder="e.g. 720"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="attributes" activeTab={activeTab}>
 <div className="space-y-6">
 <div className="flex items-center gap-3 pb-2 border-b border-zinc-900">
 <Settings size={14} className="text-indigo-400" />
 <span className="text-[10px] font-black tracking-wider text-indigo-300">Custom RADIUS parameters</span>
 </div>

 {/* Add new attribute */}
 <div className="p-4 bg-[#111113] border border-zinc-900 flex flex-col gap-4 rounded">
 <div className="grid grid-cols-2 gap-4">
 <IndustrialField 
 label="Kind"
 tooltip="Check attributes verify incoming request attributes. Reply attributes are returned to the NAS on success."
 >
 <select
 value={newAttrKind}
 onChange={e => setNewAttrKind(e.target.value as 'check' | 'reply')}
 className="h-9 rounded border border-zinc-800 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700"
 >
 <option value="reply">Reply parameter (RadReply)</option>
 <option value="check">Check parameter (RadCheck)</option>
 </select>
 </IndustrialField>
 <IndustrialField 
 label="Operator"
 tooltip="Comparison or assignment operator (e.g. := for assignment, == for exact match)."
 >
 <select
 value={newAttrOp}
 onChange={e => setNewAttrOp(e.target.value)}
 className="h-9 rounded border border-zinc-800 bg-zinc-900 px-3 text-[11px] font-bold text-zinc-200 outline-none focus:ring-1 focus:ring-zinc-700"
 >
 {[':=', '=', '+=', '==', '!='].map(op => (
 <option key={op} value={op}>{op}</option>
 ))}
 </select>
 </IndustrialField>
 </div>
 <div className="grid grid-cols-2 gap-4">
 <IndustrialField 
 label="Attribute key"
 tooltip="Standard RADIUS attribute name (e.g. Framed-Pool, Tunnel-Type)."
 >
 <Input
 value={newAttrKey}
 onChange={e => setNewAttrKey(e.target.value)}
 placeholder="e.g. Framed-Pool"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 <IndustrialField 
 label="Value"
 tooltip="Target value assigned or checked against."
 >
 <Input
 value={newAttrValue}
 onChange={e => setNewAttrValue(e.target.value)}
 placeholder="e.g. guest-pool"
 className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-colors rounded font-bold text-[11px] text-zinc-200"
 />
 </IndustrialField>
 </div>
 <Button
 type="button"
 onClick={handleAddAttribute}
 className="w-full bg-zinc-800 hover:bg-indigo-600 text-zinc-100 rounded text-[9px] font-black h-9 transition-colors tracking-wider cursor-pointer"
 >
 Register attribute
 </Button>
 </div>

 {/* Display current attributes */}
 <div className="space-y-2">
 <Label className="text-[10px] font-bold text-zinc-500 tracking-wider">Active registry</Label>
 <div className="space-y-1 max-h-60 overflow-y-auto custom-scrollbar">
 {formData.custom_attributes.length === 0 ? (
 <div className="h-20 flex items-center justify-center text-[9px] text-zinc-700 font-bold italic tracking-tighter opacity-40 bg-zinc-900/20 border border-zinc-900 rounded">
 No custom attributes in registry
 </div>
 ) : formData.custom_attributes.map((attr, idx) => (
 <div key={idx} className="flex items-center gap-4 p-2 border border-zinc-900 bg-[#111113] group rounded">
 <Badge variant="outline" className="text-[8px] font-black rounded border-indigo-500/30 text-indigo-400 px-1">
 {attr.kind}
 </Badge>
 <span className="text-[10px] font-mono font-bold text-zinc-400 flex-1">{attr.attribute}</span>
 <span className="text-[10px] font-mono text-zinc-600 font-black">{attr.op}</span>
 <span className="text-[10px] font-mono font-bold text-emerald-500 flex-1 truncate">{attr.value}</span>
 <button
 type="button"
 onClick={() => handleRemoveAttribute(idx)}
  className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 hover:text-rose-500 text-zinc-500 transition-[color,background-color,border-color,opacity] rounded cursor-pointer flex items-center justify-center hover:bg-zinc-800"
 >
 <Trash size={12} />
 </button>
 </div>
 ))}
 </div>
 </div>
 </div>
 </TabPanel>
 </div>

 {/* WinBox Style Action Buttons */}
 <div className="h-[48px] bg-zinc-900 border-t border-zinc-800/50 px-6 flex items-center justify-end gap-2 shrink-0">
 <Button
 onClick={handleClose}
 disabled={isSubmitting}
 className="h-7 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded font-bold text-[10px] border border-zinc-700/50 transition-colors  cursor-pointer"
 >
 Cancel
 </Button>
 <Button
 onClick={() => handleAction(true)}
 isLoading={isSubmitting}
 className="h-7 px-6 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded font-bold text-[10px] border border-zinc-700/50 transition-colors  cursor-pointer"
 >
 Apply
 </Button>
 <Button
 onClick={() => handleAction(false)}
 disabled={isSubmitting}
 className="h-7 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded font-bold text-[10px] border border-zinc-400/50 transition-colors shadow-[0_0_15px_rgba(255,255,255,0.05)]  cursor-pointer"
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

