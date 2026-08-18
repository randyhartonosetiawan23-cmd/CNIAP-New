// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Standardized NAS create/edit modal chrome and form controls for the enterprise NAS baseline.
// REASON  : The previous modal mixed animated WinBox-like chrome, repeated high-contrast micro styles, and inconsistent focus states.
// IMPACT  : NAS create/edit modal visual hierarchy, form readability, focus states, and operator confidence.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS operational view, forms, detail views, and bulk actions.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized dialog wrapper, inputs, triggers, textareas, checkboxes, buttons to rounded, and tab headers to rounded-t.
// REASON : Satisfy border styling consistency request (transitioning sharp none corners to premium round 1/rounded).
// IMPACT : NAS registration/edit modal components, inputs, and button controls.
// REF : ICON-UNIQUENESS-STEALTH, BORDER-RADIUS-HARMONIZATION

// [2026-05-17] engineer@sistem.id
// CHANGE : Updated tab/field icons to unique Carbon icons (UserAccess, Events, Workspace, Password, BareMetalServer) and optimized content padding to p-5.
// REASON : Eliminate icon overlap with sidebar; enhance visual density and professional enterprise alignment.
// IMPACT : NAS registration/edit modal tabs, field layouts, and overall layout density.
// REF : ICON-UNIQUENESS-STEALTH

// [2026-05-18] engineer@sistem.id
// CHANGE : Removed bouncy animate-in layout transitions from the dynamic SNMPv3 fields container.
// REASON : Satisfies user request to remove any bouncy transitions when toggling SNMPv3 configurations in NAS registration modal.
// IMPACT : NAS registration modal layout behavior.
// REF : none

// [2026-05-18] engineer@sistem.id
// CHANGE : Refactored isCustomType state and useTabs hooks to initialize dynamically from initialData.
// REASON : Eliminate the double-render layout shift/pop-in (jitter/shaking) when the NAS registration modal mounts initially (awal masuk).
// IMPACT : NAS registration modal mounting and rendering flow.
// REF : NAS-MOUNT-JITTER-RESOLUTION

// [2026-05-25] Codex
// CHANGE : Moved modal reset logic out of render and tightened the form chrome for calmer, more predictable editing.
// REASON : Eliminate jitter from render-phase state updates and make the registration flow feel more stable.
// IMPACT : NasRegistrationModal initialization, footer actions, and dialog surfaces.
// REF : NAS-REGISTRATION-MODAL-POLISH-2026-05-25

"use client";

import React, { useState } from 'react';
import { cn } from "@/lib/utils";
import {
 Dialog,
 DialogContent,
 DialogClose,
 DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import {
 Warning,
 Close,
 UserAccess,
 Workspace,
 Information,
 View,
 ViewOff,
 BareMetalServer,
 Password
} from '@carbon/icons-react';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { NasCreate, Site } from '@/types';

interface IndustrialFieldProps {
 label: string;
 error?: string;
 children: React.ReactNode;
 className?: string;
 tooltip?: string;
}

const IndustrialField = ({ label, error, children, className, tooltip }: IndustrialFieldProps) => {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-zinc-300 tracking-tight">
            {label}
          </label>
          {tooltip && (
            <InfoTooltip content={tooltip}>
              <span className="text-zinc-500 hover:text-zinc-300 cursor-help transition-colors select-none">
                <Information size={13} />
              </span>
            </InfoTooltip>
          )}
        </div>
        {error && (
          <span className="text-[9px] font-bold text-rose-400 tracking-wide uppercase">
            Required
          </span>
        )}
      </div>
      <div className="relative group/field">
        {children}
        {error && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-rose-400">
            <Warning size={14} />
          </div>
        )}
      </div>
      {error && (
        <p className="text-[10px] font-medium text-rose-400 px-0.5 mt-0.5 leading-none">
          {error}
        </p>
      )}
    </div>
  );
};

interface Rack { id: number; name: string; site_id?: number | null; }
interface Room { id: number; name: string; floor?: string; }
interface NasOption { id: number; shortname?: string | null; nasname: string; type?: string; }

interface NasRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: NasCreate) => Promise<void>;
  initialData: NasCreate;
  isEditing: boolean;
  sites: Site[];
  racks: Rack[];
  rooms: Room[];
  nasList?: NasOption[];
  isSubmitting: boolean;
}

const STANDARD_VENDORS = ['mikrotik', 'cisco', 'ruijie', 'ubiquiti', 'huawei', 'aruba', 'juniper', 'hp', 'fortinet', 'netgear', 'tplink', 'dlink', 'other'];

export function NasRegistrationModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  isEditing,
  sites,
  racks,
  rooms,
  nasList = [],
  isSubmitting
}: NasRegistrationModalProps) {
  const [formData, setFormData] = useState<NasCreate>(initialData);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [isCustomType, setIsCustomType] = useState(() => !STANDARD_VENDORS.includes(initialData.type || 'mikrotik'));
  const [showSecret, setShowSecret] = useState(false);
  const [showSnmpAuthPass, setShowSnmpAuthPass] = useState(false);
  const [showSnmpPrivPass, setShowSnmpPrivPass] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const { activeTab, setActiveTab } = useTabs('core');
  const { confirmWarning } = useConfirmAction();

  // Extract capabilities and role from extra_data
  const extra = (formData.extra_data as Record<string, unknown>) || {};
  const deviceRole = (extra.device_role as 'core_nas' | 'access_point' | 'switch') || 'core_nas';
  const capabilities: ('icmp' | 'snmp' | 'flow' | 'radius')[] = Array.isArray(extra.capabilities)
    ? (extra.capabilities as ('icmp' | 'snmp' | 'flow' | 'radius')[])
    : (deviceRole === 'access_point' ? ['icmp'] : ['icmp', 'radius']);
  const parentNasId = typeof extra.parent_nas_id === 'number' ? extra.parent_nas_id : null;

  /* eslint-disable react-hooks/set-state-in-effect */
  React.useEffect(() => {
    if (!isOpen) return;
    setFormData(isEditing
      ? { ...initialData, secret: '', community: '', snmp_auth_password: null, snmp_priv_password: null }
      : initialData);
    setFieldErrors({});
    setFormError('');
    setIsDirty(false);
    setShowSecret(false);
    setShowSnmpAuthPass(false);
    setShowSnmpPrivPass(false);
    const currentType = initialData.type || 'mikrotik';
    setIsCustomType(!STANDARD_VENDORS.includes(currentType));
    setActiveTab('core');
  }, [initialData, isOpen, isEditing, setActiveTab]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleChange = (key: keyof NasCreate, value: unknown) => {
    if (key === 'type' && value === 'custom') {
      setIsCustomType(true);
      setFormData(prev => ({ ...prev, type: '' }));
      setIsDirty(true);
      return;
    } else if (key === 'type') {
      setIsCustomType(false);
    }
    setFormData(prev => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleRoleChange = (role: 'core_nas' | 'access_point' | 'switch') => {
    const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
    const newCapabilities: ('icmp' | 'snmp' | 'flow' | 'radius')[] = role === 'access_point'
      ? ['icmp']
      : ['icmp', 'radius'];
    
    setFormData(prev => ({
      ...prev,
      is_enabled: role !== 'access_point',
      extra_data: {
        ...currentExtra,
        device_role: role,
        capabilities: newCapabilities,
      }
    }));
    setIsDirty(true);
  };

  const toggleCapability = (cap: 'icmp' | 'snmp' | 'flow' | 'radius') => {
    const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
    const currentCaps = [...capabilities];
    const exists = currentCaps.includes(cap);
    let nextCaps: ('icmp' | 'snmp' | 'flow' | 'radius')[];
    
    if (exists) {
      // Prevent unchecking all services (keep at least icmp)
      if (currentCaps.length === 1 && currentCaps[0] === cap) return;
      nextCaps = currentCaps.filter(c => c !== cap);
    } else {
      nextCaps = [...currentCaps, cap];
    }

    setFormData(prev => ({
      ...prev,
      is_enabled: nextCaps.includes('radius'),
      extra_data: {
        ...currentExtra,
        capabilities: nextCaps,
      }
    }));
    setIsDirty(true);
  };

  const handleParentChange = (parentId: number | null) => {
    const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
    setFormData(prev => ({
      ...prev,
      extra_data: {
        ...currentExtra,
        parent_nas_id: parentId,
      }
    }));
    setIsDirty(true);
  };

  const handleClose = (openOrEvent?: boolean | React.MouseEvent) => {
    if (openOrEvent === true) return;
    if (isDirty) {
      confirmWarning(
        'Discard unsaved changes?',
        'Your edits to this NAS registry have not been saved and will be lost.',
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
    if (!formData.nasname) errors.nasname = "IP/FQDN required";
    if (!formData.shortname) errors.shortname = "Identity required";
    else if (formData.shortname && !/^[a-zA-Z0-9 _.\-]+$/.test(formData.shortname)) {
      errors.shortname = "Letters, numbers, spaces, dots, underscores, dashes only";
    }
    
    // Secret is only strictly required if RADIUS capability is active
    if (capabilities.includes('radius') && !isEditing && !formData.secret) {
      errors.secret = "Secret required for RADIUS AAA";
    }
    if (!formData.type) errors.type = "Vendor required";

    // SNMPv3 Validation only if SNMP is active and v3
    if (capabilities.includes('snmp') && formData.snmp_version === 'v3') {
      if (!formData.snmp_security_name) errors.snmp_security_name = "Security Name required";
      if (!isEditing && !formData.snmp_auth_password) errors.snmp_auth_password = "Auth Password required";
      if (!isEditing && !formData.snmp_priv_password) errors.snmp_priv_password = "Privacy Password required";
    }
    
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
      const payload = { ...formData };
      if (payload.snmp_version === 'v3') {
        if (!payload.snmp_auth_protocol) payload.snmp_auth_protocol = 'SHA';
        if (!payload.snmp_priv_protocol) payload.snmp_priv_protocol = 'AES';
      }

      // Ensure extra_data contains capabilities, device_role, and parent_nas_id
      const currentExtra = (payload.extra_data as Record<string, unknown>) || {};
      payload.extra_data = {
        ...currentExtra,
        device_role: deviceRole,
        capabilities,
        parent_nas_id: parentNasId,
      };

      await onSubmit(payload);
      if (!applyOnly) onClose();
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
    }
  };

  const navTabs = [
    { id: 'core', label: 'RADIUS & SNMP Config', icon: <UserAccess size={14} /> },
    { id: 'inventory', label: 'Deployment Info', icon: <Workspace size={14} /> }
  ];

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="w-full max-w-none sm:w-[calc(100vw-32px)] lg:w-[860px] mx-auto max-h-screen overflow-hidden rounded-none sm:rounded-md border border-zinc-800/80 bg-[#0c0d11] p-0 shadow-2xl [&>button]:hidden sm:my-6 sm:max-h-[calc(100vh-48px)]">
        <DialogTitle className="sr-only">
          {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add New NAS Registry'}
        </DialogTitle>
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 bg-[#0d0e12] px-5 py-3 select-none">
          <div className="flex items-center gap-2.5">
            <div className={cn(
              "w-6 h-6 flex items-center justify-center rounded border",
              isEditing ? "bg-sky-500/10 text-sky-400 border-sky-500/30" : "bg-zinc-900 text-zinc-400 border-zinc-800"
            )}>
              <BareMetalServer size={14} />
            </div>
            <span className="text-[13px] font-bold text-zinc-100 tracking-tight">
              {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add new NAS registry'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <DialogClose className="p-1 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400 transition-colors rounded">
              <Close size={15} />
            </DialogClose>
          </div>
        </div>

        <div className="flex h-screen max-h-screen flex-col sm:h-[580px] sm:max-h-[calc(90vh-40px)]">
          {/* Top Tab Bar - Premium Enterprise Folder Tabs */}
          <div className="bg-[#0d0e12] border-b border-zinc-800/80 px-5 pt-3 pb-0 flex items-end gap-1 overflow-x-auto custom-scrollbar shrink-0 select-none">
            {navTabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 text-[11px] font-bold tracking-tight transition-colors rounded-t shrink-0 relative outline-none select-none h-[34px] -mb-[1px]",
                  activeTab === tab.id
                    ? "bg-[#14161d] border border-zinc-700/80 border-b-[#14161d] text-zinc-100 z-20"
                    : "border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60"
                )}
              >
                <span className={cn("transition-colors", activeTab === tab.id ? "text-sky-400" : "text-zinc-500")}>
                  {React.cloneElement(tab.icon as React.ReactElement<{ size?: number }>, { size: 13 })}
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

              <TabPanel value="core" activeTab={activeTab}>
                <div className="space-y-4 pb-6">

                  {/* Device Role & Capability Configuration Card */}
                  <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3.5 space-y-3 shadow-md">
                    <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                      <span className="text-[11px] font-bold text-zinc-200 tracking-tight">Device Role &amp; Service Profile</span>
                      <span className="text-[9px] font-mono font-semibold px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/25 uppercase">
                        {deviceRole === 'access_point' ? 'Edge AP' : deviceRole === 'switch' ? 'L2/L3 Switch' : 'Core Router'}
                      </span>
                    </div>

                    {/* Role Selector Pills */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'core_nas', label: 'Core Router / Gateway', desc: 'Full AAA + Telemetry' },
                        { id: 'access_point', label: 'Access Point (AP / Wireless)', desc: 'ICMP / Local AP' },
                        { id: 'switch', label: 'Distribution / Access Switch', desc: 'ICMP / SNMP Port Discovery' }
                      ].map(r => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleRoleChange(r.id as 'core_nas' | 'access_point' | 'switch')}
                          className={cn(
                            "flex flex-col text-left p-2.5 rounded border transition-all select-none",
                            deviceRole === r.id
                              ? "bg-sky-500/10 border-sky-500/40 text-sky-400"
                              : "bg-[#090a0d] border-zinc-800/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                          )}
                        >
                          <span className="text-[11px] font-bold tracking-tight">{r.label}</span>
                          <span className="text-[9px] text-zinc-500 mt-0.5">{r.desc}</span>
                        </button>
                      ))}
                    </div>

                    {/* Active Capability Toggles */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Monitored Service Capabilities</span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {[
                          { id: 'icmp', label: 'ICMP Ping (Default)', desc: 'Reachable baseline' },
                          { id: 'radius', label: 'RADIUS AAA', desc: 'Auth & Accounting' },
                          { id: 'snmp', label: 'SNMP Poller', desc: 'CPU/RAM/Interfaces' },
                          { id: 'flow', label: 'Flow Engine', desc: 'sFlow/IPFIX Rates' },
                        ].map(cap => {
                          const isActive = capabilities.includes(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius');
                          return (
                            <button
                              key={cap.id}
                              type="button"
                              onClick={() => toggleCapability(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius')}
                              className={cn(
                                "flex items-start gap-2 p-2 rounded border text-left transition-all",
                                isActive
                                  ? "bg-[#12151e] border-sky-500/30 text-zinc-100"
                                  : "bg-[#090a0d] border-zinc-800 text-zinc-500 hover:border-zinc-700"
                              )}
                            >
                              <div className={cn(
                                "w-3 h-3 rounded-full mt-0.5 shrink-0 border flex items-center justify-center",
                                isActive ? "bg-sky-500 border-sky-400" : "bg-transparent border-zinc-700"
                              )}>
                                {isActive && <div className="w-1 h-1 bg-zinc-950 rounded-full" />}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className={cn("text-[10.5px] font-bold", isActive ? "text-sky-400" : "text-zinc-400")}>{cap.label}</span>
                                <span className="text-[8.5px] text-zinc-500 truncate">{cap.desc}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Parent Controller Selector for APs */}
                    {deviceRole === 'access_point' && (
                      <div className="pt-2 border-t border-zinc-800/80">
                        <IndustrialField 
                          label="Parent Controller / Gateway NAS" 
                          tooltip="Link this Access Point to its parent Core Gateway/BRAS controller for hierarchical topology and reporting."
                        >
                          <Select
                            value={parentNasId ? String(parentNasId) : 'none'}
                            onValueChange={(val) => handleParentChange(val === 'none' ? null : Number(val))}
                          >
                            <SelectTrigger className="h-8.5 bg-[#090a0d] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 rounded font-medium text-[11px] text-zinc-100">
                              <SelectValue placeholder="Standalone (No Parent Controller)" />
                            </SelectTrigger>
                            <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
                              <SelectItem value="none" className="text-[11px] text-zinc-400">Standalone (No Parent Controller)</SelectItem>
                              {nasList.filter(n => n.id !== (formData as { id?: number }).id).map(nas => (
                                <SelectItem key={nas.id} value={String(nas.id)} className="text-[11px] text-zinc-200">
                                  {nas.shortname || nas.nasname} ({nas.nasname})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </IndustrialField>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-5">
                    <IndustrialField 
                      label="Address (IP/FQDN)" 
                      error={fieldErrors.nasname}
                      tooltip="IP address or fully qualified domain name of the NAS device (e.g. 10.10.10.254 or core-router-01.local)."
                    >
                      <Input
                        placeholder="e.g., 10.10.10.254 or core-router-01.local"
                        value={formData.nasname || ''}
                        onChange={(e) => handleChange('nasname', e.target.value)}
                        className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 transition-colors rounded font-medium text-[11px] placeholder:text-zinc-500 text-zinc-100"
                      />
                    </IndustrialField>
                    <IndustrialField 
                      label="Identity (Short Name)" 
                      error={fieldErrors.shortname}
                      tooltip="A unique, short identifier for the NAS used in RADIUS logs and metrics (e.g. Router-Core-01)."
                    >
                      <Input
                        placeholder="Router-Core-01"
                        value={formData.shortname || ''}
                        onChange={(e) => handleChange('shortname', e.target.value)}
                        className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 transition-colors rounded font-medium text-[11px] placeholder:text-zinc-500 text-zinc-100"
                      />
                    </IndustrialField>
                  </div>

                  <div className="grid grid-cols-2 gap-5">
                    <IndustrialField 
                      label="Management MAC Address" 
                      tooltip="Hardware MAC address of this device (e.g. CC:2D:E0:AB:12:34). Enables DHCP lease matching and dynamic IP resolution via Parent Gateway."
                    >
                      <Input
                        placeholder="e.g. CC:2D:E0:AB:12:34"
                        value={formData.management_mac || ''}
                        onChange={(e) => handleChange('management_mac', e.target.value.toUpperCase())}
                        className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 transition-colors rounded font-mono text-[11px] placeholder:text-zinc-500 text-zinc-100 uppercase"
                      />
                    </IndustrialField>
                    <IndustrialField 
                      label="IP Resolution Strategy" 
                      tooltip="Static IP/FQDN or dynamic DHCP tracking through parent gateway router."
                    >
                      <Select
                        value={((formData.extra_data as Record<string, unknown>)?.ip_discovery_mode as string) || 'static'}
                        onValueChange={(val) => {
                          const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                          setFormData(prev => ({
                            ...prev,
                            extra_data: { ...currentExtra, ip_discovery_mode: val }
                          }));
                          setIsDirty(true);
                        }}
                      >
                        <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 rounded font-medium text-[11px] text-zinc-100">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
                          <SelectItem value="static" className="text-[11px] text-zinc-200">Static IP / FQDN</SelectItem>
                          <SelectItem value="dhcp_mac" className="text-[11px] text-zinc-200">Dynamic DHCP (MAC Tracking via Parent)</SelectItem>
                          <SelectItem value="ddns" className="text-[11px] text-zinc-200">Dynamic DNS / FQDN Resolver</SelectItem>
                        </SelectContent>
                      </Select>
                    </IndustrialField>
                  </div>

                  <div className="grid grid-cols-2 gap-5">
                    <IndustrialField 
                      label="Vendor Profile" 
                      error={fieldErrors.type}
                      tooltip="The dictionary profile matching your hardware vendor. Used for custom RADIUS attributes."
                    >
                      <div className="space-y-2">
                        <Select
                          value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                          onValueChange={(val) => handleChange('type', val)}
                        >
                          <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 rounded font-medium text-[11px] text-zinc-100">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
                            <SelectItem value="mikrotik" className="text-[11px] text-zinc-200">MikroTik RouterOS</SelectItem>
                            <SelectItem value="cisco" className="text-[11px] text-zinc-200">Cisco IOS</SelectItem>
                            <SelectItem value="ruijie" className="text-[11px] text-zinc-200">Ruijie Networks</SelectItem>
                            <SelectItem value="ubiquiti" className="text-[11px] text-zinc-200">Ubiquiti UniFi</SelectItem>
                            <SelectItem value="huawei" className="text-[11px] text-zinc-200">Huawei VRP</SelectItem>
                            <SelectItem value="aruba" className="text-[11px] text-zinc-200">ArubaOS</SelectItem>
                            <SelectItem value="juniper" className="text-[11px] text-zinc-200">Juniper Junos</SelectItem>
                            <SelectItem value="hp" className="text-[11px] text-zinc-200">HP / Aruba</SelectItem>
                            <SelectItem value="fortinet" className="text-[11px] text-zinc-200">Fortinet FortiGate</SelectItem>
                            <SelectItem value="netgear" className="text-[11px] text-zinc-200">Netgear</SelectItem>
                            <SelectItem value="tplink" className="text-[11px] text-zinc-200">TP-Link</SelectItem>
                            <SelectItem value="dlink" className="text-[11px] text-zinc-200">D-Link</SelectItem>
                            <SelectItem value="other" className="text-[11px] text-zinc-200">Other / Generic</SelectItem>
                            <SelectItem value="custom" className="border-t border-zinc-800 mt-1 text-[11px] text-zinc-200">Manual entry</SelectItem>
                          </SelectContent>
                        </Select>

                        {isCustomType && (
                          <Input
                            placeholder="Enter manual vendor type (lowercase)"
                            value={formData.type || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value.toLowerCase() }))}
                            className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 rounded font-mono text-[10px] text-sky-400"
                          />
                        )}
                      </div>
                    </IndustrialField>

                    {capabilities.includes('radius') ? (
                      <IndustrialField 
                        label="RADIUS Port"
                        tooltip="The UDP port for RADIUS authentication. Default standard is 1812."
                      >
                        <Input
                          type="number"
                          value={formData.ports || 1812}
                          onChange={(e) => handleChange('ports', Number(e.target.value))}
                          className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 rounded font-medium text-[11px] text-zinc-100"
                        />
                      </IndustrialField>
                    ) : (
                      <div className="flex flex-col justify-center p-3 rounded bg-[#0e1017] border border-zinc-800 text-zinc-400 space-y-1">
                        <span className="text-[10px] font-bold text-zinc-300">RADIUS AAA Disabled</span>
                        <span className="text-[9px] text-zinc-500 leading-tight">No shared secret required. Authentication is routed via parent gateway.</span>
                      </div>
                    )}
                  </div>

                  {capabilities.includes('radius') && (
                    <div className="grid grid-cols-2 gap-5 items-end">
                      <IndustrialField 
                        label="Shared Secret" 
                        error={fieldErrors.secret}
                        tooltip="The cryptographic secret key shared between this NAS and the RADIUS server. Must be identical on both sides."
                      >
                        <div className="relative">
                          <Input
                            type={showSecret ? "text" : "password"}
                            placeholder={isEditing ? "••••••••" : "Min. 8 characters"}
                            value={formData.secret || ''}
                            onChange={(e) => handleChange('secret', e.target.value)}
                            className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 pr-10 rounded font-medium text-[11px] text-zinc-100 placeholder:text-zinc-500"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSecret(!showSecret)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                          >
                            {showSecret ? <ViewOff size={14} /> : <View size={14} />}
                          </button>
                        </div>
                      </IndustrialField>
                      <div className="flex h-8.5 items-center pl-2">
                        <div className="flex items-center gap-3 group/cb">
                          <Checkbox
                            id="is_enabled"
                            size="sm"
                            checked={formData.is_enabled}
                            onCheckedChange={(val) => handleChange('is_enabled', Boolean(val))}
                            boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-sky-500 peer-checked:border-sky-500"
                            checkClassName="text-zinc-950 stroke-[3]"
                          />
                          <Label htmlFor="is_enabled" className="text-[11px] font-bold text-zinc-300 group-hover/cb:text-zinc-100 cursor-pointer transition-colors">Enable RADIUS service</Label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SNMP Section (Combined) */}
 <div className="border-t border-zinc-900 pt-2"></div>
 <div className="grid grid-cols-2 gap-5">
 <IndustrialField 
 label="SNMP Version"
 tooltip="SNMP version for querying system health and metrics. SNMPv3 is highly recommended for secure production environments."
 >
 <Select
 value={formData.snmp_version || 'v2c'}
 onValueChange={(val) => handleChange('snmp_version', val)}
 >
 <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
 <SelectItem value="v1" className="text-[11px] text-zinc-200">Version 1</SelectItem>
 <SelectItem value="v2c" className="text-[11px] text-zinc-200">Version 2c</SelectItem>
 <SelectItem value="v3" className="text-[11px] text-zinc-200">Version 3</SelectItem>
 </SelectContent>
 </Select>
 </IndustrialField>
 <IndustrialField 
 label="SNMP Port"
 tooltip="The UDP port used for sending SNMP query requests. The industrial standard port is 161."
 >
 <Input
 type="number"
 value={formData.snmp_port || 161}
 onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
 className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100"
 />
 </IndustrialField>
 </div>
 <div className="grid grid-cols-2 gap-5 items-end">
 <IndustrialField 
 label="Read Community"
 tooltip="SNMP v1/v2c Read-Only community password string. Standard default is usually 'public'."
 >
 <div className="relative">
 <Input
 value={formData.community || ''}
 onChange={(e) => handleChange('community', e.target.value)}
 className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 pl-10 rounded font-medium text-[11px] text-zinc-100 placeholder:text-zinc-500"
 placeholder={formData.snmp_version === 'v3' ? "Not used in v3" : "e.g., public"}
 disabled={formData.snmp_version === 'v3'}
 />
 <Password className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
 </div>
 </IndustrialField>
 <div className="flex h-8 items-center pl-2">
 <div className="flex items-center gap-3 group/cb">
 {/* [2026-05-18] engineer@sistem.id
 CHANGE : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
 REASON : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
 IMPACT : NAS Monitor check UI alignment and colors.
 REF : NOC-OPERATIONAL-REDSIGN */}
 <Checkbox
 id="is_monitored"
 size="sm"
 checked={formData.is_monitored}
 onCheckedChange={(val) => handleChange('is_monitored', Boolean(val))}
 boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
 checkClassName="text-zinc-950 stroke-[3]"
 />
 <Label htmlFor="is_monitored" className="text-[11px] font-bold text-zinc-400 group-hover/cb:text-zinc-200 cursor-pointer transition-colors">Enable health telemetry</Label>
 </div>
 </div>
 </div>

 {formData.snmp_version === 'v3' && (
 <div className="pt-4 border-t border-zinc-900">
 <div className="flex items-center gap-2 mb-5">
 <UserAccess size={14} className="text-amber-500" />
 <span className="text-[11px] font-semibold text-amber-400">SNMPv3 Security Model (USM)</span>
 </div>

 <div className="grid grid-cols-2 gap-5">
 <div className="col-span-2">
 <IndustrialField 
 label="Security Name (Username)"
 tooltip="SNMPv3 USM username/security name configured on the target NAS hardware."
 >
 <Input
 placeholder="e.g., snmp-admin"
 value={formData.snmp_security_name || ''}
 onChange={(e) => handleChange('snmp_security_name', e.target.value)}
 className="h-8 bg-zinc-950 border border-zinc-800 outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 rounded font-medium text-[11px] text-zinc-200"
 />
 </IndustrialField>
 </div>

 <IndustrialField 
 label="Authentication Protocol"
 tooltip="Hash algorithm used for authentication packets in SNMPv3. SHA is the standard recommended protocol."
 >
 <Select
 value={formData.snmp_auth_protocol || 'SHA'}
 onValueChange={(val) => handleChange('snmp_auth_protocol', val)}
 >
 <SelectTrigger className="h-8 bg-zinc-950 border border-zinc-800 outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 rounded font-medium text-[11px] text-zinc-200">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
 <SelectItem value="MD5" className="text-[11px] text-zinc-300">MD5</SelectItem>
 <SelectItem value="SHA" className="text-[11px] text-zinc-300">SHA1</SelectItem>
 <SelectItem value="SHA224" className="text-[11px] text-zinc-300">SHA-224</SelectItem>
 <SelectItem value="SHA256" className="text-[11px] text-zinc-300">SHA-256</SelectItem>
 <SelectItem value="SHA384" className="text-[11px] text-zinc-300">SHA-384</SelectItem>
 <SelectItem value="SHA512" className="text-[11px] text-zinc-300">SHA-512</SelectItem>
 </SelectContent>
 </Select>
 </IndustrialField>
 <IndustrialField 
 label="Authentication Password"
 tooltip="The secret key/password used to verify authenticity under the USM model."
 >
 <div className="relative">
 <Input
 type={showSnmpAuthPass ? "text" : "password"}
 placeholder={isEditing ? "••••••••" : "Auth Key"}
 value={formData.snmp_auth_password || ''}
 onChange={(e) => handleChange('snmp_auth_password', e.target.value)}
 className="h-8 bg-zinc-950 border border-zinc-800 outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 pr-10 rounded font-medium text-[11px] text-zinc-200"
 autoComplete="new-password"
 />
 <button
 type="button"
 onClick={() => setShowSnmpAuthPass(!showSnmpAuthPass)}
 className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
 >
 {showSnmpAuthPass ? <ViewOff size={14} /> : <View size={14} />}
 </button>
 </div>
 </IndustrialField>
 <IndustrialField 
 label="Privacy Protocol (Encryption)"
 tooltip="Symmetric encryption algorithm used to encrypt SNMPv3 packet payload. AES-128 is highly recommended."
 >
 <Select
 value={formData.snmp_priv_protocol || 'AES'}
 onValueChange={(val) => handleChange('snmp_priv_protocol', val)}
 >
 <SelectTrigger className="h-8 bg-zinc-950 border border-zinc-800 outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 rounded font-medium text-[11px] text-zinc-200">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border border-zinc-700 outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50">
 <SelectItem value="DES" className="text-[11px] text-zinc-300">DES</SelectItem>
 <SelectItem value="AES" className="text-[11px] text-zinc-300">AES-128</SelectItem>
 <SelectItem value="AES192" className="text-[11px] text-zinc-300">AES-192</SelectItem>
 <SelectItem value="AES256" className="text-[11px] text-zinc-300">AES-256</SelectItem>
 </SelectContent>
 </Select>
 </IndustrialField>
 <IndustrialField 
 label="Privacy Password"
 tooltip="The symmetric encryption key used for privacy."
 >
 <div className="relative">
 <Input
 type={showSnmpPrivPass ? "text" : "password"}
 placeholder={isEditing ? "••••••••" : "Priv Key"}
 value={formData.snmp_priv_password || ''}
 onChange={(e) => handleChange('snmp_priv_password', e.target.value)}
 className="h-8 bg-zinc-950 border border-zinc-800 outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30 pr-10 rounded font-medium text-[11px] text-zinc-200"
 autoComplete="new-password"
 />
 <button
 type="button"
 onClick={() => setShowSnmpPrivPass(!showSnmpPrivPass)}
 className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
 >
 {showSnmpPrivPass ? <ViewOff size={14} /> : <View size={14} />}
 </button>
 </div>
 </IndustrialField>
 </div>
 </div>
 )}
 </div>
 </TabPanel>

 <TabPanel value="inventory" activeTab={activeTab}>
 <div className="space-y-4 pb-6">
 <div className="grid grid-cols-2 gap-5">
 <IndustrialField 
 label="Deployment Site"
 tooltip="The physical campus site or data center branch where this NAS hardware is physically deployed."
 >
 <Select
 value={String(formData.site_id || 'null')}
 onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
 >
 <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
 <SelectItem value="null" className="text-[11px] text-zinc-200">Unassigned</SelectItem>
 {sites.map(s => <SelectItem key={s.id} value={String(s.id)} className="text-[11px] text-zinc-200">{s.name}</SelectItem>)}
 </SelectContent>
 </Select>
 </IndustrialField>
 <IndustrialField 
 label="Rack Location"
 tooltip="The physical cabinet/rack unit inside the server room housing this hardware."
 >
 <Select
 value={String(formData.rack_id || 'null')}
 onValueChange={(val) => handleChange('rack_id', val === 'null' ? null : Number(val))}
 >
 <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
 <SelectItem value="null" className="text-[11px] text-zinc-200">Unassigned</SelectItem>
 {racks.filter((r) => !formData.site_id || r.site_id === formData.site_id).map((r) => (
 <SelectItem key={r.id} value={String(r.id)} className="text-[11px] text-zinc-200">{r.name}</SelectItem>
 ))}
 </SelectContent>
 </Select>
 </IndustrialField>
 </div>

 <div className="grid grid-cols-2 gap-5">
 <IndustrialField 
 label="Room / Zone"
 tooltip="The specific network closet room or logical firewall/distribution zone."
 >
 <Select
 value={String(formData.room_id || 'null')}
 onValueChange={(val) => handleChange('room_id', val === 'null' ? null : Number(val))}
 >
 <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
 <SelectItem value="null" className="text-[11px] text-zinc-200">Unassigned</SelectItem>
 {rooms.map((rm) => <SelectItem key={rm.id} value={String(rm.id)} className="text-[11px] text-zinc-200">{rm.name}</SelectItem>)}
 </SelectContent>
 </Select>
 </IndustrialField>
 <IndustrialField 
 label="Operational Role (Description)"
 tooltip="Descriptive note outlining the primary role of this device (e.g. Core Gateway, Branch Distribution AP)."
 >
 <Input
 placeholder="e.g. Core Gateway, Branch AP, etc."
 value={formData.description || ''}
 onChange={(e) => handleChange('description', e.target.value)}
 className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100 placeholder:text-zinc-500"
 />
 </IndustrialField>
 </div>

 <div className="grid grid-cols-2 gap-5">
 <IndustrialField 
 label="Rack Position (U)"
 tooltip="The precise vertical server Rack Unit slot where this device is installed (commonly 1 to 48)."
 >
 <Input
 type="number"
 min={1}
 max={48}
 placeholder="1-48"
 value={formData.rack_position || ''}
 onChange={(e) => handleChange('rack_position', e.target.value ? Number(e.target.value) : null)}
 className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100"
 />
 </IndustrialField>
 <IndustrialField 
 label="Rack Face"
 tooltip="Indicates whether the primary ports/control panel face the front or the rear of the network rack."
 >
 <Select
 value={formData.rack_face || 'front'}
 onValueChange={(val) => handleChange('rack_face', val)}
 >
 <SelectTrigger className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100">
 <SelectValue />
 </SelectTrigger>
 <SelectContent className="bg-[#12141d] border border-zinc-700/80 shadow-2xl">
 <SelectItem value="front" className="text-[11px] text-zinc-200">Front</SelectItem>
 <SelectItem value="rear" className="text-[11px] text-zinc-200">Rear</SelectItem>
 </SelectContent>
 </Select>
 </IndustrialField>
 </div>

 <div className="grid grid-cols-1 gap-5">
 <IndustrialField 
 label="Network Aliases"
 tooltip="A comma-separated list of secondary IP addresses or management MAC addresses mapped to this device."
 >
 <Input
 placeholder="Comma separated IP/MAC..."
 value={formData.aliases ? formData.aliases.join(', ') : ''}
 onChange={(e) => handleChange('aliases', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
 className="h-8.5 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-emerald-500/70 focus:ring-1 focus:ring-emerald-500/30 rounded font-medium text-[11px] text-zinc-100 placeholder:text-zinc-500"
 />
 </IndustrialField>
 </div>

 <IndustrialField 
 label="Administrative Notes"
 tooltip="General administrative commentary, hardware revisions, or manual notes for engineers."
 >
 <textarea
 placeholder="Hardware revision, maintenance history, or operational notes..."
 value={formData.comment || ''}
 onChange={(e) => handleChange('comment', e.target.value)}
 className="w-full h-24 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/30 outline-none p-3 rounded font-medium text-[11px] text-zinc-100 placeholder:text-zinc-500 resize-none custom-scrollbar"
 />
 </IndustrialField>
 </div>
 </TabPanel>
 </div>

 {/* Action Buttons */}
 <div className="flex h-[56px] items-center justify-end gap-3 border-t border-zinc-800/80 bg-[#0d0e12] px-5">
 <Button
 onClick={handleClose}
 disabled={isSubmitting}
 className="h-8.5 rounded border border-zinc-800 bg-zinc-900 px-4 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30"
 >
 Cancel
 </Button>
 <Button
 onClick={() => handleAction(false)}
 isLoading={isSubmitting}
 className="h-8.5 rounded bg-sky-500 hover:bg-sky-400 active:bg-sky-600 px-5 text-[11px] font-semibold text-zinc-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 shadow-sm"
 >
 {isEditing ? 'Save changes' : 'Add NAS registry'}
 </Button>
 </div>
 </div>
 </div>
 </DialogContent>
 </Dialog>
 );
}
