/**
 * NAS Outage Audit & SLA API — Phase 1
 * 
 * API client functions for outage incidents, SLA metrics, service catalog,
 * and service impact tracking.
 * 
 * Endpoints aligned with backend: app/domains/radius/router.py
 * 
 * [2026-07-03] OpenCode
 * CHANGE  : Initial Phase 1 NAS Outage Audit API client.
 * REASON  : Enable auditable downtime tracking, SLA calculation, service impact.
 * REF     : Phase 1 — NAS Outage Audit & SLA
 */

import { apiFetch } from "@/lib/api-client";
import type {
    NasOutageAcknowledgeRequest,
    NasOutageAnnotateRequest,
    NasOutageAnnotation,
    NasOutageIncident,
    NasOutageOpenResponse,
    NasOutageOverrideRequest,
    NasOutageResolveRequest,
    NasOutageServiceImpact,
    NasSlaResponse,
    NasSlaSummaryResponse,
    NasServiceStatus,
    NasStatusEvent,
    ServiceCatalog,
    ServiceCatalogCreate,
    ServiceCatalogUpdate,
} from "@/types";

// ─── Pagination Response ───────────────────────────────────────────────────

interface PaginationMeta {
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
}

interface PaginatedResponse<T> {
    items: T[];
    pagination: PaginationMeta;
}

// ─── Outage Incidents ──────────────────────────────────────────────────────

/**
 * List outage incidents for a specific NAS device.
 * GET /radius/nas/{nas_id}/outages
 */
export async function getNasOutages(
    nasId: number,
    params?: { page?: number; page_size?: number },
): Promise<PaginatedResponse<NasOutageIncident>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set("page", params.page.toString());
    if (params?.page_size) sp.set("page_size", params.page_size.toString());
    const qs = sp.toString();
    return apiFetch<PaginatedResponse<NasOutageIncident>>(
        `/radius/nas/${nasId}/outages${qs ? `?${qs}` : ""}`,
    );
}

/**
 * Get the current open outage (if any) for a NAS device.
 * GET /radius/nas/{nas_id}/outages/current
 */
export async function getCurrentNasOutage(
    nasId: number,
): Promise<NasOutageOpenResponse> {
    return apiFetch<NasOutageOpenResponse>(
        `/radius/nas/${nasId}/outages/current`,
    );
}

/**
 * Get SLA summary (24h, 7d, 30d) for a NAS device.
 * GET /radius/nas/{nas_id}/sla
 */
export async function getNasSla(nasId: number): Promise<NasSlaResponse> {
    return apiFetch<NasSlaResponse>(`/radius/nas/${nasId}/sla`);
}

/**
 * [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 * CHANGE  : Added bulk per-NAS SLA client for NAS inventory table.
 * REASON  : Avoid one HTTP request per NAS row and keep Outage/SLA cells stable under scale.
 * IMPACT  : /radius/nas SLA loading behavior.
 * REF     : NAS-SLA-BULK-2026-07-06
 */
export async function getNasSlaBulk(nasIds?: number[]): Promise<NasSlaResponse[]> {
    const sp = new URLSearchParams();
    nasIds?.forEach((id) => sp.append("nas_ids", id.toString()));
    const qs = sp.toString();
    return apiFetch<NasSlaResponse[]>(`/radius/nas/sla/bulk${qs ? `?${qs}` : ""}`);
}

/**
 * Get aggregated SLA summary across all NAS devices.
 * GET /radius/nas/outages/summary
 */
export async function getNasSlaSummary(): Promise<NasSlaSummaryResponse> {
    return apiFetch<NasSlaSummaryResponse>("/radius/nas/outages/summary");
}

/**
 * Get service impact records for outages on a NAS device.
 * GET /radius/nas/{nas_id}/service-impact
 */
export async function getNasServiceImpact(
    nasId: number,
): Promise<NasOutageServiceImpact[]> {
    return apiFetch<NasOutageServiceImpact[]>(
        `/radius/nas/${nasId}/service-impact`,
    );
}

/**
 * Acknowledge an open outage incident.
 * POST /radius/nas/outages/{outage_id}/acknowledge
 */
export async function acknowledgeNasOutage(
    outageId: number,
    data: NasOutageAcknowledgeRequest,
): Promise<NasOutageIncident> {
    return apiFetch<NasOutageIncident>(
        `/radius/nas/outages/${outageId}/acknowledge`,
        {
            method: "POST",
            body: JSON.stringify(data),
        },
    );
}

/**
 * Manually resolve an outage incident.
 * POST /radius/nas/outages/{outage_id}/resolve
 */
export async function resolveNasOutage(
    outageId: number,
    data: NasOutageResolveRequest,
): Promise<NasOutageIncident> {
    return apiFetch<NasOutageIncident>(
        `/radius/nas/outages/${outageId}/resolve`,
        {
            method: "POST",
            body: JSON.stringify(data),
        },
    );
}

/**
 * Override estimated cause or severity on an outage.
 * POST /radius/nas/outages/{outage_id}/override
 */
export async function overrideNasOutageField(
    outageId: number,
    data: NasOutageOverrideRequest,
): Promise<NasOutageIncident> {
    return apiFetch<NasOutageIncident>(
        `/radius/nas/outages/${outageId}/override`,
        {
            method: "POST",
            body: JSON.stringify(data),
        },
    );
}

/**
 * Add a free-form annotation to an outage incident.
 * POST /radius/nas/outages/{outage_id}/annotate
 */
export async function annotateNasOutage(
    outageId: number,
    data: NasOutageAnnotateRequest,
): Promise<NasOutageAnnotation> {
    return apiFetch<NasOutageAnnotation>(
        `/radius/nas/outages/${outageId}/annotate`,
        {
            method: "POST",
            body: JSON.stringify(data),
        },
    );
}

/**
 * List all annotations for an outage incident.
 * GET /radius/nas/outages/{outage_id}/annotations
 */
export async function getNasOutageAnnotations(
    outageId: number,
): Promise<NasOutageAnnotation[]> {
    return apiFetch<NasOutageAnnotation[]>(
        `/radius/nas/outages/${outageId}/annotations`,
    );
}

/**
 * Manually trigger a single outage detection cycle.
 * POST /radius/nas/outages/trigger-cycle
 */
export async function triggerOutageDetectionCycle(): Promise<{
    status: string;
    summary: Record<string, unknown>;
}> {
    return apiFetch<{ status: string; summary: Record<string, unknown> }>(
        "/radius/nas/outages/trigger-cycle",
        { method: "POST" },
    );
}

/**
 * Get raw status events (transition ledger) for debugging.
 * GET /radius/nas/outages/events
 */
export async function getNasStatusEvents(params?: {
    nas_id?: number;
    signal_source?: string;
    limit?: number;
}): Promise<NasStatusEvent[]> {
    const sp = new URLSearchParams();
    if (params?.nas_id) sp.set("nas_id", params.nas_id.toString());
    if (params?.signal_source) sp.set("signal_source", params.signal_source);
    if (params?.limit) sp.set("limit", params.limit.toString());
    const qs = sp.toString();
    return apiFetch<NasStatusEvent[]>(
        `/radius/nas/outages/events${qs ? `?${qs}` : ""}`,
    );
}

// ─── Service Catalog ───────────────────────────────────────────────────────

/**
 * List all services in the service catalog.
 * GET /radius/services
 */
export async function getServices(): Promise<ServiceCatalog[]> {
    return apiFetch<ServiceCatalog[]>("/radius/services");
}

/**
 * Create a new service in the service catalog.
 * POST /radius/services
 */
export async function createService(
    data: ServiceCatalogCreate,
): Promise<ServiceCatalog> {
    return apiFetch<ServiceCatalog>("/radius/services", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

/**
 * Update a service in the service catalog.
 * PATCH /radius/services/{service_id}
 */
export async function updateService(
    serviceId: number,
    data: ServiceCatalogUpdate,
): Promise<ServiceCatalog> {
    return apiFetch<ServiceCatalog>(`/radius/services/${serviceId}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

/**
 * Delete a service from the service catalog.
 * DELETE /radius/services/{service_id}
 */
export async function deleteService(serviceId: number): Promise<void> {
    return apiFetch<void>(`/radius/services/${serviceId}`, {
        method: "DELETE",
    });
}

/**
 * Add a NAS dependency to a service.
 * POST /radius/services/{service_id}/dependencies
 */
export async function addServiceNasDependency(
    serviceId: number,
    nasId: number,
    dependencyType: string = "required",
    isRequired: boolean = true,
): Promise<{ id: number; service_id: number; nas_id: number }> {
    return apiFetch(`/radius/services/${serviceId}/dependencies`, {
        method: "POST",
        body: JSON.stringify({
            service_id: serviceId,
            nas_id: nasId,
            dependency_type: dependencyType,
            is_required: isRequired,
        }),
    });
}

/**
 * Remove a NAS dependency from a service.
 * DELETE /radius/services/{service_id}/dependencies/{dep_id}
 */
export async function removeServiceNasDependency(
    serviceId: number,
    depId: number,
): Promise<void> {
    return apiFetch<void>(
        `/radius/services/${serviceId}/dependencies/${depId}`,
        { method: "DELETE" },
    );
}

/**
 * Get current status of a service based on its NAS dependencies.
 * GET /radius/services/{service_id}/status
 */
export async function getServiceStatus(
    serviceId: number,
): Promise<NasServiceStatus> {
    return apiFetch<NasServiceStatus>(
        `/radius/services/${serviceId}/status`,
    );
}
