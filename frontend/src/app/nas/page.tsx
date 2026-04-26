'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - NAS Device Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Network Access Server (NAS) device registry with:
 * - Device registration and configuration
 * - SNMP monitoring integration
 * - Zabbix host linking
 * - Multi-vendor support (MikroTik, Cisco, Ubiquiti)
 * 
 * @module pages/nas
 * @author CNIAP Team
 */

import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api-client';
import type { Nas, NasCreate, NasUpdate } from '@/types';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Settings, Plus, Router } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';

// Enum-like options
const NAS_TYPES = [
    { label: 'MikroTik RouterOS', value: 'mikrotik' },
    { label: 'Cisco IOS', value: 'cisco' },
    { label: 'Ubiquiti UniFi', value: 'ubiquiti' },
    { label: 'Other/Generic', value: 'other' }
];

const SNMP_VERSIONS = [
    { label: 'v1', value: 'v1' },
    { label: 'v2c', value: 'v2c' },
    { label: 'v3', value: 'v3' }
];

export default function NasPage() {
    const [nasList, setNasList] = useState<Nas[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingNas, setEditingNas] = useState<Nas | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Form
    const initialForm: NasCreate = {
        nasname: '', shortname: '', type: 'mikrotik', secret: '',
        is_monitored: true, snmp_version: 'v2c', snmp_port: 161,
        ports: null, server: null, community: 'public', zabbix_host_id: null,
        description: null, comment: null, tags: [], extra_data: {},
        site_id: null, rack_id: null, room_id: null, rack_position: null, rack_face: 'front'
    };
    const [formData, setFormData] = useState<NasCreate>(initialForm);
    const [formError, setFormError] = useState<string>('');

    const isValidIpOrHostname = (value: string): boolean => {
        const v = value.trim();
        if (!v) return false;
        const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
        const hostname = /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(\.(?!-)[a-zA-Z0-9-]{1,63})*$/;
        return ipv4.test(v) || hostname.test(v);
    };

    const validateNasForm = (): string | null => {
        if (!isValidIpOrHostname(formData.nasname)) {
            return 'IP address/hostname NAS tidak valid.';
        }

        if (!editingNas && (!formData.secret || formData.secret.trim().length < 12)) {
            return 'RADIUS secret minimal 12 karakter untuk keamanan.';
        }

        if (editingNas && formData.secret && formData.secret.trim().length > 0 && formData.secret.trim().length < 12) {
            return 'RADIUS secret baru minimal 12 karakter.';
        }

        if (!Number.isInteger(formData.snmp_port) || formData.snmp_port < 1 || formData.snmp_port > 65535) {
            return 'SNMP port harus di rentang 1-65535.';
        }

        if (formData.is_monitored && (!formData.community || formData.community.trim().length === 0)) {
            return 'SNMP community wajib diisi saat monitoring diaktifkan.';
        }

        return null;
    };

    const fetchNas = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<Nas[]>('/radius/nas');
            setNasList(data);
        } catch {
            showError("Load Failed", "Could not fetch NAS list.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchNas();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchNas]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const validationError = validateNasForm();
        if (validationError) {
            setFormError(validationError);
            showError('Validation Failed', validationError);
            return;
        }

        setFormError('');
        try {
            if (editingNas) {
                // Sanitize payload: only include fields allowed by NasUpdate schema
                // This prevents 422 errors due to extra='forbid' in the backend
                const allowedFields: (keyof NasUpdate)[] = [
                    'nasname', 'shortname', 'type', 'secret', 'ports', 'server', 
                    'community', 'snmp_version', 'snmp_port', 'zabbix_host_id', 
                    'is_monitored', 'description', 'comment', 'tags', 'extra_data', 
                    'site_id', 'rack_id', 'room_id', 'rack_position', 'rack_face'
                ];
                
                const payloadRecord: Partial<Record<keyof NasUpdate, NasCreate[keyof NasCreate]>> = {};
                allowedFields.forEach(field => {
                    const value = formData[field as keyof NasCreate];
                    if (value !== undefined) {
                        payloadRecord[field] = value;
                    }
                });

                const payload = payloadRecord as Partial<NasUpdate>;

                if (!payload.secret) delete payload.secret;
                
                await apiFetch(`/radius/nas/${editingNas.id}`, { 
                    method: 'PATCH', 
                    body: JSON.stringify(payload) 
                });
                showSuccess("Updated", `NAS ${formData.shortname || formData.nasname} updated.`);
            } else {
                await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
                showSuccess("Registered", `NAS ${formData.shortname} created.`);
            }
            setIsModalOpen(false);
            fetchNas();
        } catch (error) {
            showError("Operation Failed", (error as Error).message);
        }
    };

    const handleDelete = (nas: Nas) => {
        confirmDelete(
            `NAS ${nas.nasname}`,
            async () => {
                try {
                    await apiFetch(`/radius/nas/${nas.id}`, { method: 'DELETE' });
                    showSuccess('Deleted', 'NAS removed.');
                    void fetchNas();
                } catch {
                    showError('Delete Failed', 'Could not remove NAS.');
                }
            }
        );
    };

    const openEdit = (nas: Nas) => {
        setEditingNas(nas);
        setFormData({ ...nas, secret: '' }); // Don't show existing secret
        setFormError('');
        setIsModalOpen(true);
    };

    const columns: Column<Nas>[] = [
        {
            header: 'Device Identity',
            cell: (n) => (
                <div className="flex items-center gap-3">
                    <div className="bg-surface-highlight p-2 rounded-lg border border-[rgba(255,255,255,0.05)]">
                        <Router className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                        <div className="font-bold text-foreground">{n.shortname || n.nasname}</div>
                        <div className="text-sm text-gray-400">Radius &amp; SNMP Status</div>
                        <div className="text-xs text-foreground-muted font-mono">{n.nasname}</div>
                    </div>
                </div>
            )
        },
        { header: 'Type', accessorKey: 'type', cell: (n) => <span className="capitalize text-sm">{n.type}</span> },
        {
            header: 'Monitoring',
            cell: (n) => <StatusBadge status={n.is_monitored ? 'success' : 'neutral'} label={n.is_monitored ? 'Active' : 'Ignored'} />
        },
        { header: 'Community', accessorKey: 'community', cell: (n) => <span className="font-mono text-xs text-foreground-muted">{n.community}</span> }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="NAS Inventory"
                subtitle="Manage Network Access Servers (Routers/Switches) for RADIUS Authentication."
                actions={
                    <Button variant="default" onClick={() => { setEditingNas(null); setFormData(initialForm); setFormError(''); setIsModalOpen(true); }}>
                        <Plus className="w-4 h-4 mr-2" /> Register NAS
                    </Button>
                }
            />

            <Card className="p-0 overflow-hidden">
                <DataTable
                    title="Registered Devices"
                    data={nasList}
                    columns={columns}
                    loading={loading}
                    onRefresh={fetchNas}
                    enableSearch
                    searchPlaceholder="Search IP or Name..."
                    onEdit={openEdit}
                    onDelete={handleDelete}
                />
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingNas ? 'Edit Device' : 'Register New Device'}
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-6">
                    {formError && (
                        <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                            {formError}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground">IP Address / Hostname</label>
                            <Input
                                value={formData.nasname}
                                onChange={(e) => setFormData({ ...formData, nasname: e.target.value })}
                                placeholder="192.168.88.1"
                                required
                                className={!formData.nasname || isValidIpOrHostname(formData.nasname) ? '' : 'border-danger/60'}
                            />
                            {formData.nasname && !isValidIpOrHostname(formData.nasname) && (
                                <p className="text-xs text-danger">Masukkan IPv4 atau hostname yang valid.</p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground">Short Identifier</label>
                            <Input
                                value={formData.shortname || ''}
                                onChange={(e) => setFormData({ ...formData, shortname: e.target.value })}
                                placeholder="gw-main-01"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-muted-foreground ml-1">Device Vendor</label>
                            <div className="grid grid-cols-2 gap-2">
                                {NAS_TYPES.map(t => (
                                    <button
                                        type="button"
                                        key={t.value}
                                        onClick={() => setFormData({ ...formData, type: t.value })}
                                        className={`px-3 py-2 text-xs rounded-lg border transition-all ${formData.type === t.value ? 'bg-[rgba(6,182,212,0.2)] border-primary text-primary' : 'bg-surface border-border hover:bg-surface-highlight'}`}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground">RADIUS Secret</label>
                            <Input
                                type="password"
                                value={formData.secret || ''}
                                onChange={(e) => setFormData({ ...formData, secret: e.target.value })}
                                placeholder={editingNas ? "Unchanged" : "Secret Key"}
                                required={!editingNas}
                                className={formData.secret && formData.secret.length < 12 ? 'border-danger/60' : ''}
                            />
                            {formData.secret && formData.secret.length < 12 && (
                                <p className="text-xs text-danger">Minimal 12 karakter.</p>
                            )}
                        </div>
                    </div>

                    {/* Advanced Params */}
                    <div className="p-4 rounded-xl bg-surface/50 border border-border space-y-4">
                        <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
                            <Settings className="w-3 h-3" /> Management &amp; SNMP
                        </h4>

                        <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground">SNMP Community</label>
                                <Input
                                    value={formData.community || ''}
                                    onChange={(e) => setFormData({ ...formData, community: e.target.value })}
                                    placeholder="public"
                                    className={formData.is_monitored && !(formData.community || '').trim() ? 'border-danger/60' : ''}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground">SNMP Port</label>
                                <Input
                                    type="number"
                                    value={formData.snmp_port}
                                    onChange={(e) => {
                                        const port = Number.parseInt(e.target.value, 10);
                                        setFormData({ ...formData, snmp_port: Number.isNaN(port) ? 0 : port });
                                    }}
                                    className={formData.snmp_port < 1 || formData.snmp_port > 65535 ? 'border-danger/60' : ''}
                                />
                                {(formData.snmp_port < 1 || formData.snmp_port > 65535) && (
                                    <p className="text-xs text-danger">Rentang valid: 1-65535.</p>
                                )}
                            </div>
                            {/* Unified Select for Version */}
                            <div className="space-y-1">
                                <label className="text-xs font-medium text-muted-foreground">SNMP Ver</label>
                                <Select value={formData.snmp_version} onValueChange={(val) => setFormData({ ...formData, snmp_version: val })}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Version" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SNMP_VERSIONS.map(v => <SelectItem key={v.value} value={v.value}>{v.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 pt-2">
                            <Checkbox
                                id="monitor"
                                checked={formData.is_monitored}
                                onCheckedChange={(c) => setFormData({ ...formData, is_monitored: c as boolean })}
                            />
                            <label htmlFor="monitor" className="text-sm font-medium cursor-pointer select-none">Enable Availability Monitoring</label>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3">
                        <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="default">Save Configuration</Button>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
