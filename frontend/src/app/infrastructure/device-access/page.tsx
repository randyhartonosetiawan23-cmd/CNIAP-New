// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

// [DATE: 2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Fix unclosed JSDoc comment in header, remove duplicate trailing code block, and eliminate unused Unlocked icon import.
// REASON : An unclosed comment commented out imports and core logic, causing compilation failure; trailing duplicate code caused syntax error; Unlocked was imported but not used.
// IMPACT : /infrastructure/device-access component compilation and ESLint clean-up.
// REF : none

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the credential vault commit action to the shared neutral control treatment.
// REASON  : The primary vault action bypassed the shared Button token with a bespoke blue surface.
// IMPACT  : Credential modal action presentation only; credential validation and persistence behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Device Access Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Secure credential vault and access management for network infrastructure.
 * Supports multiple protocols: SSH, SNMP v2c/v3, REST API.
 */
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";
import { apiDelete, apiFetch, apiPost, apiPut, extractCollection } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { IconLoader2 as Loader2 } from "@/lib/icons";
import {
 Security,
 Key,
 Warning,
 Checkmark as Check,
 ChevronDown,
 ChevronRight,
 Copy,
 Edit,
 View,
 ViewOff,
 Reset,
 BareMetalServer,
 Network_2,
 Add,
 Terminal,
 TrashCan as Trash,
 Globe,
 Flash as Zap,
 Locked
} from "@/lib/icons/carbon";
import { useCallback, useEffect, useState } from "react";

// =============================================================================
// TYPES & CONSTANTS
// =============================================================================

interface DeviceCredential {
 id: string;
 name: string;
 description: string;
 protocol: "ssh" | "snmp_v2" | "snmp_v3" | "telnet" | "api";
 // SSH/Telnet
 username?: string;
 password?: string;
 private_key?: string;
 port?: number;
 // SNMP v2
 community?: string;
 // SNMP v3
 security_level?: "noAuthNoPriv" | "authNoPriv" | "authPriv";
 auth_protocol?: "MD5" | "SHA" | "SHA256" | "SHA512";
 auth_password?: string;
 priv_protocol?: "DES" | "AES" | "AES192" | "AES256";
 priv_password?: string;
 // API
 api_key?: string;
 api_secret?: string;
 // Metadata
 device_count: number;
 last_used?: string;
 created_at: string;
 updated_at: string;
}

interface DeviceGroup {
 id: string;
 name: string;
 description: string;
 credential_id: string;
 devices: string[];
 device_count: number;
}

const PROTOCOL_OPTIONS = [
 { value: "ssh", label: "SSH", icon: Terminal, color: "text-indigo-400" },
 { value: "snmp_v2", label: "SNMP v2c", icon: Network_2, color: "text-emerald-400" },
 { value: "snmp_v3", label: "SNMP v3", icon: Security, color: "text-amber-400" },
 { value: "telnet", label: "Telnet", icon: Terminal, color: "text-rose-400" },
 { value: "api", label: "REST API", icon: Globe, color: "text-sky-400" },
] as const;

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export default function DeviceAccessPage() {
 const { showSuccess, showError } = useToast();
 const { confirmAction } = useConfirmAction();
 const [credentials, setCredentials] = useState<DeviceCredential[]>([]);
 const [groups, setGroups] = useState<DeviceGroup[]>([]);
 const [loading, setLoading] = useState(true);
 const [showModal, setShowModal] = useState(false);
 const [editingCredential, setEditingCredential] = useState<DeviceCredential | null>(null);
 const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
 const [showPasswords, setShowPasswords] = useState<Set<string>>(new Set());
 const [testingConnection, setTestingConnection] = useState<string | null>(null);

 const [formData, setFormData] = useState<Partial<DeviceCredential>>({
 protocol: "ssh",
 port: 22,
 security_level: "authPriv",
 auth_protocol: "SHA256",
 priv_protocol: "AES256",
 });

 const fetchData = useCallback(async () => {
 try {
 setLoading(true);
 const [credsRes, groupsRes] = await Promise.all([
 apiFetch<unknown>("/topology/device-credentials"),
 apiFetch<unknown>("/topology/device-groups"),
 ]);
 setCredentials(extractCollection<DeviceCredential>(credsRes));
 setGroups(extractCollection<DeviceGroup>(groupsRes));
 } catch (error) {
 console.error("Failed to fetch device access data:", error);
 showError("Data Sync Failure", "Could not synchronize credential vault with primary engine.");
 setCredentials([]);
 setGroups([]);
 } finally {
 setLoading(false);
 }
 }, [showError]);

 useEffect(() => {
 const initialTimer = setTimeout(() => {
 void fetchData();
 }, 0);
 return () => clearTimeout(initialTimer);
 }, [fetchData]);

 const handleSave = async () => {
 try {
 if (editingCredential) {
 await apiPut(`/topology/device-credentials/${editingCredential.id}`, formData);
 showSuccess("Vault Updated", "Access credentials have been re-encrypted and saved.");
 } else {
 await apiPost("/topology/device-credentials", formData);
 showSuccess("Vault Entry Created", "New access profile has been successfully committed.");
 }
 setShowModal(false);
 setEditingCredential(null);
 fetchData();
 } catch (err) {
 showError("Persistence Failure", (err as Error).message || "Failed to commit changes to the vault.");
 }
 };

 const handleDelete = (id: string) => {
 confirmAction({
 title: "Delete Credential?",
 message: "DANGER: Are you sure you want to PERMANENTLY remove this credential? This will break access for all associated devices.",
 type: 'danger',
 confirmLabel: 'Delete',
 onConfirm: async () => {
 try {
 await apiDelete(`/topology/device-credentials/${id}`);
 showSuccess("Vault Entry Purged", "Credential has been removed from the system.");
 void fetchData();
 } catch {
 showError("Removal Failure", "Failed to delete the credential from the database.");
 }
 }
 });
 };

 const handleTestConnection = async (credential: DeviceCredential, deviceIp?: string) => {
 setTestingConnection(credential.id);
 try {
 await apiPost(`/topology/device-credentials/${credential.id}/test`, {
 device_ip: deviceIp || "10.0.0.1",
 });
 showSuccess("Diagnostic Success", "Connection test verified successfully.");
 } catch {
 showError("Diagnostic Failure", "Host unreachable or authentication rejected.");
 } finally {
 setTestingConnection(null);
 }
 };

 const togglePasswordVisibility = (id: string) => {
 setShowPasswords((prev) => {
 const next = new Set(prev);
 if (next.has(id)) next.delete(id);
 else next.add(id);
 return next;
 });
 };

 const toggleGroupExpand = (id: string) => {
 setExpandedGroups((prev) => {
 const next = new Set(prev);
 if (next.has(id)) next.delete(id);
 else next.add(id);
 return next;
 });
 };

 const copyToClipboard = (text: string) => {
 navigator.clipboard.writeText(text);
 showSuccess("Buffer Sync", "Value copied to clipboard successfully.");
 };

 const getProtocolIcon = (protocol: string) => {
 const opt = PROTOCOL_OPTIONS.find((p) => p.value === protocol);
 return opt ? opt.icon : Security;
 };

 const openEditModal = (credential: DeviceCredential) => {
 setEditingCredential(credential);
 setFormData({ ...credential });
 setShowModal(true);
 };

 const openCreateModal = () => {
 setEditingCredential(null);
 setFormData({
 protocol: "ssh",
 port: 22,
 security_level: "authPriv",
 auth_protocol: "SHA256",
 priv_protocol: "AES256",
 });
 setShowModal(true);
 };

 if (loading) {
 return (
 <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col justify-center items-center">
 <div className="flex flex-col items-center justify-center gap-4">
 <div className="relative">
 <div className="w-12 h-12 rounded-full border-2 border-zinc-800 border-t-blue-500 animate-spin" />
 <Locked size={20} className="absolute inset-0 m-auto text-blue-500 animate-pulse" />
 </div>
 <p className="text-[10px] font-bold text-zinc-500 tracking-widest animate-pulse">Decrypting Vault...</p>
 </div>
 </div>
 );
 }

 return (
 <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2">
 {/* Control Header */}
 <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] items-center justify-between gap-4 border border-zinc-800 bg-zinc-900 px-4 py-4 md:px-5">
 {/* Left: Identity & Status */}
 <div className="flex items-center gap-2.5 min-w-0">
 <div className="h-9 w-9 bg-zinc-900/80 flex items-center justify-center rounded-md shrink-0">
 <Security size={16} className="text-zinc-500" />
 </div>
 <div className="flex flex-col min-w-0">
 <h1 className="text-[14px] font-semibold text-zinc-200 tracking-tight leading-none truncate">
 Access Control Engine
 </h1>
 <div className="hidden sm:flex items-center gap-2.5 mt-1">
 <span className="text-[10px] text-zinc-500 font-medium truncate">
 High-security credential vault for infrastructure orchestration
 </span>
 <span className="text-zinc-700/60 text-[9px] mx-0.5">|</span>
 <div className="flex items-center gap-1.5">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
 <span className="text-[10px] text-zinc-400 font-medium">Vault Encrypted</span>
 </div>
 </div>
 </div>
 </div>

 {/* Right: Actions */}
 <div className="flex items-center gap-2 shrink-0">
 <button
 type="button"
 onClick={fetchData}
 className="inline-flex h-[30px] items-center justify-center gap-1.5 rounded bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
 title="Refresh vault"
 aria-label="Refresh vault"
 >
 <Reset size={15} />
 <span>Refresh</span>
 </button>

 <button
 type="button"
 onClick={openCreateModal}
 className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded bg-zinc-200 px-2.5 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 md:px-3"
 >
 <Add size={15} />
 <span>Provision Credential</span>
 </button>
 </div>
 </header>

 {/* Main Content Area */}
 <main className="flex-1 overflow-y-auto custom-scrollbar bg-zinc-950 p-4 sm:p-5 md:p-6">
 <div className="flex flex-col gap-6">
 {/* KPI Overlay */}
 <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
 {(() => {
 const safeCredentials = Array.isArray(credentials) ? credentials : [];
 const safeGroups = Array.isArray(groups) ? groups : [];
 return [
 { label: "Active Profiles", value: safeCredentials.length, icon: Key, color: "indigo", bgClass: "bg-indigo-500/10 border-indigo-500/20 text-indigo-400 group-hover:bg-indigo-500/20" },
 { label: "Managed Nodes", value: safeCredentials.reduce((sum, c) => sum + (c.device_count || 0), 0), icon: BareMetalServer, color: "emerald", bgClass: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 group-hover:bg-emerald-500/20" },
 { label: "Security Groups", value: safeGroups.length, icon: Network_2, color: "purple", bgClass: "bg-purple-500/10 border-purple-500/20 text-purple-400 group-hover:bg-purple-500/20" },
 { label: "Encrypted State", value: "AES-256", icon: Locked, color: "amber", isString: true, bgClass: "bg-amber-500/10 border-amber-500/20 text-amber-400 group-hover:bg-amber-500/20" },
 ].map((stat, i) => (
 <Card key={i} className="p-4 bg-zinc-900 border-zinc-800 rounded flex items-center gap-4 group hover:border-zinc-700/80 transition-colors duration-250 cursor-default shadow-none">
 <div className={`p-2.5 rounded border transition-colors ${stat.bgClass}`}>
 <stat.icon size={18} />
 </div>
 <div>
 <h4 className="text-xl font-mono font-bold text-zinc-100 tracking-tight leading-none mb-1.5">{stat.value}</h4>
 <p className="text-[10px] font-bold text-zinc-500 tracking-[0.08em]">{stat.label}</p>
 </div>
 </Card>
 ));
 })()}
 </div>

 <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 bg-zinc-950">
 {/* Credentials Main Section */}
 <div className="lg:col-span-2 space-y-6">
 <Card className="overflow-hidden border-zinc-800 bg-zinc-900 shadow-none rounded">
 <div className="p-4 border-b border-zinc-800 bg-zinc-900/60 flex items-center justify-between">
 <h3 className="text-[10px] font-bold text-white flex items-center gap-2 tracking-widest">
 <Locked size={14} className="text-blue-500" />
 Secure Credential Repository
 </h3>
 </div>

 <div className="divide-y divide-zinc-800/80 bg-zinc-900">
 {Array.isArray(credentials) && credentials.length > 0 ? credentials.map((cred) => {
 const ProtocolIcon = getProtocolIcon(cred.protocol);
 const isPasswordVisible = showPasswords.has(cred.id);
 const colorClass = PROTOCOL_OPTIONS.find(p => p.value === cred.protocol)?.color || "text-zinc-400";

 return (
 <div key={cred.id} className="p-4 hover:bg-zinc-950/40 transition-colors group">
 <div className="flex items-center justify-between gap-4">
 <div className="flex items-center gap-4">
 <div className="p-2.5 bg-zinc-950 rounded border border-zinc-800/80 shadow-inner">
 <ProtocolIcon size={18} className={colorClass} />
 </div>
 <div>
 <div className="flex items-center gap-2.5">
 <h4 className="text-xs font-bold text-zinc-200 tracking-tight">{cred.name}</h4>
 <StatusBadge
 status={cred.protocol === "snmp_v3" || cred.protocol === "ssh" ? "active" : "warning"}
 label={cred.protocol === "snmp_v3" || cred.protocol === "ssh" ? "Secure" : "Unsecure"}
 />
 </div>
 <p className="text-[11px] text-zinc-500 mt-1 line-clamp-1 leading-relaxed">{cred.description}</p>
 <div className="flex items-center gap-2.5 mt-1.5 text-[9.5px] font-bold tracking-wider text-zinc-500">
 <span className="flex items-center gap-1"><Zap size={10} className="text-indigo-400" /> {PROTOCOL_OPTIONS.find((p) => p.value === cred.protocol)?.label}</span>
 <span>•</span>
 <span>{cred.device_count} Nodes Linked</span>
 {cred.last_used && (
 <>
 <span>•</span>
 <span>Audit: {new Date(cred.last_used).toLocaleDateString()}</span>
 </>
 )}
 </div>
 </div>
 </div>

 <div className="flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
 <Button
 size="sm"
 variant="ghost"
 onClick={() => handleTestConnection(cred)}
 disabled={testingConnection === cred.id}
 className="h-8 w-8 p-0 border border-zinc-850 hover:bg-zinc-950 rounded flex items-center justify-center"
 >
 {testingConnection === cred.id ? (
 <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
 ) : (
 <Reset size={13} />
 )}
 </Button>
 <Button
 size="sm"
 variant="ghost"
 onClick={() => togglePasswordVisibility(cred.id)}
 className={`h-8 w-8 p-0 border border-zinc-850 hover:bg-zinc-950 rounded flex items-center justify-center ${isPasswordVisible ? "text-blue-400 border-blue-500/30 bg-blue-500/5" : ""}`}
 >
 {isPasswordVisible ? <ViewOff size={13} /> : <View size={13} />}
 </Button>
 <Button
 size="sm"
 variant="ghost"
 onClick={() => openEditModal(cred)}
 className="h-8 w-8 p-0 border border-zinc-850 hover:bg-zinc-950 rounded flex items-center justify-center"
 >
 <Edit size={13} />
 </Button>
 <Button
 size="sm"
 variant="ghost"
 onClick={() => handleDelete(cred.id)}
 className="h-8 w-8 p-0 border border-zinc-850 hover:bg-zinc-950 rounded flex items-center justify-center text-rose-450 hover:text-rose-400 hover:bg-rose-500/5"
 >
 <Trash size={13} />
 </Button>
 </div>
 </div>

 {/* Sensitive Data Overlay */}
 {isPasswordVisible && (
 <div className="mt-4 p-3 rounded bg-zinc-950 border border-zinc-850 animate-in slide-in-from-top-2 duration-200">
 <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
 {cred.username && (
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-zinc-500 tracking-widest">Ident</p>
 <div className="flex items-center gap-2">
 <code className="text-xs text-zinc-300 font-mono">{cred.username}</code>
 <button onClick={() => copyToClipboard(cred.username!)} className="text-zinc-500 hover:text-zinc-300 transition">
 <Copy size={11} />
 </button>
 </div>
 </div>
 )}
 {(cred.password || cred.community || cred.auth_password) && (
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-zinc-500 tracking-widest">Secret</p>
 <div className="flex items-center gap-2">
 <code className="text-xs text-zinc-300 font-mono">••••••••</code>
 <button onClick={() => copyToClipboard(cred.password || cred.community || cred.auth_password || "")} className="text-zinc-500 hover:text-zinc-300 transition">
 <Copy size={11} />
 </button>
 </div>
 </div>
 )}
 {cred.port && (
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-zinc-500 tracking-widest">Gateway Port</p>
 <code className="text-xs text-zinc-300 font-mono">{cred.port}</code>
 </div>
 )}
 {cred.security_level && (
 <div className="space-y-1">
 <p className="text-[9px] font-bold text-zinc-500 tracking-widest">Engine Level</p>
 <span className="text-xs text-zinc-350">{cred.security_level}</span>
 </div>
 )}
 </div>
 </div>
 )}
 </div>
 );
 }) : (
 <div className="p-16 text-center bg-zinc-900">
 <div className="w-12 h-12 bg-zinc-950 rounded border border-zinc-800 flex items-center justify-center mx-auto mb-3">
 <Locked size={20} className="text-zinc-500" />
 </div>
 <h4 className="text-zinc-200 font-bold tracking-tight text-sm">No Access Profiles Found</h4>
 <p className="text-xs text-zinc-500 mt-1 max-w-xs mx-auto leading-relaxed">Vault is empty. Add your first credential to start managing devices.</p>
 <Button onClick={openCreateModal} variant="outline" className="mt-4 border-zinc-800 text-zinc-400 hover:bg-zinc-950 h-9 rounded text-xs px-4">
 <Add size={12} className="mr-1.5" /> Add Credential
 </Button>
 </div>
 )}
 </div>
 </Card>

 {/* Security Compliance Banner */}
 <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded flex items-start gap-4">
 <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400">
 <Warning size={18} />
 </div>
 <div className="text-[11px] leading-relaxed">
 <h5 className="font-bold text-amber-400 tracking-widest mb-1">Infrastructure Hardening Notice</h5>
 <p className="text-zinc-500">
 CNIAP enforces AES-256 GCM encryption for all sensitive secrets.
 For enterprise production clusters, we recommend integrating <span className="text-zinc-300 font-medium">HashiCorp Vault</span> or <span className="text-zinc-300 font-medium">CyberArk</span> for dynamic secret rotation.
 Avoid legacy protocols like SNMPv1/v2 or Telnet in mission-critical segments.
 </p>
 </div>
 </div>
 </div>

 {/* Sidebar: Groups & Organization */}
 <div className="space-y-6">
 <Card className="border-zinc-800 bg-zinc-900 shadow-none rounded">
 <div className="p-4 border-b border-zinc-800 bg-zinc-900/60">
 <h3 className="text-[10px] font-bold text-white flex items-center gap-2 tracking-widest">
 <Network_2 size={14} className="text-purple-400" />
 Device Segment Groups
 </h3>
 </div>

 <div className="p-4 space-y-3">
 {(Array.isArray(groups) ? groups : []).map((group) => {
 const credential = (Array.isArray(credentials) ? credentials : []).find((c) => c.id === group.credential_id);
 const isExpanded = expandedGroups.has(group.id);

 return (
 <div key={group.id} className="border border-zinc-800 rounded overflow-hidden bg-zinc-900 transition-colors hover:border-zinc-700/80">
 <div
 className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${isExpanded ? "bg-zinc-950/40" : "bg-zinc-950/10 hover:bg-zinc-950/20"}`}
 onClick={() => toggleGroupExpand(group.id)}
 >
 <div className="flex items-center gap-3">
 <div className="p-1 rounded bg-zinc-950 border border-zinc-850">
 {isExpanded ? <ChevronDown size={12} className="text-zinc-400" /> : <ChevronRight size={12} className="text-zinc-400" />}
 </div>
 <div>
 <h4 className="text-xs font-bold text-zinc-200 tracking-tight leading-none mb-1.5">{group.name}</h4>
 <p className="text-[9.5px] font-bold text-zinc-500 tracking-widest">
 {group.device_count} Nodes • {credential?.name || "No Profile"}
 </p>
 </div>
 </div>
 <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
 </div>

 {isExpanded && (
 <div className="p-3.5 bg-zinc-950/60 border-t border-zinc-850 space-y-3 animate-in slide-in-from-top-2 duration-200">
 <p className="text-[11px] text-zinc-500 leading-relaxed">{group.description}</p>
 <div className="flex flex-wrap gap-1.5">
 {group.devices.slice(0, 15).map((device, i) => (
 <span key={i} className="px-2 py-0.5 bg-zinc-950 border border-zinc-850 rounded text-[9.5px] font-mono text-indigo-400">
 {device}
 </span>
 ))}
 {group.devices.length > 15 && (
 <span className="px-2 py-0.5 bg-zinc-950 border border-zinc-850 rounded text-[9px] font-bold text-zinc-500">
 +{group.devices.length - 15} More
 </span>
 )}
 </div>
 <Button size="sm" variant="ghost" className="w-full text-[9px] font-bold tracking-widest h-8 border border-zinc-850 hover:bg-zinc-900 rounded">
 Manage Segment Nodes
 </Button>
 </div>
 )}
 </div>
 );
 })}
 </div>
 </Card>
 </div>
 </div>

 {/* PROVISIONING MODAL */}
 <Modal
 open={showModal}
 onOpenChange={(open) => { if(!open) { setShowModal(false); setEditingCredential(null); } }}
 title={editingCredential ? "Edit Vault Entry" : "New Access Provisioning"}
 subtitle="Specify authentication parameters for device communication."
 size="xl"
 >
 <div className="p-6 space-y-5">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Profile Identity</Label>
 <Input
 value={formData.name || ""}
 onChange={(e) => setFormData({ ...formData, name: e.target.value })}
 placeholder="e.g. Core-SW-SSH-Admin"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Internal Description</Label>
 <Input
 value={formData.description || ""}
 onChange={(e) => setFormData({ ...formData, description: e.target.value })}
 placeholder="What is this used for?"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 </div>

 <div className="space-y-2">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Access Protocol</Label>
 <div className="grid grid-cols-5 gap-2">
 {PROTOCOL_OPTIONS.map((opt) => {
 const IsSelected = formData.protocol === opt.value;
 return (
 <button
 key={opt.value}
 type="button"
 onClick={() =>
 setFormData({
 ...formData,
 protocol: opt.value as DeviceCredential["protocol"],
 port: opt.value === "ssh" ? 22 : opt.value === "telnet" ? 23 : undefined,
 })
 }
 className={`p-3 rounded border flex flex-col items-center justify-center gap-1.5 transition-colors duration-200 h-16 ${IsSelected
 ? "border-blue-500/50 bg-blue-500/10 text-blue-400 shadow-none font-semibold"
 : "border-zinc-850 bg-zinc-950 text-zinc-500 hover:border-zinc-800 hover:bg-zinc-900/60"
 }`}
 >
 <opt.icon size={16} className={IsSelected ? "text-blue-400" : "text-zinc-500 opacity-55"} />
 <span className={`text-[8.5px] font-bold tracking-wider ${IsSelected ? "text-zinc-100" : ""}`}>{opt.label}</span>
 </button>
 );
 })}
 </div>
 </div>

 <div className="p-4 rounded bg-zinc-950 border border-zinc-850 space-y-4">
 {/* SSH/Telnet Specialized Fields */}
 {(formData.protocol === "ssh" || formData.protocol === "telnet") && (
 <div className="space-y-4">
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Remote Username</Label>
 <Input
 value={formData.username || ""}
 onChange={(e) => setFormData({ ...formData, username: e.target.value })}
 placeholder="admin"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Gateway Port</Label>
 <Input
 type="number"
 value={formData.port || ""}
 onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) || 22 })}
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Primary Password</Label>
 <Input
 type="password"
 value={formData.password || ""}
 onChange={(e) => setFormData({ ...formData, password: e.target.value })}
 placeholder="••••••••"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 {formData.protocol === "ssh" && (
 <div className="space-y-1">
 <Label className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-400 tracking-wider">
 <Key size={11} />
 RSA/ED25519 Private Key
 <span className="text-[9px] text-zinc-500 font-normal ml-auto">(OPTIONAL)</span>
 </Label>
 <textarea
 value={formData.private_key || ""}
 onChange={(e) => setFormData({ ...formData, private_key: e.target.value })}
 rows={4}
 placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
 className="w-full bg-zinc-950 border border-zinc-850 rounded p-2 text-zinc-300 font-mono text-xs focus:border-blue-500/50 outline-none transition-colors"
 />
 </div>
 )}
 </div>
 )}

 {/* SNMP v2 Logic */}
 {formData.protocol === "snmp_v2" && (
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Read/Write Community String</Label>
 <Input
 value={formData.community || ""}
 onChange={(e) => setFormData({ ...formData, community: e.target.value })}
 placeholder="e.g. publ1c_str1ng"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 )}

 {/* SNMP v3 Advanced Security */}
 {formData.protocol === "snmp_v3" && (
 <div className="space-y-4">
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Security User</Label>
 <Input
 value={formData.username || ""}
 onChange={(e) => setFormData({ ...formData, username: e.target.value })}
 placeholder="snmpv3_user"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Protection Level</Label>
 <select
 value={formData.security_level}
 onChange={(e) => setFormData({ ...formData, security_level: e.target.value as DeviceCredential["security_level"] })}
 className="w-full h-9 px-3 bg-zinc-950 border border-zinc-850 rounded text-xs focus:border-blue-500/50 outline-none text-zinc-300"
 >
 <option value="noAuthNoPriv">noAuthNoPriv</option>
 <option value="authNoPriv">authNoPriv (Hashed)</option>
 <option value="authPriv">authPriv (Encrypted)</option>
 </select>
 </div>
 </div>

 {formData.security_level !== "noAuthNoPriv" && (
 <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Authentication Logic</Label>
 <select
 value={formData.auth_protocol}
 onChange={(e) => setFormData({ ...formData, auth_protocol: e.target.value as DeviceCredential["auth_protocol"] })}
 className="w-full h-9 px-3 bg-zinc-950 border border-zinc-850 rounded text-xs focus:border-blue-500/50 outline-none text-zinc-300"
 >
 <option value="MD5">MD5</option>
 <option value="SHA">SHA-1</option>
 <option value="SHA256">SHA-256</option>
 <option value="SHA512">SHA-512</option>
 </select>
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Auth Password</Label>
 <Input
 type="password"
 value={formData.auth_password || ""}
 onChange={(e) => setFormData({ ...formData, auth_password: e.target.value })}
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 </div>
 )}

 {formData.security_level === "authPriv" && (
 <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Privacy Cipher</Label>
 <select
 value={formData.priv_protocol}
 onChange={(e) => setFormData({ ...formData, priv_protocol: e.target.value as DeviceCredential["priv_protocol"] })}
 className="w-full h-9 px-3 bg-zinc-950 border border-zinc-850 rounded text-xs focus:border-blue-500/50 outline-none text-zinc-300"
 >
 <option value="DES">DES</option>
 <option value="AES">AES-128</option>
 <option value="AES192">AES-192</option>
 <option value="AES256">AES-256</option>
 </select>
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Privacy Key</Label>
 <Input
 type="password"
 value={formData.priv_password || ""}
 onChange={(e) => setFormData({ ...formData, priv_password: e.target.value })}
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 </div>
 )}
 </div>
 )}

 {/* REST API Support */}
 {formData.protocol === "api" && (
 <div className="space-y-4">
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">API Identity (Key/ID)</Label>
 <Input
 value={formData.api_key || ""}
 onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
 placeholder="Access Key ID"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 <div className="space-y-1">
 <Label className="text-[10px] font-bold text-zinc-400 tracking-wider">Security Secret</Label>
 <Input
 type="password"
 value={formData.api_secret || ""}
 onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
 placeholder="Secret Access Token"
 className="bg-zinc-950 border-zinc-850 rounded text-xs focus:border-blue-500/50"
 />
 </div>
 </div>
 )}
 </div>

 <div className="flex justify-end gap-3 pt-2">
 <Button variant="ghost" onClick={() => { setShowModal(false); setEditingCredential(null); }} className="border border-zinc-850 hover:bg-zinc-900 rounded text-xs px-4 h-9">
 Cancel
 </Button>
 <Button onClick={handleSave} className="h-9 border border-border-strong bg-action-primary px-6 text-xs font-semibold text-action-primary-foreground hover:bg-action-primary/90 shadow-none">
 <Check size={14} className="mr-1.5" />
 {editingCredential ? "Save Changes" : "Commit to Vault"}
 </Button>
 </div>
 </div>
 </Modal>
 </div>
 </main>
 </div>
 );
}
// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry.
// REASON  : Device Access retained a bespoke sticky toolbar that diverged from standard route headers.
// IMPACT  : Device Access header presentation only.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16
