/**
 * NAS Outage Audit & SLA React Query Hooks — Phase 1
 * 
 * Custom hooks for outage incidents, SLA metrics, service catalog,
 * and service impact tracking.
 * 
 * [2026-07-03] OpenCode
 * CHANGE  : Initial Phase 1 NAS Outage Audit hooks.
 * REASON  : Enable auditable downtime tracking, SLA calculation, service impact.
 * REF     : Phase 1 — NAS Outage Audit & SLA
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    acknowledgeNasOutage,
    annotateNasOutage,
    getCurrentNasOutage,
    getNasOutageAnnotations,
    getNasOutages,
    getNasServiceImpact,
    getNasSla,
    getNasSlaSummary,
    getNasStatusEvents,
    getServiceStatus,
    overrideNasOutageField,
    resolveNasOutage,
    triggerOutageDetectionCycle,
} from '@/services/nas-outage-api';
import type {
    NasOutageAcknowledgeRequest,
    NasOutageAnnotateRequest,
    NasOutageOverrideRequest,
    NasOutageResolveRequest,
} from '@/types';

// ─── Query Key Factory ─────────────────────────────────────────────────────

export const nasOutageKeys = {
    all: ['nas-outages'] as const,
    list: (nasId: number, page: number, pageSize: number) => ['nas-outages', 'list', nasId, page, pageSize] as const,
    current: (nasId: number) => ['nas-outages', 'current', nasId] as const,
    sla: (nasId: number) => ['nas-outages', 'sla', nasId] as const,
    slaSummary: () => ['nas-outages', 'sla-summary'] as const,
    serviceImpact: (nasId: number) => ['nas-outages', 'service-impact', nasId] as const,
    annotations: (outageId: number) => ['nas-outages', 'annotations', outageId] as const,
    events: (nasId: number | undefined, limit: number) => ['nas-outages', 'events', nasId, limit] as const,
    serviceStatus: (serviceId: number) => ['nas-outages', 'service-status', serviceId] as const,
};

// ─── Hooks ─────────────────────────────────────────────────────────────────

/**
 * Hook: Fetch outage incidents for a specific NAS.
 */
export function useNasOutages(nasId: number, page: number = 1, pageSize: number = 20) {
    return useQuery({
        queryKey: nasOutageKeys.list(nasId, page, pageSize),
        queryFn: () => getNasOutages(nasId, { page, page_size: pageSize }),
        enabled: !!nasId,
        refetchInterval: 60_000, // Refresh every 60s
    });
}

/**
 * Hook: Fetch current open outage for a NAS (if any).
 */
export function useCurrentNasOutage(nasId: number) {
    return useQuery({
        queryKey: nasOutageKeys.current(nasId),
        queryFn: () => getCurrentNasOutage(nasId),
        enabled: !!nasId,
        refetchInterval: 30_000, // Refresh every 30s for live status
    });
}

/**
 * Hook: Fetch SLA summary (24h, 7d, 30d) for a NAS.
 */
export function useNasSla(nasId: number) {
    return useQuery({
        queryKey: nasOutageKeys.sla(nasId),
        queryFn: () => getNasSla(nasId),
        enabled: !!nasId,
        refetchInterval: 300_000, // Refresh every 5min
    });
}

/**
 * Hook: Fetch aggregated SLA summary across all NAS devices.
 */
export function useNasSlaSummary() {
    return useQuery({
        queryKey: nasOutageKeys.slaSummary(),
        queryFn: getNasSlaSummary,
        refetchInterval: 300_000,
    });
}

/**
 * Hook: Fetch service impact records for outages on a NAS.
 */
export function useNasServiceImpact(nasId: number) {
    return useQuery({
        queryKey: nasOutageKeys.serviceImpact(nasId),
        queryFn: () => getNasServiceImpact(nasId),
        enabled: !!nasId,
        refetchInterval: 120_000,
    });
}

/**
 * Hook: Fetch annotations for a specific outage.
 */
export function useNasOutageAnnotations(outageId: number, enabled: boolean = true) {
    return useQuery({
        queryKey: nasOutageKeys.annotations(outageId),
        queryFn: () => getNasOutageAnnotations(outageId),
        enabled: !!outageId && enabled,
    });
}

/**
 * Hook: Fetch raw status events for debugging.
 */
export function useNasStatusEvents(nasId?: number, limit: number = 100) {
    return useQuery({
        queryKey: nasOutageKeys.events(nasId, limit),
        queryFn: () => getNasStatusEvents({ nas_id: nasId, limit }),
        refetchInterval: 120_000,
    });
}

/**
 * Hook: Fetch service status.
 */
export function useServiceStatus(serviceId: number) {
    return useQuery({
        queryKey: nasOutageKeys.serviceStatus(serviceId),
        queryFn: () => getServiceStatus(serviceId),
        enabled: !!serviceId,
        refetchInterval: 60_000,
    });
}

// ─── Mutations ─────────────────────────────────────────────────────────────

/**
 * Mutation: Acknowledge an open outage.
 */
export function useAcknowledgeOutage() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            outageId,
            data,
        }: {
            outageId: number;
            data: NasOutageAcknowledgeRequest;
        }) => acknowledgeNasOutage(outageId, data),
        onSuccess: (_, _result) => {
            queryClient.invalidateQueries({ queryKey: ['nas-outages'] });
        },
    });
}

/**
 * Mutation: Manually resolve an outage.
 */
export function useResolveOutage() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            outageId,
            data,
        }: {
            outageId: number;
            data: NasOutageResolveRequest;
        }) => resolveNasOutage(outageId, data),
        onSuccess: (_, _result) => {
            queryClient.invalidateQueries({ queryKey: ['nas-outages'] });
        },
    });
}

/**
 * Mutation: Override cause or severity on an outage.
 */
export function useOverrideOutageField() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            outageId,
            data,
        }: {
            outageId: number;
            data: NasOutageOverrideRequest;
        }) => overrideNasOutageField(outageId, data),
        onSuccess: (_, _result) => {
            queryClient.invalidateQueries({ queryKey: ['nas-outages'] });
        },
    });
}

/**
 * Mutation: Add annotation to an outage.
 */
export function useAnnotateOutage() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            outageId,
            data,
        }: {
            outageId: number;
            data: NasOutageAnnotateRequest;
        }) => annotateNasOutage(outageId, data),
        onSuccess: (_, { outageId }) => {
            queryClient.invalidateQueries({
                queryKey: nasOutageKeys.annotations(outageId),
            });
        },
    });
}

/**
 * Mutation: Manually trigger detection cycle.
 */
export function useTriggerDetectionCycle() {
    return useMutation({
        mutationFn: triggerOutageDetectionCycle,
    });
}
