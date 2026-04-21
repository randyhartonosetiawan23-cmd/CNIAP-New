/**
 * [ENTERPRISE] Hotspot API Service - CNIAP
 * 
 * Client for hotspot portal, vouchers, and MAC management.
 */

import { apiFetch } from "@/lib/api-client";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Voucher {
    id: number;
    code: string;
    plan_id: number;
    duration_minutes: number;
    bandwidth_limit_mbps?: number;
    is_used: boolean;
    used_by?: string;
    used_at?: string;
    expires_at?: string;
    created_at: string;
}

export interface VoucherBatch {
    id: number;
    name: string;
    plan_id: number;
    quantity: number;
    prefix: string;
    created_at: string;
}

export interface MacBinding {
    id: number;
    mac_address: string;
    user_id?: number;
    username?: string;
    device_name?: string;
    is_allowed: boolean;
    created_at: string;
}

export interface PortalConfig {
    id: number;
    name: string;
    welcome_message: string;
    logo_url?: string;
    background_url?: string;
    terms_url?: string;
    social_login_enabled: boolean;
    voucher_login_enabled: boolean;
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
