'use client';

// [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Created Guest Accounts directory page under /radius/guests
// REASON  : User requirement to manage and monitor auto-registered guest accounts in a dedicated NOC-grade UI
// IMPACT  : Guest Accounts view page, routing
// REF     : none

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from '@/lib/next-compat';

import { UserTable } from '@/components/features/radius/users/UserTable';
import { UserBulkActions } from '@/components/features/radius/users/UserBulkActions';
import { UserObservabilityGrid } from '@/components/features/radius/users/UserObservabilityGrid';
import { UserFilterPanel } from '@/components/features/radius/users/UserFilterPanel';
import { UserConfigModal } from '@/components/features/radius/users/UserConfigModal';

import { 
    DEFAULT_USER_FILTERS, 
    type UserFilters 
} from '@/components/features/radius/users/user-management.types';

import { extractCollection, apiFetch, apiPut } from '@/lib/api-client';
import { readStoredJson, writeStoredJson } from '@/lib/storage';

import { 
    getRadiusUsers, 
    createRadiusUser, 
    updateRadiusUser, 
    deleteRadiusUser, 
    getRadiusProfiles,
    disconnectUserSessions,
    getActiveSessions,
    getFailedLogins,
    getNetworkUsageTrends
} from '@/services/radius-api';
import type { 
    RadiusUser, 
    RadiusUserUpdatePayload as RadiusUserUpdate,
    RadiusUserCreatePayload,
    RadiusProfile,
    FailedLogin
} from '@/services/radius-api';

type UserWithSessions = RadiusUser & { active_sessions: number };
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
import { cn } from '@/lib/utils';
import { 
    Add as Plus, 
    Renew as Refresh, 
    DocumentExport as Export,
    Mobile as IconMobile,
    SettingsAdjust,
    Close,
    Information,
    MeterAlt,
    Settings,
    Warning
} from '@carbon/icons-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Checkbox } from "@/components/ui/Checkbox";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/Dialog";
import { InfoTooltip } from '@/components/ui/Tooltip';

const FILTER_STORAGE_KEY = 'guest-inventory-filters-v3';

// ─── Local Guest Control Header ─────────────────────────────────────────────
interface GuestControlHeaderProps {
    onAddUser: () => void;
    onRefresh: () => void;
    onExport: () => void;
    onOpenSettings?: () => void;
    isApiHealthy: boolean;
    lastSyncTime: string;
    isRefreshing?: boolean;
    refreshCadence?: '30' | '45' | '60';
    onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

function GuestControlHeader({
    onAddUser,
    onRefresh,
    onExport,
    onOpenSettings,
    isApiHealthy,
    lastSyncTime,
    isRefreshing = false,
    refreshCadence = '30',
    onRefreshCadenceChange
}: GuestControlHeaderProps) {
    return (
        <header className="h-14 bg-[#111113] border-b border-zinc-800/50 px-4 md:px-5 flex items-center justify-between sticky top-0 z-50 shadow-lg shadow-black/20">
            {/* Left: Identity & Status */}
            <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 md:w-9 md:h-9 bg-zinc-900 border border-zinc-800 flex items-center justify-center rounded shadow-inner shrink-0">
                    <IconMobile size={16} className="text-zinc-400" />
                </div>
                <div className="flex flex-col justify-center min-w-0">
                    <h1 className="text-[14px] md:text-[15px] font-bold text-zinc-200 tracking-tight leading-tight truncate">
                        Guest Device Registry
                    </h1>
                    <div className="hidden sm:flex items-center gap-2 mt-0.5">
                        <div className="flex items-center gap-1.5">
                            <div className={cn(
                                "w-1 h-1 rounded-full transition-all duration-500",
                                isApiHealthy 
                                    ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
                                    : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
                            )} />
                            <span className="text-[9px] text-zinc-400 font-semibold tracking-tight">
                                {isApiHealthy ? 'Active' : 'Offline'}
                            </span>
                        </div>
                        <span className="text-zinc-800 font-bold text-[8px]">•</span>
                        <div className="flex items-center gap-1">
                            <span className="text-[8px] text-zinc-400 font-bold tracking-tighter opacity-80">Sync</span>
                            <span className="text-[9px] text-zinc-100 font-mono font-bold tracking-tight">{lastSyncTime}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right: Utility Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
                <button 
                    onClick={onRefresh}
                    className="h-8 w-8 sm:w-auto sm:px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center justify-center gap-1.5 text-[11px] font-medium rounded"
                    title="Refresh"
                >
                    <Refresh size={15} className={cn(isRefreshing && "animate-spin [animation-direction:reverse]")} />
                    <span className="hidden md:inline">Refresh</span>
                </button>

                <div className="hidden sm:block">
                    <Select
                        value={refreshCadence}
                        onValueChange={(val) => onRefreshCadenceChange?.(val as '30' | '45' | '60')}
                    >
                        <SelectTrigger 
                            className="h-8 w-auto min-w-[70px] bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[11px] font-bold px-2 rounded focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer justify-between gap-1.5"
                            title="Sync cadence"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-950 border border-zinc-800 rounded min-w-[78px] w-[var(--radix-select-trigger-width)] shadow-2xl">
                            <SelectItem value="30" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">30s Sync</SelectItem>
                            <SelectItem value="45" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">45s Sync</SelectItem>
                            <SelectItem value="60" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">60s Sync</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <button 
                    onClick={onExport}
                    className="hidden sm:flex h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all items-center gap-1.5 text-[11px] font-medium rounded"
                    title="Export vault"
                >
                    <Export size={15} />
                    <span className="hidden md:inline">Export</span>
                </button>

                {onOpenSettings && (
                    <button 
                        onClick={onOpenSettings}
                        className="h-8 px-2.5 text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-all flex items-center justify-center gap-1.5 text-[11px] font-medium rounded"
                        title="Configure Auto-Registration Settings"
                    >
                        <SettingsAdjust size={15} />
                        <span className="hidden md:inline">Settings</span>
                    </button>
                )}

                <button 
                    onClick={onAddUser}
                    className="h-8 px-2.5 md:px-3 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 transition-all active:scale-95 rounded whitespace-nowrap shadow-[0_0_10px_rgba(255,255,255,0.1)] hover:shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                    <Plus size={15} />
                    <span>Add Guest Device</span>
                </button>
            </div>
        </header>
    );
}

// [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Refactored Guest Settings Modal to use Dialog, Checkboxes, and IndustrialField, and updated buttons to WinBox layout.
// REASON  : User request to align the Guest settings UI/UX with CNIAP's established WinBox-style design system and eliminate visual inconsistencies.
// IMPACT  : Guest settings modal UI in /radius/guests page
// REF     : none

import { Label } from '@/components/ui/Label';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface PortalConfig {
    enable_voucher: boolean;
    enable_guest_access: boolean;
    guest_profile_group: string;
    guest_password: string;
    guest_bandwidth_limit_kbps: number | null;
    guest_upload_limit_kbps: number | null;
    guest_data_quota_mb: number | null;
    guest_time_quota_hours: number | null;
    enable_guest_cleanup: boolean;
    guest_retention_days: number;
}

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
            </div>
        </div>
    );
};

interface GuestConfigModalContentProps {
    portalConfig: PortalConfig;
    profiles: RadiusProfile[];
    onClose: () => void;
    onSave: (config: PortalConfig) => Promise<void>;
    isSaving: boolean;
}

function GuestConfigModalContent({
    portalConfig: initialConfig,
    profiles,
    onClose,
    onSave,
    isSaving
}: GuestConfigModalContentProps) {
    const [config, setConfig] = useState<PortalConfig>(initialConfig);
    const [isDirty, setIsDirty] = useState(false);

    const handleChange = <K extends keyof PortalConfig>(key: K, value: PortalConfig[K]) => {
        setConfig(prev => ({ ...prev, [key]: value }));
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

    const handleAction = async (applyOnly = false) => {
        await onSave(config);
        setIsDirty(false);
        if (!applyOnly) onClose();
    };

    return (
        <div className="flex flex-col w-full h-[400px]">
            <DialogTitle className="sr-only">
                Guest Auto-Registration Settings
            </DialogTitle>
            
            {/* WinBox Title Bar */}
            <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-800/50 select-none shrink-0">
                <div className="flex items-center gap-2">
                    <div className="w-5 h-5 bg-zinc-900 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner">
                        <SettingsAdjust size={12} />
                    </div>
                    <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                        Guest Auto-Registration Settings
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={handleClose} className="hover:bg-rose-500/20 p-1 transition-colors group rounded cursor-pointer">
                        <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                    </button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    {/* General Settings Section */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <Settings size={14} className="text-amber-500" />
                            <span className="text-[10px] font-black tracking-wider text-amber-500">General settings</span>
                        </div>

                        <div className="flex items-center gap-3 py-1">
                            <Checkbox
                                id="enable_guest_access"
                                size="sm"
                                checked={config.enable_guest_access}
                                onCheckedChange={(val) => handleChange('enable_guest_access', !!val)}
                                boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                checkClassName="text-zinc-950 stroke-[3]"
                            />
                            <div className="flex flex-col gap-0.5 select-none">
                                <Label htmlFor="enable_guest_access" className="text-[11px] font-bold text-zinc-400 cursor-pointer select-none">
                                    Allow guest access
                                </Label>
                                <span className="text-[9px] text-zinc-500">
                                    Allow instant MAC-based guest login button on captive portal page
                                </span>
                            </div>
                        </div>

                        {config.enable_guest_access && (
                            <div className="grid grid-cols-2 gap-6 pt-2">
                                <IndustrialField 
                                    label="Default profile group"
                                    tooltip="Select from established RADIUS profiles to apply to guests automatically."
                                >
                                    <select
                                        value={config.guest_profile_group}
                                        onChange={e => handleChange('guest_profile_group', e.target.value)}
                                        className="flex h-9 w-full rounded border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] font-bold text-zinc-200 shadow-sm focus:ring-1 focus:ring-zinc-700 outline-none"
                                    >
                                        <option value="" disabled>-- Select profile group --</option>
                                        {profiles.map(p => (
                                            <option key={p.id} value={p.name}>{p.name}</option>
                                        ))}
                                    </select>
                                </IndustrialField>

                                <IndustrialField 
                                    label="Default password"
                                    tooltip="Default password shared by auto-registered guest accounts."
                                >
                                    <Input
                                        type="text"
                                        placeholder="e.g. guest_pass"
                                        value={config.guest_password}
                                        onChange={(e) => handleChange('guest_password', e.target.value)}
                                        className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] placeholder:text-zinc-500 text-zinc-200"
                                        autoComplete="off"
                                    />
                                </IndustrialField>
                            </div>
                        )}
                    </div>

                    {config.enable_guest_access && (
                        <>
                            {/* Bandwidth & Limits Section */}
                            <div className="pt-6 border-t border-zinc-900 space-y-4">
                                <div className="flex items-center gap-3">
                                    <MeterAlt size={14} className="text-emerald-500" />
                                    <span className="text-[10px] font-black tracking-wider text-emerald-300">Bandwidth & limits</span>
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <IndustrialField 
                                        label="Download limit (Kbps)"
                                        tooltip="Maximum download speed limit in Kilobits per second. Leave empty for unlimited."
                                    >
                                        <Input
                                            type="number"
                                            min={0}
                                            placeholder="Unlimited"
                                            value={config.guest_bandwidth_limit_kbps ?? ''}
                                            onChange={e => handleChange('guest_bandwidth_limit_kbps', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] text-zinc-200"
                                        />
                                    </IndustrialField>

                                    <IndustrialField 
                                        label="Upload limit (Kbps)"
                                        tooltip="Maximum upload speed limit in Kilobits per second. Leave empty for unlimited."
                                    >
                                        <Input
                                            type="number"
                                            min={0}
                                            placeholder="Unlimited"
                                            value={config.guest_upload_limit_kbps ?? ''}
                                            onChange={e => handleChange('guest_upload_limit_kbps', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] text-zinc-200"
                                        />
                                    </IndustrialField>

                                    <IndustrialField 
                                        label="Data quota (MB)"
                                        tooltip="Maximum allowed data transfer in Megabytes. Leave empty for unlimited."
                                    >
                                        <Input
                                            type="number"
                                            min={0}
                                            placeholder="Unlimited"
                                            value={config.guest_data_quota_mb ?? ''}
                                            onChange={e => handleChange('guest_data_quota_mb', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] text-zinc-200"
                                        />
                                    </IndustrialField>

                                    <IndustrialField 
                                        label="Time quota (Hours)"
                                        tooltip="Maximum allowed connection time duration in Hours. Leave empty for unlimited."
                                    >
                                        <Input
                                            type="number"
                                            min={0}
                                            placeholder="Unlimited"
                                            value={config.guest_time_quota_hours ?? ''}
                                            onChange={e => handleChange('guest_time_quota_hours', e.target.value ? parseInt(e.target.value) : null)}
                                            className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] text-zinc-200"
                                        />
                                    </IndustrialField>
                                </div>
                            </div>

                            {/* Maintenance & Purge Section */}
                            <div className="pt-6 border-t border-zinc-900 space-y-4">
                                <div className="flex items-center gap-3">
                                    <Warning size={14} className="text-rose-500" />
                                    <span className="text-[10px] font-black tracking-wider text-rose-500">Maintenance & purge</span>
                                </div>

                                <div className="flex items-center gap-3 py-1">
                                    <Checkbox
                                        id="enable_guest_cleanup"
                                        size="sm"
                                        checked={config.enable_guest_cleanup}
                                        onCheckedChange={(val) => handleChange('enable_guest_cleanup', !!val)}
                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                        checkClassName="text-zinc-950 stroke-[3]"
                                    />
                                    <div className="flex flex-col gap-0.5 select-none">
                                        <Label htmlFor="enable_guest_cleanup" className="text-[11px] font-bold text-zinc-300 cursor-pointer select-none">
                                            Auto-purge expired guests
                                        </Label>
                                        <span className="text-[9px] text-zinc-500">
                                            Automatically clean up guest MAC accounts that have been inactive
                                        </span>
                                    </div>
                                </div>

                                {config.enable_guest_cleanup && (
                                    <div className="grid grid-cols-2 gap-6 pt-2">
                                        <IndustrialField 
                                            label="Guest retention period (Days)"
                                            tooltip="Number of days to keep inactive guest accounts before they are permanently deleted."
                                        >
                                            <Input
                                                type="number"
                                                min={1}
                                                max={365}
                                                value={config.guest_retention_days}
                                                onChange={e => handleChange('guest_retention_days', parseInt(e.target.value) || 7)}
                                                className="h-9 bg-zinc-900 border-zinc-800 focus:border-zinc-700 transition-all rounded font-bold text-[11px] text-zinc-200"
                                                required
                                            />
                                        </IndustrialField>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* WinBox Style Action Buttons */}
                <div className="h-[48px] bg-zinc-900 border-t border-zinc-800/50 px-6 flex items-center justify-end gap-2 shrink-0">
                    <Button
                        onClick={handleClose}
                        disabled={isSaving}
                        className="h-7 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded font-bold text-[10px] border border-zinc-700/50 transition-all active:scale-95 cursor-pointer"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={() => handleAction(true)}
                        isLoading={isSaving}
                        className="h-7 px-6 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded font-bold text-[10px] border border-zinc-700/50 transition-all active:scale-95 cursor-pointer"
                    >
                        Apply
                    </Button>
                    <Button
                        onClick={() => handleAction(false)}
                        disabled={isSaving}
                        className="h-7 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)] active:scale-95 cursor-pointer"
                    >
                        OK
                    </Button>
                </div>
            </div>
        </div>
    );
}

// ─── Main Guest Page Component ──────────────────────────────────────────────
export default function RadiusGuestsPage() {
    const router = useRouter();
    const [users, setUsers] = useState<UserWithSessions[]>([]);
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [portalConfig, setPortalConfig] = useState<PortalConfig | null>(null);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isSavingConfig, setIsSavingConfig] = useState(false);
    const [editingUser, setEditingUser] = useState<RadiusUser | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedUsers, setSelectedUsers] = useState<RadiusUser[]>([]);
    
    // [STATE] Operational Management
    const [filters, setFilters] = useState<UserFilters>(() => readStoredJson(FILTER_STORAGE_KEY, DEFAULT_USER_FILTERS));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [isApiHealthy, setIsApiHealthy] = useState(true);
    const [lastSyncTime, setLastSyncTime] = useState<string>('Never');
    const [failedLoginCount, setFailedLoginCount] = useState(0);
    const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');

    // [STATE] Telemetry Trend Data
    const [telemetryTrend, setTelemetryTrend] = useState({
        auth: Array(15).fill(0),
        active: Array(15).fill(0),
        failures: Array(15).fill(0),
    });

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();
    
    // Storage Synchronization
    useEffect(() => { writeStoredJson(FILTER_STORAGE_KEY, filters); }, [filters]);

    const fetchData = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);
        else setIsRefreshing(true);

        try {
            // [2026-06-02] antigravity@cniap-project
            // CHANGE  : Changed getActiveSessions limit query parameter from 1000 to 500
            // REASON  : Prevent 422 HTTP validation error due to strict API limits constraints (le=500)
            // IMPACT  : Active sessions query limit in guest inventory dashboard
            // REF     : none
            const [usersSettled, profilesSettled, sessionsSettled, failedSettled, configSettled] = await Promise.allSettled([
                getRadiusUsers({ limit: 10000 }),
                getRadiusProfiles(),
                getActiveSessions({ limit: 500 }),
                getFailedLogins(100),
                apiFetch<PortalConfig>('/hotspot/portal/config')
            ]);

            const allUsersRes = extractCollection<RadiusUser>(usersSettled.status === 'fulfilled' ? usersSettled.value : []);
            const profilesRes = extractCollection<RadiusProfile>(profilesSettled.status === 'fulfilled' ? profilesSettled.value : []);
            const sessionsRes = extractCollection<{ username: string }>(sessionsSettled.status === 'fulfilled' ? sessionsSettled.value : []);
            const failedLoginsRes = extractCollection<FailedLogin>(failedSettled.status === 'fulfilled' ? failedSettled.value : []);

            if (configSettled.status === 'fulfilled') {
                setPortalConfig(configSettled.value);
            }

            const criticalSuccess = usersSettled.status === 'fulfilled';

            // Filter ONLY guest accounts
            const guestUsersRes = allUsersRes.filter(u => u.username.toLowerCase().startsWith("guest_"));
            const guestFailedLoginsRes = failedLoginsRes.filter((f: FailedLogin) => (f.username || '').toLowerCase().startsWith('guest'));

            const sessionMap = (sessionsRes || []).reduce((acc: Record<string, number>, s: { username: string }) => {
                acc[s.username] = (acc[s.username] || 0) + 1;
                return acc;
            }, {});

            const enrichedUsers = guestUsersRes.map((u: RadiusUser) => ({
                ...u,
                active_sessions: sessionMap[u.username] || 0,
            }));

            setUsers(enrichedUsers);
            setProfiles(profilesRes || []);
            setFailedLoginCount(guestFailedLoginsRes.length);
            setIsApiHealthy(criticalSuccess);

            if (!criticalSuccess) {
                showError('Partial Sync', 'Some diagnostic endpoints are unreachable. Core registry may be degraded.');
            }

            const now = new Date();
            setLastSyncTime(now.toLocaleTimeString('en-GB', { hour12: false }));
        } catch {
            showError('Initialization Failure', 'Could not sync with RADIUS engine');
            setIsApiHealthy(false);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    // Trend Telemetry Synchronization
    const fetchTrendData = useCallback(async () => {
        try {
            const startDate = new Date(Date.now() - 15 * 60 * 60 * 1000).toISOString();
            const trends = await getNetworkUsageTrends({ 
                granularity: 'hour', 
                limit: 15,
                start_date: startDate
            });
            
            if (trends && trends.length > 0) {
                const rawSessions = trends.map(t => t.sessions || 0);
                const paddedSessions = [...Array(Math.max(0, 15 - rawSessions.length)).fill(0), ...rawSessions].slice(-15);
                
                // Scale trend down proportionally for guest simulation
                const guestPaddedSessions = paddedSessions.map(s => Math.floor(s * 0.25));
                const simulatedAuth = guestPaddedSessions.map(s => s * 2 + Math.floor(Math.random() * 2));
                const simulatedFailures = guestPaddedSessions.map(s => Math.max(0, Math.floor(s * 0.05 + Math.random() * 1)));

                setTelemetryTrend({
                    auth: simulatedAuth,
                    active: guestPaddedSessions,
                    failures: simulatedFailures
                });
            }
        } catch (error) {
            console.error("Trend synchronization failure:", error);
        }
    }, []);

    useEffect(() => {
        const loadRegistry = async () => {
            await Promise.allSettled([
                fetchData(),
                fetchTrendData()
            ]);
        };
        void loadRegistry();
    }, [fetchData, fetchTrendData]);

    // WebSocket real-time updates for concurrent session counts
    useWebSocket({
        rooms: ['monitoring', 'sessions'],
        onEvent: useCallback((event: WSEvent) => {
            if (event.type === 'SessionEvent') {
                interface SessionEventPayload {
                    event_type: string;
                    username: string;
                }
                const payload = event.data as unknown as SessionEventPayload;
                if (payload && payload.username && payload.username.toLowerCase().startsWith('guest_')) {
                    setUsers(prev => prev.map(u => {
                        if (u.username.toLowerCase() === payload.username.toLowerCase()) {
                            const delta = payload.event_type === 'start' ? 1 : payload.event_type === 'stop' ? -1 : 0;
                            return {
                                ...u,
                                active_sessions: Math.max(0, (u.active_sessions || 0) + delta)
                            };
                        }
                        return u;
                    }));
                }
            }
        }, [])
    });

    const handleModalSubmit = async (modalData: Partial<RadiusUser> & { password?: string }) => {
        const username = modalData.username as string;
        if (!username || !username.startsWith('guest_') || username.length < 9) {
            showError('Validation Failed', 'Identifier must start with guest_ and have valid characters.');
            return;
        }

        setIsSubmitting(true);
        try {
            if (editingUser) {
                const payload: RadiusUserUpdate = {
                    full_name: modalData.full_name || undefined,
                    department: modalData.department || undefined,
                    comment: modalData.comment || undefined,
                    groups: modalData.groups,
                    password: modalData.password || undefined,
                    is_active: modalData.is_active,
                    bandwidth_limit_kbps: modalData.bandwidth_limit_kbps ?? undefined,
                    upload_limit_kbps: modalData.upload_limit_kbps ?? undefined,
                    data_quota_mb: modalData.data_quota_mb ?? undefined,
                    time_quota_hours: modalData.time_quota_hours ?? undefined,
                    custom_attributes: modalData.custom_attributes,
                };
                await updateRadiusUser(editingUser.username, payload);
                showSuccess("Guest Updated", `Operational context synced for guest ${editingUser.username}`);
            } else {
                await createRadiusUser(modalData as RadiusUserCreatePayload);
                showSuccess("Guest Provisioned", `Guest identity ${modalData.username} established in vault.`);
            }
            setIsModalOpen(false);
            void fetchData();
        } catch (error: unknown) {
            showError("Operation Failed", (error as Error).message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = (user: RadiusUser) => {
        confirmDelete(
            user.username,
            async () => {
                try {
                    await deleteRadiusUser(user.username);
                    showSuccess('Guest Revoked', `${user.username} purged from RADIUS engine.`);
                    void fetchData();
                } catch {
                    showError('Revocation Failed', 'Operational error during purge.');
                }
            },
            `Purging guest identities will immediately drop active sessions.`
        );
    };
    
    const handleQuickDisconnect = async (username: string) => {
        setIsRefreshing(true);
        try {
            const res = await disconnectUserSessions(username);
            showSuccess("Disconnect Sent", `Signaled ${res.disconnected} sessions to terminate for guest ${username}.`);
        } catch (error) {
            showError("Command Failed", (error as Error).message);
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleBulkAction = async (action: 'enable' | 'disable' | 'delete') => {
        if (action === 'delete') {
            confirmDelete(`${selectedUsers.length} Guests`, async () => {
                setIsRefreshing(true);
                try {
                    await Promise.all(selectedUsers.map(u => deleteRadiusUser(u.username)));
                    showSuccess('Batch revocation complete', `${selectedUsers.length} guests purged.`);
                    setSelectedUsers([]);
                    void fetchData();
                } catch {
                    showError('Partial Failure', 'Some revocation operations failed.');
                } finally {
                    setIsRefreshing(false);
                }
            });
            return;
        }

        setIsRefreshing(true);
        try {
            await Promise.all(selectedUsers.map(u => updateRadiusUser(u.username, { is_active: action === 'enable' })));
            showSuccess('Batch update complete', `Collective status updated to ${action}.`);
            setSelectedUsers([]);
            void fetchData();
        } catch {
            showError('Orchestration failed', 'Registry update interrupted.');
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleSaveConfig = async (updatedConfig: PortalConfig) => {
        setIsSavingConfig(true);
        try {
            await apiPut('/hotspot/portal/config', updatedConfig);
            setPortalConfig(updatedConfig);
            showSuccess("Config Saved", "Guest auto-registration configurations updated successfully.");
        } catch (err: unknown) {
            showError("Save Failed", "Could not save guest settings.");
            throw err;
        } finally {
            setIsSavingConfig(false);
        }
    };

    const openCreate = () => {
        // Pre-populate with default guest settings
        const defaultGuest: Partial<RadiusUser> & { password?: string } = {
            username: 'guest_',
            password: portalConfig?.guest_password || 'guest_politala_2026',
            groups: portalConfig?.guest_profile_group ? [portalConfig.guest_profile_group] : ['Guest-VIP'],
            full_name: 'Guest Device',
            department: 'Guest Network',
            is_active: true,
            custom_attributes: [],
            bandwidth_limit_kbps: portalConfig?.guest_bandwidth_limit_kbps ?? null,
            upload_limit_kbps: portalConfig?.guest_upload_limit_kbps ?? null,
            data_quota_mb: portalConfig?.guest_data_quota_mb ?? null,
            time_quota_hours: portalConfig?.guest_time_quota_hours ?? null,
        };
        setEditingUser(defaultGuest as RadiusUser);
        setIsModalOpen(true);
    };

    const openEdit = (user: RadiusUser) => {
        setEditingUser(user);
        setIsModalOpen(true);
    };

    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            if (filters.query && !u.username.toLowerCase().includes(filters.query.toLowerCase()) && 
                !(u.full_name || '').toLowerCase().includes(filters.query.toLowerCase()) &&
                !(u.comment || '').toLowerCase().includes(filters.query.toLowerCase())) {
                return false;
            }

            if (filters.statuses.length > 0) {
                const status = u.is_active ? 'online' : 'offline';
                if (!filters.statuses.includes(status)) return false;
            }
            if (filters.groups.length > 0) {
                const hasMatchingGroup = u.groups.some(g => filters.groups.includes(g));
                if (!hasMatchingGroup) return false;
            }
            return true;
        });
    }, [users, filters]);

    const stats = useMemo(() => {
        const total = users.length;
        const active = users.filter(u => u.is_active).length;
        const onlineCount = users.reduce((acc, u) => acc + (u.active_sessions || 0), 0);
        
        return {
            total,
            active,
            locked: total - active,
            online: onlineCount,
            authSuccess: onlineCount > 0 ? onlineCount : 0,
            authFailure: failedLoginCount,
            availability: isApiHealthy ? 100 : 0
        };
    }, [users, isApiHealthy, failedLoginCount]);

    const availableGroups = useMemo(() => profiles.map(p => p.name), [profiles]);

    const calcChange = (arr: number[]) => {
        if (arr.length < 2) return 0;
        const current = arr[arr.length - 1];
        const previous = arr[arr.length - 2];
        if (previous === 0) return current > 0 ? 100 : 0;
        return ((current - previous) / previous) * 100;
    };

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2">
            <GuestControlHeader 
                onAddUser={openCreate}
                onRefresh={() => {
                    void fetchData({ silent: true });
                    void fetchTrendData();
                }}
                onExport={() => {}} 
                onOpenSettings={() => setIsSettingsOpen(true)}
                isApiHealthy={isApiHealthy}
                lastSyncTime={lastSyncTime}
                isRefreshing={isRefreshing}
                refreshCadence={refreshCadence}
                onRefreshCadenceChange={setRefreshCadence}
            />

            <UserFilterPanel 
                isOpen={isFilterPanelOpen}
                onClose={() => setIsFilterPanelOpen(false)}
                filters={filters}
                onFiltersChange={setFilters}
                availableGroups={availableGroups}
            />

            <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-zinc-950">
                <div className="flex flex-col min-h-full">
                    {/* 1. Observability Grid */}
                    <section className="bg-zinc-950 border-b border-zinc-800/50">
                        <UserObservabilityGrid 
                            stats={stats}
                            telemetryTrend={telemetryTrend}
                            authChange={calcChange(telemetryTrend.auth).toFixed(1)}
                            activeChange={calcChange(telemetryTrend.active).toFixed(1)}
                        />
                    </section>
                    
                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col">
                        <div className="flex flex-col bg-zinc-950">
                            {/* Contextual Toolbar */}
                            <div className="flex items-center gap-2 px-3 py-2 border-b border-zinc-700/60 bg-zinc-950">
                                {/* Search Input */}
                                <div className="relative flex-1 min-w-0 group">
                                    <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-zinc-300 transition-colors" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                    <input
                                        id="guest-table-search"
                                        type="text"
                                        placeholder="Search guest device MAC, operational name, or comment..."
                                        className="w-full bg-zinc-900 border border-zinc-700 pl-7 pr-3 h-8 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 focus:bg-zinc-800 transition-all rounded"
                                        value={filters.query}
                                        onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                                    />
                                </div>
                                {/* Filter Toggle */}
                                <button
                                    onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                                    className="h-8 px-3 flex items-center gap-1.5 text-[11px] font-semibold border rounded transition-all shrink-0 relative"
                                    style={{
                                        color: isFilterPanelOpen ? 'rgb(228 228 231)' : 'rgb(161 161 170)',
                                        background: isFilterPanelOpen ? 'rgba(161,161,170,0.12)' : 'rgba(39,39,42,0.6)',
                                        borderColor: isFilterPanelOpen ? 'rgb(82 82 91)' : 'rgb(63 63 70)'
                                    }}
                                    title="Advanced filters"
                                >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
                                    <span className="hidden sm:inline">Filter</span>
                                    {((filters.statuses.length > 0 ? 1 : 0) + (filters.groups.length > 0 ? 1 : 0)) > 0 && (
                                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
                                            {(filters.statuses.length > 0 ? 1 : 0) + (filters.groups.length > 0 ? 1 : 0)}
                                        </span>
                                    )}
                                </button>
                                {/* Result count chip */}
                                <span className="hidden sm:inline text-[10px] font-bold text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
                                    {filteredUsers.length} device{filteredUsers.length !== 1 ? 's' : ''}
                                </span>
                            </div>

                            <UserBulkActions
                                selectedCount={selectedUsers.length}
                                onAction={handleBulkAction}
                                onClear={() => setSelectedUsers([])}
                                loading={isRefreshing}
                            />
                            <div className="border-t border-zinc-800/30 overflow-x-auto">
                                <UserTable
                                    data={filteredUsers}
                                    loading={loading}
                                    onEdit={openEdit}
                                    onDelete={handleDelete}
                                    onDeepInspect={(username) => router.push(`/radius/users/${username}`)}
                                    onDisconnect={handleQuickDisconnect}
                                    selectedUsers={selectedUsers}
                                    onSelectionChange={setSelectedUsers}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Overlays */}
            <UserConfigModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                editingUser={editingUser}
                profiles={profiles}
                onSubmit={handleModalSubmit}
                isSubmitting={isSubmitting}
            />

            {/* Guest Auto-Registration Settings Modal */}
            <Dialog open={isSettingsOpen} onOpenChange={(open) => !open && setIsSettingsOpen(false)}>
                <DialogContent className="max-w-xl bg-[#0c0c0e] border border-zinc-800/80 p-0 overflow-hidden shadow-2xl shadow-black rounded [&>button]:hidden">
                    {portalConfig && (
                        <GuestConfigModalContent 
                            portalConfig={portalConfig}
                            profiles={profiles}
                            onClose={() => setIsSettingsOpen(false)}
                            onSave={handleSaveConfig}
                            isSaving={isSavingConfig}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
