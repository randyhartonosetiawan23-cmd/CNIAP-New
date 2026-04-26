"use client";

import React, { useEffect, useState } from "react";
import {
    Activity,
    ExternalLink,
    AlertTriangle,
    ArrowLeft,
    RefreshCw,
    Maximize2,
    Minimize2
} from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";

interface EmbedResponse {
    url: string;
    type: string;
    warning: string;
    valid_until: number;
}

export default function ZabbixConsolePage() {
    const [embedData, setEmbedData] = useState<EmbedResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const fetchEmbed = async () => {
            try {
                const response = await apiFetch<EmbedResponse>("/infrastructure/embed/zabbix");
                setEmbedData(response);
                setError(null);
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to get Zabbix embed URL");
            } finally {
                setLoading(false);
            }
        };

        fetchEmbed();
    }, []);

    const toggleFullscreen = () => {
        setIsFullscreen(!isFullscreen);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-950 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-slate-400">Loading Zabbix console...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-slate-950 p-6">
                <div className="max-w-4xl mx-auto">
                    <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
                        <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                        <h2 className="text-xl font-semibold text-white mb-2">Access Denied</h2>
                        <p className="text-red-300 mb-4">{error}</p>
                        <p className="text-slate-400 text-sm mb-4">
                            Zabbix Console access requires monitoring:embed permission.
                            Contact your administrator if you need access.
                        </p>
                        <Link
                            href="/infrastructure/status"
                            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition inline-flex items-center gap-2"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to Status
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={`bg-slate-950 ${isFullscreen ? 'fixed inset-0 z-50' : 'min-h-screen'}`}>
            {/* Header Bar */}
            <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    {!isFullscreen && (
                        <Link href="/infrastructure/status" className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition">
                            <ArrowLeft className="w-5 h-5 text-gray-400" />
                        </Link>
                    )}
                    <div className="flex items-center gap-3">
                        <Activity className="w-6 h-6 text-blue-400" />
                        <div>
                            <h1 className="text-lg font-semibold text-white">Zabbix Monitoring Console</h1>
                            <p className="text-xs text-slate-400">Embedded dashboard view</p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* Warning Badge */}
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        <span className="text-xs text-amber-300">External System</span>
                    </div>

                    {/* Open in New Tab */}
                    {embedData && (
                        <a
                            href={embedData.url.replace("&kiosk=1", "")}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition text-slate-400 hover:text-white"
                            title="Open in new tab"
                        >
                            <ExternalLink className="w-5 h-5" />
                        </a>
                    )}

                    {/* Fullscreen Toggle */}
                    <button
                        onClick={toggleFullscreen}
                        className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition text-slate-400 hover:text-white"
                        title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    >
                        {isFullscreen ? (
                            <Minimize2 className="w-5 h-5" />
                        ) : (
                            <Maximize2 className="w-5 h-5" />
                        )}
                    </button>

                    {/* Refresh */}
                    <button
                        onClick={() => window.location.reload()}
                        className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition text-slate-400 hover:text-white"
                        title="Refresh"
                    >
                        <RefreshCw className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Iframe Container */}
            <div className={`${isFullscreen ? 'h-[calc(100vh-60px)]' : 'h-[calc(100vh-120px)]'}`}>
                {embedData ? (
                    <iframe
                        src={embedData.url}
                        className="w-full h-full border-0"
                        title="Zabbix Dashboard"
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                ) : (
                    <div className="flex items-center justify-center h-full">
                        <p className="text-slate-400">Unable to load Zabbix dashboard</p>
                    </div>
                )}
            </div>

            {/* Footer Info */}
            {!isFullscreen && (
                <div className="bg-slate-900 border-t border-slate-800 px-4 py-2 text-center text-xs text-slate-500">
                    <span className="flex items-center justify-center gap-2">
                        <AlertTriangle className="w-3 h-3" />
                        Changes made here affect the production monitoring system
                    </span>
                </div>
            )}
        </div>
    );
}
