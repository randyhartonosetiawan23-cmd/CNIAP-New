// [2026-07-05] OpenCode
// CHANGE : Created UsersObservabilityGrid matching NAS pattern.
// REASON : Align user management dashboard with enterprise NOC layout reference.
// IMPACT : Users page KPI strip.
// REF : USERS-NOC-ALIGN-2026-07-05

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { UserMultiple, UserAvatar, Security, UserAccess } from '@carbon/icons-react';

interface UsersObservabilityGridProps {
 total: number;
 active: number;
 inactive: number;
 superAdmins: number;
}

function StatCard({ title, value, icon, color, subInfo }: {
 title: string;
 value: string | number;
 icon: React.ReactNode;
 color: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
 subInfo?: string;
}) {
 const colors = {
 success: 'text-emerald-400',
 info: 'text-blue-400',
 warning: 'text-amber-400',
 danger: 'text-rose-400',
 neutral: 'text-zinc-100',
 };
 const iconColors = {
 success: 'text-emerald-400/70',
 info: 'text-blue-400/70',
 warning: 'text-amber-400/70',
 danger: 'text-rose-400/70',
 neutral: 'text-zinc-500/70',
 };

 return (
 <div className="flex min-h-[118px] flex-col gap-5 rounded border border-zinc-800/40 bg-zinc-900/50 p-3 transition-colors hover:border-zinc-700/50">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-3">
 <span className={iconColors[color]}>
 {React.cloneElement(icon as React.ReactElement, { size: 16 } as React.SVGProps<SVGSVGElement>)}
 </span>
 <span className="text-[10px] font-semibold tracking-[0.08em] text-zinc-500">
 {title}
 </span>
 </div>
 </div>
 <div className="flex items-end justify-between gap-5">
 <div className="flex flex-col gap-0.5">
 <span className={cn("text-[22px] font-bold tabular-nums leading-none", color === 'neutral' ? 'text-zinc-100' : colors[color])}>
 {value}
 </span>
 {subInfo && (
 <span className="text-[10px] text-zinc-600 tabular-nums">
 {subInfo}
 </span>
 )}
 </div>
 </div>
 </div>
 );
}

export function UsersObservabilityGrid({ total, active, inactive, superAdmins }: UsersObservabilityGridProps) {
 return (
 <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-2">
 <StatCard
 title="Total Users"
 value={total}
 icon={<UserMultiple />}
 color="neutral"
 subInfo={`${active} active accounts`}
 />
 <StatCard
 title="Active Users"
 value={active}
 icon={<UserAvatar />}
 color="success"
 subInfo="Enabled and operational"
 />
 <StatCard
 title="Inactive Users"
 value={inactive}
 icon={<UserAccess />}
 color={inactive > 0 ? 'warning' : 'neutral'}
 subInfo="Disabled or pending"
 />
 <StatCard
 title="Super Admins"
 value={superAdmins}
 icon={<Security />}
 color={superAdmins > 0 ? 'warning' : 'neutral'}
 subInfo={superAdmins > 0 ? "Elevated privileges" : "No super admins"}
 />
 </div>
 );
}
