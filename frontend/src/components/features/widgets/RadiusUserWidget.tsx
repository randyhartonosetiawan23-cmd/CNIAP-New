/**
 * Enhanced RADIUS Active Sessions Widget - CNIAP v2
 * 
 * Standardized using BaseWidget architecture with real-time CoA controls.
 */

"use client";

import React, { useState } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { getActiveSessions, disconnectSession } from '@/services/radius-api';
import {
    User,
    Smartphone,
    MoreVertical,
    LogOut,
    Gauge,
    Activity,
    ArrowUpRight,
    ArrowDownLeft
} from "lucide-react";
import { Button } from '@/components/ui/Button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger
} from '@/components/ui/DropdownMenu';
import { useToast } from '@/context/ToastContext';
import { BandwidthControlModal } from '../radius/BandwidthControlModal';
import type { BaseWidgetProps } from '@/types/widget-base';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';

// Local types matching backend ActiveSession schema
interface RadiusSession {
    username: string;
    nas_ip_address: string | null;
    framed_ip_address: string | null;
    acct_session_id: string | null;
    acct_start_time: string | null;
    acct_input_octets: number;
    acct_output_octets: number;
    duration_seconds: number | null;
}

export function RadiusUserWidget(props: BaseWidgetProps) {
    const { showSuccess, showError } = useToast();
    const [selectedSession, setSelectedSession] = useState<RadiusSession | null>(null);
    const [isBandwidthModalOpen, setIsBandwidthModalOpen] = useState(false);

    const { data: sessions, state, refresh } = useWidgetData<RadiusSession[]>({
        fetchFn: () => getActiveSessions({ limit: 15 }),
        refreshInterval: props.config?.refreshInterval || 30,
    });

    const handleDisconnect = async (session: RadiusSession) => {
        if (!session.nas_ip_address) {
            showError("Cannot disconnect", "NAS IP address is unknown for this session.");
            return;
        }
        if (!confirm(`Are you sure you want to disconnect ${session.username}?`)) return;

        try {
            await disconnectSession({
                nas_ip: session.nas_ip_address,
                username: session.username,
            });
            showSuccess("Disconnected", `Successfully sent PoD for user ${session.username}`);
            refresh();
        } catch (err) {
            showError("Disconnect failed", (err as Error).message);
        }
    };

    const handleOpenBandwidth = (session: RadiusSession) => {
        setSelectedSession(session);
        setIsBandwidthModalOpen(true);
    };

    const formatBandwidth = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
    };

    // Move BandwidthControlModal out of loop
    return (
        <>
            <BaseWidget
                {...props}
                title={props.config?.title || "Active RADIUS Sessions"}
                state={state}
                onRefresh={refresh}
                contentClassName="p-0"
            >
                <div className="flex flex-col h-full bg-[rgba(2,6,23,0.2)]">
                    {/* Summary Mini Header */}
                    <div className="flex items-center gap-4 px-4 py-2 text-[10px] text-muted-foreground border-b border-border/20 bg-[rgba(2,6,23,0.4)]">
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[rgba(16,185,129,0.1)] text-emerald-500 border border-[rgba(16,185,129,0.2)]">
                            <Activity className="w-3 h-3" />
                            <span className="font-bold">{(sessions || []).length}</span> Active Sessions
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {!sessions || sessions.length === 0 ? (
                            <WidgetStates.Empty
                                title="No active RADIUS sessions"
                                message="No live sessions detected on the gateway right now."
                                help="Ensure the RADIUS accounting feed is enabled and reachable."
                                tips={["Check NAS connectivity.", "Verify time range and site scope."]}
                            />
                        ) : (
                            <div className="divide-y divide-border/10">
                                {sessions.map((session, idx) => (
                                    <div
                                        key={`${session.username}-${idx}`}
                                        className="flex items-center justify-between px-4 py-3 hover:bg-[rgba(6,182,212,0.05)] transition-all group"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="relative">
                                                <div className="w-10 h-10 rounded-xl bg-slate-900 border border-border/50 flex items-center justify-center text-primary group-hover:border-[rgba(6,182,212,0.3)] transition-colors">
                                                    {session.username.toLowerCase().includes("guest") ? (
                                                        <Smartphone className="w-5 h-5" />
                                                    ) : (
                                                        <User className="w-5 h-5" />
                                                    )}
                                                </div>
                                                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-success border-2 border-slate-950" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-white truncate leading-none mb-1">
                                                    {session.username}
                                                </p>
                                                <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium">
                                                    <span className="text-[rgba(6,182,212,0.7)]">{session.framed_ip_address || "DHCP Waiting"}</span>
                                                    <span className="w-1 h-1 rounded-full bg-slate-700" />
                                                    <span>NAS: {session.nas_ip_address}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            {/* Bandwidth Stats */}
                                            <div className="hidden md:flex flex-col items-end gap-1">
                                                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                                    <ArrowDownLeft className="w-3 h-3 text-emerald-500" />
                                                    {formatBandwidth(session.acct_output_octets)}
                                                </div>
                                                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                                    <ArrowUpRight className="w-3 h-3 text-blue-500" />
                                                    {formatBandwidth(session.acct_input_octets)}
                                                </div>
                                            </div>

                                            {/* Menu Actions */}
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <MoreVertical className="w-4 h-4 text-slate-400" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="bg-slate-900 border-slate-800 text-white">
                                                    <DropdownMenuItem
                                                        onClick={() => handleOpenBandwidth(session)}
                                                        className="focus:bg-[rgba(6,182,212,0.2)] focus:text-primary cursor-pointer"
                                                    >
                                                        <Gauge className="w-4 h-4 mr-2" /> Change Bandwidth
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => handleDisconnect(session)}
                                                        className="focus:bg-[rgba(244,63,94,0.2)] focus:text-rose-500 text-rose-500 cursor-pointer"
                                                    >
                                                        <LogOut className="w-4 h-4 mr-2" /> Disconnect User
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="p-3 border-t border-border/20 bg-[rgba(2,6,23,0.2)] text-center">
                        <Button variant="link" size="sm" className="h-6 text-[10px] uppercase tracking-tighter text-slate-500 hover:text-primary transition-colors">
                            Manage All Radius Infrastructure
                        </Button>
                    </div>
                </div>
            </BaseWidget>

            {selectedSession && (
                <BandwidthControlModal
                    session={{
                        username: selectedSession.username,
                        nas_ip_address: selectedSession.nas_ip_address || ''
                    }}
                    isOpen={isBandwidthModalOpen}
                    onClose={() => {
                        setIsBandwidthModalOpen(false);
                        setSelectedSession(null);
                    }}
                    onSuccess={refresh}
                />
            )}
        </>
    );
}

export default RadiusUserWidget;
