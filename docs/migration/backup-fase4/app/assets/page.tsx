
'use client';

import { OrgTree } from '@/components/features/tree/OrgTree';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { TabPanel, Tabs, useTabs } from '@/components/ui/Tabs';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { Rack, Room, Site, SiteCreate } from '@/types';
import { apiFetch } from '@/lib/api-client';
import { DoorOpen, MapPin, Server } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';

// =============================================================================
// SITE TAB
// =============================================================================

function SitesTab() {
    const [sites, setSites] = useState<Site[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSite, setEditingSite] = useState<Site | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    const [formData, setFormData] = useState<SiteCreate>({
        name: '',
        code: '',
        address: null,
        latitude: null,
        longitude: null,
        description: null,
        is_active: true,
    });

    const fetchSites = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<Site[]>('/topology/sites');
            setSites(data);
        } catch (err) {
            showError('Failed to fetch sites', (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchSites();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchSites]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingSite) {
                await apiFetch(`/topology/sites/${editingSite.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(formData),
                });
                showSuccess('Site updated', `${formData.name} has been updated`);
            } else {
                await apiFetch('/topology/sites', {
                    method: 'POST',
                    body: JSON.stringify(formData),
                });
                showSuccess('Site created', `${formData.name} has been created`);
            }
            setIsModalOpen(false);
            fetchSites();
            resetForm();
        } catch (err) {
            showError('Operation failed', (err as Error).message);
        }
    };

    const handleDelete = (site: Site) => {
        confirmDelete(
            `site "${site.name}"`,
            async () => {
                try {
                    await apiFetch(`/topology/sites/${site.id}`, { method: 'DELETE' });
                    showSuccess('Site deleted', `${site.name} has been removed`);
                    void fetchSites();
                } catch (err) {
                    showError('Delete failed', (err as Error).message);
                }
            }
        );
    };

    const openCreate = () => {
        setEditingSite(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openEdit = (site: Site) => {
        setEditingSite(site);
        setFormData({
            name: site.name,
            code: site.code,
            address: site.address,
            latitude: site.latitude,
            longitude: site.longitude,
            description: site.description,
            is_active: site.is_active,
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({
            name: '',
            code: '',
            address: null,
            latitude: null,
            longitude: null,
            description: null,
            is_active: true,
        });
    };

    const columns: Column<Site>[] = [
        { header: 'Name', accessorKey: 'name' },
        { header: 'Code', accessorKey: 'code' },
        {
            header: 'Location',
            cell: (s: Site) => s.latitude && s.longitude
                ? <span className="text-emerald-400 text-sm">📍 {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}</span>
                : <span className="text-gray-500 text-sm">No coordinates</span>
        },
        {
            header: 'Status',
            cell: (s: Site) => <StatusBadge status={s.is_active ? 'online' : 'offline'} label={s.is_active ? 'Active' : 'Inactive'} />
        },
    ];

    return (
        <>
            <DataTable
                title="Sites"
                data={sites}
                columns={columns}
                loading={loading}
                onRefresh={fetchSites}
                onCreate={openCreate}
                onEdit={openEdit}
                onDelete={handleDelete}
            />

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingSite ? 'Edit Site' : 'Add Site'}>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Site Name</label>
                            <input
                                type="text"
                                required
                                className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                                value={formData.name}
                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                placeholder="Main Campus"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Code</label>
                            <input
                                type="text"
                                required
                                className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                                value={formData.code}
                                onChange={e => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                                placeholder="MAIN"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Address</label>
                        <input
                            type="text"
                            className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                            value={formData.address || ''}
                            onChange={e => setFormData({ ...formData, address: e.target.value || null })}
                            placeholder="Jl. Example No. 123"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Latitude</label>
                            <input
                                type="number"
                                step="0.000001"
                                className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                                value={formData.latitude || ''}
                                onChange={e => setFormData({ ...formData, latitude: e.target.value ? parseFloat(e.target.value) : null })}
                                placeholder="-6.914744"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Longitude</label>
                            <input
                                type="number"
                                step="0.000001"
                                className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                                value={formData.longitude || ''}
                                onChange={e => setFormData({ ...formData, longitude: e.target.value ? parseFloat(e.target.value) : null })}
                                placeholder="107.609810"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Description</label>
                        <textarea
                            className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
                            value={formData.description || ''}
                            onChange={e => setFormData({ ...formData, description: e.target.value || null })}
                            rows={2}
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            id="site_active"
                            checked={formData.is_active}
                            onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                            className="rounded"
                        />
                        <label htmlFor="site_active" className="text-sm">Active Site</label>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-[rgba(255,255,255,0.1)]">
                        <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-gray-400 hover:text-white">
                            Cancel
                        </button>
                        <button type="submit" className="px-6 py-2 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium">
                            {editingSite ? 'Update Site' : 'Create Site'}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
}

// =============================================================================
// ROOMS TAB
// =============================================================================

function RoomsTab() {
    const [rooms, setRooms] = useState<Room[]>([]);
    const [loading, setLoading] = useState(true);
    const { showError } = useToast();

    const fetchRooms = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<Room[]>('/topology/rooms');
            setRooms(data);
        } catch (err) {
            showError('Failed to fetch rooms', (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchRooms();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchRooms]);

    const columns: Column<Room>[] = [
        { header: 'Name', accessorKey: 'name' },
        { header: 'Code', accessorKey: 'code' },
        { header: 'Floor', accessorKey: 'floor' },
        {
            header: 'Type',
            cell: (r: Room) => <Badge variant="info">{r.room_type}</Badge>
        },
        {
            header: 'Capacity',
            cell: (r: Room) => r.capacity ? `${r.capacity} racks` : '-'
        },
    ];

    return (
        <DataTable
            title="Rooms"
            data={rooms}
            columns={columns}
            loading={loading}
            onRefresh={fetchRooms}
        />
    );
}

// =============================================================================
// RACKS TAB
// =============================================================================

function RacksTab() {
    const [racks, setRacks] = useState<Rack[]>([]);
    const [loading, setLoading] = useState(true);
    const { showError } = useToast();

    const fetchRacks = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<Rack[]>('/topology/racks');
            setRacks(data);
        } catch (err) {
            showError('Failed to fetch racks', (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchRacks();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchRacks]);

    const columns: Column<Rack>[] = [
        { header: 'Name', accessorKey: 'name' },
        {
            header: 'Units',
            cell: (r: Rack) => <Badge variant="default">{r.total_units}U</Badge>
        },
        { header: 'Description', accessorKey: 'description' },
    ];

    return (
        <DataTable
            title="Racks"
            data={racks}
            columns={columns}
            loading={loading}
            onRefresh={fetchRacks}
        />
    );
}

export default function AssetsPage() {
    const { activeTab, setActiveTab } = useTabs('sites');

    const tabs = [
        { id: 'sites', label: 'Sites', icon: <MapPin className="w-4 h-4" /> },
        { id: 'rooms', label: 'Rooms', icon: <DoorOpen className="w-4 h-4" /> },
        { id: 'racks', label: 'Racks', icon: <Server className="w-4 h-4" /> },
    ];

    return (
        <PageContainer fullWidth>
            <PageHeader
                title="Asset Inventory"
                subtitle="Manage sites, buildings, rooms, and racks"
                icon={Server}
                breadcrumbs={[{ label: 'Infrastructure' }, { label: 'Assets' }]}
            />

            <div className="flex flex-col lg:flex-row gap-6">
                {/* Sidebar Tree */}
                <div className="lg:w-1/4 min-w-62.5">
                    <Card className="h-[calc(100vh-200px)] flex flex-col">
                        <div className="p-3 border-b border-[rgba(255,255,255,0.1)] font-semibold text-sm text-gray-300">
                            Asset Explorer
                        </div>
                        <div className="flex-1 overflow-hidden">
                            <OrgTree onSelectNode={() => { /* Asset filter by node - planned */ }} />
                        </div>
                    </Card>
                </div>

                {/* Main Content */}
                <div className="flex-1 space-y-6 min-w-0">
                    <Tabs tabs={tabs} defaultTab="sites" onChange={setActiveTab} />
                    <Card className="min-h-125">
                        <TabPanel value="sites" activeTab={activeTab}>
                            <SitesTab />
                        </TabPanel>
                        <TabPanel value="rooms" activeTab={activeTab}>
                            <RoomsTab />
                        </TabPanel>
                        <TabPanel value="racks" activeTab={activeTab}>
                            <RacksTab />
                        </TabPanel>
                    </Card>
                </div>
            </div>
        </PageContainer>
    );
}
