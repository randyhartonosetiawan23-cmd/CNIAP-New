"use client";

import { Badge } from "@/components/ui/badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { Input } from "@/components/ui/input";
import type { ScanResult, SNMPDeviceInfo } from "@/services/discoveryApi";
import discoveryService from "@/services/discoveryApi";
import {
    CheckCircle,
    Clock,
    Database,
    HelpCircle,
    Loader2,
    Plus,
    Radar,
    RefreshCw,
    Router,
    Search,
    Server,
    Wifi,
    XCircle
} from "lucide-react";
import { useEffect, useState } from "react";

interface ActiveScan {
    request_id: string;
    cidr: string;
    startedAt: Date;
    status: 'scanning' | 'completed' | 'error';
    result?: ScanResult;
}

export default function DiscoveryPage() {
    const [devices, setDevices] = useState<SNMPDeviceInfo[]>([]);
    const [activeScans, setActiveScans] = useState<ActiveScan[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [filterStatus, setFilterStatus] = useState<string>("all");
    const [isScanning, setIsScanning] = useState(false);
    const [newNetwork, setNewNetwork] = useState("");
    const [snmpCommunity, setSnmpCommunity] = useState("public");

    // Poll for scan results
    useEffect(() => {
        const pollScans = async () => {
            for (const scan of activeScans) {
                if (scan.status === 'scanning') {
                    try {
                        const result = await discoveryService.getScanResult(scan.request_id);
                        if (result.status === 'completed') {
                            // Update scan status
                            setActiveScans(prev =>
                                prev.map(s =>
                                    s.request_id === scan.request_id
                                        ? { ...s, status: 'completed', result }
                                        : s
                                )
                            );
                            // Add devices to list
                            setDevices(prev => [...result.discovered_devices, ...prev]);
                            setIsScanning(false);
                        }
                    } catch (err) {
                        console.error(`Failed to poll scan ${scan.request_id}:`, err);
                        setActiveScans(prev =>
                            prev.map(s =>
                                s.request_id === scan.request_id
                                    ? { ...s, status: 'error' }
                                    : s
                            )
                        );
                        setIsScanning(false);
                    }
                }
            }
        };

        const interval = setInterval(pollScans, 3000); // Poll every 3 seconds
        return () => clearInterval(interval);
    }, [activeScans]);

    // Filter devices
    const filteredDevices = devices.filter(d => {
        const matchesSearch =
            d.ip.includes(searchQuery) ||
            (d.sys_name?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
            (d.sys_descr?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);
        const matchesStatus = filterStatus === "all" || d.status === filterStatus;
        return matchesSearch && matchesStatus;
    });

    // Start scan using real API
    const handleStartScan = async () => {
        if (!newNetwork.trim()) return;
        setIsScanning(true);

        try {
            const scanResponse = await discoveryService.startScan({
                cidr: newNetwork,
                snmp_community: snmpCommunity,
            });

            // Add to active scans
            const newScan: ActiveScan = {
                request_id: scanResponse.request_id,
                cidr: newNetwork,
                startedAt: new Date(),
                status: 'scanning',
            };
            setActiveScans(prev => [newScan, ...prev]);
            setNewNetwork("");
        } catch (err) {
            console.error("Scan failed:", err);
            setIsScanning(false);
        }
    };

    // Get device type icon (infer from SNMP sysDescr)
    const getDeviceIcon = (device: SNMPDeviceInfo) => {
        const descr = device.sys_descr?.toLowerCase() || '';
        if (descr.includes('switch') || descr.includes('catalyst')) return <Server className="h-4 w-4" />;
        if (descr.includes('router') || descr.includes('ios')) return <Router className="h-4 w-4" />;
        if (descr.includes('access point') || descr.includes('ap') || descr.includes('wifi')) return <Wifi className="h-4 w-4" />;
        if (descr.includes('server') || descr.includes('linux') || descr.includes('windows')) return <Database className="h-4 w-4" />;
        return <HelpCircle className="h-4 w-4" />;
    };

    // Handle promote to NAS
    const handlePromoteToNAS = async (device: SNMPDeviceInfo) => {
        const shortname = device.sys_name?.toLowerCase().replace(/\s+/g, '-') || `device-${device.ip.replace(/\./g, '-')}`;
        const secret = prompt(`Enter RADIUS shared secret for ${device.ip}:`);
        if (!secret) return;

        try {
            await discoveryService.promoteDevice({
                ip: device.ip,
                shortname,
                secret,
                description: device.sys_descr || undefined,
                nas_type: 'other',
            });
            alert(`Device ${device.ip} promoted to NAS successfully!`);
        } catch (err) {
            console.error("Failed to promote device:", err);
            alert(`Failed to promote device: ${err}`);
        }
    };

    // Stats
    const stats = {
        total: devices.length,
        online: devices.filter(d => d.status === "online").length,
        offline: devices.filter(d => d.status === "offline").length,
        error: devices.filter(d => d.status === "error").length,
        scansActive: activeScans.filter(s => s.status === 'scanning').length,
    };

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Network Discovery</h1>
                    <p className="text-gray-400">
                        {isScanning ? "Scanning..." : "Scan networks and discover devices via SNMP/SSH"}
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
                        <span className="text-sm text-gray-400">Online</span>
                        <CheckCircle className="h-4 w-4 text-green-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.online}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Offline</span>
                        <XCircle className="h-4 w-4 text-red-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.offline}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Errors</span>
                        <HelpCircle className="h-4 w-4 text-yellow-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.error}</div>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Active Scans</span>
                        <Clock className="h-4 w-4 text-gray-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">{stats.scansActive}</div>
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
                    <Input
                        placeholder="SNMP Community"
                        value={snmpCommunity}
                        onChange={(e) => setSnmpCommunity(e.target.value)}
                        containerClassName="w-40"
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

                {/* Active Scans */}
                {activeScans.length > 0 && (
                    <div className="mt-4 space-y-2">
                        <h4 className="text-sm font-medium text-gray-400">Active Scans</h4>
                        {activeScans.slice(0, 5).map((scan) => (
                            <div key={scan.request_id} className="flex items-center justify-between p-3 rounded bg-white/5">
                                <div className="flex items-center gap-3">
                                    {scan.status === 'scanning' && <Loader2 className="h-4 w-4 animate-spin text-blue-400" />}
                                    {scan.status === 'completed' && <CheckCircle className="h-4 w-4 text-green-400" />}
                                    {scan.status === 'error' && <XCircle className="h-4 w-4 text-red-400" />}
                                    <span className="font-mono text-white text-sm">{scan.cidr}</span>
                                </div>
                                <div className="flex items-center gap-4 text-sm text-gray-400">
                                    {scan.result && <span>{scan.result.total_hosts} hosts</span>}
                                    {scan.result && <span>{scan.result.discovered_devices.filter(d => d.status === 'online').length} online</span>}
                                    <span className="text-xs">{new Date(scan.startedAt).toLocaleTimeString()}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </GlassCard>

            {/* Device List */}
            <GlassCard className="overflow-hidden">
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-semibold text-white">Discovered Devices</h3>
                            <p className="text-sm text-gray-400">Click &quot;+&quot; to promote device to RADIUS NAS</p>
                        </div>
                        <div className="flex gap-2">
                            <Input
                                placeholder="Search IP, hostname..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                leftIcon={<Search className="h-4 w-4" />}
                                containerClassName="w-64"
                            />
                            <select
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white text-sm"
                            >
                                <option value="all">All Status</option>
                                <option value="online">Online</option>
                                <option value="offline">Offline</option>
                                <option value="error">Error</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    {filteredDevices.length === 0 ? (
                        <div className="p-12 text-center">
                            <Radar className="h-12 w-12 text-gray-600 mx-auto mb-4" />
                            <p className="text-gray-400">No devices discovered yet</p>
                            <p className="text-sm text-gray-500 mt-2">Start a network scan to discover devices</p>
                        </div>
                    ) : (
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-white/10 bg-white/5">
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Device</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">IP Address</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">System Description</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Location</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Uptime</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                                    <th className="px-4 py-3 w-24"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredDevices.map((device, idx) => (
                                    <tr
                                        key={`${device.ip}-${idx}`}
                                        className="border-b border-white/5 hover:bg-white/5 transition-colors"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 rounded-lg bg-white/10">
                                                    {getDeviceIcon(device)}
                                                </div>
                                                <div>
                                                    <span className="font-medium text-white">
                                                        {device.sys_name || "Unknown"}
                                                    </span>
                                                    <p className="text-xs text-gray-500">{device.sys_contact || "—"}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="font-mono text-white">{device.ip}</span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="text-white text-sm">{device.sys_descr || "—"}</span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="text-gray-400 text-sm">{device.sys_location || "—"}</span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="text-gray-400 text-sm">
                                                {device.sys_uptime ? `${Math.floor(device.sys_uptime / 86400)}d ${Math.floor((device.sys_uptime % 86400) / 3600)}h` : "—"}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge variant={device.status === "online" ? "success" : device.status === "offline" ? "destructive" : "muted"}>
                                                {device.status}
                                            </Badge>
                                            {device.error && (
                                                <p className="text-xs text-red-400 mt-1">{device.error}</p>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                <EnhancedButton
                                                    variant="ghost"
                                                    size="sm"
                                                    title="Promote to NAS"
                                                    onClick={() => handlePromoteToNAS(device)}
                                                    disabled={device.status !== 'online'}
                                                >
                                                    <Plus className="h-4 w-4" />
                                                </EnhancedButton>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </GlassCard>
        </div>
    );
}
