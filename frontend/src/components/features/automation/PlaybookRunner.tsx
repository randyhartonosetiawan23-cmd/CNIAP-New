'use client';

import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Terminal, FileJson, Server, AlertTriangle } from 'lucide-react';
import automationService, { type JobResponse } from '@/services/automation-api';
import { toast } from 'react-hot-toast';

export default function PlaybookRunner() {
    const [playbookName, setPlaybookName] = useState('site.yml');
    const [extraVars, setExtraVars] = useState('{\n  "target_hosts": "all",\n  "remote_user": "admin"\n}');
    const [isRunning, setIsRunning] = useState(false);
    const [isDryRun, setIsDryRun] = useState(true);
    const [jobResult, setJobResult] = useState<JobResponse | null>(null);

    const handleRun = async () => {
        setIsRunning(true);
        setJobResult(null);
        try {
            // Validate JSON
            let vars = {};
            try {
                vars = JSON.parse(extraVars);
            } catch {
                toast.error('Invalid JSON variables');
                setIsRunning(false);
                return;
            }

            const res = await automationService.runPlaybook({
                playbook: playbookName,
                extra_vars: vars,
                check_mode: isDryRun
            });

            setJobResult(res);
            if (res.status === 'successful') {
                toast.success('Playbook execution completed');
            } else {
                toast.error('Playbook execution failed');
            }
        } catch (err: unknown) {
            toast.error((err as Error).message || 'Failed to start job');
        } finally {
            setIsRunning(false);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[600px]">
            {/* Editor Panel */}
            <div className="flex flex-col gap-4 bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-4 overflow-hidden">
                <div className="flex justify-between items-center">
                    <div className="flex gap-4 items-center">
                        <div className="w-10 h-10 bg-[rgba(79,70,229,0.2)] rounded-lg flex items-center justify-center text-indigo-400">
                            <FileJson size={20} />
                        </div>
                        <div>
                            <h3 className="font-medium text-white">Playbook Variables</h3>
                            <p className="text-xs text-slate-400">Define extra_vars for execution</p>
                        </div>
                    </div>
                </div>

                <div className="flex gap-2">
                    <input
                        type="text"
                        value={playbookName}
                        onChange={(e) => setPlaybookName(e.target.value)}
                        placeholder="Playbook Filename (e.g., site.yml)"
                        className="bg-[rgba(0,0,0,0.4)] border border-slate-800 rounded-lg px-3 py-2 text-sm text-white w-full font-mono outline-none focus:border-[rgba(79,70,229,0.5)]"
                    />
                </div>

                <div className="flex-1 min-h-0 border border-slate-800 rounded-lg overflow-hidden">
                    <Editor
                        height="100%"
                        defaultLanguage="json"
                        value={extraVars}
                        onChange={(value) => setExtraVars(value || '')}
                        theme="vs-dark"
                        options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            fontFamily: 'JetBrains Mono, monospace',
                        }}
                    />
                </div>

                <div className="flex gap-3 pt-2">
                    <div className="flex items-center gap-2 px-3 bg-[rgba(0,0,0,0.4)] rounded-lg border border-slate-800">
                        <input
                            type="checkbox"
                            checked={isDryRun}
                            onChange={(e) => setIsDryRun(e.target.checked)}
                            id="dryRun"
                            className="accent-indigo-500"
                        />
                        <label htmlFor="dryRun" className="text-sm text-slate-300 cursor-pointer select-none">
                            Check Mode (Dry Run)
                        </label>
                    </div>
                    <button
                        onClick={handleRun}
                        disabled={isRunning}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-medium transition-all ${isRunning
                            ? 'bg-slate-800 text-slate-500'
                            : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-[rgba(79,70,229,0.2)]'
                            }`}
                    >
                        {isRunning ? (
                            <div className="animate-spin w-4 h-4 border-2 border-current border-t-transparent rounded-full" />
                        ) : (
                            <Play size={16} fill="currentColor" />
                        )}
                        {isRunning ? 'Executing...' : 'Run Playbook'}
                    </button>
                </div>
            </div>

            {/* Output Panel */}
            <div className="flex flex-col gap-4 bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-4 overflow-hidden">
                <div className="flex items-center gap-3 pb-2 border-b border-[rgba(255,255,255,0.05)]">
                    <Terminal size={18} className="text-emerald-400" />
                    <h3 className="font-medium text-white">Execution Output</h3>
                </div>

                <div className="flex-1 bg-[rgba(0,0,0,0.8)] rounded-lg p-4 font-mono text-xs overflow-auto custom-scrollbar">
                    {jobResult ? (
                        <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm">
                                <span className={jobResult.status === 'successful' ? 'text-emerald-400' : 'text-red-400'}>
                                    ● {jobResult.status.toUpperCase()}
                                </span>
                                <span className="text-slate-500">JOB ID: {jobResult.job_id}</span>
                            </div>
                            <div className="text-slate-300 whitespace-pre-wrap">
                                {jobResult.data ? JSON.stringify(jobResult.data, null, 2) : jobResult.message}
                            </div>
                        </div>
                    ) : (
                        <div className="text-slate-600 italic mt-20 text-center">
                            Waiting for execution...
                            <br />
                            Select a playbook and run to see output here.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export function FirmwareUpgradeWidget() {
    const [device, setDevice] = useState('');
    const [version, setVersion] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleUpgrade = async () => {
        if (!device || !version) return;
        if (!confirm(`Warning: This will upgrade ${device} to firmware ${version}. Network interruption may occur. Continue?`)) return;

        setIsLoading(true);
        try {
            const res = await automationService.upgradeFirmware(device, version);
            if (res.status === 'successful') toast.success('Upgrade started');
            else toast.error(res.message);
        } catch {
            toast.error('Upgrade failed to start');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="text-xs text-slate-400 mb-1 block">Target Device</label>
                    <div className="relative">
                        <input
                            value={device}
                            onChange={e => setDevice(e.target.value)}
                            placeholder="e.g. core-router-01"
                            className="w-full bg-[rgba(0,0,0,0.4)] border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white outline-none focus:border-[rgba(79,70,229,0.5)]"
                        />
                        <Server size={14} className="absolute left-3 top-3 text-slate-500" />
                    </div>
                </div>
                <div>
                    <label className="text-xs text-slate-400 mb-1 block">Firmware Version</label>
                    <input
                        value={version}
                        onChange={e => setVersion(e.target.value)}
                        placeholder="e.g. 17.09.01"
                        className="w-full bg-[rgba(0,0,0,0.4)] border border-slate-800 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-[rgba(79,70,229,0.5)]"
                    />
                </div>
            </div>

            <button
                onClick={handleUpgrade}
                disabled={!device || !version || isLoading}
                className="w-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 py-3 rounded-lg flex items-center justify-center gap-2 transition-all mt-2"
            >
                {isLoading ? <span className="animate-spin">⟳</span> : <AlertTriangle size={16} />}
                {isLoading ? 'Processing...' : 'Start Safe Upgrade'}
            </button>
            <p className="text-[10px] text-slate-500 text-center">
                Includes automated pre-check and post-check verification.
            </p>
        </div>
    );
}
