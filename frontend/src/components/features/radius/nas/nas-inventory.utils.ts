import type { 
    NasRow, 
    NasInventoryStatus, 
    NasSeenBucket,
    NasHealthBucket,
    NasLatencyBucket,
    NasTrafficBucket
} from '../nas-inventory.types';

export function readNumber(data: Record<string, unknown> | null | undefined, keys: string[]): number | null {
    if (!data) return null;
    for (const key of keys) {
        if (typeof data[key] === 'number') return data[key];
        if (typeof data[key] === 'string') {
            const parsed = parseFloat(data[key]);
            if (!isNaN(parsed)) return parsed;
        }
    }
    return null;
}

export function extractExtraData(nas: NasRow): Record<string, unknown> {
    if (typeof nas.extra_data === 'string') {
        try {
            return JSON.parse(nas.extra_data);
        } catch {
            return {};
        }
    }
    return (nas.extra_data as Record<string, unknown>) || {};
}

/**
 * [2026-05-04] antigravity: Extract categorized SNMP metric
 */
export function extractSnmpMetric(nas: NasRow, key: string, fallback: number = 0): number {
    const extra = extractExtraData(nas);
    const snmp = extra.snmp as Record<string, unknown> | undefined;
    if (snmp && (typeof snmp[key] === 'number' || typeof snmp[key] === 'string')) {
        return Number(snmp[key]);
    }
    // Fallback to top-level if legacy keys exist
    if (typeof extra[key] === 'number' || typeof extra[key] === 'string') {
        return Number(extra[key]);
    }
    return fallback;
}

/**
 * [2026-05-04] antigravity: Extract categorized RADIUS metric
 */
export function extractRadiusMetric(nas: NasRow, key: string, fallback: number = 0): number {
    const extra = extractExtraData(nas);
    const radius = extra.radius as Record<string, unknown> | undefined;
    if (radius && (typeof radius[key] === 'number' || typeof radius[key] === 'string')) {
        return Number(radius[key]);
    }
    // Fallback to top-level if legacy keys exist
    if (typeof extra[key] === 'number' || typeof extra[key] === 'string') {
        return Number(extra[key]);
    }
    return fallback;
}

// [2026-05-31] Codex
// CHANGE  : Normalize NAS inventory health helpers to prefer telemetry channel freshness and preserve nullable metrics.
// REASON  : The backend NAS contract now distinguishes live channel state from missing samples, so frontend inventory logic must stop treating null telemetry as zero.
// IMPACT  : NAS inventory status, health, latency, traffic, and freshness buckets become consistent with backend canonical semantics.
// REF     : docs/architecture/inter_service_contracts.md, backend/app/domains/radius/services/nas_service.py

function getChannelState(nas: NasRow, channel: keyof NonNullable<NasRow['telemetry_channels']>): string | null {
    return nas.telemetry_channels?.[channel]?.state ?? null;
}

function getFreshnessTimestamp(nas: NasRow): string | null {
    return (
        nas.telemetry_channels?.snmp?.last_seen ??
        nas.telemetry_channels?.icmp?.last_seen ??
        nas.telemetry_channels?.flow?.last_seen ??
        nas.telemetry_channels?.radius?.last_seen ??
        nas.telemetry_channels?.dns?.last_seen ??
        nas.last_seen ??
        null
    );
}

export function deriveStandardStatus(nas: NasRow): NasInventoryStatus {
    if (!nas.is_enabled) return 'unmanaged';

    const icmpState = getChannelState(nas, 'icmp');
    const snmpState = getChannelState(nas, 'snmp');
    if (icmpState === 'inactive' || (!nas.is_online && icmpState !== 'stale')) return 'offline';

    const latency = typeof nas.latency_ms === 'number' ? nas.latency_ms : null;
    const cpu = typeof nas.cpu_percent === 'number' ? nas.cpu_percent : null;
    const mem = typeof nas.memory_percent === 'number' ? nas.memory_percent : null;
    const temp = typeof nas.cpu_temperature === 'number' ? nas.cpu_temperature : null;

    if (
        (latency !== null && latency > 250) ||
        (cpu !== null && cpu > 95) ||
        (mem !== null && mem > 98) ||
        (temp !== null && temp > 85)
    ) {
        return 'critical';
    }

    if (
        icmpState === 'stale' ||
        snmpState === 'stale' ||
        (latency !== null && latency > 100) ||
        (cpu !== null && cpu > 85) ||
        (mem !== null && mem > 90) ||
        (temp !== null && temp > 70)
    ) {
        return 'warning';
    }

    return 'operational';
}

export function formatLatency(ms: number | null | undefined): string {
    if (ms === null || ms === undefined) return '---';
    return `${ms.toFixed(2)} ms`;
}

/**
 * [2026-05-10] Antigravity
 * Format raw bps to professional operational throughput string
 */
export function formatThroughput(bps: number | null | undefined): string {
    if (bps === null || bps === undefined || bps === 0) return '0.0 Mbps';
    if (bps >= 1000000000) return `${(bps / 1000000000).toFixed(2)} Gbps`;
    if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)} Mbps`;
    if (bps >= 1000) return `${(bps / 1000).toFixed(1)} kbps`;
    return `${Math.round(bps)} bps`;
}

export function formatActiveSessions(count: number | null | undefined): string {
    if (count === null || count === undefined) return '0';
    return count.toLocaleString();
}

export function formatPackets(pps: number | null | undefined): string {
    if (pps === null || pps === undefined || pps === 0) return '0 pps';
    if (pps >= 1000000) return `${(pps / 1000000).toFixed(2)} Mpps`;
    if (pps >= 1000) return `${(pps / 1000).toFixed(1)} kpps`;
    return `${pps} pps`;
}

export function deriveSeenBucket(nas: NasRow): NasSeenBucket {
    const timestamp = getFreshnessTimestamp(nas);
    if (!timestamp) return 'unknown';
    const ageMinutes = Math.max(0, (Date.now() - new Date(timestamp).getTime()) / 60000);
    if (ageMinutes <= 5) return 'fresh';
    if (ageMinutes <= 15) return 'recent';
    if (ageMinutes <= 60) return 'stale';
    return 'expired';
}

export function deriveHealthBucket(nas: NasRow): NasHealthBucket {
    if (!nas.is_monitored) return 'unknown';

    const icmpState = getChannelState(nas, 'icmp');
    const snmpState = getChannelState(nas, 'snmp');
    if (icmpState === 'inactive' || (!nas.is_online && icmpState !== 'stale')) return 'offline';
    if (icmpState === 'stale' || snmpState === 'stale') return 'warning';
    if (typeof nas.latency_ms !== 'number') return 'unknown';
    if (nas.latency_ms > 180) return 'critical';
    if (nas.latency_ms > 100) return 'warning';
    return 'healthy';
}

export function deriveLatencyBucket(nas: NasRow): NasLatencyBucket {
    const icmpState = getChannelState(nas, 'icmp');
    if (icmpState === 'inactive' || !nas.is_online) return 'unknown';
    if (typeof nas.latency_ms !== 'number') return 'unknown';
    const ms = nas.latency_ms;
    if (ms <= 30) return 'low';
    if (ms <= 100) return 'moderate';
    if (ms <= 200) return 'high';
    return 'critical';
}

export function deriveTrafficBucket(nas: NasRow): NasTrafficBucket {
    const ingress = typeof nas.traffic_in_bps === 'number' ? nas.traffic_in_bps : null;
    const egress = typeof nas.traffic_out_bps === 'number' ? nas.traffic_out_bps : null;
    if (ingress === null && egress === null) return 'unknown';
    const bps = (ingress ?? 0) + (egress ?? 0);
    if (bps === 0) return getChannelState(nas, 'flow') === 'healthy' ? 'light' : 'unknown';
    const mbps = bps / 1000000;
    if (mbps < 10) return 'light';
    if (mbps < 500) return 'moderate';
    return 'heavy';
}

// matchQuery... (kept)

export function matchQuery(nas: NasRow, siteName: string | null, query: string) {
    if (!query.trim()) return true;
    const haystack = [
        nas.nasname,
        nas.shortname,
        nas.type,
        nas.server,
        nas.community,
        siteName,
        nas.snmp_version,
        nas.zabbix_host_id,
        nas.description,
        nas.comment,
        ...(nas.tags || []),
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return haystack.includes(query.toLowerCase());
}

/**
 * [2026-05-16] Antigravity
 * Detect interface roles based on naming conventions and metadata (Intelligent Tagging)
 */
export function deriveInterfaceTags(name: string, isWanManual: boolean = false): string[] {
    const tags: string[] = [];
    const lowerName = name.toLowerCase();

    // 1. WAN Detection - ONLY if explicitly marked as WAN manual override
    if (isWanManual) {
        tags.push('WAN');
    }

    // 2. VLAN Detection - Automatic based on naming convention
    if (lowerName.includes('vlan') || lowerName.includes('.')) {
        const vlanId = name.match(/\d+/)?.[0];
        tags.push(vlanId ? `VLAN ${vlanId}` : 'VLAN');
    }

    // 3. SFP Detection - Automatic based on hardware naming
    if (
        lowerName.includes('sfp') || 
        lowerName.includes('optic') || 
        lowerName.includes('fiber') || 
        lowerName.includes('xfp') || 
        lowerName.includes('qsfp')
    ) {
        tags.push('SFP');
    }

    // 4. Trunk/Bridge/Aggregation Detection - Automatic
    if (
        lowerName.includes('bridge') || 
        lowerName.includes('bond') || 
        lowerName.includes('po') || 
        lowerName.includes('trunk') || 
        lowerName.includes('agg') || 
        lowerName.includes('ae')
    ) {
        tags.push('Trunk');
    }

    // 5. Local/LAN - Default for all interfaces that are not explicitly WAN
    if (!isWanManual || lowerName.includes('lan') || lowerName.includes('local') || lowerName.includes('inside') || lowerName.includes('trusted')) {
        tags.push('Local/LAN');
    }

    return tags;
}

export function formatUptime(secs: number | null | undefined): string {
    if (secs === null || secs === undefined || secs === 0) return '---';
    const days = Math.floor(secs / 86400);
    const hours = Math.floor((secs % 86400) / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const remainderSecs = secs % 60;
    if (days > 0) {
        return `${days}d ${hours}h`;
    } else if (hours > 0) {
        return `${hours}h ${mins}m`;
    } else if (mins > 0) {
        return `${mins}m ${remainderSecs}s`;
    } else {
        return `${secs}s`;
    }
}

// [2026-05-17] engineer@sistem.id
// CHANGE  : Exported readStoredJson and writeStoredJson
// REASON  : Keep legacy imports working
// IMPACT  : nas-inventory.utils.ts
// REF     : none
import { readStoredJson, writeStoredJson } from '@/lib/storage';

export { readStoredJson, writeStoredJson };

