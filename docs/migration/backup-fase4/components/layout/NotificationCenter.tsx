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
import { Bell, Check, X, AlertTriangle, Info, AlertCircle, Wifi, Settings } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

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
    alert: 'text-rose-500 bg-rose-500/10',
    warning: 'text-amber-500 bg-amber-500/10',
    info: 'text-blue-500 bg-blue-500/10',
    success: 'text-emerald-500 bg-emerald-500/10',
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
            if (response && Array.isArray(response)) {
                setNotifications(response);
            }
        } catch (error) {
            console.error('Failed to fetch notifications:', error);
        }
    }, []);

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
            // Silently fail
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
                        className="fixed inset-0 z-[1000]"
                        onClick={handleClose}
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ opacity: 0, y: -4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.2 }}
                        className="fixed right-2 top-14 md:right-4 z-[1001] w-[calc(100vw-1rem)] md:w-80 max-h-[70vh] bg-[#111318] border border-[#1f2230] rounded-md shadow-2xl overflow-hidden flex flex-col"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-3 border-b border-[#1f2230] bg-white/[0.02]">
                            <h3 className="text-[11px] font-bold uppercase tracking-[0.1em] text-zinc-400 flex items-center gap-2">
                                <Bell className="w-3.5 h-3.5 text-blue-500" />
                                Inbox
                                {unreadCount > 0 && (
                                    <span className="px-1.5 py-0.5 text-[9px] bg-blue-600/20 text-blue-400 rounded-full font-bold">
                                        {unreadCount}
                                    </span>
                                )}
                            </h3>
                            <div className="flex items-center gap-2">
                                {unreadCount > 0 && (
                                    <button
                                        onClick={markAllRead}
                                        className="text-[10px] font-semibold text-blue-400 hover:text-blue-300 transition-colors"
                                    >
                                        Mark all read
                                    </button>
                                )}
                                <button
                                    onClick={handleClose}
                                    className="p-1 hover:bg-white/[0.05] rounded transition-colors text-zinc-500 hover:text-zinc-200"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>

                        {/* Notification List */}
                        <div className="overflow-y-auto max-h-[400px] custom-scrollbar flex-1">
                            {notifications.length === 0 ? (
                                <div className="py-12 px-6 text-center">
                                    <Wifi className="w-6 h-6 text-zinc-800 mx-auto mb-2" />
                                    <p className="text-xs text-zinc-600 font-medium italic">No new activity</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[#1f2230]">
                                    {notifications.map((notification) => {
                                        const Icon = NOTIFICATION_ICONS[notification.type];
                                        const colorClass = NOTIFICATION_COLORS[notification.type];

                                        return (
                                            <motion.div
                                                key={notification.id}
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                className={`p-3.5 hover:bg-white/[0.03] transition-colors cursor-pointer relative ${!notification.read ? 'bg-blue-600/[0.02]' : ''
                                                    }`}
                                                onClick={() => {
                                                    markAsRead(notification.id);
                                                    if (notification.link) {
                                                        window.location.href = notification.link;
                                                    }
                                                }}
                                            >
                                                <div className="flex gap-3">
                                                    <div className={`p-1.5 h-fit rounded ${colorClass} shrink-0`}>
                                                        <Icon className="w-3.5 h-3.5" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="text-xs font-bold text-zinc-200 truncate">
                                                                {notification.title}
                                                            </p>
                                                            {!notification.read && (
                                                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                                                            )}
                                                        </div>
                                                        <p className="text-[11px] text-zinc-500 mt-1 leading-normal line-clamp-2">
                                                            {notification.message}
                                                        </p>
                                                        <p className="text-[9px] text-zinc-700 mt-2 font-mono uppercase">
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
                        <div className="p-2 border-t border-[#1f2230] bg-white/[0.02]">
                            <a
                                href="/settings/system"
                                className="flex h-7 items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-600 hover:text-zinc-400 transition-colors"
                            >
                                <Settings className="w-3 h-3" />
                                Console Settings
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
                className={cn(
                    "relative h-8 w-8 flex items-center justify-center rounded-md transition-all duration-200",
                    isOpen 
                        ? "bg-blue-600/20 text-blue-400 border border-blue-500/30" 
                        : "bg-[#0a0b0e] border border-[#1f2230] text-zinc-500 hover:text-zinc-200 hover:border-zinc-700",
                    className
                )}
            >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-3.5 min-w-[14px] px-1 flex items-center justify-center text-[8px] font-black bg-rose-600 text-white rounded-full ring-2 ring-[#111318]">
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
