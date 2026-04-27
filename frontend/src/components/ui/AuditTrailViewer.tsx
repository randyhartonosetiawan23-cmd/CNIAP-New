import React from 'react';
import {
    AuditTrailViewer as BaseAuditTrailViewer,
    type AuditActionType as BaseAuditActionType,
} from '@/components/features/monitoring/AuditTrailViewer';
import { cn } from "@/lib/utils";

interface AuditLogEntry {
    id: string;
    action: string;
    actor: string;
    timestamp: string;
    details?: string;
}

export type AuditActionType = 'create' | 'update' | 'delete' | 'login' | 'logout' | 'execute';
export type AuditSeverity = 'info' | 'warning' | 'critical';

interface AuditTrailViewerProps {
    logs: AuditLogEntry[];
    className?: string;
    maxHeight?: string;
}

export const AuditTrailViewer: React.FC<AuditTrailViewerProps> = ({ logs, className, maxHeight = "300px" }) => {
    type AuditCategory = 'auth' | 'user' | 'policy' | 'coa' | 'config' | 'system';

    const mappedEntries = logs.map((log) => {
        const actionMap: Record<AuditActionType, BaseAuditActionType> = {
            create: 'user.create',
            update: 'user.update',
            delete: 'user.delete',
            login: 'auth.login',
            logout: 'auth.logout',
            execute: 'system.restart',
        };

        const normalized = log.action.toLowerCase();
        const key = (Object.keys(actionMap) as AuditActionType[]).find((candidate) => normalized.includes(candidate));
        const action = key ? actionMap[key] : 'config.change';
        const category: AuditCategory = action.startsWith('auth')
            ? 'auth'
            : action.startsWith('user')
                ? 'user'
                : action.startsWith('policy')
                    ? 'policy'
                    : action.startsWith('coa')
                        ? 'coa'
                        : action.startsWith('config')
                            ? 'config'
                            : 'system';

        return {
            id: log.id,
            timestamp: log.timestamp,
            action,
            category,
            severity: 'info' as const,
            performer: {
                id: log.actor,
                name: log.actor,
                type: 'user' as const,
            },
            description: log.details || log.action,
            result: 'success' as const,
        };
    });

    return (
        <div className={cn("overflow-hidden", className)} style={{ maxHeight }}>
            <BaseAuditTrailViewer
                entries={mappedEntries}
                showFilters={false}
                showExport={false}
                className="h-full"
            />
        </div>
    );
};
