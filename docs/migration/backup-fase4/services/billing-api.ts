/**
 * [ENTERPRISE] Billing API Service - CNIAP
 *
 * Client for bandwidth profiles, internet plans, vouchers, and payment management.
 * Aligned with backend billing domain at /api/v1/billing/* and /api/v1/payment/*
 */

import { apiFetch } from "@/lib/api-client";
import type {
    BandwidthProfile,
    BandwidthProfileCreate,
    BandwidthProfileUpdate,
    InternetPlan,
    InternetPlanCreate,
    InternetPlanUpdate,
} from "@/types";

// ─── Voucher Types ───────────────────────────────────────────────────────────

export interface VoucherBatch {
    id: number;
    batch_code: string;
    plan_id: number;
    quantity: number;
    generated_by: string | null;
    note: string | null;
    created_at: string;
}

export interface Voucher {
    id: number;
    code: string;
    pin: string | null;
    batch_id: number;
    plan_id: number;
    status: "generated" | "active" | "used" | "expired" | "blocked";
    activated_at: string | null;
    expires_at: string | null;
    created_at: string;
}

export interface VoucherGenerateRequest {
    plan_id: number;
    quantity: number;
    batch_note?: string;
    code_length?: number;
    code_prefix?: string;
    use_numbers?: boolean;
    use_uppercase?: boolean;
    use_lowercase?: boolean;
    exclude_ambiguous?: boolean;
}

// ─── Payment Types ───────────────────────────────────────────────────────────

export interface PaymentMethod {
    id: number;
    code: string;
    name: string;
    provider: string;
    fee_flat: number;
    fee_percent: number;
    min_amount: number;
    logo_url: string | null;
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
}

export interface PaymentTransaction {
    id: number;
    transaction_uid: string;
    order_id: string;
    username: string;
    item_type: string;
    item_name: string;
    amount: number;
    admin_fee: number;
    total_amount: number;
    status: "pending" | "completed" | "failed" | "expired" | "refunded";
    payment_url: string | null;
    created_at: string;
}

// ─── Bandwidth Profile API ──────────────────────────────────────────────────

export async function getBandwidthProfiles() {
    return apiFetch<BandwidthProfile[]>("/billing/bandwidth-profiles");
}

export async function getBandwidthProfile(id: number) {
    return apiFetch<BandwidthProfile>(`/billing/bandwidth-profiles/${id}`);
}

export async function createBandwidthProfile(data: BandwidthProfileCreate) {
    return apiFetch<BandwidthProfile>("/billing/bandwidth-profiles", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateBandwidthProfile(id: number, data: BandwidthProfileUpdate) {
    return apiFetch<BandwidthProfile>(`/billing/bandwidth-profiles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteBandwidthProfile(id: number) {
    return apiFetch(`/billing/bandwidth-profiles/${id}`, { method: "DELETE" });
}

// ─── Internet Plan API ──────────────────────────────────────────────────────

export async function getInternetPlans(params?: { active_only?: boolean }) {
    const searchParams = new URLSearchParams();
    if (params?.active_only) searchParams.set("is_active", "true");

    return apiFetch<InternetPlan[]>(`/billing/internet-plans?${searchParams}`);
}

export async function getInternetPlan(id: number) {
    return apiFetch<InternetPlan>(`/billing/internet-plans/${id}`);
}

export async function createInternetPlan(data: InternetPlanCreate) {
    return apiFetch<InternetPlan>("/billing/internet-plans", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateInternetPlan(id: number, data: InternetPlanUpdate) {
    return apiFetch<InternetPlan>(`/billing/internet-plans/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteInternetPlan(id: number) {
    return apiFetch(`/billing/internet-plans/${id}`, { method: "DELETE" });
}

// ─── Voucher API ─────────────────────────────────────────────────────────────

export async function generateVouchers(data: VoucherGenerateRequest) {
    return apiFetch<VoucherBatch>("/billing/vouchers/generate", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function listVouchers(params?: {
    batch_id?: number;
    status?: string;
    plan_id?: number;
    limit?: number;
    offset?: number;
}) {
    const searchParams = new URLSearchParams();
    if (params?.batch_id) searchParams.set("batch_id", params.batch_id.toString());
    if (params?.status) searchParams.set("status", params.status);
    if (params?.plan_id) searchParams.set("plan_id", params.plan_id.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.offset) searchParams.set("offset", params.offset.toString());

    return apiFetch<{ status: string; count: number; data: Voucher[] }>(
        `/billing/vouchers?${searchParams}`,
    );
}

export async function revokeVoucher(voucherId: number, reason?: string) {
    const searchParams = new URLSearchParams();
    if (reason) searchParams.set("reason", reason);

    return apiFetch(`/billing/vouchers/${voucherId}/revoke?${searchParams}`, {
        method: "POST",
    });
}

export async function reactivateVoucher(voucherId: number) {
    return apiFetch(`/billing/vouchers/${voucherId}/reactivate`, {
        method: "POST",
    });
}

export async function checkVoucherQuota(code: string) {
    return apiFetch<Record<string, unknown>>(`/billing/vouchers/${code}/quota`);
}

// ─── Payment API ─────────────────────────────────────────────────────────────

export async function getPaymentMethods(params?: { active_only?: boolean }) {
    const searchParams = new URLSearchParams();
    if (params?.active_only) searchParams.set("active_only", "true");

    return apiFetch<{ status: string; data: PaymentMethod[] }>(
        `/payment/methods?${searchParams}`,
    );
}

export async function createTransaction(data: {
    item_type: string;
    item_id: string;
    item_name: string;
    amount: number;
    payment_method_code?: string;
}) {
    return apiFetch<{ status: string; data: PaymentTransaction }>(
        "/payment/transactions",
        {
            method: "POST",
            body: JSON.stringify(data),
        },
    );
}

export async function getMyTransactions(params?: {
    limit?: number;
    offset?: number;
    status?: string;
}) {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.offset) searchParams.set("offset", params.offset.toString());
    if (params?.status) searchParams.set("status_filter", params.status);

    return apiFetch<{ status: string; data: PaymentTransaction[] }>(
        `/payment/transactions?${searchParams}`,
    );
}

// ─── User Usage API ──────────────────────────────────────────────────────────

export async function getUserUsage(username: string, days = 30) {
    return apiFetch<Record<string, unknown>>(
        `/billing/users/${username}/usage?days=${days}`,
    );
}
