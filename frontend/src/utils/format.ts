/**
 * Centralized formatting utilities for the CNIAP Frontend.
 * 2026 Standards: Strict typing and efficiency.
 */

/**
 * Format bytes to human readable string.
 */
export const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

/**
 * Format bandwidth (bytes/sec) to human readable string (bits/sec).
 */
export const formatBandwidth = (bytesPerSec: number): string => {
    if (bytesPerSec === 0) return '0 bps';
    const k = 1024;
    const sizes = ['bps', 'Kbps', 'Mbps', 'Gbps'];
    const i = Math.floor(Math.log(bytesPerSec * 8) / Math.log(k));
    return `${parseFloat(((bytesPerSec * 8) / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

/**
 * Format duration in seconds to human readable string.
 */
export const formatDuration = (seconds: number): string => {
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${mins}m`;
};
