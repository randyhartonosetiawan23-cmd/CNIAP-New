/**
 * Zabbix Map Widget - CNIAP v2
 * 
 * Visualizes network topology using Zabbix sysmaps.
 */

"use client";

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { getZabbixMapDetails } from '@/services/zabbixApi';
import type { BaseWidgetProps } from '@/types/widget-base';
import { Network, Server, Router } from 'lucide-react';

interface ZabbixMapData {
    sysmapid: string;
    name: string;
    width: string;
    height: string;
    selements: Array<{
        selementid: string;
        elementtype: string;
        label: string;
        x: string;
        y: string;
        elementid?: string;
    }>;
    links: Array<{
        linkid: string;
        selementid1: string;
        selementid2: string;
        color: string;
    }>;
}

export function ZabbixMapWidget(props: BaseWidgetProps) {
    const mapId = (props.config?.dataSource?.params?.mapId as string) || "1";

    const { data, state, refresh } = useWidgetData<ZabbixMapData>({
        fetchFn: () => getZabbixMapDetails(mapId),
        refreshInterval: props.config?.refreshInterval || 300, // Maps change less frequently
        queryKey: ["zabbix-map", props.id, mapId],
    });

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "Network Topology"}
            state={state}
            onRefresh={refresh}
            contentClassName="p-0 relative bg-[rgba(2,6,23,0.5)]"
        >
            <div className="absolute inset-0 overflow-hidden">
                {/* Abstract Topology Grid - In a real app we'd use Canvas/SVG with real coords */}
                <div className="relative w-full h-full p-8 flex items-center justify-center">
                    {/* Visual Background Pattern */}
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#3b82f610_0%,transparent_70%)] opacity-[0.5]" />

                    {!data ? null : (
                        <div className="relative w-full h-full max-w-2xl max-h-96">
                            {/* Simplified Topology Layout based on Zabbix Map Data */}
                            {data.selements.map((el) => (
                                <div
                                    key={el.selementid}
                                    className="absolute flex flex-col items-center gap-1 group transition-transform hover:scale-110"
                                    style={{
                                        left: `${(parseInt(el.x) / parseInt(data.width)) * 100}%`,
                                        top: `${(parseInt(el.y) / parseInt(data.height)) * 100}%`,
                                        transform: 'translate(-50%, -50%)'
                                    }}
                                >
                                    <div className="w-10 h-10 rounded-full bg-slate-950 border border-slate-800 flex items-center justify-center text-primary shadow-lg shadow-[rgba(0,0,0,0.5)] group-hover:border-[rgba(6,182,212,0.5)] group-hover:bg-[rgba(6,182,212,0.05)] transition-all">
                                        {el.label.toLowerCase().includes('core') ? <Router className="w-5 h-5" /> : <Server className="w-5 h-5" />}
                                    </div>
                                    <span className="text-[9px] font-bold text-slate-400 bg-[rgba(2,6,23,0.8)] px-1.5 py-0.5 rounded border border-slate-800 group-hover:text-white transition-colors">
                                        {el.label}
                                    </span>
                                </div>
                            ))}

                            {/* SVG Layer for Links */}
                            <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.2]">
                                {data.links.map(link => {
                                    const e1 = data.selements.find(s => s.selementid === link.selementid1);
                                    const e2 = data.selements.find(s => s.selementid === link.selementid2);
                                    if (!e1 || !e2) return null;

                                    return (
                                        <line
                                            key={link.linkid}
                                            x1={`${(parseInt(e1.x) / parseInt(data.width)) * 100}%`}
                                            y1={`${(parseInt(e1.y) / parseInt(data.height)) * 100}%`}
                                            x2={`${(parseInt(e2.x) / parseInt(data.width)) * 100}%`}
                                            y2={`${(parseInt(e2.y) / parseInt(data.height)) * 100}%`}
                                            stroke="currentColor"
                                            strokeWidth="1"
                                            className="text-[rgba(6,182,212,0.5)]"
                                        />
                                    );
                                })}
                            </svg>
                        </div>
                    )}
                </div>
            </div>

            {/* Topology Status Overlay */}
            <div className="absolute bottom-4 left-4 p-2 rounded-lg bg-[rgba(2,6,23,0.8)] border border-[rgba(255,255,255,0.05)] backdrop-blur flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="text-[10px] font-bold text-slate-400">Stable</span>
                </div>
                <div className="w-px h-3 bg-[rgba(255,255,255,0.1)]" />
                <div className="flex items-center gap-1.5">
                    <Network className="w-3 h-3 text-primary" />
                    <span className="text-[10px] font-bold text-slate-400">L2 Unified</span>
                </div>
            </div>
        </BaseWidget>
    );
}

export default ZabbixMapWidget;
