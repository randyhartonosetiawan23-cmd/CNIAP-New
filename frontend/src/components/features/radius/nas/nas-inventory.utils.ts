import type { 
    NasRow, 
    NasHealthResult, 
    NasInventoryStatus, 
    NasPollingBucket, 
    NasAuthBucket, 
    NasLatencyBucket, 
    NasTrafficBucket, 
    NasSeenBucket 
} from '../nas-inventory.types';

export function readNumber(data: any, keys: string[]): number | null {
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

export function deriveHealthBucket(nas: NasRow, health?: NasHealthResult): any {
    if (!nas.is_monitored) return 'unmanaged';
    if (!health) return 'unknown';
    if (health.status === 'online' && (health.latency_ms ?? 0) < 50) return 'excellent';
    if (health.status === 'online') return 'good';
    if (health.status === 'offline') return 'critical';
    return 'degraded';
}

export function derivePollingBucket(nas: NasRow, health?: NasHealthResult): NasPollingBucket {
    if (!nas.is_monitored) return 'idle';
    if (!health) return 'stale';
    const ageMinutes = Math.max(0, (Date.now() - new Date(health.last_check).getTime()) / 60000);
    if (ageMinutes <= 2) return 'live';
    if (ageMinutes <= 10) return 'lagging';
    return 'stale';
}

export function deriveAuthBucket(nas: NasRow): NasAuthBucket {
    const secretLength = nas.secret && nas.secret !== '********' ? nas.secret.length : 0;
    if (nas.snmp_version === 'v3' && secretLength >= 16) return 'secure';
    if (nas.snmp_version === 'v1') return 'legacy';
    if (nas.snmp_version === 'v2c' || secretLength > 0) return 'mixed';
    return 'unknown';
}

export function deriveLatencyBucket(health?: NasHealthResult): NasLatencyBucket {
    if (!health || health.latency_ms === null) return 'unknown';
    if (health.latency_ms <= 50) return 'low';
    if (health.latency_ms <= 100) return 'moderate';
    if (health.latency_ms <= 180) return 'high';
    return 'critical';
}

export function deriveTrafficBucket(extra: Record<string, unknown>): NasTrafficBucket {
    const traffic = readNumber(extra, ['current_bandwidth_mbps', 'traffic_usage_mbps', 'bandwidth_usage_mbps', 'traffic_mbps', 'bandwidth_mbps']);
    if (traffic === null) return 'unknown';
    if (traffic <= 100) return 'light';
    if (traffic <= 500) return 'moderate';
    return 'heavy';
}

export function deriveSeenBucket(health?: NasHealthResult): NasSeenBucket {
    if (!health) return 'unknown';
    const ageMinutes = Math.max(0, (Date.now() - new Date(health.last_check).getTime()) / 60000);
    if (ageMinutes <= 5) return 'fresh';
    if (ageMinutes <= 15) return 'recent';
    if (ageMinutes <= 60) return 'stale';
    return 'expired';
}

export function matchQuery(nas: NasRow, siteName: string | null, query: string) {
    if (!query.trim()) return true;
    const haystack = [
        nas.nasname,
        nas.shortname,
        nas.type,
        nas.server,
        nas.community,
        siteName,
        nas.secret,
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
