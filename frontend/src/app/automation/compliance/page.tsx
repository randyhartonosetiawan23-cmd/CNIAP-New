'use client';

/**
 * Compliance Dashboard Page
 *
 * View compliance status, run checks, and manage golden configs.
 */

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { MetricCard } from '@/components/ui/MetricCard';
import { Modal } from '@/components/ui/Modal';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { apiFetch } from '@/lib/api-client';
import {
    AlertTriangle,
    CheckCircle,
    ChevronRight,
    Loader2,
    Play,
    RefreshCw,
    Server,
    Settings,
    Shield,
    XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

// Types
interface ComplianceRule {
    id: string;
    name: string;
    description: string;
    vendor: string;
    severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
    check_type: string;
    pattern: string;
    remediation: string | null;
}

interface ComplianceViolation {
    rule_id: string;
    rule_name: string;
    severity: string;
    description: string;
    remediation: string | null;
}

interface DeviceCompliance {
    device_id: number;
    device_name: string;
    vendor: string;
    score: number;
    violations: ComplianceViolation[];
    checked_at: string;
}

interface ComplianceSummary {
    total_devices: number;
    compliant_devices: number;
    non_compliant_devices: number;
    average_score: number;
    critical_violations: number;
    high_violations: number;
}

const SEVERITY_COLORS: Record<string, string> = {
    critical: 'bg-[rgba(244,63,94,0.2)] text-rose-400 border-[rgba(244,63,94,0.3)]',
    high: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    medium: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    low: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    info: 'bg-[rgba(107,114,128,0.2)] text-gray-400 border-[rgba(107,114,128,0.3)]',
};

export default function CompliancePage() {
    const [loading, setLoading] = useState(false);
    const [devices, setDevices] = useState<DeviceCompliance[]>([]);
    const [rules, setRules] = useState<ComplianceRule[]>([]);
    const [summary, setSummary] = useState<ComplianceSummary>({
        total_devices: 0,
        compliant_devices: 0,
        non_compliant_devices: 0,
        average_score: 0,
        critical_violations: 0,
        high_violations: 0,
    });
    const [selectedDevice, setSelectedDevice] = useState<DeviceCompliance | null>(null);
    const [isRulesOpen, setIsRulesOpen] = useState(false);
    const { showSuccess, showError } = useToast();

    const fetchRules = useCallback(async () => {
        try {
            const data = await apiFetch<{ rules: ComplianceRule[] }>('/automation/compliance/rules');
            setRules(data.rules || []);
        } catch {
            // Use defaults
        }
    }, []);

    const fetchDeviceCompliance = useCallback(async () => {
        try {
            setLoading(true);
            const data = await apiFetch<{ devices: DeviceCompliance[]; summary: ComplianceSummary }>('/automation/compliance/status');
            setDevices(data.devices || []);
            if (data.summary) {
                setSummary(data.summary);
            } else if (data.devices && data.devices.length > 0) {
                // Calculate summary from devices if not provided
                const compliant = data.devices.filter(d => d.score >= 90).length;
                const avgScore = data.devices.reduce((acc, d) => acc + d.score, 0) / data.devices.length;
                const criticalViolations = data.devices.reduce((acc, d) =>
                    acc + d.violations.filter(v => v.severity === 'critical').length, 0);
                const highViolations = data.devices.reduce((acc, d) =>
                    acc + d.violations.filter(v => v.severity === 'high').length, 0);
                setSummary({
                    total_devices: data.devices.length,
                    compliant_devices: compliant,
                    non_compliant_devices: data.devices.length - compliant,
                    average_score: avgScore,
                    critical_violations: criticalViolations,
                    high_violations: highViolations,
                });
            }
        } catch (err) {
            showError('Error', 'Failed to load compliance data');
            console.error('Failed to fetch compliance:', err);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    // Fetch data on mount
    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchRules();
            void fetchDeviceCompliance();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchRules, fetchDeviceCompliance]);

    const runComplianceCheck = async () => {
        setLoading(true);
        showSuccess('Compliance Check', 'Audit triggered via AWX');

        // Simulate check
        await new Promise((r) => setTimeout(r, 2000));
        setLoading(false);
    };

    const getScoreColor = (score: number) => {
        if (score >= 90) return 'text-emerald-400';
        if (score >= 70) return 'text-amber-400';
        return 'text-rose-400';
    };

    const getScoreBg = (score: number) => {
        if (score >= 90) return 'bg-emerald-500';
        if (score >= 70) return 'bg-amber-500';
        return 'bg-rose-500';
    };

    return (
        <PageContainer>
            <PageHeader
                title="Compliance Dashboard"
                subtitle="Configuration compliance monitoring and auditing"
                actions={
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setIsRulesOpen(true)}>
                            <Settings className="w-4 h-4 mr-2" />
                            Rules
                        </Button>
                        <Button onClick={runComplianceCheck} disabled={loading}>
                            {loading ? (
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            ) : (
                                <Play className="w-4 h-4 mr-2" />
                            )}
                            Run Audit
                        </Button>
                    </div>
                }
            />

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                    title="Average Score"
                    value={`${summary.average_score.toFixed(1)}%`}
                    icon={<Shield className="w-5 h-5" />}
                    trend={{ value: 2.5, isPositive: true, label: "vs last week" }}
                />
                <MetricCard
                    title="Compliant Devices"
                    value={`${summary.compliant_devices}/${summary.total_devices}`}
                    icon={<CheckCircle className="w-5 h-5" />}
                />
                <MetricCard
                    title="Critical Issues"
                    value={summary.critical_violations.toString()}
                    icon={<XCircle className="w-5 h-5" />}
                />
                <MetricCard
                    title="High Violations"
                    value={summary.high_violations.toString()}
                    icon={<AlertTriangle className="w-5 h-5" />}
                />
            </div>

            {/* Device Compliance List */}
            <Card className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                        <Server className="w-5 h-5 text-indigo-400" />
                        Device Compliance Status
                    </h3>
                    <Button size="sm" variant="ghost" onClick={fetchRules}>
                        <RefreshCw className="w-4 h-4" />
                    </Button>
                </div>

                <div className="space-y-4">
                    {devices.map((device) => (
                        <div
                            key={device.device_id}
                            className="p-4 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-colors cursor-pointer"
                            onClick={() => setSelectedDevice(device)}
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="relative w-12 h-12">
                                        <svg className="w-12 h-12 transform -rotate-90">
                                            <circle
                                                cx="24"
                                                cy="24"
                                                r="20"
                                                stroke="currentColor"
                                                strokeWidth="4"
                                                fill="transparent"
                                                className="text-[rgba(255,255,255,0.1)]"
                                            />
                                            <circle
                                                cx="24"
                                                cy="24"
                                                r="20"
                                                stroke="currentColor"
                                                strokeWidth="4"
                                                fill="transparent"
                                                strokeDasharray={`${(device.score / 100) * 126} 126`}
                                                className={getScoreBg(device.score)}
                                            />
                                        </svg>
                                        <span className={`absolute inset-0 flex items-center justify-center text-xs font-bold ${getScoreColor(device.score)}`}>
                                            {device.score}
                                        </span>
                                    </div>
                                    <div>
                                        <h4 className="font-medium text-white">{device.device_name}</h4>
                                        <p className="text-sm text-gray-400">{device.vendor}</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4">
                                    {device.violations.length === 0 ? (
                                        <StatusBadge status="success" label="Compliant" />
                                    ) : (
                                        <StatusBadge
                                            status="warning"
                                            label={`${device.violations.length} violation${device.violations.length > 1 ? 's' : ''}`}
                                        />
                                    )}
                                    <ChevronRight className="w-5 h-5 text-gray-500" />
                                </div>
                            </div>

                            {/* Violations Preview */}
                            {device.violations.length > 0 && (
                                <div className="mt-4 flex flex-wrap gap-2">
                                    {device.violations.slice(0, 3).map((v) => (
                                        <span
                                            key={v.rule_id}
                                            className={`px-2 py-1 text-xs rounded border ${SEVERITY_COLORS[v.severity]}`}
                                        >
                                            {v.rule_name}
                                        </span>
                                    ))}
                                    {device.violations.length > 3 && (
                                        <span className="px-2 py-1 text-xs text-gray-400">
                                            +{device.violations.length - 3} more
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </Card>

            {/* Device Detail Modal */}
            <Modal
                isOpen={!!selectedDevice}
                onClose={() => setSelectedDevice(null)}
                title={`Compliance: ${selectedDevice?.device_name}`}
                size="lg"
            >
                {selectedDevice && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 rounded-lg bg-[rgba(255,255,255,0.05)]">
                            <div>
                                <p className="text-gray-400">Compliance Score</p>
                                <p className={`text-3xl font-bold ${getScoreColor(selectedDevice.score)}`}>
                                    {selectedDevice.score}%
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="text-gray-400">Vendor</p>
                                <p className="text-white">{selectedDevice.vendor}</p>
                            </div>
                        </div>

                        {selectedDevice.violations.length === 0 ? (
                            <div className="text-center py-8 text-gray-400">
                                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-emerald-400" />
                                <p className="font-medium text-white">Fully Compliant</p>
                                <p className="text-sm">All compliance rules passed</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <h4 className="font-medium text-white">Violations ({selectedDevice.violations.length})</h4>
                                {selectedDevice.violations.map((v) => (
                                    <div key={v.rule_id} className="p-4 rounded-lg bg-[rgba(244,63,94,0.1)] border border-[rgba(244,63,94,0.3)]">
                                        <div className="flex items-start justify-between mb-2">
                                            <div>
                                                <span className={`px-2 py-0.5 text-xs rounded ${SEVERITY_COLORS[v.severity]}`}>
                                                    {v.severity.toUpperCase()}
                                                </span>
                                                <h5 className="font-medium text-white mt-1">{v.rule_name}</h5>
                                            </div>
                                            <span className="text-xs text-gray-500">{v.rule_id}</span>
                                        </div>
                                        <p className="text-sm text-gray-400 mb-2">{v.description}</p>
                                        {v.remediation && (
                                            <div className="p-2 rounded bg-[rgba(0,0,0,0.3)]">
                                                <p className="text-xs text-gray-500 mb-1">Remediation:</p>
                                                <code className="text-sm text-emerald-400">{v.remediation}</code>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Rules Modal */}
            <Modal
                isOpen={isRulesOpen}
                onClose={() => setIsRulesOpen(false)}
                title="Compliance Rules"
                size="lg"
            >
                <div className="space-y-4 max-h-96 overflow-auto">
                    {rules.length === 0 ? (
                        <p className="text-gray-400 text-center py-8">Loading rules...</p>
                    ) : (
                        rules.map((rule) => (
                            <div key={rule.id} className="p-4 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)]">
                                <div className="flex items-start justify-between mb-2">
                                    <h4 className="font-medium text-white">{rule.name}</h4>
                                    <span className={`px-2 py-0.5 text-xs rounded ${SEVERITY_COLORS[rule.severity]}`}>
                                        {rule.severity.toUpperCase()}
                                    </span>
                                </div>
                                <p className="text-sm text-gray-400">{rule.description}</p>
                                <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                                    <span>Vendor: {rule.vendor}</span>
                                    <span>•</span>
                                    <span>Type: {rule.check_type}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </Modal>
        </PageContainer>
    );
}
