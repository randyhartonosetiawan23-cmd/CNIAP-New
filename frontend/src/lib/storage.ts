/**
 * [2026-05-14] Antigravity
 * Shared storage utilities for operational persistence
 */

/**
 * Safely read JSON from localStorage with fallback
 */
export function readStoredJson<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) as T : fallback;
    } catch {
        return fallback;
    }
}

/**
 * Safely write JSON to localStorage
 */
export function writeStoredJson(key: string, value: unknown) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch { }
}
