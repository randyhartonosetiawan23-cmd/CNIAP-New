import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"


export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

/**
 * Generates a UUID v4.
 * Safe for use in non-secure contexts (HTTP) where crypto.randomUUID might be missing.
 */
export function generateUUID(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    // Fallback for insecure contexts (HTTP) or older browsers
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

/**
 * Formats bytes into a human-readable string (KB, MB, GB, TB).
 */
export function formatBytes(bytes: number, decimals: number = 2) {
    if (!+bytes) return '0 Bytes';

    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

// 2026-05-24 / Added formatMacAddress utility / Formats MAC addresses with zero-padded octets (e.g. d4:1 -> d4:01) to ensure standard 2-digit octet presentation / frontend/src/lib/utils.ts / none
export function formatMacAddress(mac: string | null | undefined): string {
    if (!mac) return '---';
    if (mac === '00:00:00:00:00:00' || mac === '000000000000') return '00:00:00:00:00:00';

    const clean = mac.replace(/[^a-fA-F0-9]/g, '');
    if (clean.length === 12) {
        const matched = clean.match(/.{1,2}/g);
        if (matched) {
            return matched.join(':').toLowerCase();
        }
    }

    const parts = mac.split(/[:\-]/);
    if (parts.length === 6) {
        return parts
            .map(part => {
                const hex = part.trim();
                return hex.length === 1 ? `0${hex}` : hex;
            })
            .join(':')
            .toLowerCase();
    }

    return mac;
}

