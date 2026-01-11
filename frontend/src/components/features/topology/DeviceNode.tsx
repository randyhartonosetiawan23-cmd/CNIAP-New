import { Handle, Position } from 'reactflow';
import { Server, Router, Wifi, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassCard } from '@/components/ui/GlassCard';

const VendorIcon = ({ vendor }: { vendor: string }) => {
    const v = (vendor || '').toLowerCase();
    if (v.includes('cisco')) return <div className="text-[var(--color-info)] font-bold text-[10px] tracking-wide">CISCO</div>;
    if (v.includes('mikrotik')) return <div className="text-[var(--color-danger)] font-bold text-[10px] tracking-wide">MKT</div>;
    if (v.includes('ubiquiti') || v.includes('unifi')) return <div className="text-[var(--color-primary)] font-bold text-[10px] tracking-wide">UI</div>;
    if (v.includes('hpe') || v.includes('aruba')) return <div className="text-[var(--color-success)] font-bold text-[10px] tracking-wide">HPE</div>;
    return <Server className="w-4 h-4 text-foreground-muted" />;
};

const DeviceIcon = ({ type }: { type: string }) => {
    if (type === 'firewall') return <Shield className="w-5 h-5 text-danger" />;
    if (type === 'access_point') return <Wifi className="w-5 h-5 text-info" />;
    if (type === 'router') return <Router className="w-5 h-5 text-primary" />;
    return <Server className="w-5 h-5 text-foreground" />;
};

const StatusRing = ({ status, riskScore }: { status: string; riskScore?: number }) => {
    // Status Code: 1=Available, 2=Unavailable
    let color = 'border-border';
    let glow = '';

    if (status === '1') {
        color = 'border-success';
        if (riskScore && riskScore < 70) {
            glow = 'animate-pulse shadow-[0_0_15px_var(--color-warning)] border-warning'; // High Risk
        } else {
            glow = 'shadow-[0_0_10px_var(--color-success-dim)]';
        }
    } else if (status === '2') {
        color = 'border-danger';
        glow = 'shadow-[0_0_15px_var(--color-danger-dim)]';
    }

    return (
        <div className={cn("absolute -inset-1 rounded-xl border-2 pointer-events-none transition-all duration-500", color, glow)} style={{ opacity: 0.6 }} />
    );
};

export default function DeviceNode({ data }: { data: { zabbix_status: string; risk_score?: number; vendor: string; label: string; ip: string; is_discovered?: boolean; metrics?: { cpu: number; latency: number }; os?: string; type?: string } }) {
    const isOnline = data.zabbix_status === '1';

    return (
        <div className="relative group min-w-[180px]">
            <StatusRing status={data.zabbix_status} riskScore={data.risk_score} />

            <GlassCard variant="glass" className="p-3 !bg-surface/90 !backdrop-blur-md">
                {/* Header */}
                <div className="flex items-center gap-3 mb-2">
                    <div className="bg-surface-highlight p-2 rounded-lg border border-white/5">
                        <DeviceIcon type={data.type || 'server'} />
                    </div>
                    <div className="overflow-hidden">
                        <div className="font-bold text-xs text-foreground truncate w-32" title={data.label}>
                            {data.label}
                        </div>
                        <div className="text-[10px] text-foreground-muted flex items-center gap-1 font-mono">
                            {data.ip}
                        </div>
                    </div>
                    <div className="ml-auto flex flex-col items-end gap-1">
                        <VendorIcon vendor={data.vendor} />
                        {data.risk_score && (
                            <div className={cn(
                                "text-[9px] font-bold px-1.5 py-0.5 rounded-full border",
                                data.risk_score < 70
                                    ? "bg-warning/10 text-warning border-warning/20"
                                    : "bg-success/10 text-success border-success/20"
                            )} title="Security Score">
                                {Math.round(data.risk_score)}%
                            </div>
                        )}
                    </div>
                </div>

                {/* Metrics */}
                {isOnline && (
                    <div className="grid grid-cols-2 gap-2 mt-3 mb-1">
                        <div className="bg-surface-highlight/50 rounded-md px-2 py-1 flex justify-between items-center border border-white/5">
                            <span className="text-[9px] text-foreground-muted font-bold">CPU</span>
                            <span className={cn("text-[10px] font-mono", (data.metrics?.cpu || 0) > 80 ? "text-danger" : "text-success")}>
                                {data.metrics?.cpu || 0}%
                            </span>
                        </div>
                        <div className="bg-surface-highlight/50 rounded-md px-2 py-1 flex justify-between items-center border border-white/5">
                            <span className="text-[9px] text-foreground-muted font-bold">PING</span>
                            <span className="text-[10px] font-mono text-info">
                                {data.metrics?.latency || '<1'}ms
                            </span>
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div className="mt-2 pt-2 border-t border-border/50 flex justify-end">
                    <span className="text-[9px] text-foreground-muted uppercase tracking-wider">
                        {data.os || 'GENERIC'}
                    </span>
                </div>
            </GlassCard>

            <Handle type="target" position={Position.Top} className="!bg-foreground-muted !w-2 !h-2" />
            <Handle type="source" position={Position.Bottom} className="!bg-foreground-muted !w-2 !h-2" />
        </div>
    );
}
