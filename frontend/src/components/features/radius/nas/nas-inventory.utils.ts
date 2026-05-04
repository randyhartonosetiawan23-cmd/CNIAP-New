import type { 
    NasRow, 
    NasHealthResult, 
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

export function deriveStandardStatus(nas: NasRow, health?: NasHealthResult): NasInventoryStatus {
    if (nas.is_enabled === false) return 'maintenance';
    if (!nas.is_monitored) return 'unmanaged';
    if (!health) return 'warning';
    if (health.status === 'offline') return 'offline';
    if (health.error) return 'critical';
    if ((health.latency_ms ?? 0) > 180) return 'critical';
    if (health.status === 'unknown' || (health.latency_ms ?? 0) > 100) return 'warning';
    return 'operational';
}

export function deriveSeenBucket(health?: NasHealthResult): NasSeenBucket {
    if (!health) return 'unknown';
    const ageMinutes = Math.max(0, (Date.now() - new Date(health.last_check).getTime()) / 60000);
    if (ageMinutes <= 5) return 'fresh';
    if (ageMinutes <= 15) return 'recent';
    if (ageMinutes <= 60) return 'stale';
    return 'expired';
}

export function deriveHealthBucket(nas: NasRow, health?: NasHealthResult): NasHealthBucket {
    if (!nas.is_monitored) return 'unknown';
    if (!health) return 'offline';
    if (health.status === 'offline') return 'offline';
    if (health.error) return 'critical';
    if ((health.latency_ms ?? 0) > 180) return 'critical';
    if (health.status === 'unknown' || (health.latency_ms ?? 0) > 100) return 'warning';
    return 'healthy';
}

export function deriveLatencyBucket(health?: NasHealthResult): NasLatencyBucket {
    if (!health || health.status === 'offline') return 'unknown';
    const ms = health.latency_ms ?? 0;
    if (ms <= 30) return 'low';
    if (ms <= 100) return 'moderate';
    if (ms <= 200) return 'high';
    return 'critical';
}

export function deriveTrafficBucket(nas: NasRow): NasTrafficBucket {
    const extra = extractExtraData(nas);
    const bw = readNumber(extra, ['current_bandwidth_mbps', 'bandwidth_mbps']) || 0;
    if (bw === 0) return 'unknown';
    if (bw < 10) return 'light';
    if (bw < 100) return 'moderate';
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
