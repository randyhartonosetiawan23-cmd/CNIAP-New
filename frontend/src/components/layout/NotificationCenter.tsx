// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove scale motion and glow decoration from the active notification surface.
// REASON  : Global notification overlays should use restrained opacity/position transitions and flat semantic surfaces.
// IMPACT  : Notification presentation only; polling, read mutations, navigation validation, and panel behavior remain unchanged.
// REF     : UI-GLOBAL-SHELL-CONSISTENCY-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Aligned notification trigger button with global header console control sizing.
// REASON  : Header controls need consistent 36px height and square enterprise styling for visual balance.
// IMPACT  : Global header notification trigger UI.
// REF     : GLOBAL-HEADER-POLISH-2026-07-06

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restrict notification navigation to validated internal application paths and use semantic panel controls.
// REASON  : Notification links are API-provided input and the previous clickable region was not keyboard-operable.
// IMPACT  : Notification center navigation, keyboard semantics, and visual surface consistency; polling and read mutations remain unchanged.
// REF     : UI-NOTIFICATION-REDIRECT-2026-09-17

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
import { Bell, Check, X, AlertTriangle, Info, AlertCircle, Wifi, Settings } from '@/lib/icons';
import { motion, AnimatePresence } from 'framer-motion';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { isSafeInternalPath } from '@/utils/secure-utils';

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
  <motion.button
  type="button"
  aria-label="Close notification panel"
  tabIndex={-1}
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
  className="fixed inset-0 z-[1000] appearance-none border-0 bg-transparent p-0"
 onClick={handleClose}
  />

 {/* Panel */}
 <motion.div
  initial={{ opacity: 0, y: -4 }}
  animate={{ opacity: 1, y: 0 }}
  exit={{ opacity: 0, y: -4 }}
  transition={{ duration: 0.15 }}
 id="notification-center-panel"
  role="dialog"
  aria-label="Notifications"
  className="fixed right-2 top-14 md:right-4 z-[1001] w-[calc(100vw-1rem)] md:w-80 max-h-[70vh] bg-surface-1 border border-border rounded-none shadow-panel overflow-hidden flex flex-col"
 >
 {/* Header */}
 <div className="flex items-center justify-between p-3 border-b border-border bg-surface-2">
 <h3 className="text-[11px] font-bold tracking-[0.1em] text-zinc-400 flex items-center gap-2">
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
 type="button"
 onClick={markAllRead}
 className="text-[10px] font-semibold text-foreground-secondary hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 Mark all read
 </button>
 )}
 <button
 type="button"
 onClick={handleClose}
 aria-label="Close notifications"
 className="p-1 hover:bg-surface-highlight rounded-none transition-colors text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
 <div className="divide-y divide-border">
 {notifications.map((notification) => {
 const Icon = NOTIFICATION_ICONS[notification.type];
 const colorClass = NOTIFICATION_COLORS[notification.type];

 return (
 <motion.button
 type="button"
 key={notification.id}
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 className={`w-full text-left p-3.5 hover:bg-surface-highlight transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${!notification.read ? 'bg-blue-600/[0.02]' : ''
 }`}
 onClick={() => {
 markAsRead(notification.id);
 if (notification.link && isSafeInternalPath(notification.link)) {
  window.location.assign(notification.link);
 }
 }}
 >
 <div className="flex gap-3">
  <div className={`h-fit shrink-0 rounded-none p-1.5 ${colorClass}`}>
 <Icon className="w-3.5 h-3.5" />
 </div>
 <div className="flex-1 min-w-0">
 <div className="flex items-center justify-between gap-2">
 <p className="text-xs font-bold text-zinc-200 truncate">
 {notification.title}
 </p>
 {!notification.read && (
  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
 )}
 </div>
 <p className="text-[11px] text-zinc-500 mt-1 leading-normal line-clamp-2">
 {notification.message}
 </p>
 <p className="text-[9px] text-zinc-700 mt-2 font-mono">
 {formatTime(notification.timestamp)}
 </p>
 </div>
 </div>
 </motion.button>
 );
 })}
 </div>
 )}
 </div>

 {/* Footer */}
 <div className="p-2 border-t border-border bg-surface-2">
 <a
 href="/settings/system"
  className="flex h-7 items-center justify-center gap-2 text-[10px] font-bold tracking-wider text-zinc-600 hover:text-zinc-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
 type="button"
 aria-label="Open notifications"
 aria-expanded={isOpen}
 aria-controls="notification-center-panel"
 ref={buttonRef}
 onClick={() => isOpen ? handleClose() : handleOpen()}
 className={cn(
 "relative flex h-9 w-9 items-center justify-center rounded-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
 isOpen 
  ? "bg-surface-highlight text-foreground border border-border-strong"
  : "border border-border bg-surface-1 text-muted-foreground hover:border-border-strong hover:bg-surface-highlight hover:text-foreground",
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
