import React from 'react';
import { ScrollArea } from "@/components/ui/ScrollArea";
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
    return (
        <div className={cn("border rounded-md bg-surface/30", className)}>
            <div className="p-3 border-b bg-surface/50">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Audit Trail</h4>
            </div>
            <ScrollArea className="w-full" style={{ height: maxHeight }}>
                <div className="p-2 space-y-1">
                    {logs.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground text-sm">No audit logs available</div>
                    ) : (
                        logs.map((log) => (
                            <div key={log.id} className="text-xs p-2 hover:bg-[rgba(255,255,255,0.05)] rounded flex justify-between group">
                                <div>
                                    <span className="font-medium text-foreground">{log.actor}</span>
                                    <span className="text-muted-foreground mx-1">performed</span>
                                    <span className="text-indigo-400">{log.action}</span>
                                </div>
                                <span className="text-muted-foreground tabular-nums opacity-[0.6] group-hover:opacity-100">
                                    {new Date(log.timestamp).toLocaleTimeString()}
                                </span>
                            </div>
                        ))
                    )}
                </div>
            </ScrollArea>
        </div>
    );
};
