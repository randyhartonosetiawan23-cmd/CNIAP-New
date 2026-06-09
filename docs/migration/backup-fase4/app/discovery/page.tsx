"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { PageContainer } from "@/components/ui/PageContainer"; // Fixed import
import { PageHeader } from "@/components/layout/PageHeader"; // Switched to Layout PageHeader
import { DataTable } from '@/components/ui/DataTable';
import type { Column } from '@/components/ui/DataTable';
import type { ScanResult, SNMPDeviceInfo } from "@/services/discovery-api";
import discoveryService from "@/services/discovery-api";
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
    XCircle,
    Share2 // Added icon for PageHeader
} from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/context/ToastContext";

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
    const { showSuccess, showError } = useToast();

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
            showSuccess("Device Promoted", `Device ${device.ip} promoted to NAS successfully!`);
        } catch (err) {
            console.error("Failed to promote device:", err);
            showError("Promotion Failed", `Failed to promote device: ${err}`);
        }
    };

    // Column Definitions for DataTable
    const columns: Column<SNMPDeviceInfo>[] = [
        {
            header: 'Device',
            cell: (device: SNMPDeviceInfo) => (
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-[rgba(6,182,212,0.1)] text-primary">
                        {getDeviceIcon(device)}
                    </div>
                    <div>
                        <span className="font-medium text-foreground block">
                            {device.sys_name || "Unknown"}
                        </span>
                        <p className="text-xs text-muted-foreground">{device.sys_contact || "—"}</p>
                    </div>
                </div>
            )
        },
        { header: 'IP Address', accessorKey: 'ip', cell: (d) => <span className="font-mono">{d.ip}</span> },
        { header: 'System Description', accessorKey: 'sys_descr', cell: (d) => <span className="text-sm truncate max-w-[200px] block" title={d.sys_descr || ''}>{d.sys_descr || "—"}</span> },
        { header: 'Location', accessorKey: 'sys_location', cell: (d) => <span className="text-muted-foreground text-sm">{d.sys_location || "—"}</span> },
        {
            header: 'Uptime',
            accessorKey: 'sys_uptime',
            cell: (device) => (
                <span className="text-muted-foreground text-sm font-mono">
                    {device.sys_uptime ? `${Math.floor(device.sys_uptime / 86400)}d ${Math.floor((device.sys_uptime % 86400) / 3600)}h` : "—"}
                </span>
            )
        },
        {
            header: 'Status',
            accessorKey: 'status',
            cell: (device) => (
                <div className="flex flex-col gap-1">
                    <Badge variant={device.status === "online" ? "success" : device.status === "offline" ? "destructive" : "outline"}>
                        {device.status}
                    </Badge>
                    {device.error && (
                        <p className="text-xs text-destructive max-w-[150px] truncate" title={device.error}>{device.error}</p>
                    )}
                </div>
            )
        },
        {
            header: 'Actions',
            cell: (device) => (
                <div className="flex justify-end gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        title="Promote to NAS"
                        onClick={() => handlePromoteToNAS(device)}
                        disabled={device.status !== 'online'}
                        className="hover:text-primary hover:bg-[rgba(6,182,212,0.1)]"
                    >
                        <Plus className="h-4 w-4" />
                    </Button>
                </div>
            )
        }
    ];

    // Stats
    const stats = {
        total: devices.length,
        online: devices.filter(d => d.status === "online").length,
        offline: devices.filter(d => d.status === "offline").length,
        error: devices.filter(d => d.status === "error").length,
        scansActive: activeScans.filter(s => s.status === 'scanning').length,
    };

    return (
        <PageContainer>
            {/* Header */}
            <PageHeader
                title="Network Discovery"
                subtitle={isScanning ? "Scanning..." : "Scan networks and discover devices via SNMP/SSH"}
                icon={Share2}
                breadcrumbs={[
                    { label: "Operations" },
                    { label: "Active Operations", href: "/discovery" }
                ]}
                actions={
                    <Button
                        variant="outline"
                        onClick={() => window.location.reload()}
                        className="bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] text-slate-300"
                    >
                        <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                    </Button>
                }
            />

            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-5">
                <Card className="p-4 hover:border-[rgba(6,182,212,0.5)] transition-colors">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Total Devices</span>
                        <Radar className="h-4 w-4 text-primary" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.total}</div>
                    <p className="text-xs text-muted-foreground">{stats.online} online</p>
                </Card>

                <Card className="p-4 hover:border-success/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Online</span>
                        <CheckCircle className="h-4 w-4 text-success" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.online}</div>
                </Card>

                <Card className="p-4 hover:border-destructive/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Offline</span>
                        <XCircle className="h-4 w-4 text-destructive" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.offline}</div>
                </Card>

                <Card className="p-4 hover:border-warning/50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Errors</span>
                        <HelpCircle className="h-4 w-4 text-warning" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.error}</div>
                </Card>

                <Card className="p-4 hover:border-border transition-colors">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Active Scans</span>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.scansActive}</div>
                </Card>
            </div>

            {/* Scan Controls */}
            <Card className="p-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Start New Scan</h3>
                <div className="flex gap-4 items-end">
                    <div className="flex-1">
                        <Input
                            placeholder="Enter network CIDR (e.g., 192.168.1.0/24)"
                            value={newNetwork}
                            onChange={(e) => setNewNetwork(e.target.value)}
                        />
                    </div>
                    <div className="w-40">
                        <Input
                            placeholder="SNMP Community"
                            value={snmpCommunity}
                            onChange={(e) => setSnmpCommunity(e.target.value)}
                        />
                    </div>
                    <Button
                        variant="default"
                        onClick={handleStartScan}
                        disabled={isScanning || !newNetwork.trim()}
                        className="mb-[1px]" // Alignment tweak for inputs label space
                    >
                        {isScanning ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radar className="h-4 w-4 mr-2" />}
                        {isScanning ? "Scanning..." : "Scan Network"}
                    </Button>
                </div>

                {/* Active Scans */}
                {activeScans.length > 0 && (
                    <div className="mt-6 space-y-2">
                        <h4 className="text-sm font-medium text-muted-foreground">Active Scans</h4>
                        {activeScans.slice(0, 5).map((scan) => (
                            <div key={scan.request_id} className="flex items-center justify-between p-3 rounded-lg bg-surface-highlight border border-border">
                                <div className="flex items-center gap-3">
                                    {scan.status === 'scanning' && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
                                    {scan.status === 'completed' && <CheckCircle className="h-4 w-4 text-success" />}
                                    {scan.status === 'error' && <XCircle className="h-4 w-4 text-destructive" />}
                                    <span className="font-mono text-foreground text-sm">{scan.cidr}</span>
                                </div>
                                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                    {scan.result && <span>{scan.result.total_hosts} hosts</span>}
                                    {scan.result && <span>{scan.result.discovered_devices.filter(d => d.status === 'online').length} online</span>}
                                    <span className="text-xs">{new Date(scan.startedAt).toLocaleTimeString()}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Device List */}
            <div className="flex items-center justify-end gap-2 mb-4">
                <div className="flex gap-2 w-full md:w-auto">
                    <div className="w-64 relative">
                        <Input
                            placeholder="Search IP, hostname..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9"
                        />
                        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    </div>
                    <Select value={filterStatus} onValueChange={setFilterStatus}>
                        <SelectTrigger className="w-[140px]">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Status</SelectItem>
                            <SelectItem value="online">Online</SelectItem>
                            <SelectItem value="offline">Offline</SelectItem>
                            <SelectItem value="error">Error</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <DataTable
                title="Discovered Devices"
                data={filteredDevices.map(device => ({ ...device, id: device.ip }))}
                columns={columns}
                enableSearch={false} // Custom search above
                pageSize={10}
            />
        </PageContainer>
    );
}
