"use client";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Device Access Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Secure credential vault and access management for network infrastructure.
 * Supports multiple protocols: SSH, SNMP v2c/v3, Telnet, and REST APIs.
 * 
 * Features:
 * - AES-256 encrypted credential storage
 * - Protocol-specific configuration profiles
 * - Real-time connection testing
 * - Logical device grouping and audit tracking
 * 
 * @module pages/infrastructure/device-access
 * @author CNIAP Team
 */

import { Card } from "@/components/ui/Card";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";
import { apiDelete, apiFetch, apiPost, apiPut } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import {
    AlertTriangle,
    Check,
    ChevronDown,
    ChevronRight,
    Copy,
    Edit2,
    Eye,
    EyeOff,
    Key,
    Loader2,
    Lock,
    Network,
    Plus,
    RefreshCw,
    Server,
    Settings,
    Shield,
    Terminal,
    Trash2,
    ShieldCheck,
    Globe,
    Zap
} from "lucide-react";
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
    { value: "snmp_v2", label: "SNMP v2c", icon: Network, color: "text-emerald-400" },
    { value: "snmp_v3", label: "SNMP v3", icon: ShieldCheck, color: "text-amber-400" },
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
                apiFetch<DeviceCredential[]>("/topology/device-credentials"),
                apiFetch<DeviceGroup[]>("/topology/device-groups"),
            ]);
            setCredentials(credsRes || []);
            setGroups(groupsRes || []);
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
        return opt ? opt.icon : Settings;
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
            <PageContainer>
                <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
                    <div className="relative">
                        <div className="w-12 h-12 rounded-full border-2 border-[rgba(6,182,212,0.2)] border-t-primary animate-spin" />
                        <Lock className="w-5 h-5 absolute inset-0 m-auto text-primary animate-pulse" />
                    </div>
                    <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest animate-pulse">Decrypting Vault...</p>
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Access Control Engine"
                subtitle="High-security credential vault for infrastructure orchestration"
                icon={Shield}
                breadcrumbs={[
                    { label: "Infrastructure" },
                    { label: "Access Control" }
                ]}
                actions={
                    <Button
                        onClick={openCreateModal}
                        className="shadow-lg shadow-[rgba(6,182,212,0.2)]"
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Provision Credential
                    </Button>
                }
            />

            {/* KPI Overlay */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
                {[
                    { label: "Active Profiles", value: credentials.length, icon: Key, color: "indigo" },
                    { label: "Managed Nodes", value: credentials.reduce((sum, c) => sum + c.device_count, 0), icon: Server, color: "emerald" },
                    { label: "Security Groups", value: groups.length, icon: Network, color: "purple" },
                    { label: "Encrypted State", value: "AES-256", icon: ShieldCheck, color: "amber", isString: true },
                ].map((stat, i) => (
                    <Card key={i} className="p-5 flex items-center gap-5 group hover:border-[rgba(255,255,255,0.2)] transition-all cursor-default">
                        <div className={`p-3 rounded-2xl bg-${stat.color}-500/10 text-${stat.color}-400 group-hover:bg-${stat.color}-500/20 transition-colors border border-${stat.color}-500/10`}>
                            <stat.icon className="w-5 h-5" />
                        </div>
                        <div>
                            <h4 className="text-2xl font-bold text-white tracking-tight leading-none mb-1">{stat.value}</h4>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{stat.label}</p>
                        </div>
                    </Card>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Credentials Main Section */}
                <div className="lg:col-span-2 space-y-6">
                    <Card className="overflow-hidden border-[rgba(255,255,255,0.05)] shadow-2xl">
                        <div className="p-4 border-b border-[rgba(255,255,255,0.05)] bg-white/[0.02] flex items-center justify-between">
                            <h3 className="text-xs font-bold text-white flex items-center gap-2 uppercase tracking-widest">
                                <Lock className="w-3.5 h-3.5 text-primary" />
                                Secure Credential Repository
                            </h3>
                        </div>

                        <div className="divide-y divide-[rgba(255,255,255,0.05)]">
                            {credentials.length > 0 ? credentials.map((cred) => {
                                const ProtocolIcon = getProtocolIcon(cred.protocol);
                                const isPasswordVisible = showPasswords.has(cred.id);
                                const colorClass = PROTOCOL_OPTIONS.find(p => p.value === cred.protocol)?.color || "text-gray-400";

                                return (
                                    <div key={cred.id} className="p-5 hover:bg-white/[0.02] transition-colors group">
                                        <div className="flex items-center justify-between gap-4">
                                            <div className="flex items-center gap-5">
                                                <div className="p-3 bg-surface/50 rounded-2xl border border-[rgba(255,255,255,0.05)] shadow-inner">
                                                    <ProtocolIcon className={`w-5 h-5 ${colorClass}`} />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-3">
                                                        <h4 className="text-sm font-bold text-white tracking-tight">{cred.name}</h4>
                                                        <StatusBadge
                                                            status={cred.protocol === "snmp_v3" || cred.protocol === "ssh" ? "active" : "warning"}
                                                            label={cred.protocol === "snmp_v3" || cred.protocol === "ssh" ? "SECURE" : "UNSECURE"}
                                                        />
                                                    </div>
                                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{cred.description}</p>
                                                    <div className="flex items-center gap-3 mt-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                                                        <span className="flex items-center gap-1.5"><Zap className="w-3 h-3 text-indigo-400" /> {PROTOCOL_OPTIONS.find((p) => p.value === cred.protocol)?.label}</span>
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

                                            <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => handleTestConnection(cred)}
                                                    disabled={testingConnection === cred.id}
                                                    className="h-8 w-8 p-0"
                                                >
                                                    {testingConnection === cred.id ? (
                                                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                                    ) : (
                                                        <RefreshCw className="w-4 h-4" />
                                                    )}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => togglePasswordVisibility(cred.id)}
                                                    className={`h-8 w-8 p-0 ${isPasswordVisible ? "text-primary" : ""}`}
                                                >
                                                    {isPasswordVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => openEditModal(cred)}
                                                    className="h-8 w-8 p-0"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => handleDelete(cred.id)}
                                                    className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        </div>

                                        {/* Sensitive Data Overlay */}
                                        {isPasswordVisible && (
                                            <div className="mt-5 p-4 rounded-xl bg-background/50 border border-[rgba(255,255,255,0.05)] animate-in slide-in-from-top-2 duration-200">
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                                    {cred.username && (
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Ident</p>
                                                            <div className="flex items-center gap-2">
                                                                <code className="text-xs text-white font-mono">{cred.username}</code>
                                                                <button onClick={() => copyToClipboard(cred.username!)} className="text-muted-foreground hover:text-white transition">
                                                                    <Copy className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {(cred.password || cred.community || cred.auth_password) && (
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Secret</p>
                                                            <div className="flex items-center gap-2">
                                                                <code className="text-xs text-white font-mono">••••••••</code>
                                                                <button onClick={() => copyToClipboard(cred.password || cred.community || cred.auth_password || "")} className="text-muted-foreground hover:text-white transition">
                                                                    <Copy className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {cred.port && (
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Gateway Port</p>
                                                            <code className="text-xs text-white font-mono">{cred.port}</code>
                                                        </div>
                                                    )}
                                                    {cred.security_level && (
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Engine Level</p>
                                                            <span className="text-xs text-white">{cred.security_level}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            }) : (
                                <div className="p-20 text-center">
                                    <div className="w-16 h-16 bg-[rgba(255,255,255,0.05)] rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Key className="w-8 h-8 text-muted-foreground" />
                                    </div>
                                    <h4 className="text-white font-bold tracking-tight">No Access Profiles Found</h4>
                                    <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">Vault is empty. Add your first credential to start managing devices.</p>
                                    <Button onClick={openCreateModal} variant="outline" className="mt-6">
                                        <Plus className="w-4 h-4 mr-2" /> Add Credential
                                    </Button>
                                </div>
                            )}
                        </div>
                    </Card>

                    {/* Security Compliance Banner */}
                    <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-[20px] flex items-start gap-4">
                        <div className="p-2 rounded-xl bg-amber-500/10">
                            <AlertTriangle className="w-5 h-5 text-amber-500" />
                        </div>
                        <div className="text-xs">
                            <h5 className="font-bold text-amber-500 uppercase tracking-widest mb-1">Infrastructure Hardening Notice</h5>
                            <p className="text-muted-foreground leading-relaxed">
                                CNIAP enforces AES-256 GCM encryption for all sensitive secrets. 
                                For enterprise production clusters, we recommend integrating <span className="text-white font-medium">HashiCorp Vault</span> or <span className="text-white font-medium">CyberArk</span> for dynamic secret rotation. 
                                Avoid legacy protocols like SNMPv1/v2 or Telnet in mission-critical segments.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Sidebar: Groups & Organization */}
                <div className="space-y-6">
                    <Card className="border-[rgba(255,255,255,0.05)] shadow-2xl">
                        <div className="p-4 border-b border-[rgba(255,255,255,0.05)] bg-white/[0.02]">
                            <h3 className="text-xs font-bold text-white flex items-center gap-2 uppercase tracking-widest">
                                <Network className="w-3.5 h-3.5 text-purple-400" />
                                Device Segment Groups
                            </h3>
                        </div>

                        <div className="p-4 space-y-3">
                            {groups.map((group) => {
                                const credential = credentials.find((c) => c.id === group.credential_id);
                                const isExpanded = expandedGroups.has(group.id);

                                return (
                                    <div key={group.id} className="border border-[rgba(255,255,255,0.05)] rounded-2xl overflow-hidden transition-all hover:border-[rgba(255,255,255,0.1)]">
                                        <div
                                            className={`p-4 flex items-center justify-between cursor-pointer transition-colors ${isExpanded ? "bg-white/[0.04]" : "bg-white/[0.01] hover:bg-white/[0.03]"}`}
                                            onClick={() => toggleGroupExpand(group.id)}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="p-1.5 rounded-lg bg-surface border border-[rgba(255,255,255,0.05)]">
                                                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                                                </div>
                                                <div>
                                                    <h4 className="text-sm font-bold text-white tracking-tight leading-none mb-1.5">{group.name}</h4>
                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        {group.device_count} Nodes • {credential?.name || "No Profile"}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                                        </div>

                                        {isExpanded && (
                                            <div className="p-4 bg-[rgba(0,0,0,0.2)] border-t border-[rgba(255,255,255,0.05)] space-y-4 animate-in slide-in-from-top-2 duration-200">
                                                <p className="text-xs text-muted-foreground leading-relaxed">{group.description}</p>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {group.devices.slice(0, 15).map((device, i) => (
                                                        <span key={i} className="px-2 py-1 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] rounded-md text-[10px] font-mono text-indigo-300">
                                                            {device}
                                                        </span>
                                                    ))}
                                                    {group.devices.length > 15 && (
                                                        <span className="px-2 py-1 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] rounded-md text-[10px] font-bold text-muted-foreground uppercase">
                                                            +{group.devices.length - 15} More
                                                        </span>
                                                    )}
                                                </div>
                                                <Button size="sm" variant="ghost" className="w-full text-[10px] font-bold uppercase tracking-widest h-8">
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
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label>Profile Identity</Label>
                            <Input
                                value={formData.name || ""}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g. Core-SW-SSH-Admin"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Internal Description</Label>
                            <Input
                                value={formData.description || ""}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="What is this used for?"
                            />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <Label>Access Protocol</Label>
                        <div className="grid grid-cols-5 gap-3">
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
                                        className={`p-4 rounded-2xl border flex flex-col items-center justify-center gap-2 transition-all duration-300 ${IsSelected
                                            ? "border-primary bg-[rgba(6,182,212,0.1)] shadow-lg shadow-[rgba(6,182,212,0.1)]"
                                            : "border-[rgba(255,255,255,0.05)] bg-white/[0.02] text-muted-foreground hover:border-[rgba(255,255,255,0.1)] hover:bg-white/[0.04]"
                                            }`}
                                    >
                                        <opt.icon className={`w-6 h-6 ${IsSelected ? "text-primary" : "text-muted-foreground opacity-[0.5]"}`} />
                                        <span className={`text-[10px] font-bold uppercase tracking-widest ${IsSelected ? "text-white" : ""}`}>{opt.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="p-6 rounded-3xl bg-surface/50 border border-[rgba(255,255,255,0.05)] space-y-6">
                        {/* SSH/Telnet Specialized Fields */}
                        {(formData.protocol === "ssh" || formData.protocol === "telnet") && (
                            <div className="space-y-6">
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Remote Username</Label>
                                        <Input
                                            value={formData.username || ""}
                                            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                            placeholder="admin"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Gateway Port</Label>
                                        <Input
                                            type="number"
                                            value={formData.port || ""}
                                            onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) || 22 })}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Primary Password</Label>
                                    <Input
                                        type="password"
                                        value={formData.password || ""}
                                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                        placeholder="••••••••"
                                    />
                                </div>
                                {formData.protocol === "ssh" && (
                                    <div className="space-y-2">
                                        <Label className="flex items-center gap-2">
                                            <Key className="w-3.5 h-3.5" />
                                            RSA/ED25519 Private Key
                                            <span className="text-[10px] text-muted-foreground font-normal ml-auto">(OPTIONAL)</span>
                                        </Label>
                                        <textarea
                                            value={formData.private_key || ""}
                                            onChange={(e) => setFormData({ ...formData, private_key: e.target.value })}
                                            rows={5}
                                            placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                                            className="w-full bg-background border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white font-mono text-xs focus:ring-2 focus:ring-[rgba(6,182,212,0.2)] outline-hidden transition-all"
                                        />
                                    </div>
                                )}
                            </div>
                        )}

                        {/* SNMP v2 Logic */}
                        {formData.protocol === "snmp_v2" && (
                            <div className="space-y-2">
                                <Label>Read/Write Community String</Label>
                                <Input
                                    value={formData.community || ""}
                                    onChange={(e) => setFormData({ ...formData, community: e.target.value })}
                                    placeholder="e.g. publ1c_str1ng"
                                />
                            </div>
                        )}

                        {/* SNMP v3 Advanced Security */}
                        {formData.protocol === "snmp_v3" && (
                            <div className="space-y-6">
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Security User</Label>
                                        <Input
                                            value={formData.username || ""}
                                            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                            placeholder="snmpv3_user"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Protection Level</Label>
                                        <select
                                            value={formData.security_level}
                                            onChange={(e) => setFormData({ ...formData, security_level: e.target.value as DeviceCredential["security_level"] })}
                                            className="w-full h-10 px-3 bg-background border border-[rgba(255,255,255,0.1)] rounded-xl text-sm focus:ring-2 focus:ring-[rgba(6,182,212,0.2)] outline-hidden"
                                        >
                                            <option value="noAuthNoPriv">noAuthNoPriv</option>
                                            <option value="authNoPriv">authNoPriv (Hashed)</option>
                                            <option value="authPriv">authPriv (Encrypted)</option>
                                        </select>
                                    </div>
                                </div>
                                
                                {formData.security_level !== "noAuthNoPriv" && (
                                    <div className="grid grid-cols-2 gap-6 animate-in fade-in slide-in-from-top-2">
                                        <div className="space-y-2">
                                            <Label>Authentication Logic</Label>
                                            <select
                                                value={formData.auth_protocol}
                                                onChange={(e) => setFormData({ ...formData, auth_protocol: e.target.value as DeviceCredential["auth_protocol"] })}
                                                className="w-full h-10 px-3 bg-background border border-[rgba(255,255,255,0.1)] rounded-xl text-sm focus:ring-2 focus:ring-[rgba(6,182,212,0.2)] outline-hidden"
                                            >
                                                <option value="MD5">MD5</option>
                                                <option value="SHA">SHA-1</option>
                                                <option value="SHA256">SHA-256</option>
                                                <option value="SHA512">SHA-512</option>
                                            </select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Auth Password</Label>
                                            <Input
                                                type="password"
                                                value={formData.auth_password || ""}
                                                onChange={(e) => setFormData({ ...formData, auth_password: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                )}

                                {formData.security_level === "authPriv" && (
                                    <div className="grid grid-cols-2 gap-6 animate-in fade-in slide-in-from-top-2">
                                        <div className="space-y-2">
                                            <Label>Privacy Cipher</Label>
                                            <select
                                                value={formData.priv_protocol}
                                                onChange={(e) => setFormData({ ...formData, priv_protocol: e.target.value as DeviceCredential["priv_protocol"] })}
                                                className="w-full h-10 px-3 bg-background border border-[rgba(255,255,255,0.1)] rounded-xl text-sm focus:ring-2 focus:ring-[rgba(6,182,212,0.2)] outline-hidden"
                                            >
                                                <option value="DES">DES</option>
                                                <option value="AES">AES-128</option>
                                                <option value="AES192">AES-192</option>
                                                <option value="AES256">AES-256</option>
                                            </select>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Privacy Key</Label>
                                            <Input
                                                type="password"
                                                value={formData.priv_password || ""}
                                                onChange={(e) => setFormData({ ...formData, priv_password: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* REST API Support */}
                        {formData.protocol === "api" && (
                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <Label>API Identity (Key/ID)</Label>
                                    <Input
                                        value={formData.api_key || ""}
                                        onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                                        placeholder="Access Key ID"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Security Secret</Label>
                                    <Input
                                        type="password"
                                        value={formData.api_secret || ""}
                                        onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
                                        placeholder="Secret Access Token"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                        <Button variant="ghost" onClick={() => { setShowModal(false); setEditingCredential(null); }}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave} className="shadow-lg shadow-[rgba(6,182,212,0.2)] px-8">
                            <Check className="w-4 h-4 mr-2" />
                            {editingCredential ? "Save Changes" : "Commit to Vault"}
                        </Button>
                    </div>
                </div>
            </Modal>
        </PageContainer>
    );
}
