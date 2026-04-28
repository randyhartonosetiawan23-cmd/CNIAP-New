import type { 
    NasRow, 
    NasHealthResult, 
    NasInventoryStatus, 
    NasSeenBucket 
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
