/**
 * [ENTERPRISE] Hotspot API Service - CNIAP
 * 
 * Client for hotspot portal, vouchers, and MAC management.
 */

import { apiFetch } from "@/lib/api-client";
import type { 
    Voucher, 
    VoucherBatch, 
    MacBinding, 
    PortalConfig, 
    HotspotIdentity, 
    HotspotDevice 
} from "@/types";

// ─── Re-exports ─────────────────────────────────────────────────────────────
export type { 
    Voucher, 
    VoucherBatch, 
    MacBinding, 
    PortalConfig, 
    HotspotIdentity, 
    HotspotDevice 
};

export interface RouterOSReconcileResult {
    synced: number;
    created: number;
    deactivated: number;
    errors: string[];
}

// ─── API Functions ───────────────────────────────────────────────────────────

// Vouchers
export async function getVouchers(params?: { unused_only?: boolean; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.unused_only) searchParams.set("unused_only", "true");
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<Voucher[]>(`/hotspot/vouchers?${searchParams}`);
}

export async function getVoucher(id: number) {
    return apiFetch<Voucher>(`/hotspot/vouchers/${id}`);
}

export async function generateVouchers(data: { plan_id: number; quantity: number; prefix?: string; duration_minutes: number }) {
    return apiFetch<Voucher[]>("/hotspot/vouchers/generate", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function deleteVoucher(id: number) {
    return apiFetch(`/hotspot/vouchers/${id}`, { method: "DELETE" });
}

// Voucher Batches
export async function getVoucherBatches() {
    return apiFetch<VoucherBatch[]>("/hotspot/vouchers/batches");
}

// MAC Bindings
export async function getMacBindings(params?: { user_id?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.user_id) searchParams.set("user_id", params.user_id.toString());

    return apiFetch<MacBinding[]>(`/hotspot/mac-bindings?${searchParams}`);
}

export async function createMacBinding(data: { mac_address: string; user_id?: number; device_name?: string }) {
    return apiFetch<MacBinding>("/hotspot/mac-bindings", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function deleteMacBinding(id: number) {
    return apiFetch(`/hotspot/mac-bindings/${id}`, { method: "DELETE" });
}

// Portal Config
export async function getPortalConfig() {
    return apiFetch<PortalConfig>("/hotspot/portal/config");
}

export async function updatePortalConfig(data: Partial<PortalConfig>) {
    return apiFetch<PortalConfig>("/hotspot/portal/config", {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

// Stats
export async function getHotspotStats() {
    return apiFetch<{
        active_sessions: number;
        vouchers_used_today: number;
        unique_devices: number;
        throughput_down: number;
        throughput_up: number;
        total_users: number;
    }>("/hotspot/stats");
}

export interface RouterOSReconcileResult {
    missing_on_router: string[];
    orphan_on_router: string[];
}

export async function provisionRouterOSUser(data: {
    username: string;
    password: string;
    profile: string;
    rate_limit?: string;
    shared_users?: number;
    idempotency_key?: string;
}) {
    return apiFetch<Record<string, unknown>>("/hotspot/routeros/provision-user", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function reconcileRouterOSUsers() {
    return apiFetch<RouterOSReconcileResult>("/hotspot/routeros/reconcile");
}

// Identities
export async function getHotspotIdentities(params?: { q?: string; limit?: number; offset?: number }) {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    return apiFetch<{ items: HotspotIdentity[]; total: number }>(`/hotspot/identities?${sp}`);
}

export async function getHotspotIdentity(id: number | string) {
    return apiFetch<HotspotIdentity>(`/hotspot/identities/${id}`);
}

// Devices
export async function getHotspotDevices(params?: { q?: string; identity_id?: number; limit?: number; offset?: number }) {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.identity_id) sp.set("identity_id", params.identity_id.toString());
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    return apiFetch<{ items: HotspotDevice[]; total: number }>(`/hotspot/devices?${sp}`);
}

export async function updateHotspotDevice(id: number, data: Partial<HotspotDevice>) {
    return apiFetch<HotspotDevice>(`/hotspot/devices/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteHotspotDevice(id: number) {
    return apiFetch(`/hotspot/devices/${id}`, { method: "DELETE" });
}
