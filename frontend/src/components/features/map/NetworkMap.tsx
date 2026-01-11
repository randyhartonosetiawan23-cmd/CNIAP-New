"use client";

import { useSyncExternalStore, useState } from "react";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import { GlassCard } from "@/components/ui/GlassCard";
import { Maximize2, Minimize2 } from "lucide-react";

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

// We need to import Leaflet CSS in the global layout ideally, but here works for component isolation
// However, we also need L for icons. 
// Since we are dynamic importing, we might need access to 'L' inside the component or use specific icon logic.
import L from "leaflet";

// Mock Data
const BUILDINGS = [
    { id: "b1", name: "Engineering Block", lat: -6.175110, lng: 106.865036, status: "online", devices: 45 },
    { id: "b2", name: "Central Library", lat: -6.174500, lng: 106.864000, status: "warning", devices: 20 },
    { id: "b3", name: "Admin Center", lat: -6.175500, lng: 106.866000, status: "online", devices: 15 },
];

const STATUS_COLORS = {
    online: "var(--color-success)",
    warning: "var(--color-warning)",
    offline: "var(--color-danger)",
};

// Custom Icon Creator
const createCustomIcon = (status: "online" | "warning" | "offline") => {
    return L.divIcon({
        className: "custom-marker",
        html: `<div style="
            background-color: ${STATUS_COLORS[status]};
            width: 16px;
            height: 16px;
            border-radius: 50%;
            border: 2px solid white;
            box-shadow: 0 0 10px ${STATUS_COLORS[status]};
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

    if (!isClient) {
        return (
            <GlassCard className="h-[400px] flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-primary"></div>
            </GlassCard>
        );
    }

    return (
        <GlassCard className={`relative transition-all duration-500 ease-in-out ${isExpanded ? "fixed inset-4 z-50 h-[calc(100vh-2rem)]" : "h-[400px]"}`}>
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
                <h3 className="font-semibold text-white text-sm">Campus Topology</h3>
                <div className="flex gap-3 text-xs mt-1 text-slate-300">
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-[var(--color-success)]" /> Online</span>
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-[var(--color-warning)]" /> Warning</span>
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-[var(--color-danger)]" /> Offline</span>
                </div>
            </div>

            <MapContainer
                center={[-6.175110, 106.865036]}
                zoom={16}
                style={{ height: "100%", width: "100%", borderRadius: "0.75rem" }}
                className="z-0"
            >
                {/* Dark Mode Map Tiles */}
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                />

                {BUILDINGS.map(b => (
                    <Marker
                        key={b.id}
                        position={[b.lat, b.lng]}
                        icon={createCustomIcon(b.status as "online" | "warning" | "offline")}
                    >
                        <Popup className="glass-popup">
                            <div className="p-1">
                                <h4 className="font-bold text-slate-900">{b.name}</h4>
                                <p className="text-xs text-slate-600">Status: <span className="uppercase font-semibold" style={{ color: STATUS_COLORS[b.status as keyof typeof STATUS_COLORS] }}>{b.status}</span></p>
                                <p className="text-xs text-slate-600">Devices: {b.devices}</p>
                                <button className="mt-2 w-full text-xs bg-slate-900 text-white py-1 rounded hover:bg-slate-700 transition">
                                    View Floor Plan
                                </button>
                            </div>
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </GlassCard>
    );
}
