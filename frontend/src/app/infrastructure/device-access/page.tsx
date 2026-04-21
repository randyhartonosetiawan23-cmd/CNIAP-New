"use client";

/**
 * Device Access Management Page
 *
 * Manage network device access credentials and SSH/SNMP configurations
 * Features:
 * - Credential vault with encryption
 * - Device groups and templates
 * - Bulk credential operations
 * - Access audit logging
 */

import { Card } from "@/components/ui/Card";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { PremiumInput } from "@/components/ui/PremiumInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/context/ToastContext";
import { apiDelete, apiFetch, apiPost, apiPut } from "@/lib/api-client";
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
    Trash2
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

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
    { value: "ssh", label: "SSH", icon: Terminal },
    { value: "snmp_v2", label: "SNMP v2c", icon: Network },
    { value: "snmp_v3", label: "SNMP v3", icon: Shield },
    { value: "telnet", label: "Telnet", icon: Terminal },
    { value: "api", label: "REST API", icon: Settings },
];

export default function DeviceAccessPage() {
    const { showSuccess, showError } = useToast();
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
                apiFetch<{ data: DeviceCredential[] }>("/topology/device-credentials"),
                apiFetch<{ data: DeviceGroup[] }>("/topology/device-groups"),
            ]);
            setCredentials(credsRes?.data || []);
            setGroups(groupsRes?.data || []);
        } catch (error) {
            console.error("Failed to fetch device access data:", error);
            showError("Failed to load data", "Could not fetch device credentials.");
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
                showSuccess("Updated", "Credential updated successfully");
            } else {
                await apiPost("/topology/device-credentials", formData);
                showSuccess("Created", "Credential created successfully");
            }
            setShowModal(false);
            setEditingCredential(null);
            setFormData({
                protocol: "ssh",
                port: 22,
                security_level: "authPriv",
                auth_protocol: "SHA256",
                priv_protocol: "AES256",
            });
            fetchData();
        } catch {
            showError("Error", "Failed to save credential");
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete this credential?")) return;
        try {
            await apiDelete(`/topology/device-credentials/${id}`);
            showSuccess("Deleted", "Credential deleted successfully");
            fetchData();
        } catch {
            showError("Error", "Failed to delete credential");
        }
    };

    const handleTestConnection = async (credential: DeviceCredential, deviceIp?: string) => {
        setTestingConnection(credential.id);
        try {
            await apiPost(`/topology/device-credentials/${credential.id}/test`, {
                device_ip: deviceIp || "10.0.0.1",
            });
            showSuccess("Success", "Connection test passed");
        } catch {
            showError("Failed", "Connection test failed");
        } finally {
            setTestingConnection(null);
        }
    };

    const togglePasswordVisibility = (id: string) => {
        setShowPasswords((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const toggleGroupExpand = (id: string) => {
        setExpandedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        showSuccess("Copied", "Value copied to clipboard");
    };

    const getProtocolIcon = (protocol: string) => {
        const opt = PROTOCOL_OPTIONS.find((p) => p.value === protocol);
        return opt ? opt.icon : Settings;
    };

    const openEditModal = (credential: DeviceCredential) => {
        setEditingCredential(credential);
        setFormData({
            ...credential,
        });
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
                <div className="flex items-center justify-center h-96">
                    <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Device Access Management"
                description="Manage credentials for network device access (SSH, SNMP, API)"
                actions={
                    <button
                        onClick={openCreateModal}
                        className="flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition"
                    >
                        <Plus className="w-4 h-4" />
                        Add Credential
                    </button>
                }
            />

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-500/20 rounded-lg">
                            <Key className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{credentials.length}</p>
                            <p className="text-sm text-gray-400">Credentials</p>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-500/20 rounded-lg">
                            <Server className="w-5 h-5 text-green-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">
                                {credentials.reduce((sum, c) => sum + c.device_count, 0)}
                            </p>
                            <p className="text-sm text-gray-400">Managed Devices</p>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-500/20 rounded-lg">
                            <Network className="w-5 h-5 text-purple-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">{groups.length}</p>
                            <p className="text-sm text-gray-400">Device Groups</p>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-yellow-500/20 rounded-lg">
                            <Shield className="w-5 h-5 text-yellow-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">
                                {credentials.filter((c) => c.protocol === "snmp_v3").length}
                            </p>
                            <p className="text-sm text-gray-400">SNMPv3 (Secure)</p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Credentials List */}
            <Card className="p-6 mb-6">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Lock className="w-5 h-5 text-primary-400" />
                    Credential Vault
                </h3>

                <div className="space-y-3">
                    {credentials.map((cred) => {
                        const ProtocolIcon = getProtocolIcon(cred.protocol);
                        const isPasswordVisible = showPasswords.has(cred.id);

                        return (
                            <div
                                key={cred.id}
                                className="p-4 bg-gray-800/50 rounded-lg border border-gray-700 hover:border-gray-600 transition"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="p-2 bg-gray-700 rounded-lg">
                                            <ProtocolIcon className="w-5 h-5 text-gray-300" />
                                        </div>
                                        <div>
                                            <h4 className="text-white font-medium flex items-center gap-2">
                                                {cred.name}
                                                <StatusBadge
                                                    status={cred.protocol === "snmp_v3" || cred.protocol === "ssh" ? "active" : "warning"}
                                                    className="text-xs"
                                                />
                                            </h4>
                                            <p className="text-sm text-gray-400">{cred.description}</p>
                                            <div className="flex items-center gap-4 mt-1 text-xs text-gray-500">
                                                <span>{PROTOCOL_OPTIONS.find((p) => p.value === cred.protocol)?.label}</span>
                                                <span>•</span>
                                                <span>{cred.device_count} devices</span>
                                                {cred.last_used && (
                                                    <>
                                                        <span>•</span>
                                                        <span>Last used: {new Date(cred.last_used).toLocaleDateString()}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => handleTestConnection(cred)}
                                            disabled={testingConnection === cred.id}
                                            className="p-2 text-gray-400 hover:text-green-400 transition"
                                            title="Test Connection"
                                        >
                                            {testingConnection === cred.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <RefreshCw className="w-4 h-4" />
                                            )}
                                        </button>
                                        <button
                                            onClick={() => togglePasswordVisibility(cred.id)}
                                            className="p-2 text-gray-400 hover:text-white transition"
                                            title="Toggle Visibility"
                                        >
                                            {isPasswordVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        </button>
                                        <button
                                            onClick={() => openEditModal(cred)}
                                            className="p-2 text-gray-400 hover:text-blue-400 transition"
                                            title="Edit"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(cred.id)}
                                            className="p-2 text-gray-400 hover:text-red-400 transition"
                                            title="Delete"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Credential Details (when visible) */}
                                {isPasswordVisible && (
                                    <div className="mt-4 p-3 bg-gray-900/50 rounded border border-gray-700">
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                            {cred.username && (
                                                <div>
                                                    <p className="text-gray-500">Username</p>
                                                    <p className="text-white font-mono flex items-center gap-2">
                                                        {cred.username}
                                                        <button onClick={() => copyToClipboard(cred.username!)}>
                                                            <Copy className="w-3 h-3 text-gray-500 hover:text-white" />
                                                        </button>
                                                    </p>
                                                </div>
                                            )}
                                            {cred.password && (
                                                <div>
                                                    <p className="text-gray-500">Password</p>
                                                    <p className="text-white font-mono flex items-center gap-2">
                                                        ••••••••
                                                        <button onClick={() => copyToClipboard(cred.password!)}>
                                                            <Copy className="w-3 h-3 text-gray-500 hover:text-white" />
                                                        </button>
                                                    </p>
                                                </div>
                                            )}
                                            {cred.port && (
                                                <div>
                                                    <p className="text-gray-500">Port</p>
                                                    <p className="text-white font-mono">{cred.port}</p>
                                                </div>
                                            )}
                                            {cred.community && (
                                                <div>
                                                    <p className="text-gray-500">Community</p>
                                                    <p className="text-white font-mono flex items-center gap-2">
                                                        {cred.community}
                                                        <button onClick={() => copyToClipboard(cred.community!)}>
                                                            <Copy className="w-3 h-3 text-gray-500 hover:text-white" />
                                                        </button>
                                                    </p>
                                                </div>
                                            )}
                                            {cred.security_level && (
                                                <div>
                                                    <p className="text-gray-500">Security Level</p>
                                                    <p className="text-white">{cred.security_level}</p>
                                                </div>
                                            )}
                                            {cred.auth_protocol && (
                                                <div>
                                                    <p className="text-gray-500">Auth Protocol</p>
                                                    <p className="text-white">{cred.auth_protocol}</p>
                                                </div>
                                            )}
                                            {cred.priv_protocol && (
                                                <div>
                                                    <p className="text-gray-500">Privacy Protocol</p>
                                                    <p className="text-white">{cred.priv_protocol}</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </Card>

            {/* Device Groups */}
            <Card className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Network className="w-5 h-5 text-primary-400" />
                    Device Groups
                </h3>

                <div className="space-y-2">
                    {groups.map((group) => {
                        const credential = credentials.find((c) => c.id === group.credential_id);
                        const isExpanded = expandedGroups.has(group.id);

                        return (
                            <div key={group.id} className="border border-gray-700 rounded-lg overflow-hidden">
                                <div
                                    className="p-4 bg-gray-800/50 flex items-center justify-between cursor-pointer hover:bg-gray-800 transition"
                                    onClick={() => toggleGroupExpand(group.id)}
                                >
                                    <div className="flex items-center gap-3">
                                        {isExpanded ? (
                                            <ChevronDown className="w-4 h-4 text-gray-400" />
                                        ) : (
                                            <ChevronRight className="w-4 h-4 text-gray-400" />
                                        )}
                                        <div>
                                            <h4 className="text-white font-medium">{group.name}</h4>
                                            <p className="text-sm text-gray-400">
                                                {group.device_count} devices • Credential: {credential?.name || "Unknown"}
                                            </p>
                                        </div>
                                    </div>
                                    <StatusBadge status="active" />
                                </div>

                                {isExpanded && (
                                    <div className="p-4 bg-gray-900/50 border-t border-gray-700">
                                        <p className="text-sm text-gray-400 mb-2">{group.description}</p>
                                        <div className="flex flex-wrap gap-2">
                                            {group.devices.slice(0, 10).map((device, i) => (
                                                <span key={i} className="px-2 py-1 bg-gray-800 rounded text-sm text-gray-300 font-mono">
                                                    {device}
                                                </span>
                                            ))}
                                            {group.devices.length > 10 && (
                                                <span className="px-2 py-1 bg-gray-700 rounded text-sm text-gray-400">
                                                    +{group.devices.length - 10} more
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </Card>

            {/* Add/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b border-gray-700">
                            <h3 className="text-xl font-semibold text-white">
                                {editingCredential ? "Edit Credential" : "Add New Credential"}
                            </h3>
                        </div>

                        <div className="p-6 space-y-4">
                            <PremiumInput
                                label="Name"
                                value={formData.name || ""}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g., SSH Admin Credential"
                                required
                            />

                            <PremiumInput
                                label="Description"
                                value={formData.description || ""}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="Description of this credential"
                            />

                            <div>
                                <label className="block text-sm font-medium text-gray-400 mb-2">Protocol</label>
                                <div className="grid grid-cols-5 gap-2">
                                    {PROTOCOL_OPTIONS.map((opt) => (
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
                                            className={`p-3 rounded-lg border text-center transition ${formData.protocol === opt.value
                                                ? "border-primary-500 bg-primary-500/20 text-white"
                                                : "border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600"
                                                }`}
                                        >
                                            <opt.icon className="w-5 h-5 mx-auto mb-1" />
                                            <span className="text-xs">{opt.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* SSH/Telnet Fields */}
                            {(formData.protocol === "ssh" || formData.protocol === "telnet") && (
                                <>
                                    <div className="grid grid-cols-2 gap-4">
                                        <PremiumInput
                                            label="Username"
                                            value={formData.username || ""}
                                            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                            placeholder="admin"
                                            required
                                        />
                                        <PremiumInput
                                            label="Port"
                                            type="number"
                                            value={formData.port || 22}
                                            onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) })}
                                        />
                                    </div>
                                    <PremiumInput
                                        label="Password"
                                        type="password"
                                        value={formData.password || ""}
                                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                        placeholder="••••••••"
                                    />
                                    {formData.protocol === "ssh" && (
                                        <div>
                                            <label className="block text-sm font-medium text-gray-400 mb-1">
                                                Private Key (optional)
                                            </label>
                                            <textarea
                                                value={formData.private_key || ""}
                                                onChange={(e) => setFormData({ ...formData, private_key: e.target.value })}
                                                rows={4}
                                                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white font-mono text-sm"
                                            />
                                        </div>
                                    )}
                                </>
                            )}

                            {/* SNMP v2 Fields */}
                            {formData.protocol === "snmp_v2" && (
                                <PremiumInput
                                    label="Community String"
                                    value={formData.community || ""}
                                    onChange={(e) => setFormData({ ...formData, community: e.target.value })}
                                    placeholder="public"
                                    required
                                />
                            )}

                            {/* SNMP v3 Fields */}
                            {formData.protocol === "snmp_v3" && (
                                <>
                                    <PremiumInput
                                        label="Username"
                                        value={formData.username || ""}
                                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                        placeholder="snmpadmin"
                                        required
                                    />
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">Security Level</label>
                                        <select
                                            value={formData.security_level}
                                            onChange={(e) =>
                                                setFormData({
                                                    ...formData,
                                                    security_level: e.target.value as DeviceCredential["security_level"],
                                                })
                                            }
                                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                                        >
                                            <option value="noAuthNoPriv">No Auth, No Privacy</option>
                                            <option value="authNoPriv">Auth, No Privacy</option>
                                            <option value="authPriv">Auth + Privacy (Recommended)</option>
                                        </select>
                                    </div>
                                    {formData.security_level !== "noAuthNoPriv" && (
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-medium text-gray-400 mb-1">Auth Protocol</label>
                                                <select
                                                    value={formData.auth_protocol}
                                                    onChange={(e) =>
                                                        setFormData({
                                                            ...formData,
                                                            auth_protocol: e.target.value as DeviceCredential["auth_protocol"],
                                                        })
                                                    }
                                                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                                                >
                                                    <option value="MD5">MD5 (Legacy)</option>
                                                    <option value="SHA">SHA-1</option>
                                                    <option value="SHA256">SHA-256 (Recommended)</option>
                                                    <option value="SHA512">SHA-512</option>
                                                </select>
                                            </div>
                                            <PremiumInput
                                                label="Auth Password"
                                                type="password"
                                                value={formData.auth_password || ""}
                                                onChange={(e) => setFormData({ ...formData, auth_password: e.target.value })}
                                            />
                                        </div>
                                    )}
                                    {formData.security_level === "authPriv" && (
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-medium text-gray-400 mb-1">Privacy Protocol</label>
                                                <select
                                                    value={formData.priv_protocol}
                                                    onChange={(e) =>
                                                        setFormData({
                                                            ...formData,
                                                            priv_protocol: e.target.value as DeviceCredential["priv_protocol"],
                                                        })
                                                    }
                                                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                                                >
                                                    <option value="DES">DES (Legacy)</option>
                                                    <option value="AES">AES-128</option>
                                                    <option value="AES192">AES-192</option>
                                                    <option value="AES256">AES-256 (Recommended)</option>
                                                </select>
                                            </div>
                                            <PremiumInput
                                                label="Privacy Password"
                                                type="password"
                                                value={formData.priv_password || ""}
                                                onChange={(e) => setFormData({ ...formData, priv_password: e.target.value })}
                                            />
                                        </div>
                                    )}
                                </>
                            )}

                            {/* API Fields */}
                            {formData.protocol === "api" && (
                                <>
                                    <PremiumInput
                                        label="API Key"
                                        value={formData.api_key || ""}
                                        onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                                        placeholder="API Key"
                                        required
                                    />
                                    <PremiumInput
                                        label="API Secret"
                                        type="password"
                                        value={formData.api_secret || ""}
                                        onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
                                        placeholder="API Secret"
                                    />
                                </>
                            )}
                        </div>

                        <div className="p-6 border-t border-gray-700 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    setShowModal(false);
                                    setEditingCredential(null);
                                }}
                                className="px-4 py-2 text-gray-400 hover:text-white transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSave}
                                className="flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition"
                            >
                                <Check className="w-4 h-4" />
                                {editingCredential ? "Save Changes" : "Create Credential"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Security Warning */}
            <div className="mt-6 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                    <p className="text-yellow-400 font-medium">Security Notice</p>
                    <p className="text-gray-400 mt-1">
                        Credentials are encrypted at rest using AES-256. For production environments, consider using a dedicated
                        secrets manager like HashiCorp Vault. Avoid using SNMPv2 or Telnet for sensitive operations.
                    </p>
                </div>
            </div>
        </PageContainer>
    );
}
