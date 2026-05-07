/**
 * Export API Service - CNIAP Enterprise Frontend
 *
 * Provides CSV/XLSX export functionality for:
 * - RADIUS users
 * - Active/all sessions
 * - Vouchers (with batch/status filters)
 * - NAS devices
 *
 * [OWASP A01] All exports require authentication (handled by apiFetch)
 */

import { getToken } from "@/lib/api-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
const BASE_URL = API_URL.endsWith("/api/v1")
    ? API_URL
    : API_URL ? `${API_URL}/api/v1` : "/api/v1";

export type ExportFormat = "csv" | "xlsx" | "pdf";

export interface ExportOptions {
    format?: ExportFormat;
    limit?: number;
}

export interface SessionExportOptions extends ExportOptions {
    activeOnly?: boolean;
}

export interface VoucherExportOptions extends ExportOptions {
    batchId?: number;
    status?: "unused" | "active" | "expired" | "depleted";
}

/**
 * Trigger file download from export endpoint
 */
async function downloadExport(endpoint: string, filename: string): Promise<void> {
    const token = getToken();

    const response = await fetch(`${BASE_URL}${endpoint}`, {
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
    });

    if (!response.ok) {
        throw new Error(`Export failed: ${response.statusText}`);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}

export const exportService = {
    /**
     * Export RADIUS users to CSV/XLSX
     */
    exportUsers: async (options: ExportOptions = {}): Promise<void> => {
        const format = options.format || "csv";
        const limit = options.limit || 10000;
        const params = new URLSearchParams({
            format,
            limit: limit.toString(),
        });
        const filename = `radius_users_${Date.now()}.${format}`;
        await downloadExport(`/export/users?${params}`, filename);
    },

    /**
     * Export RADIUS sessions to CSV/XLSX
     */
    exportSessions: async (options: SessionExportOptions = {}): Promise<void> => {
        const format = options.format || "csv";
        const limit = options.limit || 10000;
        const activeOnly = options.activeOnly || false;
        const params = new URLSearchParams({
            format,
            limit: limit.toString(),
            active_only: activeOnly.toString(),
        });
        const suffix = activeOnly ? "active" : "all";
        const filename = `sessions_${suffix}_${Date.now()}.${format}`;
        await downloadExport(`/export/sessions?${params}`, filename);
    },

    /**
     * Export vouchers to CSV/XLSX
     */
    exportVouchers: async (options: VoucherExportOptions = {}): Promise<void> => {
        const format = options.format || "csv";
        const limit = options.limit || 10000;
        const params = new URLSearchParams({
            format,
            limit: limit.toString(),
        });
        if (options.batchId) params.set("batch_id", options.batchId.toString());
        if (options.status) params.set("status", options.status);
        const filename = `vouchers_${Date.now()}.${format}`;
        await downloadExport(`/export/vouchers?${params}`, filename);
    },

    /**
     * Export NAS devices to CSV/XLSX
     */
    exportDevices: async (options: ExportOptions = {}): Promise<void> => {
        const format = options.format || "csv";
        const limit = options.limit || 1000;
        const params = new URLSearchParams({
            format,
            limit: limit.toString(),
        });
        const filename = `nas_devices_${Date.now()}.${format}`;
        await downloadExport(`/export/devices?${params}`, filename);
    },

    /**
     * Generate Analytics PDF/CSV Report
     */
    generateAnalyticsReport: async (params: {
        type: string;
        format: ExportFormat;
        start: Date;
        end: Date;
    }): Promise<void> => {
        const token = getToken();
        const response = await fetch(`${BASE_URL}/analytics/reports/generate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
                report_type: params.type,
                format: params.format,
                start_date: params.start.toISOString(),
                end_date: params.end.toISOString()
            })
        });

        if (!response.ok) {
            throw new Error(`Report generation failed: ${response.statusText}`);
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        const filename = `network_report_${params.type}_${Date.now()}.${params.format}`;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
    }
};

export default exportService;
