// [2026-07-05] OpenCode
// CHANGE : Created UserDetailModal with tabbed layout matching NAS detail modal pattern.
// REASON : Align user management detail view with enterprise NOC layout reference.
// IMPACT : Users page detail modal.
// REF : USERS-NOC-ALIGN-2026-07-05

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogTitle, DialogClose } from '@/components/ui/Dialog';
import { Close, Information, Security, UserAvatar, Activity } from '@carbon/icons-react';
import { useTabs, TabPanel } from '@/components/ui/Tabs';
import type { User } from '@/types';

interface UserDetailModalProps {
 user: User | null;
 onClose: () => void;
}

function TechnicalRow({ label, value, status }: { label: string; value: string; status?: 'success' | 'warning' | 'danger' }) {
 const statusColors = {
 success: 'text-emerald-400',
 warning: 'text-amber-400',
 danger: 'text-rose-400',
 };
 return (
 <div className="flex items-center justify-between py-2 border-b border-zinc-800/30">
 <span className="text-[11px] font-medium text-zinc-500">{label}</span>
 <span className={cn("text-[11px] font-semibold tabular-nums", status ? statusColors[status] : "text-zinc-200")}>
 {value}
 </span>
 </div>
 );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
 return (
 <div className="space-y-2">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">{title}</h4>
 <div className="rounded border border-zinc-800/40 bg-zinc-900/30 divide-y divide-zinc-800/30">
 {children}
 </div>
 </div>
 );
}

export function UserDetailModal({ user, onClose }: UserDetailModalProps) {
 const { activeTab, setActiveTab } = useTabs('overview');

 if (!user) return null;

 const navTabs = [
 { id: 'overview', label: 'Overview', icon: <Information size={14} /> },
 { id: 'security', label: 'Security', icon: <Security size={14} /> },
 { id: 'activity', label: 'Activity', icon: <Activity size={14} /> },
 ];

 const roleLabel = user.is_superuser ? 'Super Admin' : (user.role_name || 'User');
 const roleColor = user.is_superuser ? 'text-amber-400' : 'text-zinc-200';

 return (
 <Dialog open={!!user} onOpenChange={onClose}>
 <DialogContent aria-describedby={undefined} className="w-full max-w-2xl mx-auto bg-[#0c0c0e] border border-zinc-800/80 p-0 overflow-hidden shadow-lg shadow-black/60 rounded-none sm:rounded [&>button]:hidden sm:my-8 max-h-screen sm:max-h-[90vh]">
 <DialogTitle className="sr-only">User Details: {user.username}</DialogTitle>
 <div className="bg-[#17171b] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
 <div className="flex items-center gap-2">
 <div className={cn(
 "w-5 h-5 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
 user.is_active ? "bg-emerald-600/20 border-emerald-500/30 text-emerald-400" : "bg-zinc-800"
 )}>
 <Information size={14} />
 </div>
 <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
 User Details: {user.username} {user.is_active ? '(Active)' : '(Inactive)'}
 </span>
 </div>
 <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded-[2px]">
 <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
 </DialogClose>
 </div>

 <div className="flex flex-col h-screen sm:h-[600px] max-h-screen sm:max-h-[calc(90vh-40px)]">
 <div className="bg-[#131316] border-b border-zinc-800/80 px-6 pt-2.5 pb-0 flex items-end gap-1 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10 select-none">
 {navTabs.map(tab => (
 <button
 key={tab.id}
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

 <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
 <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
 <TabPanel value="overview" activeTab={activeTab}>
 <div className="space-y-5">
 <div className="flex items-center gap-3 mb-4">
 <div className="h-12 w-12 bg-zinc-900/80 flex items-center justify-center rounded-md border border-zinc-700/50">
 <span className="text-lg font-bold text-zinc-300 font-mono">
 {user.username.substring(0, 2).toUpperCase()}
 </span>
 </div>
 <div>
 <h3 className="text-[14px] font-semibold text-zinc-100">{user.username}</h3>
 <p className="text-[11px] text-zinc-500 font-mono">{user.email}</p>
 </div>
 </div>

 <InfoSection title="Account Information">
 <TechnicalRow label="Username" value={user.username} />
 <TechnicalRow label="Email" value={user.email} />
 <TechnicalRow label="Full Name" value={user.full_name || '---'} />
 <TechnicalRow label="User ID" value={String(user.id)} />
 <TechnicalRow label="Public ID" value={user.public_id || '---'} />
 <TechnicalRow
 label="Status"
 value={user.is_active ? 'Active' : 'Inactive'}
 status={user.is_active ? 'success' : 'danger'}
 />
 </InfoSection>

 <InfoSection title="Role & Permissions">
 <TechnicalRow
 label="Role"
 value={roleLabel}
 status={user.is_superuser ? 'warning' : undefined}
 />
 <TechnicalRow label="Role Slug" value={user.role_slug || '---'} />
 <TechnicalRow label="Super Admin" value={user.is_superuser ? 'Yes' : 'No'} />
 <TechnicalRow label="Department" value={user.department || '---'} />
 </InfoSection>
 </div>
 </TabPanel>

 <TabPanel value="security" activeTab={activeTab}>
 <div className="space-y-5">
 <InfoSection title="Security Settings">
 <TechnicalRow label="MFA Enabled" value={user.mfa_enabled ? 'Yes' : 'No'} status={user.mfa_enabled ? 'success' : 'warning'} />
 <TechnicalRow label="Account Active" value={user.is_active ? 'Yes' : 'No'} status={user.is_active ? 'success' : 'danger'} />
 <TechnicalRow label="Role ID" value={user.role_id || '---'} />
 </InfoSection>

 <InfoSection title="Account Details">
 <TechnicalRow label="Created At" value={user.created_at ? new Date(user.created_at).toLocaleString() : '---'} />
 <TechnicalRow label="Updated At" value={user.updated_at ? new Date(user.updated_at).toLocaleString() : '---'} />
 <TechnicalRow label="Last Login" value={user.last_login_at ? new Date(user.last_login_at).toLocaleString() : 'Never'} />
 <TechnicalRow label="Last Login IP" value={user.last_login_ip || '---'} />
 </InfoSection>
 </div>
 </TabPanel>

 <TabPanel value="activity" activeTab={activeTab}>
 <div className="space-y-5">
 <InfoSection title="Session Information">
 <TechnicalRow label="Last Login" value="---" />
 <TechnicalRow label="Login Count" value="---" />
 <TechnicalRow label="Last IP" value="---" />
 </InfoSection>

 <div className="flex items-center justify-center h-32 text-[11px] text-zinc-600">
 Activity logs are available in the Audit Logs section.
 </div>
 </div>
 </TabPanel>
 </div>

 <div className="h-[52px] bg-[#111113] border-t border-zinc-800 flex items-center justify-between px-5 shrink-0">
 <div className="flex items-center gap-3">
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Role: <span className={roleColor}>{roleLabel}</span></span>
 <span className="text-zinc-800">|</span>
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Status: <span className={user.is_active ? "text-emerald-400" : "text-rose-500"}>{user.is_active ? 'Active' : 'Inactive'}</span></span>
 </div>
 <div className="flex items-center gap-2">
 <div className={cn("w-1.5 h-1.5 rounded-full", user.is_active ? "bg-emerald-500" : "bg-rose-500")} />
 <span className={cn("text-[10px] font-black tracking-tight", user.is_active ? "text-emerald-500" : "text-rose-500")}>
 {user.is_active ? "Operational" : "Disabled"}
 </span>
 </div>
 </div>
 </div>
 </div>
 </DialogContent>
 </Dialog>
 );
}
