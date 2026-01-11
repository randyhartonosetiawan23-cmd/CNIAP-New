'use client';

/**
 * Ansible/AWX Jobs Page
 * 
 * UI for triggering and monitoring Ansible jobs from CNIAP.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
import { GlassCard } from '@/components/ui/GlassCard';
import { GlassButton } from '@/components/ui/GlassButton';
import { MetricCard } from '@/components/ui/MetricCard';
import { Modal } from '@/components/ui/Modal';
import {
    Play,
    Download,
    Upload,
    Shield,
    Clock,
    CheckCircle,
    Loader2,
    RefreshCw,
    Terminal,
    Server,
    Zap,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { apiFetch } from '@/utils/api';

// Types
interface JobTemplate {
    id: number;
    name: string;
    description: string | null;
    playbook: string | null;
}

interface JobLaunchResponse {
    job_id: number;
    status: string;
    message: string;
}

interface JobStatus {
    job_id: number;
    status: 'pending' | 'running' | 'successful' | 'failed' | 'canceled';
    started: string | null;
    finished: string | null;
    elapsed: number | null;
    failed: boolean;
}

// Quick Action Cards
const QUICK_ACTIONS = [
    {
        id: 'backup',
        title: 'Config Backup',
        description: 'Backup running configs from all network devices',
        icon: Download,
        color: 'emerald',
        endpoint: '/automation/awx/jobs/backup',
    },
    {
        id: 'upgrade',
        title: 'Firmware Upgrade',
        description: 'Upgrade device firmware with pre/post checks',
        icon: Upload,
        color: 'amber',
        endpoint: '/automation/awx/jobs/upgrade',
    },
    {
        id: 'compliance',
        title: 'Compliance Audit',
        description: 'Run STIG/CIS compliance checks',
        icon: Shield,
        color: 'indigo',
        templateId: 3,
    },
];

export default function AnsibleJobsPage() {
    const [templates, setTemplates] = useState<JobTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [runningJob, setRunningJob] = useState<number | null>(null);
    const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
    const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
    const { showSuccess, showError } = useToast();

    // Fetch templates on mount
    useEffect(() => {
        fetchTemplates();
    }, []);

    const fetchTemplates = async () => {
        setLoading(true);
        try {
            const data = await apiFetch<JobTemplate[]>('/automation/awx/templates');
            setTemplates(data);
        } catch (error) {
            console.error('Failed to fetch templates', error);
            // AWX might not be configured yet
        } finally {
            setLoading(false);
        }
    };

    // Trigger backup job
    const triggerBackup = async (devicePattern?: string) => {
        try {
            const response = await apiFetch<JobLaunchResponse>('/automation/awx/jobs/backup', {
                method: 'POST',
                body: JSON.stringify({
                    device_pattern: devicePattern || null,
                    backup_type: 'running',
                }),
            });

            setRunningJob(response.job_id);
            showSuccess('Backup Started', `Job #${response.job_id} is running`);
            setIsBackupModalOpen(false);
            pollJobStatus(response.job_id);
        } catch (error) {
            showError('Backup Failed', (error as Error).message);
        }
    };

    // Trigger upgrade job
    const triggerUpgrade = async (deviceName: string, firmwareVersion: string) => {
        try {
            const response = await apiFetch<JobLaunchResponse>('/automation/awx/jobs/upgrade', {
                method: 'POST',
                body: JSON.stringify({
                    device_name: deviceName,
                    firmware_version: firmwareVersion,
                    pre_check: true,
                    post_check: true,
                }),
            });

            setRunningJob(response.job_id);
            showSuccess('Upgrade Started', `Job #${response.job_id} for ${deviceName}`);
            setIsUpgradeModalOpen(false);
            pollJobStatus(response.job_id);
        } catch (error) {
            showError('Upgrade Failed', (error as Error).message);
        }
    };

    // Poll job status
    const pollJobStatus = useCallback(async (jobId: number) => {
        const poll = async () => {
            try {
                const status = await apiFetch<JobStatus>(`/automation/awx/jobs/${jobId}/status`);

                if (status.status === 'successful') {
                    showSuccess('Job Completed', `Job #${jobId} finished successfully`);
                    setRunningJob(null);
                } else if (status.status === 'failed') {
                    showError('Job Failed', `Job #${jobId} failed`);
                    setRunningJob(null);
                } else if (['pending', 'running'].includes(status.status)) {
                    // Continue polling
                    setTimeout(poll, 5000);
                }
            } catch {
                setRunningJob(null);
            }
        };

        poll();
    }, [showSuccess, showError]);



    return (
        <PageContainer>
            <PageHeader
                title="Ansible Automation"
                description="AWX integration for network automation, backups, and firmware management"
                actions={
                    <GlassButton variant="outline" size="sm" onClick={fetchTemplates}>
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Refresh
                    </GlassButton>
                }
            />

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <MetricCard
                    title="Available Templates"
                    value={templates.length.toString()}
                    icon={<Terminal className="w-5 h-5" />}
                />
                <MetricCard
                    title="Running Jobs"
                    value={runningJob ? "1" : "0"}
                    icon={<Loader2 className={`w-5 h-5 ${runningJob ? 'animate-spin' : ''}`} />}
                />
                <MetricCard
                    title="Last Backup"
                    value="2 hours ago"
                    icon={<Clock className="w-5 h-5" />}
                />
                <MetricCard
                    title="Success Rate"
                    value="98.5%"
                    icon={<CheckCircle className="w-5 h-5" />}
                    trend={{ value: 2.1, isPositive: true, label: "vs last week" }}
                />
            </div>

            {/* Quick Actions */}
            <GlassCard className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Zap className="w-5 h-5 text-amber-400" />
                    Quick Actions
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {QUICK_ACTIONS.map((action) => (
                        <button
                            key={action.id}
                            onClick={() => {
                                if (action.id === 'backup') setIsBackupModalOpen(true);
                                else if (action.id === 'upgrade') setIsUpgradeModalOpen(true);
                            }}
                            disabled={!!runningJob}
                            className={`p-6 rounded-xl border border-${action.color}-500/30 bg-${action.color}-500/10 
                                hover:bg-${action.color}-500/20 transition-all text-left group disabled:opacity-50`}
                        >
                            <div className="flex items-center gap-3 mb-3">
                                <div className={`p-3 rounded-lg bg-${action.color}-500/20`}>
                                    <action.icon className={`w-6 h-6 text-${action.color}-400`} />
                                </div>
                                <div>
                                    <h4 className="font-medium text-white">{action.title}</h4>
                                    <p className="text-sm text-gray-400">{action.description}</p>
                                </div>
                            </div>
                            <div className="flex items-center text-sm text-gray-400 group-hover:text-white transition-colors">
                                <Play className="w-4 h-4 mr-1" />
                                Run Now
                            </div>
                        </button>
                    ))}
                </div>
            </GlassCard>

            {/* Job Templates */}
            <GlassCard className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Server className="w-5 h-5 text-indigo-400" />
                    Available Job Templates
                </h3>
                {loading ? (
                    <div className="flex items-center justify-center py-8 text-gray-400">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" />
                        Loading templates...
                    </div>
                ) : templates.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                        <Terminal className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>No templates available</p>
                        <p className="text-sm mt-1">Configure AWX and create job templates</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {templates.map((template) => (
                            <div
                                key={template.id}
                                className="flex items-center justify-between p-4 rounded-lg bg-white/5 border border-white/10"
                            >
                                <div>
                                    <h4 className="font-medium text-white">{template.name}</h4>
                                    <p className="text-sm text-gray-400">
                                        {template.description || template.playbook}
                                    </p>
                                </div>
                                <GlassButton
                                    size="sm"
                                    variant="secondary"
                                    disabled={!!runningJob}
                                >
                                    <Play className="w-4 h-4 mr-1" />
                                    Run
                                </GlassButton>
                            </div>
                        ))}
                    </div>
                )}
            </GlassCard>

            {/* Backup Modal */}
            <Modal
                isOpen={isBackupModalOpen}
                onClose={() => setIsBackupModalOpen(false)}
                title="Run Config Backup"
                size="md"
            >
                <div className="space-y-4">
                    <p className="text-gray-400">
                        This will backup running configurations from network devices.
                    </p>
                    <div className="flex gap-3 pt-4">
                        <GlassButton
                            variant="ghost"
                            onClick={() => setIsBackupModalOpen(false)}
                        >
                            Cancel
                        </GlassButton>
                        <GlassButton
                            variant="primary"
                            onClick={() => triggerBackup()}
                        >
                            <Download className="w-4 h-4 mr-2" />
                            Backup All Devices
                        </GlassButton>
                    </div>
                </div>
            </Modal>

            {/* Upgrade Modal */}
            <Modal
                isOpen={isUpgradeModalOpen}
                onClose={() => setIsUpgradeModalOpen(false)}
                title="Firmware Upgrade"
                size="md"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.target as HTMLFormElement;
                        const deviceName = (form.elements.namedItem('device') as HTMLInputElement).value;
                        const version = (form.elements.namedItem('version') as HTMLInputElement).value;
                        triggerUpgrade(deviceName, version);
                    }}
                    className="space-y-4"
                >
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                            Device Name
                        </label>
                        <input
                            name="device"
                            type="text"
                            placeholder="core-sw-01"
                            required
                            className="w-full bg-black/30 border border-white/10 rounded-lg px-4 py-2.5 text-white"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                            Firmware Version
                        </label>
                        <input
                            name="version"
                            type="text"
                            placeholder="17.6.3"
                            required
                            className="w-full bg-black/30 border border-white/10 rounded-lg px-4 py-2.5 text-white"
                        />
                    </div>
                    <div className="flex gap-3 pt-4">
                        <GlassButton
                            type="button"
                            variant="ghost"
                            onClick={() => setIsUpgradeModalOpen(false)}
                        >
                            Cancel
                        </GlassButton>
                        <GlassButton type="submit" variant="primary">
                            <Upload className="w-4 h-4 mr-2" />
                            Start Upgrade
                        </GlassButton>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
