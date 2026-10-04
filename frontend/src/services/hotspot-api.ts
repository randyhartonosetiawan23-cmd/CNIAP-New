// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Align hotspot device mutation typing with the backend update schema.
// REASON      : The frontend exposed the full read model as an unrestricted mutation payload.
// RISK        : Device mutation callers receive a narrower compile-time contract.
// MITIGATION  : Revert this file; backend extra-field validation remains authoritative.
// TESTING     : Frontend type-check and focused Session Center tests still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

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

// Guest Profiles (available RadiusProfiles for guest assignment)
export async function getGuestProfiles() {
    return apiFetch<Array<{
        id: number;
        name: string;
        description: string | null;
        tracking_mode: string | null;
        simultaneous_use: number | null;
        session_timeout: number | null;
        auto_disconnect_oldest: boolean;
        dynamic_bandwidth_split: boolean;
        schedule_days: string[] | null;
        schedule_start_time: string | null;
        schedule_end_time: string | null;
        mikrotik_group: string | null;
        mikrotik_address_list: string | null;
        bandwidth_profile: {
            id: number;
            name: string;
            upload_limit_bps: number;
            download_limit_bps: number;
            mikrotik_rate_limit: string;
        } | null;
    }>>("/hotspot/portal/guest-profiles");
}

// Guest NAS Policies (per-NAS profile matrix)
export async function getGuestNasPolicies() {
    return apiFetch<{
        guest_policy_mode: 'global' | 'per_nas';
        global_profile_id: number | null;
        nas_policies: Array<{
            nas_id: number;
            nasname: string;
            shortname: string | null;
            description: string | null;
            assigned_profile_id: number | null;
            effective_policy: {
                profile_id: number | null;
                profile_name: string | null;
                source: string;
                is_active: boolean;
                warning: string | null;
                effective_group: string | null;
                is_configured: boolean;
            };
        }>;
    }>("/hotspot/portal/guest-nas-policies");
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
export interface HotspotDeviceUpdate {
    device_name?: string | null;
    device_type?: string | null;
    status?: 'active' | 'blocked' | 'expired';
    is_auto_login_enabled?: boolean;
    is_blocked?: boolean;
}

export async function getHotspotDevices(params?: { q?: string; identity_id?: number; limit?: number; offset?: number; signal?: AbortSignal }) {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.identity_id) sp.set("identity_id", params.identity_id.toString());
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    return apiFetch<{ items: HotspotDevice[]; total: number }>(`/hotspot/devices?${sp}`, { signal: params?.signal });
}

export async function updateHotspotDevice(id: number, data: HotspotDeviceUpdate) {
    return apiFetch<HotspotDevice>(`/hotspot/devices/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteHotspotDevice(id: number) {
    return apiFetch(`/hotspot/devices/${id}`, { method: "DELETE" });
}
