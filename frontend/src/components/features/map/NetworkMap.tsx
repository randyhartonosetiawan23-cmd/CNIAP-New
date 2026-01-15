"use client";

import { useSyncExternalStore, useState, useEffect } from "react";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import { GlassCard } from "@/components/ui/GlassCard";
import { Maximize2, Minimize2, AlertCircle } from "lucide-react";
import topologyService, { type Site } from "@/services/topologyApi";

// Dynamically import Leaflet components to avoid SSR issues
const MapContainer = dynamic(
    () => import("react-leaflet").then((mod) => mod.MapContainer),
    { ssr: false }
);
const TileLayer = dynamic(
    () => import("react-leaflet").then((mod) => mod.TileLayer),
    { ssr: false }
);
const Marker = dynamic(
    () => import("react-leaflet").then((mod) => mod.Marker),
    { ssr: false }
);
const Popup = dynamic(
    () => import("react-leaflet").then((mod) => mod.Popup),
    { ssr: false }
);

import L from "leaflet";

const STATUS_COLORS = {
    active: "var(--color-success)",
    maintenance: "var(--color-warning)",
    planned: "var(--color-info)",
    decommissioned: "var(--color-muted)",
};

// Custom Icon Creator
const createCustomIcon = (status: keyof typeof STATUS_COLORS = 'active') => {
    const color = STATUS_COLORS[status] || STATUS_COLORS.active;
    return L.divIcon({
        className: "custom-marker",
        html: `<div style="
            background-color: ${color};
            width: 16px;
            height: 16px;
            border-radius: 50%;
            border: 2px solid white;
            box-shadow: 0 0 10px ${color};
            animation: pulse 2s infinite;
        "></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
    });
};

// SSR-safe hook using useSyncExternalStore
function useIsClient() {
    return useSyncExternalStore(
        () => () => { },
        () => true,  // Client value
        () => false  // Server value
    );
}

/**
 * NetworkMap Component.
 *
 * Interactive Leaflet map displaying building locations and status.
 * Supports maximize/minimize and status filtering.
 */
export default function NetworkMap() {
    const isClient = useIsClient();
    const [isExpanded, setIsExpanded] = useState(false);
    const [sites, setSites] = useState<Site[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Fetch Sites
    useEffect(() => {
        const fetchSites = async () => {
            try {
                setIsLoading(true);
                const data = await topologyService.getSites();
                setSites(data.filter(s => s.latitude && s.longitude)); // Only show mapped sites
                setError(null);
            } catch (err) {
                console.error("Failed to fetch topology sites", err);
                setError("Failed to load map data");
            } finally {
                setIsLoading(false);
            }
        };
        fetchSites();
    }, []);

    if (!isClient) {
        return (
            <GlassCard className="h-100 flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-primary"></div>
            </GlassCard>
        );
    }

    // Loading State
    if (isLoading) {
        return (
            <GlassCard className="h-100 flex items-center justify-center flex-col gap-4">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-primary"></div>
                <p className="text-sm text-gray-400">Loading Network Topology...</p>
            </GlassCard>
        );
    }

    // Error State
    if (error) {
        return (
            <GlassCard className="h-100 flex items-center justify-center flex-col gap-4">
                <AlertCircle className="h-8 w-8 text-red-500" />
                <p className="text-sm text-red-400">{error}</p>
                <button onClick={() => window.location.reload()} className="text-xs underline text-gray-400">Retry</button>
            </GlassCard>
        );
    }

    return (
        <GlassCard className={`relative transition-all duration-500 ease-in-out ${isExpanded ? "fixed inset-4 z-50 h-[calc(100vh-2rem)]" : "h-100"}`}>
            {/* Header / Controls */}
            <div className="absolute top-4 right-4 z-[1000] flex gap-2">
                <button
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="p-2 bg-slate-900/80 backdrop-blur text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                    {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
            </div>

            <div className="absolute top-4 left-4 z-[1000] bg-slate-900/80 backdrop-blur px-4 py-2 rounded-lg border border-white/10">
                <h3 className="font-semibold text-white text-sm">Campus Topology ({sites.length} Sites)</h3>
                <div className="flex gap-3 text-xs mt-1 text-slate-300">
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-(--color-success)" /> Active</span>
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-(--color-warning)" /> Maint</span>
                </div>
            </div>

            <MapContainer
                center={[-6.175110, 106.865036]} // Default center (Jakarta/User Loc)
                zoom={16}
                style={{ height: "100%", width: "100%", borderRadius: "0.75rem" }}
                className="z-0"
            >
                {/* Dark Mode Map Tiles */}
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                />

                {sites.map(site => (
                    <Marker
                        key={site.id}
                        position={[site.latitude!, site.longitude!]}
                        icon={createCustomIcon(site.status as keyof typeof STATUS_COLORS)}
                    >
                        <Popup className="glass-popup">
                            <div className="p-1">
                                <h4 className="font-bold text-slate-900">{site.name}</h4>
                                <p className="text-xs text-slate-600">Code: {site.code}</p>
                                <p className="text-xs text-slate-600">Status: <span className="uppercase font-semibold">{site.status}</span></p>
                                <button className="mt-2 w-full text-xs bg-slate-900 text-white py-1 rounded hover:bg-slate-700 transition">
                                    View Details
                                </button>
                            </div>
                        </Popup>
                    </Marker>
                ))}

                {sites.length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center z-[500] pointer-events-none">
                        <div className="bg-black/50 p-4 rounded text-white backdrop-blur">
                            No Sites Mapped. Add Sites with Coordinates.
                        </div>
                    </div>
                )}
            </MapContainer>
        </GlassCard>
    );
}

