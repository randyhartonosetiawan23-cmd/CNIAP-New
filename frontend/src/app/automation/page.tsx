"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { Input } from "@/components/ui/input";
import {
    Server,
    Search,
    Play,
    Download,
    Terminal,
    CheckCircle,
    XCircle,
    Loader2,
    RefreshCw,
    Cpu,
    History,
} from "lucide-react";
import type { VendorInfo, AutomationResponse } from "@/services/automationApi";
import automationService from "@/services/automationApi";
import { apiFetch } from "@/utils/api";

// Types
interface Device {
    name: string;
    vendor: string;
    ip: string;
    status: "online" | "offline" | "unknown";
    lastBackup: string | null;
}

interface NasResponse {
    id: number;
    nasname: string;
    shortname: string;
    type: string;
    ports: number | null;
    description: string | null;
}

export default function AutomationPage() {
    const [devices, setDevices] = useState<Device[]>([]);
    const [vendors, setVendors] = useState<VendorInfo[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
    const [command, setCommand] = useState("");
    const [commandOutput, setCommandOutput] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [lastResult, setLastResult] = useState<AutomationResponse | null>(null);
    const [devicesLoading, setDevicesLoading] = useState(true);

    // Load devices from NAS API
    const loadDevices = useCallback(async () => {
        setDevicesLoading(true);
        try {
            const nasList = await apiFetch<NasResponse[]>("/radius/nas");
            const mapped: Device[] = (nasList || []).map(nas => ({
                name: nas.shortname || nas.nasname,
                vendor: nas.type || "generic",
                ip: nas.nasname,
                status: "online" as const, // Status will be determined by health check
                lastBackup: null
            }));
            setDevices(mapped);
        } catch (err) {
            console.error("Failed to load devices:", err);
        } finally {
            setDevicesLoading(false);
        }
    }, []);

    // Load vendors on mount
    useEffect(() => {
        automationService.listVendors()
            .then(res => setVendors(res.vendors))
            .catch(err => console.error("Failed to load vendors:", err));
        loadDevices();
    }, [loadDevices]);

    // Filter devices
    const filteredDevices = devices.filter(d =>
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.vendor.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Backup device
    const handleBackup = async (deviceName: string) => {
        setIsLoading(true);
        try {
            const result = await automationService.backupDevice(deviceName);
            setLastResult(result);
            if (result.success) {
                setCommandOutput(`✅ Backup completed for ${deviceName}\nConfig length: ${result.data?.config_length || 0} bytes`);
            } else {
                setCommandOutput(`❌ Backup failed: ${result.error}`);
            }
        } catch (err) {
            setCommandOutput(`❌ Error: ${err}`);
        } finally {
            setIsLoading(false);
        }
    };

    // Run command
    const handleRunCommand = async () => {
        if (!selectedDevice || !command.trim()) return;

        setIsLoading(true);
        try {
            const result = await automationService.runCommand(selectedDevice.name, command);
            setLastResult(result);
            if (result.success) {
                setCommandOutput(result.data?.output as string || "Command executed");
            } else {
                setCommandOutput(`❌ Error: ${result.error}`);
            }
        } catch (err) {
            setCommandOutput(`❌ Error: ${err}`);
        } finally {
            setIsLoading(false);
        }
    };

    // Batch backup
    const handleBatchBackup = async () => {
        setIsLoading(true);
        try {
            const result = await automationService.backupBatch({});
            setLastResult(result);
            if (result.success) {
                const { total, succeeded, failed } = result.data as { total: number; succeeded: number; failed: number };
                setCommandOutput(`✅ Batch backup completed\n${succeeded}/${total} succeeded, ${failed} failed`);
            } else {
                setCommandOutput(`❌ Batch backup failed: ${result.error}`);
            }
        } catch (err) {
            setCommandOutput(`❌ Error: ${err}`);
        } finally {
            setIsLoading(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case "online": return "success";
            case "offline": return "destructive";
            default: return "muted";
        }
    };

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Network Automation</h1>
                    <p className="text-gray-400">
                        Device backup, configuration push, and ad-hoc commands
                    </p>
                </div>
                <div className="flex gap-2">
                    <EnhancedButton
                        variant="secondary"
                        leftIcon={<RefreshCw className="h-4 w-4" />}
                        onClick={() => window.location.reload()}
                    >
                        Refresh
                    </EnhancedButton>
                    <EnhancedButton
                        variant="primary"
                        leftIcon={<Download className="h-4 w-4" />}
                        onClick={handleBatchBackup}
                        disabled={isLoading}
                    >
                        Backup All
                    </EnhancedButton>
                </div>
            </div>

            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Devices</span>
                        <Server className="h-4 w-4 text-gray-500" />
                    </div>
                    <div className="text-2xl font-bold text-white">{devices.length}</div>
                    <p className="text-xs text-gray-500">{devices.filter(d => d.status === "online").length} online</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Vendors</span>
                        <Cpu className="h-4 w-4 text-gray-500" />
                    </div>
                    <div className="text-2xl font-bold text-white">{vendors.length}</div>
                    <p className="text-xs text-gray-500">Supported platforms</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Backups Today</span>
                        <Download className="h-4 w-4 text-gray-500" />
                    </div>
                    <div className="text-2xl font-bold text-white">{devices.filter(d => d.lastBackup).length}</div>
                    <p className="text-xs text-gray-500">Configurations saved</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Last Action</span>
                        <History className="h-4 w-4 text-gray-500" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                        {lastResult?.success ? (
                            <CheckCircle className="h-6 w-6 text-green-400 inline" />
                        ) : lastResult?.error ? (
                            <XCircle className="h-6 w-6 text-red-400 inline" />
                        ) : (
                            "—"
                        )}
                    </div>
                    <p className="text-xs text-gray-500">{lastResult?.message || "No recent actions"}</p>
                </GlassCard>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                {/* Device List */}
                <GlassCard className="overflow-hidden">
                    <div className="p-4 border-b border-white/10">
                        <h3 className="text-lg font-semibold text-white">Devices</h3>
                        <p className="text-sm text-gray-400">Select a device to run commands</p>
                    </div>
                    <div className="p-4">
                        <Input
                            placeholder="Search devices..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            leftIcon={<Search className="h-4 w-4" />}
                            containerClassName="mb-4"
                        />
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                        {devicesLoading ? (
                            <div className="flex items-center justify-center py-8 text-gray-400">
                                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading devices...
                            </div>
                        ) : filteredDevices.length === 0 ? (
                            <div className="p-8 text-center text-gray-500">No devices found</div>
                        ) : filteredDevices.map((device) => (
                            <div
                                key={device.name}
                                onClick={() => setSelectedDevice(device)}
                                className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors border-b border-white/5 ${selectedDevice?.name === device.name
                                    ? "bg-blue-500/20 border-l-2 border-l-blue-400"
                                    : "hover:bg-white/5"
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    <Server className="h-4 w-4 text-gray-400" />
                                    <div>
                                        <span className="font-medium text-white">{device.name}</span>
                                        <p className="text-xs text-gray-500">{device.ip}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant="muted">{automationService.getVendorDisplayName(device.vendor)}</Badge>
                                    <Badge variant={getStatusColor(device.status) as "success" | "destructive" | "muted"}>
                                        {device.status}
                                    </Badge>
                                    <EnhancedButton
                                        variant="ghost"
                                        size="sm"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleBackup(device.name);
                                        }}
                                        disabled={isLoading || device.status === "offline"}
                                    >
                                        <Download className="h-4 w-4" />
                                    </EnhancedButton>
                                </div>
                            </div>
                        ))}
                    </div>
                </GlassCard>

                {/* Command Terminal */}
                <GlassCard className="flex flex-col">
                    <div className="p-4 border-b border-white/10">
                        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                            <Terminal className="h-5 w-5" />
                            Command Terminal
                        </h3>
                        <p className="text-sm text-gray-400">
                            {selectedDevice ? `Connected to ${selectedDevice.name}` : "Select a device first"}
                        </p>
                    </div>

                    <div className="flex-1 p-4 bg-black/30 font-mono text-sm overflow-auto min-h-[200px]">
                        {isLoading ? (
                            <div className="flex items-center gap-2 text-gray-400">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Executing...
                            </div>
                        ) : commandOutput ? (
                            <pre className="text-green-400 whitespace-pre-wrap">{commandOutput}</pre>
                        ) : (
                            <span className="text-gray-500">
                                {selectedDevice
                                    ? "Enter a command below and click Run"
                                    : "← Select a device from the list"}
                            </span>
                        )}
                    </div>

                    <div className="p-4 border-t border-white/10">
                        <div className="flex gap-2">
                            <Input
                                placeholder="show version, show interfaces status, etc."
                                value={command}
                                onChange={(e) => setCommand(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && handleRunCommand()}
                                disabled={!selectedDevice || isLoading}
                                containerClassName="flex-1"
                            />
                            <EnhancedButton
                                variant="primary"
                                leftIcon={<Play className="h-4 w-4" />}
                                onClick={handleRunCommand}
                                disabled={!selectedDevice || !command.trim() || isLoading}
                            >
                                Run
                            </EnhancedButton>
                        </div>
                    </div>
                </GlassCard>
            </div>

            {/* Vendor Support */}
            <GlassCard className="p-4">
                <h3 className="text-lg font-semibold text-white mb-4">Supported Vendors</h3>
                <div className="flex flex-wrap gap-2">
                    {vendors.map((v) => (
                        <Badge key={v.vendor} variant={v.preferred === "napalm" ? "info" : "default"}>
                            {automationService.getVendorDisplayName(v.vendor)}
                        </Badge>
                    ))}
                </div>
            </GlassCard>
        </div>
    );
}
