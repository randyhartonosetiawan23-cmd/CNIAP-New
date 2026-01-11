"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { Input } from "@/components/ui/input";
import {
    Search,
    Radar,
    Server,
    Wifi,
    Router,
    Database,
    HelpCircle,
    RefreshCw,
    Plus,
    Trash2,
    Clock,
    CheckCircle,
    XCircle,
    Loader2,
} from "lucide-react";
import type { DiscoveredDevice, DiscoveryScan } from "@/services/discoveryApi";
import discoveryService from "@/services/discoveryApi";

export default function DiscoveryPage() {
    const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
    const [scans, setScans] = useState<DiscoveryScan[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [filterType, setFilterType] = useState<string>("all");
    const [isScanning, setIsScanning] = useState(false);
    const [newNetwork, setNewNetwork] = useState("");
    const [loading, setLoading] = useState(true);

    // Load data from API
    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [devicesRes, scansRes] = await Promise.all([
                discoveryService.getDevices(),
                discoveryService.getScans({ limit: 10 })
            ]);
            setDevices(devicesRes || []);
            setScans(scansRes || []);
        } catch (err) {
            console.error("Failed to load discovery data:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Filter devices
    const filteredDevices = devices.filter(d => {
        const matchesSearch =
            d.ip_address.includes(searchQuery) ||
            (d.hostname?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
            (d.vendor?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);
        const matchesType = filterType === "all" || d.device_type === filterType;
        return matchesSearch && matchesType;
    });

    // Start scan using real API
    const handleStartScan = async () => {
        if (!newNetwork.trim()) return;
        setIsScanning(true);

        try {
            const newScan = await discoveryService.startScan({ network: newNetwork });
            setScans(prev => [newScan, ...prev]);
            setNewNetwork("");
            // Poll for completion
            const pollInterval = setInterval(async () => {
                const updatedScans = await discoveryService.getScans({ limit: 10 });
                setScans(updatedScans || []);
                const scan = updatedScans?.find(s => s.id === newScan.id);
                if (scan && (scan.status === "completed" || scan.status === "failed")) {
                    clearInterval(pollInterval);
                    setIsScanning(false);
                    loadData(); // Refresh devices
                }
            }, 2000);
        } catch (err) {
            console.error("Scan failed:", err);
            setIsScanning(false);
        }
    };

    // Get device type icon
    const getDeviceIcon = (type: string) => {
        switch (type) {
            case "switch": return <Server className="h-4 w-4" />;
            case "router": return <Router className="h-4 w-4" />;
            case "ap": return <Wifi className="h-4 w-4" />;
            case "server": return <Database className="h-4 w-4" />;
            default: return <HelpCircle className="h-4 w-4" />;
        }
    };

    // Stats
    const stats = {
        total: devices.length,
        online: devices.filter(d => d.status === "online").length,
        switches: devices.filter(d => d.device_type === "switch").length,
        routers: devices.filter(d => d.device_type === "router").length,
        aps: devices.filter(d => d.device_type === "ap").length,
    };

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Network Discovery</h1>
                    <p className="text-gray-400">
                        {loading ? "Loading..." : "Scan networks and discover devices via SNMP/SSH"}
                    </p>
                </div>
                <EnhancedButton
                    variant="secondary"
                    leftIcon={<RefreshCw className="h-4 w-4" />}
                    onClick={() => window.location.reload()}
                >
                    Refresh
                </EnhancedButton>
            </div>

            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-5">
                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Total Devices</span>
                        <Radar className="h-4 w-4 text-blue-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.total}</div>
                    <p className="text-xs text-gray-500">{stats.online} online</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Switches</span>
                        <Server className="h-4 w-4 text-green-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.switches}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Routers</span>
                        <Router className="h-4 w-4 text-purple-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.routers}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Access Points</span>
                        <Wifi className="h-4 w-4 text-yellow-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.aps}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Scans Today</span>
                        <Clock className="h-4 w-4 text-gray-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{scans.length}</div>
                </GlassCard>
            </div>

            {/* Scan Controls */}
            <GlassCard className="p-4">
                <h3 className="text-lg font-semibold text-white mb-4">Start New Scan</h3>
                <div className="flex gap-4">
                    <Input
                        placeholder="Enter network CIDR (e.g., 192.168.1.0/24)"
                        value={newNetwork}
                        onChange={(e) => setNewNetwork(e.target.value)}
                        containerClassName="flex-1"
                    />
                    <EnhancedButton
                        variant="primary"
                        leftIcon={isScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
                        onClick={handleStartScan}
                        disabled={isScanning || !newNetwork.trim()}
                    >
                        {isScanning ? "Scanning..." : "Scan Network"}
                    </EnhancedButton>
                </div>

                {/* Recent Scans */}
                <div className="mt-4 space-y-2">
                    {scans.slice(0, 3).map((scan) => (
                        <div key={scan.id} className="flex items-center justify-between p-2 rounded bg-white/5">
                            <div className="flex items-center gap-3">
                                <Badge variant={scan.status === "completed" ? "success" : scan.status === "running" ? "info" : "muted"}>
                                    {scan.status}
                                </Badge>
                                <span className="font-mono text-white text-sm">{scan.network}</span>
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-400">
                                <span>{scan.devices_found} devices</span>
                                {scan.duration_seconds && <span>{scan.duration_seconds}s</span>}
                            </div>
                        </div>
                    ))}
                </div>
            </GlassCard>

            {/* Device List */}
            <GlassCard className="overflow-hidden">
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-semibold text-white">Discovered Devices</h3>
                            <p className="text-sm text-gray-400">Click to view details or promote to managed device</p>
                        </div>
                        <div className="flex gap-2">
                            <Input
                                placeholder="Search..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                leftIcon={<Search className="h-4 w-4" />}
                                containerClassName="w-64"
                            />
                            <select
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value)}
                                className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white text-sm"
                            >
                                <option value="all">All Types</option>
                                <option value="switch">Switches</option>
                                <option value="router">Routers</option>
                                <option value="ap">Access Points</option>
                                <option value="unknown">Unknown</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-white/10 bg-white/5">
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Device</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">IP / MAC</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Vendor / Model</th>
                                <th className="px-4 py-3 text-center text-xs font-medium text-gray-400 uppercase">SNMP</th>
                                <th className="px-4 py-3 text-center text-xs font-medium text-gray-400 uppercase">SSH</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                                <th className="px-4 py-3 w-24"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredDevices.map((device) => (
                                <tr
                                    key={device.id}
                                    className="border-b border-white/5 hover:bg-white/5 transition-colors"
                                >
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-white/10">
                                                {getDeviceIcon(device.device_type)}
                                            </div>
                                            <div>
                                                <span className="font-medium text-white">
                                                    {device.hostname || "Unknown"}
                                                </span>
                                                <p className="text-xs text-gray-500 capitalize">{device.device_type}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="font-mono text-white">{device.ip_address}</span>
                                        <p className="text-xs text-gray-500 font-mono">
                                            {device.mac_address || "—"}
                                        </p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="text-white">{device.vendor || "—"}</span>
                                        <p className="text-xs text-gray-500">{device.model || "—"}</p>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        {device.snmp_reachable ? (
                                            <CheckCircle className="h-4 w-4 text-green-400 mx-auto" />
                                        ) : (
                                            <XCircle className="h-4 w-4 text-gray-500 mx-auto" />
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        {device.ssh_reachable ? (
                                            <CheckCircle className="h-4 w-4 text-green-400 mx-auto" />
                                        ) : (
                                            <XCircle className="h-4 w-4 text-gray-500 mx-auto" />
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <Badge variant={device.status === "online" ? "success" : "destructive"}>
                                            {device.status}
                                        </Badge>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            <EnhancedButton variant="ghost" size="sm" title="Add to NAS">
                                                <Plus className="h-4 w-4" />
                                            </EnhancedButton>
                                            <EnhancedButton variant="ghost" size="sm" title="Delete">
                                                <Trash2 className="h-4 w-4 text-red-400" />
                                            </EnhancedButton>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </GlassCard>
        </div>
    );
}
