// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Restore NAS validation and payload semantics without restoring the removed Device-role UI.
// REASON      : Optional MACs and shared secrets bypassed contract checks, inactive SNMPv3 fields blocked submit, and submit rewrote the poller flag.
// RISK        : Incorrect registration values can reject FastAPI requests or enable unintended Rust SNMP polling.
// MITIGATION  : Limit changes to client validation and payload normalization covered by focused regression tests.
// TESTING     : Focused Vitest, frontend type-check, and touched-path ESLint required before completion.
// APPROVAL    : Pending repository review.
// REF         : NAS-FORM-CONTRACT-2026-09-08

// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the operator-facing device-role selector and focus the NAS profile on services and parent topology.
// REASON  : Device role is no longer a registration choice; service capabilities and parent association remain operational controls.
// IMPACT  : NAS registration modal presentation and accessibility only; persisted role metadata and payload compatibility remain unchanged.
// REF     : NAS-ROLE-REMOVAL-2026-09-21

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Stop collecting RADIUS UDP 1812 as interface count and use one labeled control per service toggle.
// REASON  : The backend ports field represents physical interfaces, while nested click handlers duplicated checkbox activation.
// IMPACT  : Add/Edit NAS payload accuracy, service-toggle semantics, and mobile dialog reachability.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Preserve explicit service capabilities across role changes and require credentials for v2c-to-v3 transitions.
// REASON      : Topology metadata rewrote RADIUS/monitoring intent, while edited devices could submit incomplete new SNMPv3 security settings.
// RISK        : Incorrect capability or credential handling can interrupt AAA and telemetry collection.
// MITIGATION  : Role now updates metadata only; direct service controls remain authoritative and regression tested.
// TESTING     : Focused registration-modal Vitest coverage plus full frontend validation before deployment.
// APPROVAL    : Pending repository review.
// REF         : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
// ============================================================

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt accessible shared tabs and clarify NAS editor hierarchy and responsive role selection.
// REASON  : Visual-only tabs and compressed three-column controls impaired keyboard and narrow-screen use.
// IMPACT  : NAS create/edit modal presentation and navigation only.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make role, capability, and form-field state explicit in the NAS editor.
// REASON  : Low-signal selected states and unassociated help controls made the dense registration form harder to scan and navigate.
// IMPACT  : NAS editor visual hierarchy, keyboard navigation, and screen-reader labeling only.
// REF     : NAS-REGISTRATION-UI-POLISH-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize NAS registration modal actions, selection states, and focus treatment.
// REASON  : Blue was used for generic form selections and the submit action instead of the shared neutral action token.
// IMPACT  : Modal presentation and keyboard focus only; validation, form state, and submit behavior remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-08-18] Antigravity
// CHANGE : Dynamically hide all sub-fields and configuration parameters when services (RADIUS, SNMP, Flow/IPFIX) are unselected/disabled.
// REASON : Prevent visual clutter and form confusion by only revealing inputs for actively selected capabilities.
// IMPACT : NasRegistrationModal form layout, service posture blocks, conditional rendering, and clean NOC UX.
// REF : NAS-MODAL-CONDITIONAL-SERVICE-HIDING-2026-08-18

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
import { NasTabBar } from './NasTabBar';
import {
  Warning,
  Close,
  UserAccess,
  Workspace,
  Information,
  View,
  ViewOff,
  BareMetalServer,
  Password,
  Network_2,
  Checkmark,
} from '@/lib/icons/carbon';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { NasCreate, Site } from '@/types';

interface IndustrialFieldProps {
  label: string;
  fieldId?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  tooltip?: string;
}

const IndustrialField = ({ label, fieldId, error, required, children, className, tooltip }: IndustrialFieldProps) => {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-center justify-between px-0.5 min-h-[16px]">
        <div className="flex items-center gap-1.5">
          <label htmlFor={fieldId} className="flex items-center gap-1 text-[11px] font-semibold tracking-tight text-foreground-secondary">
            <span>{label}</span>
            {required && <span aria-hidden="true" className="text-rose-400 font-bold leading-none">*</span>}
          </label>
          {tooltip && (
            <InfoTooltip content={tooltip}>
              <button
                type="button"
                aria-label={`More information about ${label}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Information size={13} aria-hidden="true" />
              </button>
            </InfoTooltip>
          )}
        </div>
      </div>
      <div className="relative group/field">
        {children}
      </div>
      {error && (
        <div className="flex items-center gap-1 px-0.5 mt-0.5 text-rose-400">
          <Warning size={12} className="shrink-0" />
          <p className="text-[10px] font-medium leading-tight">
            {error}
          </p>
        </div>
      )}
    </div>
  );
};

import type { Rack, Room } from '../nas-inventory.types';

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
  const editIdentity = (initialData as NasCreate & { id?: number }).id ?? initialData.nasname;
  const resetKey = isEditing ? `edit:${editIdentity}` : 'create';
  const lastResetKeyRef = React.useRef<string | null>(null);

  // Keep persisted device role metadata for existing payload compatibility; operators control capabilities directly.
  const extra = (formData.extra_data as Record<string, unknown>) || {};
  const deviceRole = (extra.device_role as 'core_nas' | 'access_point' | 'switch') || 'core_nas';
  const capabilities: ('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[] = Array.isArray(extra.capabilities)
    ? (extra.capabilities as ('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[])
    : (formData.is_monitored 
        ? ['icmp', 'snmp', 'radius', 'dns'] 
        : (deviceRole === 'access_point' ? ['icmp'] : ['icmp', 'radius', 'dns']));
  const parentNasId = typeof extra.parent_nas_id === 'number' ? extra.parent_nas_id : null;
  const ipDiscoveryMode = ((extra.ip_discovery_mode as string) || 'static') as 'static' | 'dhcp_mac' | 'ddns';

  // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Reset form state once per modal-open/entity lifecycle instead of per initialData object identity.
  // REASON  : Parent realtime rerenders recreated create defaults and silently erased dirty operator input.
  // IMPACT  : NAS create/edit form data-loss prevention and deterministic reopen behavior.
  // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
  React.useEffect(() => {
    if (!isOpen) {
      lastResetKeyRef.current = null;
      return;
    }
    if (lastResetKeyRef.current === resetKey) return;
    lastResetKeyRef.current = resetKey;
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
  }, [initialData, isOpen, isEditing, resetKey, setActiveTab]);

  const isRadiusActive = capabilities.includes('radius') && Boolean(formData.is_enabled);
  const capabilitySummary = `${capabilities.length} of 5 service modules selected`;

  const handleChange = (key: keyof NasCreate, value: unknown) => {
    if (key === 'type' && value === 'custom') {
      setIsCustomType(true);
      setFormData(prev => ({ ...prev, type: '' }));
      setIsDirty(true);
      return;
    } else if (key === 'type') {
      setIsCustomType(false);
    }
    if (fieldErrors[key]) {
      setFieldErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (key === 'is_enabled' && !value && fieldErrors.secret) {
      setFieldErrors(prev => {
        const next = { ...prev };
        delete next.secret;
        return next;
      });
    }
    setFormData(prev => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const toggleCapability = (cap: 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns') => {
    const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
    const currentCaps = [...capabilities];
    const exists = currentCaps.includes(cap);
    let nextCaps: ('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[];
    
    if (exists) {
      // Prevent unchecking all services (keep at least icmp)
      if (currentCaps.length === 1 && currentCaps[0] === cap) return;
      nextCaps = currentCaps.filter(c => c !== cap);
    } else {
      nextCaps = [...currentCaps, cap];
    }

    if (!nextCaps.includes('radius') && fieldErrors.secret) {
      setFieldErrors(prev => {
        const next = { ...prev };
        delete next.secret;
        return next;
      });
    }

    setFormData(prev => ({
      ...prev,
      is_enabled: nextCaps.includes('radius'),
      is_monitored: cap === 'snmp' ? !exists : prev.is_monitored,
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
    if (isSubmitting) return;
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

  const formatMacInput = (raw: string): string => {
    const clean = raw.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 12);
    const parts = clean.match(/.{1,2}/g);
    return parts ? parts.join(':') : clean;
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (ipDiscoveryMode !== 'dhcp_mac') {
      if (!formData.nasname?.trim()) errors.nasname = "IP/FQDN required";
    }
    if (!formData.shortname?.trim()) errors.shortname = "Identity required";
    else if (formData.shortname && !/^[a-zA-Z0-9 _.\-]+$/.test(formData.shortname)) {
      errors.shortname = "Letters, numbers, spaces, dots, underscores, dashes only";
    }

    const managementMac = formData.management_mac?.trim();
    if (ipDiscoveryMode === 'dhcp_mac' && !managementMac) {
      errors.management_mac = "MAC address required for Dynamic DHCP tracking";
    } else if (managementMac && !/^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/.test(managementMac)) {
      errors.management_mac = "Invalid MAC format (e.g. CC:2D:E0:AB:12:34)";
    }

    const secret = formData.secret?.trim() ?? '';
    if (isRadiusActive && !isEditing && !secret) {
      errors.secret = "Secret required when RADIUS AAA service is enabled";
    } else if (secret.length > 0 && secret.length < 8) {
      errors.secret = "Shared secret must be at least 8 characters long.";
    } else if (secret.length > 64) {
      errors.secret = "Shared secret is too long (max 64).";
    } else if (secret && (!/[A-Za-z]/.test(secret) || !/[0-9]/.test(secret))) {
      errors.secret = "Shared secret must contain at least one letter and one digit.";
    }
    if (!formData.type?.trim()) errors.type = "Vendor profile required";

    // Validate SNMPv3 credentials only when the configured poller is actually enabled.
    if (capabilities.includes('snmp') && formData.is_monitored && formData.snmp_version === 'v3') {
      if (!formData.snmp_security_name?.trim()) errors.snmp_security_name = "Security Name required";
      const requiresNewV3Credentials = !isEditing || initialData.snmp_version !== 'v3';
      if (requiresNewV3Credentials && !formData.snmp_auth_password?.trim()) errors.snmp_auth_password = "Auth Password required";
      if (requiresNewV3Credentials && !formData.snmp_priv_password?.trim()) errors.snmp_priv_password = "Privacy Password required";
    }
    
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAction = async (applyOnly = false) => {
    if (isSubmitting) return;
    if (!validate()) {
      setFormError('Please fill in the required fields highlighted below.');
      return;
    }
    setFormError('');
    try {
      const payload = { ...formData };
      if (!isRadiusActive && !payload.secret) {
        delete (payload as { secret?: unknown }).secret;
      }
      if (payload.snmp_version === 'v3') {
        if (!payload.snmp_auth_protocol) payload.snmp_auth_protocol = 'SHA';
        if (!payload.snmp_priv_protocol) payload.snmp_priv_protocol = 'AES';
      }

      if (payload.management_mac) {
        payload.management_mac = payload.management_mac.trim().toUpperCase().replace(/-/g, ':');
      }

      // Dynamic DHCP fallback address
      if (ipDiscoveryMode === 'dhcp_mac' && !payload.nasname?.trim()) {
        payload.nasname = '0.0.0.0';
      }

      payload.is_monitored = capabilities.includes('snmp') && Boolean(formData.is_monitored);

      // Ensure extra_data contains capabilities, device_role, parent_nas_id, and ip_discovery_mode
      const currentExtra = (payload.extra_data as Record<string, unknown>) || {};
      payload.extra_data = {
        ...currentExtra,
        device_role: deviceRole,
        capabilities,
        parent_nas_id: parentNasId,
        ip_discovery_mode: ipDiscoveryMode,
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

  const coreTabHasErrors = Boolean(
    fieldErrors.nasname
    || fieldErrors.management_mac
    || fieldErrors.shortname
    || fieldErrors.secret
    || fieldErrors.type
    || fieldErrors.snmp_security_name
    || fieldErrors.snmp_auth_password
    || fieldErrors.snmp_priv_password,
  );
  const navTabs = [
    { id: 'core', label: 'Services & Telemetry', icon: <UserAccess size={14} />, hasError: coreTabHasErrors },
    { id: 'inventory', label: 'Deployment Info', icon: <Workspace size={14} /> }
  ];

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
       <DialogContent aria-busy={isSubmitting} className="nas-workspace flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border border-border bg-surface-0 p-0 shadow-panel-soft [&>button]:hidden sm:my-6 sm:h-[min(780px,calc(100dvh-48px))] sm:w-[calc(100vw-32px)] lg:w-[860px]">
        <DialogTitle className="sr-only">
          {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add New NAS Registry'}
        </DialogTitle>
        {/* Header Bar */}
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-0 px-5 py-3 select-none">
           <div className="flex min-w-0 items-center gap-2.5">
            <div className={cn(
              "w-6 h-6 flex items-center justify-center rounded border",
               isEditing ? "bg-surface-highlight text-foreground border-border-strong" : "bg-surface-1 text-muted-foreground border-border"
            )}>
              <BareMetalServer size={14} />
            </div>
             <span className="truncate text-[16px] font-semibold tracking-tight text-foreground">
              {isEditing ? `Edit NAS: ${formData.shortname || formData.nasname}` : 'Add new NAS registry'}
            </span>
          </div>
          <div className="flex items-center gap-1">
             <DialogClose disabled={isSubmitting} aria-label="Close NAS editor" className="flex h-9 w-9 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
              <Close size={15} />
            </DialogClose>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <NasTabBar
            tabs={navTabs}
            activeTab={activeTab}
            onChange={setActiveTab}
            label="NAS editor sections"
            disabled={isSubmitting}
          />

          {/* Content Area */}
           <div className="flex-1 bg-surface-0 flex flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 custom-scrollbar">
              {formError && (
                <div role="alert" className="mb-4 flex items-center gap-3 border border-rose-500/20 bg-rose-500/5 p-3">
                  <Warning size={16} className="text-rose-500 shrink-0" />
                  <span className="text-[10px] font-bold text-rose-500 tracking-tight">{formError}</span>
                </div>
              )}

              <TabPanel value="core" activeTab={activeTab}>
                <div className="space-y-4 pb-6">

                  {/* Service Capabilities & Parent Controller */}
                  <section aria-labelledby="nas-services-heading" className="space-y-4 border border-border bg-surface-1 p-3.5">
                    <div className="flex items-start justify-between gap-3 border-b border-border pb-2">
                      <div className="min-w-0">
                        <h3 id="nas-services-heading" className="text-[12px] font-semibold tracking-tight text-foreground">Service capabilities</h3>
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted-foreground">
                          Choose the service modules this node should expose and monitor.
                        </p>
                      </div>
                         <span aria-live="polite" className="shrink-0 border border-border-strong bg-surface-highlight px-2 py-1 text-[9px] font-mono font-semibold text-foreground-secondary">
                        {capabilitySummary}
                      </span>
                    </div>

                    {/* Active Capability Toggles */}
                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-5">
                        {[
                          { id: 'icmp', label: 'ICMP Ping', desc: 'Reachability baseline' },
                          { id: 'radius', label: 'RADIUS AAA', desc: 'Auth & Accounting' },
                          { id: 'snmp', label: 'SNMP Poller', desc: 'CPU/RAM/Ports' },
                          { id: 'flow', label: 'Flow Engine', desc: 'IPFIX/NetFlow' },
                          { id: 'dns', label: 'DNS Tracker', desc: 'L7 Query Forensic' },
                        ].map(cap => {
                          const isActive = capabilities.includes(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns');
                          return (
                            <button
                              key={cap.id}
                              type="button"
                              aria-pressed={isActive}
                              aria-label={`${cap.label}: ${isActive ? 'Selected' : 'Not selected'}`}
                              onClick={() => toggleCapability(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns')}
                              className={cn(
                                 "flex min-h-[68px] items-start justify-between gap-2 rounded-none border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                                isActive
                                    ? "border-border-strong bg-surface-highlight text-foreground"
                                    : "border-border bg-surface-0 text-muted-foreground hover:border-border-strong hover:text-foreground"
                              )}
                            >
                              <div className="flex min-w-0 items-start gap-2">
                                <span className={cn(
                                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border",
                                   isActive ? "border-border-strong bg-surface-2 text-foreground" : "border-border bg-transparent text-muted-foreground"
                                )}>
                                  {isActive && <Checkmark size={11} aria-hidden="true" />}
                                </span>
                                <span className="flex min-w-0 flex-col">
                                  <span className={cn("text-[10.5px] font-bold", isActive ? "text-foreground" : "text-muted-foreground")}>{cap.label}</span>
                                  <span className="text-[10px] leading-snug text-muted-foreground">{cap.desc}</span>
                                </span>
                              </div>
                              <span className={cn(
                                "shrink-0 pt-0.5 text-[8.5px] font-mono",
                                 isActive ? "text-foreground-secondary" : "text-muted-foreground"
                              )}>
                                {isActive ? 'Selected' : 'Off'}
                              </span>
                            </button>
                          );
                        })}
                    </div>

                    {/* Parent Controller Selector */}
                     <div className="space-y-2 border-t border-border pt-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-[11px] font-semibold tracking-tight text-foreground-secondary">Parent controller</h4>
                          <p id="parent-nas-help" className="mt-0.5 text-[9px] leading-relaxed text-muted-foreground">
                            Link this NAS to the upstream gateway that manages its topology or DHCP leases.
                          </p>
                        </div>
                        <span className="shrink-0 pt-0.5 text-[9px] font-mono text-muted-foreground">
                          {parentNasId ? 'Linked' : 'Standalone'}
                        </span>
                      </div>
                      <IndustrialField
                        fieldId="parent-nas"
                        label="Parent Controller / Gateway NAS"
                        tooltip="Upstream gateway or BRAS router managing this node and its DHCP leases."
                      >
                        <Select
                          value={parentNasId ? String(parentNasId) : 'none'}
                          onValueChange={(val) => handleParentChange(val === 'none' ? null : Number(val))}
                        >
                          <SelectTrigger
                            id="parent-nas"
                            aria-describedby="parent-nas-help"
                            className="h-8.5 bg-surface-0 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-medium text-[11px] text-foreground"
                          >
                            <SelectValue placeholder="Standalone / no parent controller" />
                          </SelectTrigger>
                           <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                             <SelectItem value="none" className="text-[11px] text-muted-foreground">Standalone / no parent controller</SelectItem>
                            {nasList.filter(n => n.id !== (formData as { id?: number }).id).map(nas => (
                              <SelectItem key={nas.id} value={String(nas.id)} className="text-[11px] text-foreground-secondary">
                                {nas.shortname || nas.nasname} ({nas.nasname})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </IndustrialField>
                    </div>
                  </section>

                  {/* Network Identity & IP Resolution */}
                  <section aria-labelledby="nas-network-heading" className="space-y-4 border border-border bg-surface-1 p-3.5">
                    <div className="flex items-start justify-between gap-3 border-b border-border pb-2">
                      <div>
                        <h3 id="nas-network-heading" className="text-[12px] font-semibold tracking-tight text-foreground">Network identity</h3>
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted-foreground">
                          Define how the platform reaches and identifies this node.
                        </p>
                      </div>
                      <span className="shrink-0 pt-0.5 text-[9px] font-mono text-muted-foreground">Core identity</span>
                    </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                    <IndustrialField 
                      label="IP Resolution Strategy" 
                      fieldId="ip-discovery-mode"
                      tooltip="Network IP address resolution method for this device."
                    >
                      <Select
                        value={ipDiscoveryMode}
                        onValueChange={(val) => {
                          const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                          setFormData(prev => ({
                            ...prev,
                            extra_data: {
                              ...currentExtra,
                              ip_discovery_mode: val,
                            }
                          }));
                          setIsDirty(true);
                        }}
                      >
                        <SelectTrigger id="ip-discovery-mode" className="h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-medium text-[11px] text-foreground">
                          <SelectValue />
                        </SelectTrigger>
                               <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                                 <SelectItem value="static" className="text-[11px] text-foreground-secondary">Static IP / FQDN</SelectItem>
                                 <SelectItem value="dhcp_mac" className="text-[11px] text-foreground-secondary">Dynamic DHCP (MAC Tracking via Parent)</SelectItem>
                                 <SelectItem value="ddns" className="text-[11px] text-foreground-secondary">Dynamic DNS / FQDN Resolver</SelectItem>
                        </SelectContent>
                      </Select>
                    </IndustrialField>

                    <IndustrialField 
                      label={
                        ipDiscoveryMode === 'dhcp_mac' 
                          ? "Fallback IP (Optional for DHCP)" 
                          : ipDiscoveryMode === 'ddns' 
                            ? "Dynamic DNS / FQDN Domain" 
                            : "Static Address (IP / FQDN)"
                      } 
                      fieldId="nas-address"
                      required={ipDiscoveryMode !== 'dhcp_mac'}
                      error={fieldErrors.nasname}
                      tooltip={
                        ipDiscoveryMode === 'dhcp_mac'
                          ? "Optional static fallback IP if DHCP lease has not yet synchronized."
                          : "IP address or FQDN hostname for communication."
                      }
                    >
                      <Input
                        id="nas-address"
                        placeholder={
                          ipDiscoveryMode === 'dhcp_mac'
                            ? "e.g. 192.168.88.1 (Dynamic lease fallback)"
                            : ipDiscoveryMode === 'ddns'
                              ? "e.g. branch-ap-01.dynvpn.net"
                              : "e.g. 10.10.10.254 or router-core.local"
                        }
                        value={formData.nasname || ''}
                        onChange={(e) => handleChange('nasname', e.target.value)}
                        className={cn(
                          "h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring transition-colors rounded-none font-medium text-[11px] placeholder:text-muted-foreground text-foreground",
                          fieldErrors.nasname && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                        )}
                      />
                    </IndustrialField>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <IndustrialField 
                      label="Identity (Short Name)" 
                      fieldId="nas-shortname"
                      required
                      error={fieldErrors.shortname}
                      tooltip="Short identifier used in logs and metrics."
                    >
                      <Input
                        id="nas-shortname"
                        placeholder="Router-Core-01"
                        value={formData.shortname || ''}
                        onChange={(e) => handleChange('shortname', e.target.value)}
                        className={cn(
                          "h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring transition-colors rounded-none font-medium text-[11px] placeholder:text-muted-foreground text-foreground",
                          fieldErrors.shortname && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                        )}
                      />
                    </IndustrialField>

                    <IndustrialField 
                      label="Management MAC Address" 
                      fieldId="management-mac"
                      required={ipDiscoveryMode === 'dhcp_mac'}
                      error={fieldErrors.management_mac}
                      tooltip="Physical hardware MAC address for dynamic DHCP lease and ARP mapping."
                    >
                      <Input
                        id="management-mac"
                        placeholder="e.g. CC:2D:E0:AB:12:34"
                        value={formData.management_mac || ''}
                        onChange={(e) => {
                          const formatted = formatMacInput(e.target.value);
                          handleChange('management_mac', formatted);
                        }}
                        maxLength={17}
                        className={cn(
                          "h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring transition-colors rounded-none font-mono text-[11px] placeholder:text-muted-foreground text-foreground uppercase",
                          fieldErrors.management_mac && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                        )}
                      />
                    </IndustrialField>
                  </div>

                  {/* Dynamic DHCP Status Strip */}
                  {ipDiscoveryMode === 'dhcp_mac' && (
                     <div className="flex items-center justify-between gap-3 rounded-none border border-sky-500/30 bg-surface-0 p-3">
                      <div className="flex items-center gap-2.5">
                        <Network_2 size={16} className="text-sky-400 shrink-0" />
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-sky-400">Dynamic DHCP &amp; MAC Lease Tracking Active</span>
                          <span className="text-[10px] text-muted-foreground">IP address dynamically synchronized via Parent Gateway DHCP table using management MAC address.</span>
                        </div>
                      </div>
                      <span className="text-[9.5px] font-mono font-bold text-sky-300 bg-sky-500/10 px-2 py-0.5 rounded border border-sky-500/30 shrink-0">
                        {parentNasId ? (nasList.find(n => n.id === parentNasId)?.shortname || nasList.find(n => n.id === parentNasId)?.nasname || `Via Gateway #${parentNasId}`) : 'Auto ARP/Subnet'}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <IndustrialField 
                      label="Vendor Profile" 
                      fieldId="vendor-profile"
                      required
                      error={fieldErrors.type}
                      tooltip="Hardware vendor dictionary profile."
                    >
                      <div className="space-y-2">
                        <Select
                          value={isCustomType ? 'custom' : (formData.type || 'mikrotik')}
                          onValueChange={(val) => handleChange('type', val)}
                        >
                          <SelectTrigger id="vendor-profile" className={cn(
                            "h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-medium text-[11px] text-foreground",
                            fieldErrors.type && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                          )}>
                            <SelectValue />
                          </SelectTrigger>
                             <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                             <SelectItem value="mikrotik" className="text-[11px] text-foreground-secondary">MikroTik RouterOS</SelectItem>
                             <SelectItem value="cisco" className="text-[11px] text-foreground-secondary">Cisco IOS</SelectItem>
                             <SelectItem value="ruijie" className="text-[11px] text-foreground-secondary">Ruijie Networks</SelectItem>
                             <SelectItem value="ubiquiti" className="text-[11px] text-foreground-secondary">Ubiquiti UniFi</SelectItem>
                             <SelectItem value="huawei" className="text-[11px] text-foreground-secondary">Huawei VRP</SelectItem>
                             <SelectItem value="aruba" className="text-[11px] text-foreground-secondary">ArubaOS</SelectItem>
                             <SelectItem value="juniper" className="text-[11px] text-foreground-secondary">Juniper Junos</SelectItem>
                             <SelectItem value="hp" className="text-[11px] text-foreground-secondary">HP / Aruba</SelectItem>
                             <SelectItem value="fortinet" className="text-[11px] text-foreground-secondary">Fortinet FortiGate</SelectItem>
                             <SelectItem value="netgear" className="text-[11px] text-foreground-secondary">Netgear</SelectItem>
                             <SelectItem value="tplink" className="text-[11px] text-foreground-secondary">TP-Link</SelectItem>
                             <SelectItem value="dlink" className="text-[11px] text-foreground-secondary">D-Link</SelectItem>
                             <SelectItem value="other" className="text-[11px] text-foreground-secondary">Other / Generic</SelectItem>
                             <SelectItem value="custom" className="mt-1 border-t border-border text-[11px] text-foreground-secondary">Manual entry</SelectItem>
                          </SelectContent>
                        </Select>

                        {isCustomType && (
                          <Input
                            id="custom-vendor"
                            placeholder="Enter manual vendor type (lowercase)"
                            value={formData.type || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value.toLowerCase() }))}
                            className="h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-mono text-[10px] text-foreground"
                          />
                        )}
                      </div>
                    </IndustrialField>

                    <aside aria-label="Service activation guidance" className="flex flex-col justify-center gap-1 rounded-none border border-border bg-surface-0 px-3 py-2 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-bold text-sky-200">
                        <Information size={13} aria-hidden="true" />
                        Service activation posture
                      </span>
                      <span className="text-[10px] leading-normal text-muted-foreground">
                        Select a service module above to reveal its configuration. Disabled modules stay out of the form.
                      </span>
                    </aside>
                  </div>

                  </section>

                  {/* RADIUS AAA Service Block */}
                  {capabilities.includes('radius') && (
                    <div role="group" aria-labelledby="radius-service-label" className="space-y-3 rounded border border-border bg-surface-1 p-3">
                      <div className="flex items-center justify-between select-none">
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            id="is_enabled"
                            size="sm"
                            checked={Boolean(formData.is_enabled)}
                            onCheckedChange={(val) => handleChange('is_enabled', Boolean(val))}
                            aria-describedby="radius-service-state"
                            boxClassName="rounded-none border-border-strong bg-surface-0 peer-checked:border-action-primary peer-checked:bg-action-primary"
                             checkClassName="text-action-primary-foreground stroke-[3]"
                          />
                          <div className="flex flex-col">
                            <Label id="radius-service-label" htmlFor="is_enabled" className="cursor-pointer text-[11px] font-semibold text-foreground">
                              Enable RADIUS AAA Service
                            </Label>
                            <span id="radius-service-state" className="text-[9.5px] text-muted-foreground">
                              {formData.is_enabled ? 'Active authentication and accounting listener' : 'Bypass RADIUS (monitoring only)'}
                            </span>
                          </div>
                        </div>
                        <span role="status" aria-live="polite" className={cn(
                          "inline-flex items-center gap-1.5 border px-2 py-1 text-[9px] font-mono font-bold",
                           formData.is_enabled ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-surface-1 border-border text-muted-foreground"
                        )}>
                          {formData.is_enabled ? <Checkmark size={11} aria-hidden="true" /> : <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" aria-hidden="true" />}
                          {formData.is_enabled ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* ONLY SHOWN WHEN RADIUS IS ENABLED */}
                      {Boolean(formData.is_enabled) && (
                         <div className="grid grid-cols-1 gap-4 border-t border-border pt-2">
                          <IndustrialField 
                            label="Shared Secret" 
                            fieldId="radius-secret"
                            required={!isEditing}
                            error={fieldErrors.secret}
                            tooltip="RADIUS shared secret (RFC 2865)."
                          >
                            <div className="relative">
                              <Input
                                id="radius-secret"
                                type={showSecret ? "text" : "password"}
                                placeholder={isEditing ? "••••••••" : "Min. 8 characters"}
                                value={formData.secret || ''}
                                onChange={(e) => handleChange('secret', e.target.value)}
                                className={cn(
                                  "h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring pr-10 rounded-none font-medium text-[11px] text-foreground placeholder:text-muted-foreground transition-colors",
                                  fieldErrors.secret && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                                )}
                                autoComplete="new-password"
                              />
                              <button
                                type="button"
                                onClick={() => setShowSecret(!showSecret)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-none p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title={showSecret ? "Hide secret" : "Show secret"}
                                aria-label={showSecret ? "Hide secret" : "Show secret"}
                              >
                                {showSecret ? <ViewOff size={14} /> : <View size={14} />}
                              </button>
                            </div>
                          </IndustrialField>
                        </div>
                      )}
                    </div>
                  )}

                  {/* SNMP Telemetry Service Block */}
                  {capabilities.includes('snmp') && (
                    <div className="space-y-3 rounded-none border border-border bg-surface-0 p-3">
                      <div className="flex items-center justify-between select-none">
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            id="is_monitored"
                            size="sm"
                            checked={Boolean(formData.is_monitored)}
                            onCheckedChange={(val) => handleChange('is_monitored', Boolean(val))}
                            boxClassName="rounded-none border-border-strong bg-surface-0 peer-checked:border-action-primary peer-checked:bg-action-primary"
                            checkClassName="text-action-primary-foreground stroke-[3]"
                          />
                          <div className="flex flex-col">
                            <Label htmlFor="is_monitored" className="cursor-pointer text-[11px] font-semibold text-foreground">
                              Enable SNMP Poller &amp; Health Telemetry
                            </Label>
                            <span className="text-[10px] text-muted-foreground">
                              {formData.is_monitored ? 'Active CPU, Memory, and interface polling' : 'SNMP polling disabled'}
                            </span>
                          </div>
                        </div>
                        <span className={cn(
                          "text-[9px] font-mono font-bold px-2 py-0.5 rounded border uppercase",
                           formData.is_monitored ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-surface-1 border-border text-muted-foreground"
                        )}>
                          {formData.is_monitored ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* ONLY SHOWN WHEN SNMP TELEMETRY IS ENABLED */}
                      {Boolean(formData.is_monitored) && (
                         <div className="space-y-4 border-t border-border pt-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <IndustrialField 
                              label="SNMP Version"
                              tooltip="SNMP protocol version."
                            >
                              <Select
                                value={formData.snmp_version || 'v2c'}
                                onValueChange={(val) => handleChange('snmp_version', val)}
                              >
                                <SelectTrigger aria-label="SNMP Version" className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
                                  <SelectValue />
                                </SelectTrigger>
                                   <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                                   <SelectItem value="v1" className="text-[11px] text-foreground-secondary">Version 1</SelectItem>
                                   <SelectItem value="v2c" className="text-[11px] text-foreground-secondary">Version 2c</SelectItem>
                                   <SelectItem value="v3" className="text-[11px] text-foreground-secondary">Version 3</SelectItem>
                                </SelectContent>
                              </Select>
                            </IndustrialField>

                            <IndustrialField 
                              label="SNMP Port" 
                              tooltip="SNMP query UDP port (default 161)."
                            >
                              <Input
                                type="number"
                                value={formData.snmp_port || 161}
                                onChange={(e) => handleChange('snmp_port', Number(e.target.value))}
                                className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
                              />
                            </IndustrialField>
                          </div>

                          {formData.snmp_version !== 'v3' && (
                            <IndustrialField 
                              label="Read Community"
                              tooltip="SNMP read community string."
                            >
                              <div className="relative">
                                <Input
                                  value={formData.community || ''}
                                  onChange={(e) => handleChange('community', e.target.value)}
                                  className="h-8.5 rounded-none border border-border bg-surface-0 pl-10 text-[11px] font-medium text-foreground-secondary placeholder:text-muted-foreground hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
                                  placeholder="e.g., public"
                                />
                                <Password className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                              </div>
                            </IndustrialField>
                          )}

                          {formData.snmp_version === 'v3' && (
                             <div className="space-y-3 border-t border-border pt-2">
                              <div className="flex items-center gap-2">
                                <UserAccess size={14} className="text-amber-500" />
                                <span className="text-[11px] font-semibold text-amber-400">SNMPv3 Security Model (USM)</span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="col-span-1 sm:col-span-2">
                                  <IndustrialField 
                                    label="Security Name (Username)" 
                                    required
                                    error={fieldErrors.snmp_security_name}
                                    tooltip="SNMPv3 security name / username."
                                  >
                                    <Input
                                      placeholder="e.g., snmp-admin"
                                      value={formData.snmp_security_name || ''}
                                      onChange={(e) => handleChange('snmp_security_name', e.target.value)}
                                      className={cn(
                                        "h-8 bg-surface-0 border border-border outline-none focus:border-border-strong focus:ring-2 focus:ring-ring rounded-none font-medium text-[11px] text-foreground transition-colors",
                                        fieldErrors.snmp_security_name && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                                      )}
                                    />
                                  </IndustrialField>
                                </div>

                                <IndustrialField 
                                  label="Authentication Protocol" 
                                  tooltip="SNMPv3 authentication hash algorithm."
                                >
                                  <Select
                                    value={formData.snmp_auth_protocol || 'SHA'}
                                    onValueChange={(val) => handleChange('snmp_auth_protocol', val)}
                                  >
                                    <SelectTrigger className="h-8 bg-surface-0 border border-border outline-none focus:border-border-strong focus:ring-2 focus:ring-ring rounded-none font-medium text-[11px] text-foreground">
                                      <SelectValue />
                                    </SelectTrigger>
                                     <SelectContent className="border border-border bg-surface-1 outline-none">
                                       <SelectItem value="MD5" className="text-[11px] text-foreground-secondary">MD5</SelectItem>
                                       <SelectItem value="SHA" className="text-[11px] text-foreground-secondary">SHA1</SelectItem>
                                       <SelectItem value="SHA224" className="text-[11px] text-foreground-secondary">SHA-224</SelectItem>
                                       <SelectItem value="SHA256" className="text-[11px] text-foreground-secondary">SHA-256</SelectItem>
                                       <SelectItem value="SHA384" className="text-[11px] text-foreground-secondary">SHA-384</SelectItem>
                                       <SelectItem value="SHA512" className="text-[11px] text-foreground-secondary">SHA-512</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </IndustrialField>

                                <IndustrialField 
                                  label="Authentication Password" 
                                  required={!isEditing}
                                  error={fieldErrors.snmp_auth_password}
                                  tooltip="SNMPv3 authentication key."
                                >
                                  <div className="relative">
                                    <Input
                                      type={showSnmpAuthPass ? "text" : "password"}
                                      placeholder={isEditing ? "••••••••" : "Auth Key"}
                                      value={formData.snmp_auth_password || ''}
                                      onChange={(e) => handleChange('snmp_auth_password', e.target.value)}
                                      className={cn(
                                        "h-8 bg-surface-0 border border-border outline-none focus:border-border-strong focus:ring-2 focus:ring-ring pr-10 rounded-none font-medium text-[11px] text-foreground transition-colors",
                                        fieldErrors.snmp_auth_password && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                                      )}
                                      autoComplete="new-password"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowSnmpAuthPass(!showSnmpAuthPass)}
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-none p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      title={showSnmpAuthPass ? "Hide password" : "Show password"}
                                      aria-label={showSnmpAuthPass ? "Hide password" : "Show password"}
                                    >
                                      {showSnmpAuthPass ? <ViewOff size={14} /> : <View size={14} />}
                                    </button>
                                  </div>
                                </IndustrialField>

                                <IndustrialField 
                                  label="Privacy Protocol (Encryption)" 
                                  tooltip="SNMPv3 payload encryption algorithm."
                                >
                                  <Select
                                    value={formData.snmp_priv_protocol || 'AES'}
                                    onValueChange={(val) => handleChange('snmp_priv_protocol', val)}
                                  >
                                    <SelectTrigger className="h-8 bg-surface-0 border border-border outline-none focus:border-border-strong focus:ring-2 focus:ring-ring rounded-none font-medium text-[11px] text-foreground">
                                      <SelectValue />
                                    </SelectTrigger>
                                     <SelectContent className="border border-border bg-surface-1 outline-none">
                                       <SelectItem value="DES" className="text-[11px] text-foreground-secondary">DES</SelectItem>
                                       <SelectItem value="AES" className="text-[11px] text-foreground-secondary">AES-128</SelectItem>
                                       <SelectItem value="AES192" className="text-[11px] text-foreground-secondary">AES-192</SelectItem>
                                       <SelectItem value="AES256" className="text-[11px] text-foreground-secondary">AES-256</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </IndustrialField>

                                <IndustrialField 
                                  label="Privacy Password" 
                                  required={!isEditing}
                                  error={fieldErrors.snmp_priv_password}
                                  tooltip="SNMPv3 privacy encryption key."
                                >
                                  <div className="relative">
                                    <Input
                                      type={showSnmpPrivPass ? "text" : "password"}
                                      placeholder={isEditing ? "••••••••" : "Priv Key"}
                                      value={formData.snmp_priv_password || ''}
                                      onChange={(e) => handleChange('snmp_priv_password', e.target.value)}
                                      className={cn(
                                        "h-8 bg-surface-0 border border-border outline-none focus:border-border-strong focus:ring-2 focus:ring-ring pr-10 rounded-none font-medium text-[11px] text-foreground transition-colors",
                                        fieldErrors.snmp_priv_password && "border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/30"
                                      )}
                                      autoComplete="new-password"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowSnmpPrivPass(!showSnmpPrivPass)}
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-none p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      title={showSnmpPrivPass ? "Hide password" : "Show password"}
                                      aria-label={showSnmpPrivPass ? "Hide password" : "Show password"}
                                    >
                                      {showSnmpPrivPass ? <ViewOff size={14} /> : <View size={14} />}
                                    </button>
                                  </div>
                                </IndustrialField>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* NetFlow / IPFIX Telemetry Service Block */}
                  {capabilities.includes('flow') && (
                     <div className="space-y-3 rounded-none border border-border bg-surface-0 p-3">
                      <div 
                        className="flex items-center justify-between cursor-pointer select-none"
                        onClick={() => {
                          const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                          const nextFlow = !(currentExtra.flow_enabled ?? true);
                          setFormData(prev => ({
                            ...prev,
                            extra_data: { ...currentExtra, flow_enabled: nextFlow }
                          }));
                          setIsDirty(true);
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            id="flow_enabled"
                            size="sm"
                            checked={Boolean((extra.flow_enabled ?? true))}
                            onCheckedChange={(val) => {
                              const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                              setFormData(prev => ({
                                ...prev,
                                extra_data: { ...currentExtra, flow_enabled: Boolean(val) }
                              }));
                              setIsDirty(true);
                            }}
                             boxClassName="border-border-strong bg-transparent rounded-none peer-checked:bg-action-primary peer-checked:border-border-strong"
                             checkClassName="text-action-primary-foreground stroke-[3]"
                          />
                          <div className="flex flex-col">
                            <Label htmlFor="flow_enabled" className="cursor-pointer text-[11px] font-semibold text-foreground pointer-events-none">
                              Enable NetFlow / IPFIX Telemetry Listener
                            </Label>
                            <span className="text-[10px] text-muted-foreground">
                              {(extra.flow_enabled ?? true) ? 'Active traffic flow collection & volume analytics' : 'Flow telemetry disabled'}
                            </span>
                          </div>
                        </div>
                        <span className={cn(
                          "text-[9px] font-mono font-bold px-2 py-0.5 rounded border uppercase",
                           (extra.flow_enabled ?? true) ? "bg-surface-highlight border-border-strong text-foreground" : "bg-surface-1 border-border text-muted-foreground"
                        )}>
                          {(extra.flow_enabled ?? true) ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* ONLY SHOWN WHEN FLOW IS ENABLED */}
                      {Boolean((extra.flow_enabled ?? true)) && (
                         <div className="grid grid-cols-1 gap-4 border-t border-border pt-2 sm:grid-cols-2">
                          <IndustrialField 
                            label="Flow Collector Port"
                            tooltip="UDP port for incoming NetFlow/IPFIX datagrams (default 2055)."
                          >
                            <Input
                              type="number"
                              value={Number(extra.flow_port) || 2055}
                              onChange={(e) => {
                                const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                                setFormData(prev => ({
                                  ...prev,
                                  extra_data: { ...currentExtra, flow_port: Number(e.target.value) }
                                }));
                                setIsDirty(true);
                              }}
                            className="h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-medium text-[11px] text-foreground"
                            />
                          </IndustrialField>

                          <IndustrialField 
                            label="Flow Protocol"
                            tooltip="NetFlow or IPFIX protocol dialect."
                          >
                            <Select
                              value={String(extra.flow_protocol || 'ipfix')}
                              onValueChange={(val) => {
                                const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                                setFormData(prev => ({
                                  ...prev,
                                  extra_data: { ...currentExtra, flow_protocol: val }
                                }));
                                setIsDirty(true);
                              }}
                            >
                              <SelectTrigger className="h-8.5 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring rounded-none font-medium text-[11px] text-foreground">
                                <SelectValue />
                              </SelectTrigger>
                               <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                                <SelectItem value="ipfix" className="text-[11px] text-foreground-secondary">IPFIX (RFC 7011)</SelectItem>
                                <SelectItem value="netflow_v9" className="text-[11px] text-foreground-secondary">NetFlow v9</SelectItem>
                                <SelectItem value="netflow_v5" className="text-[11px] text-foreground-secondary">NetFlow v5</SelectItem>
                                <SelectItem value="sflow" className="text-[11px] text-foreground-secondary">sFlow v5</SelectItem>
                              </SelectContent>
                            </Select>
                          </IndustrialField>
                        </div>
                      )}
                    </div>
                  )}

                  {/* DNS Query Telemetry Service Block */}
                  {capabilities.includes('dns') && (
                     <div className="space-y-3 rounded-none border border-border bg-surface-0 p-3">
                      <div 
                        className="flex items-center justify-between cursor-pointer select-none"
                        onClick={() => {
                          const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                          const nextDns = !(currentExtra.dns_tracker_enabled ?? true);
                          setFormData(prev => ({
                            ...prev,
                            extra_data: { ...currentExtra, dns_tracker_enabled: nextDns }
                          }));
                          setIsDirty(true);
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            id="dns_tracker_enabled"
                            size="sm"
                            checked={Boolean((extra.dns_tracker_enabled ?? true))}
                            onCheckedChange={(val) => {
                              const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                              setFormData(prev => ({
                                ...prev,
                                extra_data: { ...currentExtra, dns_tracker_enabled: Boolean(val) }
                              }));
                              setIsDirty(true);
                            }}
                             boxClassName="rounded-none border-border-strong bg-surface-0 peer-checked:border-action-primary peer-checked:bg-action-primary"
                             checkClassName="text-action-primary-foreground stroke-[3]"
                          />
                          <div className="flex flex-col">
                            <Label htmlFor="dns_tracker_enabled" className="cursor-pointer text-[11px] font-semibold text-foreground pointer-events-none">
                              Enable DNS Resolution Query Tracker
                            </Label>
                            <span className="text-[10px] text-muted-foreground">
                              {(extra.dns_tracker_enabled ?? true) ? 'Active L7 domain resolution and query forensic tracking' : 'DNS query tracking disabled for this node'}
                            </span>
                          </div>
                        </div>
                        <span className={cn(
                          "text-[9px] font-mono font-bold px-2 py-0.5 rounded border uppercase",
                           (extra.dns_tracker_enabled ?? true) ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-surface-1 border-border text-muted-foreground"
                        )}>
                          {(extra.dns_tracker_enabled ?? true) ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      {/* ONLY SHOWN WHEN DNS TRACKER IS ENABLED */}
                      {Boolean((extra.dns_tracker_enabled ?? true)) && (
                           <div className="grid grid-cols-1 gap-4 border-t border-border pt-2 sm:grid-cols-2">
                          <IndustrialField 
                            label="DNS Intercept Mode"
                            tooltip="Method used to capture client DNS requests from this NAS."
                          >
                            <Select
                              value={String(extra.dns_mode || 'mirror')}
                              onValueChange={(val) => {
                                const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                                setFormData(prev => ({
                                  ...prev,
                                  extra_data: { ...currentExtra, dns_mode: val }
                                }));
                                setIsDirty(true);
                              }}
                            >
                               <SelectTrigger className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
                                <SelectValue />
                              </SelectTrigger>
                               <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                                <SelectItem value="mirror" className="text-[11px] text-foreground-secondary">Port Mirror / TZSP / Packet Capture</SelectItem>
                                <SelectItem value="resolver" className="text-[11px] text-foreground-secondary">Internal DNS Forwarder</SelectItem>
                                <SelectItem value="ebpf" className="text-[11px] text-foreground-secondary">eBPF Socket Filter</SelectItem>
                              </SelectContent>
                            </Select>
                          </IndustrialField>

                          <IndustrialField 
                            label="DNS Ingestion Port" 
                            tooltip="Target UDP port for DNS query ingestion (default 53)."
                          >
                            <Input
                              type="number"
                              value={Number(extra.dns_port) || 53}
                              onChange={(e) => {
                                const currentExtra = (formData.extra_data as Record<string, unknown>) || {};
                                setFormData(prev => ({
                                  ...prev,
                                  extra_data: { ...currentExtra, dns_port: Number(e.target.value) }
                                }));
                                setIsDirty(true);
                              }}
                               className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
                            />
                          </IndustrialField>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </TabPanel>

              <TabPanel value="inventory" activeTab={activeTab}>
                <div className="space-y-4 pb-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                    <IndustrialField 
                      label="Deployment Site" 
                      tooltip="Physical deployment site."
                    >
                      <Select
                        value={String(formData.site_id || 'null')}
                        onValueChange={(val) => handleChange('site_id', val === 'null' ? null : Number(val))}
                      >
                        <SelectTrigger className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                          <SelectItem value="null" className="text-[11px] text-foreground-secondary">Unassigned</SelectItem>
                          {sites.map(s => <SelectItem key={s.id} value={String(s.id)} className="text-[11px] text-foreground-secondary">{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </IndustrialField>
                    <IndustrialField 
                      label="Rack Location" 
                      tooltip="Cabinet rack assignment."
                    >
                      <Select
                        value={String(formData.rack_id || 'null')}
                        onValueChange={(val) => handleChange('rack_id', val === 'null' ? null : Number(val))}
                      >
                        <SelectTrigger className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                          <SelectItem value="null" className="text-[11px] text-foreground-secondary">Unassigned</SelectItem>
                          {racks.filter((r) => !formData.site_id || r.site_id === formData.site_id).map((r) => (
                            <SelectItem key={r.id} value={String(r.id)} className="text-[11px] text-foreground-secondary">{r.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </IndustrialField>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                    <IndustrialField 
                      label="Room / Zone" 
                      tooltip="Server room or zone."
                    >
                      <Select
                        value={String(formData.room_id || 'null')}
                        onValueChange={(val) => handleChange('room_id', val === 'null' ? null : Number(val))}
                      >
                        <SelectTrigger className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                          <SelectItem value="null" className="text-[11px] text-foreground-secondary">Unassigned</SelectItem>
                          {rooms.map((rm) => <SelectItem key={rm.id} value={String(rm.id)} className="text-[11px] text-foreground-secondary">{rm.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </IndustrialField>
                    <IndustrialField 
                      label="Operational Role (Description)" 
                      tooltip="Operational role or location notes."
                    >
                      <Input
                        placeholder="e.g. Core Gateway, Branch AP, etc."
                        value={formData.description || ''}
                        onChange={(e) => handleChange('description', e.target.value)}
                        className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary placeholder:text-muted-foreground hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
                      />
                    </IndustrialField>
                  </div>

 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
 <IndustrialField 
 label="Rack Position (U)"
 tooltip="Rack position (1-48)."
 >
 <Input
 type="number"
 min={1}
 max={48}
 placeholder="1-48"
 value={formData.rack_position || ''}
 onChange={(e) => handleChange('rack_position', e.target.value ? Number(e.target.value) : null)}
  className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
 />
 </IndustrialField>
 <IndustrialField 
 label="Rack Face"
 tooltip="Rack facing direction."
 >
 <Select
 value={formData.rack_face || 'front'}
 onValueChange={(val) => handleChange('rack_face', val)}
 >
  <SelectTrigger className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring">
 <SelectValue />
 </SelectTrigger>
  <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
  <SelectItem value="front" className="text-[11px] text-foreground-secondary">Front</SelectItem>
  <SelectItem value="rear" className="text-[11px] text-foreground-secondary">Rear</SelectItem>
 </SelectContent>
 </Select>
 </IndustrialField>
 </div>

 <div className="grid grid-cols-1 gap-5">
 <IndustrialField 
 label="Network Aliases"
 tooltip="Comma-separated secondary IPs or aliases."
 >
 <Input
 placeholder="Comma separated IP/MAC..."
 value={formData.aliases ? formData.aliases.join(', ') : ''}
 onChange={(e) => handleChange('aliases', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
  className="h-8.5 rounded-none border border-border bg-surface-0 text-[11px] font-medium text-foreground-secondary placeholder:text-muted-foreground hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring"
 />
 </IndustrialField>
 </div>

 <IndustrialField 
 label="Administrative Notes"
 tooltip="Internal administrative notes."
 >
 <textarea
 placeholder="Hardware revision, maintenance history, or operational notes..."
 value={formData.comment || ''}
 onChange={(e) => handleChange('comment', e.target.value)}
  className="w-full h-24 bg-surface-1 border border-border hover:border-border-strong focus:border-border-strong focus:ring-1 focus:ring-ring outline-none p-3 rounded-none font-medium text-[11px] text-foreground placeholder:text-muted-foreground resize-none custom-scrollbar"
 />
 </IndustrialField>
 </div>
 </TabPanel>
 </div>

 {/* Action Buttons */}
   <div className="flex min-h-[56px] flex-wrap items-center justify-end gap-3 border-t border-border bg-surface-0 px-5 py-2">
 <Button
 onClick={handleClose}
 disabled={isSubmitting}
  variant="outline"
  size="sm"
  className="h-9 px-4 text-[11px] font-medium"
 >
 Cancel
 </Button>
 <Button
 onClick={() => handleAction(false)}
 isLoading={isSubmitting}
  className="h-9 px-5 text-[11px] font-semibold"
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
