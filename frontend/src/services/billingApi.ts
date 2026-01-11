/**
 * [ENTERPRISE] Billing API Service - CNIAP
 * 
 * Client for billing plans, invoices, and payment management.
 */

import { apiFetch } from "@/utils/api";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BillingPlan {
    id: number;
    name: string;
    description?: string;
    price: number;
    currency: string;
    duration_days: number;
    bandwidth_limit_mbps?: number;
    data_limit_gb?: number;
    is_active: boolean;
}

export interface Invoice {
    id: number;
    user_id: number;
    plan_id: number;
    amount: number;
    status: "pending" | "paid" | "cancelled" | "overdue";
    due_date: string;
    paid_at?: string;
    created_at: string;
}

export interface Payment {
    id: number;
    invoice_id: number;
    amount: number;
    method: "bank_transfer" | "credit_card" | "ewallet" | "voucher";
    reference?: string;
    status: "pending" | "completed" | "failed";
    created_at: string;
}

// ─── API Functions ───────────────────────────────────────────────────────────

// Plans
export async function getBillingPlans(params?: { active_only?: boolean }) {
    const searchParams = new URLSearchParams();
    if (params?.active_only) searchParams.set("active_only", "true");

    return apiFetch<BillingPlan[]>(`/billing/plans?${searchParams}`);
}

export async function getBillingPlan(id: number) {
    return apiFetch<BillingPlan>(`/billing/plans/${id}`);
}

export async function createBillingPlan(data: Omit<BillingPlan, "id">) {
    return apiFetch<BillingPlan>("/billing/plans", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateBillingPlan(id: number, data: Partial<BillingPlan>) {
    return apiFetch<BillingPlan>(`/billing/plans/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteBillingPlan(id: number) {
    return apiFetch(`/billing/plans/${id}`, { method: "DELETE" });
}

// Invoices
export async function getInvoices(params?: { user_id?: number; status?: string }) {
    const searchParams = new URLSearchParams();
    if (params?.user_id) searchParams.set("user_id", params.user_id.toString());
    if (params?.status) searchParams.set("status", params.status);

    return apiFetch<Invoice[]>(`/billing/invoices?${searchParams}`);
}

export async function getInvoice(id: number) {
    return apiFetch<Invoice>(`/billing/invoices/${id}`);
}

export async function createInvoice(data: { user_id: number; plan_id: number }) {
    return apiFetch<Invoice>("/billing/invoices", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

// Payments
export async function getPayments(invoiceId: number) {
    return apiFetch<Payment[]>(`/billing/invoices/${invoiceId}/payments`);
}

export async function recordPayment(data: { invoice_id: number; amount: number; method: string; reference?: string }) {
    return apiFetch<Payment>("/payment/record", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

// Stats
export async function getBillingStats() {
    return apiFetch<{
        total_revenue_month: number;
        pending_invoices: number;
        active_subscriptions: number;
    }>("/billing/stats");
}
