/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Enterprise Data Formatters
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Standardized formatting utilities to ensure visual consistency across
 * all modules (RADIUS, Hotspot, NAS, etc.).
 */

/**
 * Formats bytes into a human-readable string with units.
 */
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${formatOperationalNumber(bytes / Math.pow(k, i))} ${sizes[i]}`;
}

/** English operational labels use one stable numeric locale across browser locales. */
export function formatOperationalNumber(value: number | null | undefined, maximumFractionDigits = 2): string {
    return typeof value === 'number' && Number.isFinite(value)
        ? value.toLocaleString('en-GB', { maximumFractionDigits })
        : '—';
}

/**
 * Formats duration in seconds into a human-readable HH:MM:SS or MM:SS string.
 */
export function formatDuration(seconds: number | null): string {
    if (seconds === null || seconds < 0) return '-';
    if (seconds === 0) return '0s';
    
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

/**
 * Formats a date string into a standard enterprise timestamp.
 */
export function formatTimestamp(date: string | null | Date): string {
    if (!date) return 'N/A';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
}

/**
 * Formats a date into a compact time-only string (HH:mm:ss).
 */
export function formatTime(date: string | null | Date): string {
    if (!date) return '--:--:--';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
}
