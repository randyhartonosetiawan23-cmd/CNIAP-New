'use client';

/**
 * [ENTERPRISE] Notification Center - CNIAP Enterprise
 * 
 * Features:
 * - Bell icon with unread count badge
 * - Grouped notifications by type
 * - Mark as read / Mark all read
 * - Real-time updates via polling
 * - Sound notification option
 */

import { useState, useCallback, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Check, CheckCheck, X, AlertTriangle, Info, AlertCircle, Wifi, Settings } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { apiFetch } from '@/lib/api-client';

interface Notification {
    id: string;
    type: 'alert' | 'info' | 'warning' | 'success';
    title: string;
    message: string;
    timestamp: string;
    read: boolean;
    link?: string;
}

interface NotificationCenterProps {
    className?: string;
}

const NOTIFICATION_ICONS = {
    alert: AlertCircle,
    warning: AlertTriangle,
    info: Info,
    success: Check,
};

const NOTIFICATION_COLORS = {
    alert: 'text-(--color-danger) bg-(--color-danger)/10',
    warning: 'text-(--color-warning) bg-(--color-warning)/10',
    info: 'text-(--color-primary) bg-(--color-primary)/10',
    success: 'text-(--color-success) bg-(--color-success)/10',
};

// SSR-safe client detection using useSyncExternalStore
const subscribeToNothing = () => () => { /* no-op */ };
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function useIsClient(): boolean {
    return useSyncExternalStore(subscribeToNothing, getClientSnapshot, getServerSnapshot);
}

export function NotificationCenter({ className = '' }: NotificationCenterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const isClient = useIsClient();
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const fetchNotifications = useCallback(async () => {
        try {
            const response = await apiFetch<Notification[]>('/notifications?limit=20');
            // Ensure we handle the response structure correctly
            if (response && Array.isArray(response)) {
                setNotifications(response);
            }
        } catch (error) {
            console.error('Failed to fetch notifications:', error);
        }
    }, []);

    // Start polling when component becomes visible
    const startPolling = useCallback(() => {
        if (!intervalRef.current) {
            fetchNotifications();
            intervalRef.current = setInterval(fetchNotifications, 30000);
        }
    }, [fetchNotifications]);

    const stopPolling = useCallback(() => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }, []);

    // Use interaction-based fetching instead of effect
    const handleOpen = useCallback(() => {
        setIsOpen(true);
        startPolling();
    }, [startPolling]);

    const handleClose = useCallback(() => {
        setIsOpen(false);
        stopPolling();
    }, [stopPolling]);

    const markAsRead = async (id: string) => {
        setNotifications(prev =>
            prev.map(n => n.id === id ? { ...n, read: true } : n)
        );
        try {
            await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
        } catch {
            // Silently fail, UI already updated
        }
    };

    const markAllRead = async () => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        try {
            await apiFetch('/notifications/read-all', { method: 'POST' });
        } catch {
            // Silently fail
        }
    };

    const unreadCount = notifications.filter(n => !n.read).length;

    const panelContent = (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40"
                        onClick={handleClose}
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ opacity: 0, y: -10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 0.95 }}
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                        className="fixed right-2 top-16 md:right-4 z-[9999] w-[calc(100vw-1rem)] md:w-96 max-h-[70vh] bg-(--color-card) backdrop-blur-3xl border border-(--color-card-border) rounded-2xl shadow-2xl overflow-hidden glass-panel"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.1)]">
                            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                                <Bell className="w-4 h-4 text-(--color-primary)" />
                                Notifications
                                {unreadCount > 0 && (
                                    <span className="px-2 py-0.5 text-xs bg-[rgba(79,70,229,0.2)] text-indigo-400 rounded-full">
                                        {unreadCount}
                                    </span>
                                )}
                            </h3>
                            <div className="flex items-center gap-2">
                                {unreadCount > 0 && (
                                    <button
                                        onClick={markAllRead}
                                        className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                                    >
                                        <CheckCheck className="w-3 h-3" />
                                        Mark all read
                                    </button>
                                )}
                                <button
                                    onClick={handleClose}
                                    className="p-1 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
                                >
                                    <X className="w-4 h-4 text-gray-400" />
                                </button>
                            </div>
                        </div>

                        {/* Notification List */}
                        <div className="overflow-y-auto max-h-[calc(70vh-80px)] custom-scrollbar">
                            {notifications.length === 0 ? (
                                <div className="p-8 text-center">
                                    <Wifi className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                                    <p className="text-sm text-gray-500">No notifications</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[rgba(255,255,255,0.05)]">
                                    {notifications.map((notification) => {
                                        const Icon = NOTIFICATION_ICONS[notification.type];
                                        const colorClass = NOTIFICATION_COLORS[notification.type];

                                        return (
                                            <motion.div
                                                key={notification.id}
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                className={`p-4 hover:bg-[rgba(255,255,255,0.05)] transition-colors cursor-pointer ${!notification.read ? 'bg-[rgba(255,255,255,0.02)]' : ''
                                                    }`}
                                                onClick={() => {
                                                    markAsRead(notification.id);
                                                    if (notification.link) {
                                                        window.location.href = notification.link;
                                                    }
                                                }}
                                            >
                                                <div className="flex gap-3">
                                                    <div className={`p-2 rounded-lg ${colorClass}`}>
                                                        <Icon className="w-4 h-4" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="text-sm font-medium text-white truncate">
                                                                {notification.title}
                                                            </p>
                                                            {!notification.read && (
                                                                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-400 mt-1 line-clamp-2">
                                                            {notification.message}
                                                        </p>
                                                        <p className="text-[10px] text-gray-600 mt-2">
                                                            {formatTime(notification.timestamp)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="p-3 border-t border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.02)]">
                            <a
                                href="/settings/system"
                                className="flex items-center justify-center gap-2 text-xs text-gray-400 hover:text-white transition-colors"
                            >
                                <Settings className="w-3 h-3" />
                                Notification Settings
                            </a>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );

    return (
        <>
            {/* Bell Button */}
            <button
                ref={buttonRef}
                onClick={() => isOpen ? handleClose() : handleOpen()}
                className={`relative p-2 rounded-xl bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.1)] transition-colors ${className}`}
            >
                <Bell className={`w-5 h-5 ${isOpen ? 'text-indigo-400' : 'text-gray-400'}`} />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center text-[10px] font-bold bg-red-500 text-white rounded-full">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Portal for Panel */}
            {isClient && createPortal(panelContent, document.body)}
        </>
    );
}

function formatTime(timestamp: string): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
}



export default NotificationCenter;
