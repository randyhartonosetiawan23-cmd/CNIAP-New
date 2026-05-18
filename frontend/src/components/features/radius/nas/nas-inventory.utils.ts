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

export function deriveStandardStatus(nas: NasRow): NasInventoryStatus {
    if (!nas.is_enabled) return 'unmanaged';
    if (!nas.is_online) return 'offline';

    const latency = nas.latency_ms ?? 0;
    const cpu = nas.cpu_percent ?? 0;
    const mem = nas.memory_percent ?? 0;
    const temp = nas.cpu_temperature ?? 0;

    // Critical thresholds
    if (latency > 250 || cpu > 95 || mem > 98 || temp > 85) return 'critical';
    
    // Warning thresholds
    if (latency > 100 || cpu > 85 || mem > 90 || temp > 70) return 'warning';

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
    if (!nas.last_seen) return 'unknown';
    const ageMinutes = Math.max(0, (Date.now() - new Date(nas.last_seen).getTime()) / 60000);
    if (ageMinutes <= 5) return 'fresh';
    if (ageMinutes <= 15) return 'recent';
    if (ageMinutes <= 60) return 'stale';
    return 'expired';
}

export function deriveHealthBucket(nas: NasRow): NasHealthBucket {
    if (!nas.is_monitored) return 'unknown';
    if (!nas.is_online) return 'offline';
    if ((nas.latency_ms ?? 0) > 180) return 'critical';
    if ((nas.latency_ms ?? 0) > 100) return 'warning';
    return 'healthy';
}

export function deriveLatencyBucket(nas: NasRow): NasLatencyBucket {
    if (!nas.is_online) return 'unknown';
    const ms = nas.latency_ms ?? 0;
    if (ms <= 30) return 'low';
    if (ms <= 100) return 'moderate';
    if (ms <= 200) return 'high';
    return 'critical';
}

export function deriveTrafficBucket(nas: NasRow): NasTrafficBucket {
    const bps = (nas.traffic_in_bps || 0) + (nas.traffic_out_bps || 0);
    if (bps === 0) return 'unknown';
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

