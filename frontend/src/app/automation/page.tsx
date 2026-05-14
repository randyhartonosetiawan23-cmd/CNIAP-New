'use client';

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageContainer } from "@/components/ui/PageContainer";
import { MetricCard } from "@/components/ui/MetricCard";
import {
    Server,
    Search,
    Play,
    Download,
    Terminal,
    Loader2,
    RefreshCw,
    Cpu,
    History,
} from "lucide-react";
import type { VendorInfo, AutomationResponse } from "@/services/automation-api";
import automationService from "@/services/automation-api";
import { apiFetch } from "@/lib/api-client";
import RollbackManager from "@/components/features/automation/RollbackManager";
import { Badge } from "@/components/ui/Badge";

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
        const initialTimer = setTimeout(() => {
            automationService.listVendors()
                .then(res => setVendors(res.vendors))
                .catch(err => console.error("Failed to load vendors:", err));
            void loadDevices();
        }, 0);
        return () => clearTimeout(initialTimer);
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
        <PageContainer fullWidth className="pb-10 space-y-6">
            <PageHeader
                title="Network Automation"
                subtitle="Device backup, configuration push, and ad-hoc commands."
                icon={Terminal}
                breadcrumbs={[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Automation" }
                ]}
                actions={
                    <div className="flex gap-3">
                        <Button
                            variant="secondary"
                            onClick={() => window.location.reload()}
                            size="sm"
                            className="bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.05)] backdrop-blur-md hover:bg-[rgba(255,255,255,0.1)] text-slate-300 transition-all duration-300"
                        >
                            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                        </Button>
                        <Button
                            variant="default"
                            onClick={handleBatchBackup}
                            disabled={isLoading}
                            isLoading={isLoading}
                            size="sm"
                            className="shadow-xl shadow-[rgba(6,182,212,0.2)] font-black uppercase tracking-widest text-[10px]"
                        >
                            <Download className="h-4 w-4 mr-2" /> Backup All
                        </Button>
                    </div>
                }
            />

            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <MetricCard
                    title="Devices"
                    value={devices.length.toString()}
                    trend={{
                        value: devices.filter(d => d.status === "online").length,
                        isPositive: true,
                        label: "online"
                    }}
                    icon={<Server className="h-5 w-5 text-indigo-400" />}
                    className="bg-[rgba(255,255,255,0.05)] backdrop-blur-md border-[rgba(255,255,255,0.1)]"
                />
                <MetricCard
                    title="Vendors"
                    value={vendors.length.toString()}
                    trend={{
                        value: 0,
                        isPositive: true,
                        label: "Supported"
                    }}
                    icon={<Cpu className="h-5 w-5 text-cyan-400" />}
                    className="bg-[rgba(255,255,255,0.05)] backdrop-blur-md border-[rgba(255,255,255,0.1)]"
                />
                <MetricCard
                    title="Backups Today"
                    value={devices.filter(d => d.lastBackup).length.toString()}
                    trend={{
                        value: 0,
                        isPositive: true,
                        label: "Saved configs"
                    }}
                    icon={<Download className="h-5 w-5 text-emerald-400" />}
                    className="bg-[rgba(255,255,255,0.05)] backdrop-blur-md border-[rgba(255,255,255,0.1)]"
                />
                <MetricCard
                    title="Last Action"
                    value={lastResult ? (lastResult.success ? "Success" : "Failed") : "Idle"}
                    icon={<History className="h-5 w-5 text-amber-400" />}
                    className="bg-[rgba(255,255,255,0.05)] backdrop-blur-md border-[rgba(255,255,255,0.1)]"
                />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                {/* Device List */}
                <Card className="overflow-hidden h-full flex flex-col glass-card border-[rgba(255,255,255,0.1)]">
                    <div className="p-4 border-b border-[rgba(255,255,255,0.1)]">
                        <h3 className="text-lg font-semibold text-white">Devices</h3>
                        <p className="text-sm text-slate-500">Select a device to run commands</p>
                    </div>
                    <div className="p-4">
                        <div className="relative group">
                            <Input
                                placeholder="Search devices..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 bg-white/[0.03] border-[rgba(255,255,255,0.05)] focus:border-[rgba(6,182,212,0.5)] transition-all duration-300"
                            />
                            <Search className="h-4 w-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto max-h-[500px]">
                        {devicesLoading ? (
                            <div className="flex items-center justify-center py-8 text-slate-500">
                                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading devices...
                            </div>
                        ) : filteredDevices.length === 0 ? (
                            <div className="p-8 text-center text-slate-500">No devices found</div>
                        ) : filteredDevices.map((device) => (
                            <div
                                key={device.name}
                                onClick={() => setSelectedDevice(device)}
                                className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors border-b border-[rgba(255,255,255,0.05)] ${selectedDevice?.name === device.name
                                    ? "bg-[rgba(6,182,212,0.1)] border-l-2 border-l-cyan-400"
                                    : "hover:bg-[rgba(255,255,255,0.05)]"
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    <Server className="h-4 w-4 text-slate-400" />
                                    <div>
                                        <span className="font-medium text-slate-200">{device.name}</span>
                                        <p className="text-xs text-slate-500">{device.ip}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant="secondary" className="bg-slate-800 text-slate-300">{automationService.getVendorDisplayName(device.vendor)}</Badge>
                                    <Badge variant={getStatusColor(device.status) as "success" | "destructive" | "default"}>
                                        {device.status}
                                    </Badge>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleBackup(device.name);
                                        }}
                                        disabled={isLoading || device.status === "offline"}
                                        className="hover:bg-[rgba(255,255,255,0.1)]"
                                    >
                                        <Download className="h-4 w-4 text-slate-400" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>

                {/* Command Terminal */}
                <Card className="flex flex-col h-full glass-card border-[rgba(255,255,255,0.1)]">
                    <div className="p-4 border-b border-[rgba(255,255,255,0.1)]">
                        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                            <Terminal className="h-5 w-5 text-indigo-400" />
                            Command Terminal
                        </h3>
                        <p className="text-sm text-slate-500">
                            {selectedDevice ? `Connected to ${selectedDevice.name}` : "Select a device first"}
                        </p>
                    </div>

                    <div className="flex-1 p-4 bg-[#020617]/80 font-mono text-sm overflow-auto min-h-[300px] max-h-[500px] border-b border-[rgba(255,255,255,0.05)]">
                        {isLoading ? (
                            <div className="flex items-center gap-2 text-slate-400">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Executing...
                            </div>
                        ) : commandOutput ? (
                            <pre className="text-emerald-400 whitespace-pre-wrap">{commandOutput}</pre>
                        ) : (
                            <span className="text-slate-600">
                                {selectedDevice
                                    ? "Enter a command below and click Run"
                                    : "← Select a device from the list"}
                            </span>
                        )}
                    </div>

                    <div className="p-4 border-t border-[rgba(255,255,255,0.05)] bg-white/[0.02]">
                        <div className="flex gap-2">
                            <div className="flex-1">
                                <Input
                                    placeholder="show version, show interfaces status, etc."
                                    value={command}
                                    onChange={(e) => setCommand(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && handleRunCommand()}
                                    disabled={!selectedDevice || isLoading}
                                    className="bg-[rgba(2,6,23,0.5)] border-[rgba(255,255,255,0.1)] font-mono text-sm"
                                />
                            </div>
                            <Button
                                variant="default"
                                onClick={handleRunCommand}
                                disabled={!selectedDevice || !command.trim() || isLoading}
                                className="shadow-lg shadow-[rgba(6,182,212,0.2)]"
                            >
                                <Play className="h-4 w-4 mr-2" /> Run
                            </Button>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Rollback Manager */}
            <RollbackManager />

            {/* Vendor Support */}
            <Card className="p-6 glass-card border-[rgba(255,255,255,0.1)]">
                <h3 className="text-lg font-semibold text-white mb-4">Supported Vendors</h3>
                <div className="flex flex-wrap gap-2">
                    {vendors.map((v) => (
                        <Badge key={v.vendor} variant={v.preferred === "napalm" ? "outline" : "default"} className="px-3 py-1">
                            {automationService.getVendorDisplayName(v.vendor)}
                        </Badge>
                    ))}
                </div>
            </Card>
        </PageContainer>
    );
}
