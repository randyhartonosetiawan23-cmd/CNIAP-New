/**
 * [ENTERPRISE] Zabbix API Service - CNIAP
 * 
 * Client for Zabbix monitoring integration: hosts, problems, and metrics.
 */

import { apiFetch } from "@/utils/api";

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
    }>("/zabbix/summary");
}

// Host Availability Stats
export async function getZabbixHostStats() {
    return apiFetch<{
        available: number;
        unavailable: number;
        unknown: number;
    }>("/zabbix/hosts/stats");
}
