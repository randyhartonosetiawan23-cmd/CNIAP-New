/**
 * [ENTERPRISE] Zabbix API Service - CNIAP
 * 
 * Client for Zabbix monitoring integration: hosts, problems, and metrics.
 */

import { apiFetch } from "@/lib/api-client";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ZabbixHost {
    hostid: string;
    host: string;
    name: string;
    status: "0" | "1"; // 0 = enabled, 1 = disabled
    available: "0" | "1" | "2"; // 0 = unknown, 1 = available, 2 = unavailable
    groups: { groupid: string; name: string }[];
}

export interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: "0" | "1" | "2" | "3" | "4" | "5";
    clock: string;
    acknowledged: "0" | "1";
    hosts: { hostid: string; name: string }[];
}

export interface ZabbixTrigger {
    triggerid: string;
    description: string;
    priority: string;
    lastchange: string;
    value: "0" | "1"; // 0 = OK, 1 = Problem
}

export interface ZabbixItem {
    itemid: string;
    name: string;
    key_: string;
    lastvalue: string;
    lastclock: string;
    units: string;
}

export interface ZabbixGraph {
    graphid: string;
    name: string;
    width: number;
    height: number;
}

// ─── API Functions ───────────────────────────────────────────────────────────

// Hosts
export async function getZabbixHosts(params?: { groupId?: string; status?: string }) {
    const searchParams = new URLSearchParams();
    if (params?.groupId) searchParams.set("group_id", params.groupId);
    if (params?.status) searchParams.set("status", params.status);

    return apiFetch<ZabbixHost[]>(`/zabbix/hosts?${searchParams}`);
}

export async function getZabbixHost(hostId: string) {
    return apiFetch<ZabbixHost>(`/zabbix/hosts/${hostId}`);
}

// Problems
export async function getZabbixProblems(params?: { severity_min?: number; limit?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.severity_min !== undefined) searchParams.set("severity_min", params.severity_min.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());

    return apiFetch<ZabbixProblem[]>(`/zabbix/problems?${searchParams}`);
}

export async function acknowledgeZabbixProblem(eventId: string, message?: string) {
    return apiFetch(`/zabbix/problems/${eventId}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ message }),
    });
}

// Triggers
export async function getZabbixTriggers(hostId?: string) {
    const searchParams = new URLSearchParams();
    if (hostId) searchParams.set("host_id", hostId);

    return apiFetch<ZabbixTrigger[]>(`/zabbix/triggers?${searchParams}`);
}

// Items
export async function getZabbixItems(hostId: string, params?: { keys?: string[] }) {
    const searchParams = new URLSearchParams();
    if (params?.keys) searchParams.set("keys", params.keys.join(","));

    return apiFetch<ZabbixItem[]>(`/zabbix/hosts/${hostId}/items?${searchParams}`);
}

// Graphs
export async function getZabbixGraphs(hostId: string) {
    return apiFetch<ZabbixGraph[]>(`/zabbix/hosts/${hostId}/graphs`);
}

export async function getZabbixGraphImage(graphId: string, params?: { width?: number; height?: number; from?: string; to?: string }) {
    const searchParams = new URLSearchParams();
    if (params?.width) searchParams.set("width", params.width.toString());
    if (params?.height) searchParams.set("height", params.height.toString());
    if (params?.from) searchParams.set("from", params.from);
    if (params?.to) searchParams.set("to", params.to);

    return apiFetch<{ image_url: string }>(`/zabbix/graphs/${graphId}/image?${searchParams}`);
}

// Dashboard Summary
export async function getZabbixDashboardSummary() {
    return apiFetch<{
        total_hosts: number;
        hosts_with_problems: number;
        active_problems: number;
        problems_by_severity: Record<string, number>;
    }>("/zabbix/dashboard");
}

// Host Availability Stats
export async function getZabbixHostStats() {
    return apiFetch<{
        available: number;
        unavailable: number;
        unknown: number;
    }>("/zabbix/hosts/stats");
}

// ─── NEW: Advanced Zabbix Features ───────────────────────────────────────────

export interface ZabbixHealthStatus {
    connected: boolean;
    version?: string;
    latency_ms?: number;
    error?: string;
}

export interface ZabbixTrendPoint {
    clock: string;
    value_min: number;
    value_avg: number;
    value_max: number;
    item_key: string;
}

export interface ZabbixGraphDataPoint {
    timestamp: string;
    cpu?: number;
    memory?: number;
    network_in?: number;
    network_out?: number;
}

export interface ZabbixMap {
    sysmapid: string;
    name: string;
    width: string;
    height: string;
}

export interface ZabbixMapDetail extends ZabbixMap {
    selements: Array<{
        selementid: string;
        elementtype: string;
        label: string;
        x: string;
        y: string;
        elementid?: string;
    }>;
    links: Array<{
        linkid: string;
        selementid1: string;
        selementid2: string;
        color: string;
    }>;
}

export interface HoneycombCell {
    hostid: string;
    name: string;
    value: number;
    status: "ok" | "warning" | "problem";
}

// Health Check
export async function checkZabbixHealth(): Promise<ZabbixHealthStatus> {
    return apiFetch<ZabbixHealthStatus>("/zabbix/health");
}

// Host Trends (long-term aggregated data)
export async function getZabbixHostTrends(
    hostId: string,
    params?: { itemKeys?: string; periodDays?: number }
): Promise<ZabbixTrendPoint[]> {
    const searchParams = new URLSearchParams();
    if (params?.itemKeys) searchParams.set("item_keys", params.itemKeys);
    if (params?.periodDays) searchParams.set("period_days", params.periodDays.toString());

    return apiFetch<ZabbixTrendPoint[]>(`/zabbix/hosts/${hostId}/trends?${searchParams}`);
}

// Host Graph Data (chart-ready time series)
export async function getZabbixHostGraphData(
    hostId: string,
    params?: { itemKeys?: string; periodHours?: number }
): Promise<{ labels: string[]; series: Record<string, number[]> }> {
    const searchParams = new URLSearchParams();
    if (params?.itemKeys) searchParams.set("item_keys", params.itemKeys);
    if (params?.periodHours) searchParams.set("period_hours", params.periodHours.toString());

    return apiFetch<{ labels: string[]; series: Record<string, number[]> }>(`/zabbix/hosts/${hostId}/graphs?${searchParams}`);
}

// Host Metrics (real-time)
export async function getZabbixHostMetrics(
    hostId: string,
    params?: { itemKeys?: string; periodHours?: number }
): Promise<Array<{ key: string; values: Array<{ clock: string; value: string }> }>> {
    const searchParams = new URLSearchParams();
    if (params?.itemKeys) searchParams.set("item_keys", params.itemKeys);
    if (params?.periodHours) searchParams.set("period_hours", params.periodHours.toString());

    return apiFetch<Array<{ key: string; values: Array<{ clock: string; value: string }> }>>(`/zabbix/hosts/${hostId}/metrics?${searchParams}`);
}

// Network Maps
export async function getZabbixMaps(limit: number = 50): Promise<ZabbixMap[]> {
    return apiFetch<ZabbixMap[]>(`/zabbix/maps?limit=${limit}`);
}

export async function getZabbixMapDetails(mapId: string): Promise<ZabbixMapDetail> {
    return apiFetch<ZabbixMapDetail>(`/zabbix/maps/${mapId}`);
}

// NAS → Zabbix Sync
export async function triggerZabbixNasSync(): Promise<{
    status: string;
    created: number;
    updated: number;
    errors: number;
    total_nas: number;
}> {
    return apiFetch<{
        status: string;
        created: number;
        updated: number;
        errors: number;
        total_nas: number;
    }>("/zabbix/sync", { method: "POST" });
}

// Honeycomb Visualization (Zabbix 7.4)
export async function getZabbixHoneycombView(params?: {
    itemKey?: string;
    groupId?: string;
}): Promise<{ cells: HoneycombCell[]; metadata: { item_key: string; host_count: number } }> {
    const searchParams = new URLSearchParams();
    if (params?.itemKey) searchParams.set("item_key", params.itemKey);
    if (params?.groupId) searchParams.set("group_id", params.groupId);

    return apiFetch<{ cells: HoneycombCell[]; metadata: { item_key: string; host_count: number } }>(`/zabbix/visualization/honeycomb?${searchParams}`);
}

// Host Groups
export async function getZabbixHostGroups(): Promise<Array<{ groupid: string; name: string }>> {
    return apiFetch<Array<{ groupid: string; name: string }>>("/zabbix/groups");
}

// Templates
export async function getZabbixTemplates(): Promise<Array<{ templateid: string; name: string }>> {
    return apiFetch<Array<{ templateid: string; name: string }>>("/zabbix/templates");
}

// [2026-05-12] Antigravity
// CHANGE  : Added getZabbixAdvancedBandwidthAnalytics to retrieve real continuous aggregate/trend analytics.
// REASON  : Fulfills Rule 6 Truth protocols, replacing frontend client-side multiplication coefficients with database records.
export interface AdvancedBandwidthSeries {
    name: string;
    in: Array<{ timestamp: number; value: number }>;
    out: Array<{ timestamp: number; value: number }>;
}

export interface AdvancedBandwidthReport {
    period: string;
    host_id: string;
    physical: AdvancedBandwidthSeries[];
    vlan: AdvancedBandwidthSeries[];
}

export async function getZabbixAdvancedBandwidthAnalytics(
    hostId: string,
    period: "1h" | "24h" | "7d" | "30d" | "365d" = "24h"
): Promise<AdvancedBandwidthReport> {
    return apiFetch<AdvancedBandwidthReport>(`/zabbix/hosts/${hostId}/advanced-bandwidth-analytics?period=${period}`);
}
