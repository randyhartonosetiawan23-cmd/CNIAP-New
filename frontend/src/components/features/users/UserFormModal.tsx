// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-07-05] OpenCode
// CHANGE : Created UserFormModal with tabbed layout matching NAS Registration Modal pattern.
// REASON : Align user create/edit form with enterprise NOC layout reference.
// IMPACT : Users page create/edit modal.
// REF : USERS-NOC-ALIGN-2026-07-05

'use client';

import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogTitle, DialogClose } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import { Label } from '@/components/ui/Label';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import { Close, UserAvatar, Security, Settings, View, ViewOff, Warning } from '@/lib/icons/carbon';
import type { User, UserCreate, UserUpdate } from '@/types';

interface UserFormModalProps {
 isOpen: boolean;
 onClose: () => void;
 onSubmit: (data: UserCreate | UserUpdate) => Promise<void>;
 editingUser: User | null;
}

function IndustrialField({ label, tooltip, error, children }: { label: string; tooltip?: string; error?: string; children: React.ReactNode }) {
 return (
 <div className="space-y-1.5">
 <div className="flex items-center gap-2">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">{label}</Label>
 {tooltip && (
 <div className="group/tooltip relative">
 <div className="w-3.5 h-3.5 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[8px] text-zinc-500 cursor-help">?</div>
 <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-48 p-2 bg-zinc-900 border border-zinc-800 rounded text-[10px] text-zinc-300 opacity-0 group-hover/tooltip:opacity-100 pointer-events-none transition-opacity z-50 shadow-lg">
 {tooltip}
 </div>
 </div>
 )}
 </div>
 {children}
 {error && <p className="text-[9px] text-rose-500 font-medium">{error}</p>}
 </div>
 );
}

export function UserFormModal({ isOpen, onClose, onSubmit, editingUser }: UserFormModalProps) {
 const { activeTab, setActiveTab } = useTabs('account');
 const [isSubmitting, setIsSubmitting] = useState(false);
 const [showPassword, setShowPassword] = useState(false);
 const [formError, setFormError] = useState('');
 const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

 const isEditing = !!editingUser;

 const [formData, setFormData] = useState<UserCreate>({
 username: '',
 email: '',
 password: '',
 full_name: '',
 department: '',
 is_active: true,
 });

 // The modal must reset controlled field state when the selected user changes.
 // This is a deliberate synchronization with the modal input, not derived state.
 /* eslint-disable react-hooks/set-state-in-effect */
 useEffect(() => {
 if (editingUser) {
 setFormData({
 username: editingUser.username,
 email: editingUser.email,
 password: '',
 full_name: editingUser.full_name || '',
 department: editingUser.department || '',
 is_active: editingUser.is_active,
 });
 } else {
 setFormData({
 username: '',
 email: '',
 password: '',
 full_name: '',
 department: '',
 is_active: true,
 });
 }
 setFieldErrors({});
 setFormError('');
 setActiveTab('account');
 }, [editingUser, isOpen, setActiveTab]);
 /* eslint-enable react-hooks/set-state-in-effect */

 const handleChange = (field: string, value: unknown) => {
 setFormData(prev => ({ ...prev, [field]: value }));
 if (fieldErrors[field]) {
 setFieldErrors(prev => { const n = { ...prev }; delete n[field]; return n; });
 }
 };

 const validate = () => {
 const errors: Record<string, string> = {};
 if (!formData.username) errors.username = 'Username required';
 if (!formData.email) errors.email = 'Email required';
 if (!isEditing && !formData.password) errors.password = 'Password required';
 if (formData.password && formData.password.length < 12) errors.password = 'Password must be at least 12 characters';
 setFieldErrors(errors);
 return Object.keys(errors).length === 0;
 };

 const handleAction = async () => {
 if (!validate()) {
 setFormError('Required fields are missing');
 return;
 }
 setFormError('');
 setIsSubmitting(true);
 try {
 const payload = { ...formData };
 if (isEditing && !payload.password) delete payload.password;
 await onSubmit(payload);
 onClose();
 } catch (err: unknown) {
 const error = err as Error & { status?: number; meta?: unknown };
 if (error.status === 422 && error.meta) {
 try {
 type ValidationItem = { loc?: string[]; msg?: string };
 const meta = error.meta as { errors?: ValidationItem[] };
 if (meta.errors && Array.isArray(meta.errors)) {
 const newErrors: Record<string, string> = {};
 for (const item of meta.errors) {
 const field = item.loc?.at(-1) ?? '';
 const msg = item.msg?.replace('Value error, ', '') ?? 'Invalid value';
 if (field) newErrors[field] = msg;
 }
 if (Object.keys(newErrors).length > 0) {
 setFieldErrors(prev => ({ ...prev, ...newErrors }));
 setFormError('Please fix the highlighted fields above.');
 return;
 }
 }
 } catch { /* fall through to generic message */ }
 }
 setFormError(error.message || 'Operation failed');
 } finally {
 setIsSubmitting(false);
 }
 };

 const handleClose = () => {
 setFormError('');
 setFieldErrors({});
 onClose();
 };

 const navTabs = [
 { id: 'account', label: 'Account', icon: <UserAvatar size={14} /> },
 { id: 'security', label: 'Security', icon: <Security size={14} /> },
 { id: 'access', label: 'Access & Role', icon: <Settings size={14} /> },
 ];

 return (
 <Dialog open={isOpen} onOpenChange={handleClose}>
 <DialogContent className="w-full max-w-2xl sm:max-w-2xl mx-auto max-h-screen overflow-hidden rounded-none sm:rounded border border-zinc-800/80 bg-[#0c0c0e] p-0 shadow-lg shadow-black/60 duration-150 [&>button]:hidden sm:my-8 sm:max-h-[90vh]">
 <DialogTitle className="sr-only">
 {isEditing ? `Edit User: ${formData.username}` : 'Create New User'}
 </DialogTitle>
 {/* WinBox Title Bar */}
 <div className="flex items-center justify-between border-b border-zinc-900 bg-[#17171b] px-4 py-2 select-none">
 <div className="flex items-center gap-2">
 <div className={cn(
 "w-5 h-5 bg-zinc-900 flex items-center justify-center rounded-[2px] border shadow-inner",
 isEditing ? "text-emerald-500 border-emerald-500/30" : "text-zinc-500 border-zinc-800"
 )}>
 <UserAvatar size={12} />
 </div>
 <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
 {isEditing ? `Edit User: ${formData.username}` : 'Create New User'}
 </span>
 </div>
 <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded-[2px]">
 <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
 </DialogClose>
 </div>

 <div className="flex h-screen max-h-screen flex-col sm:h-[600px] sm:max-h-[calc(90vh-40px)]">
 {/* Tab Bar */}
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
 <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
 {React.cloneElement(tab.icon as React.ReactElement<{ size?: number }>, { size: 12 })}
 </span>
 {tab.label}
 </button>
 ))}
 </div>

 {/* Content Area */}
 <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
 <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
 {formError && (
 <div className="mb-6 flex items-center gap-3 rounded border border-rose-500/20 bg-rose-500/5 p-3">
 <Warning size={16} className="text-rose-500" />
 <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
 </div>
 )}

 <TabPanel value="account" activeTab={activeTab}>
 <div className="space-y-4 pb-6">
 <div className="grid grid-cols-2 gap-5">
 <IndustrialField label="Username" error={fieldErrors.username} tooltip="Unique identifier for login (letters, numbers, underscores only).">
 <Input
 placeholder="e.g., admin_core"
 value={formData.username}
 onChange={(e) => handleChange('username', e.target.value)}
 className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 disabled={isEditing}
 />
 </IndustrialField>
 <IndustrialField label="Email" error={fieldErrors.email} tooltip="Valid email address for notifications and password recovery.">
 <Input
 type="email"
 placeholder="admin@cniap.local"
 value={formData.email}
 onChange={(e) => handleChange('email', e.target.value)}
 className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 />
 </IndustrialField>
 </div>

 <div className="grid grid-cols-2 gap-5">
 <IndustrialField label="Full Name" tooltip="Display name shown in logs and UI.">
 <Input
 placeholder="e.g., Administrator"
 value={formData.full_name || ''}
 onChange={(e) => handleChange('full_name', e.target.value)}
 className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 />
 </IndustrialField>
 <IndustrialField label="Department" tooltip="Organizational department or team.">
 <Input
 placeholder="e.g., Network Operations"
 value={formData.department || ''}
 onChange={(e) => handleChange('department', e.target.value)}
 className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 />
 </IndustrialField>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="security" activeTab={activeTab}>
 <div className="space-y-4 pb-6">
 <div className="grid grid-cols-1 gap-5">
 <IndustrialField label="Password" error={fieldErrors.password} tooltip="Minimum 12 characters. Stored with Argon2id hashing.">
 <div className="relative">
 <Input
 type={showPassword ? 'text' : 'password'}
 placeholder={isEditing ? '•••••••• (leave blank to keep)' : 'Min. 12 characters'}
 value={formData.password || ''}
 onChange={(e) => handleChange('password', e.target.value)}
 className="h-8 bg-black/40 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 pr-10 rounded font-bold text-[11px] text-zinc-200 placeholder:text-zinc-500"
 autoComplete="new-password"
 minLength={12}
 />
 <button
 type="button"
 onClick={() => setShowPassword(!showPassword)}
 className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400 transition-colors"
 >
 {showPassword ? <ViewOff size={14} /> : <View size={14} />}
 </button>
 </div>
 </IndustrialField>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="access" activeTab={activeTab}>
 <div className="space-y-4 pb-6">
 <div className="grid grid-cols-1 gap-5">
 <IndustrialField label="Account Status" tooltip="Toggle to enable or disable user access to the system.">
 <div className="flex items-center gap-3 pl-2">
 <Checkbox
 id="is_active"
 checked={formData.is_active}
 onCheckedChange={(val) => handleChange('is_active', Boolean(val))}
 boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
 checkClassName="text-zinc-950 stroke-[3]"
 />
 <Label htmlFor="is_active" className="text-[11px] font-bold text-zinc-400 cursor-pointer">Active Account</Label>
 </div>
 </IndustrialField>
 </div>

 <div className="border-t border-zinc-900 pt-4 mt-4">
 <div className="flex items-center gap-2 mb-4">
 <Settings size={14} className="text-amber-500" />
 <span className="text-[10px] font-black text-amber-500">Privilege Level</span>
 </div>
 <div className="flex items-center gap-3 pl-2">
 <Checkbox
 id="mfa_enabled"
 checked={formData.mfa_enabled || false}
 onCheckedChange={(val) => handleChange('mfa_enabled', Boolean(val))}
 boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
 checkClassName="text-zinc-950 stroke-[3]"
 />
 <Label htmlFor="mfa_enabled" className="text-[11px] font-bold text-zinc-400 cursor-pointer">Enable Multi-Factor Authentication</Label>
 </div>
 <p className="text-[9px] text-zinc-600 mt-2 pl-8">MFA adds an extra layer of security requiring a verification code at login.</p>
 </div>
 </div>
 </TabPanel>
 </div>

 {/* Action Buttons */}
 <div className="flex h-[52px] items-center justify-end gap-3 border-t border-zinc-800 bg-[#111113] px-5">
 <Button
 onClick={handleClose}
 disabled={isSubmitting}
 className="h-8 rounded bg-transparent px-4 text-[11px] font-bold text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
 >
 Cancel
 </Button>
 <Button
 onClick={handleAction}
 isLoading={isSubmitting}
 className="h-8 rounded bg-zinc-200 px-5 text-[11px] font-bold text-zinc-950 shadow-[0_0_8px_rgba(255,255,255,0.05)] transition-colors hover:bg-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
 >
 {isEditing ? 'Save Changes' : 'Create User'}
 </Button>
 </div>
 </div>
 </div>
 </DialogContent>
 </Dialog>
 );
}
