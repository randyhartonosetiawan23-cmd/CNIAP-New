/**
 * [ENTERPRISE] IPAM API Service - CNIAP
 * 
 * Client for IP Address Management: subnets, allocations, and VLAN management.
 */

import { apiFetch } from "@/lib/api-client";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Subnet {
    id: number;
    name: string;
    network: string;
    prefix_length: number;
    vlan_id?: number;
    gateway?: string;
    description?: string;
    is_dhcp_enabled: boolean;
    utilization_percent: number;
    created_at: string;
}

export interface IpAllocation {
    id: number;
    subnet_id: number;
    ip_address: string;
    mac_address?: string;
    hostname?: string;
    device_type?: string;
    status: "reserved" | "allocated" | "available";
    allocated_at?: string;
}

export interface Vlan {
    id: number;
    vlan_id: number;
    name: string;
    description?: string;
    subnet_id?: number;
}

// ─── API Functions ───────────────────────────────────────────────────────────

// Subnets
export async function getSubnets(params?: { vlan_id?: number }) {
    const searchParams = new URLSearchParams();
    if (params?.vlan_id) searchParams.set("vlan_id", params.vlan_id.toString());

    return apiFetch<Subnet[]>(`/ipam/subnets?${searchParams}`);
}

export async function getSubnet(id: number) {
    return apiFetch<Subnet>(`/ipam/subnets/${id}`);
}

export async function createSubnet(data: Omit<Subnet, "id" | "utilization_percent" | "created_at">) {
    return apiFetch<Subnet>("/ipam/subnets", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function updateSubnet(id: number, data: Partial<Subnet>) {
    return apiFetch<Subnet>(`/ipam/subnets/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
    });
}

export async function deleteSubnet(id: number) {
    return apiFetch(`/ipam/subnets/${id}`, { method: "DELETE" });
}

// IP Allocations
export async function getIpAllocations(subnetId: number) {
    return apiFetch<IpAllocation[]>(`/ipam/subnets/${subnetId}/allocations`);
}

export async function allocateIp(subnetId: number, data: { ip_address?: string; mac_address?: string; hostname?: string }) {
    return apiFetch<IpAllocation>(`/ipam/subnets/${subnetId}/allocate`, {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function releaseIp(allocationId: number) {
    return apiFetch(`/ipam/allocations/${allocationId}`, { method: "DELETE" });
}

// VLANs
export async function getVlans() {
    return apiFetch<Vlan[]>("/ipam/vlans");
}

export async function createVlan(data: Omit<Vlan, "id">) {
    return apiFetch<Vlan>("/ipam/vlans", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

// Stats
export async function getIpamStats() {
    return apiFetch<{
        total_subnets: number;
        total_ips: number;
        allocated_ips: number;
        utilization_percent: number;
    }>("/ipam/stats");
}
