'use client';

import React, { useState, useEffect } from 'react';
import { Terminal, Settings, ShieldCheck, Zap, Server } from 'lucide-react';
import BentoCard from '@/components/ui/BentoCard';
import PlaybookRunner, { FirmwareUpgradeWidget } from '@/components/automation/PlaybookRunner';
import AWXController from '@/components/automation/AWXController';
import { ansibleApi } from '@/services/ansibleApi';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AnsiblePage() {
    const [status, setStatus] = useState<{ available: boolean; message: string } | null>(null);

    useEffect(() => {
        ansibleApi.getStatus().then(setStatus).catch(() => setStatus({ available: false, message: 'API Unreachable' }));
    }, []);

    return (
        <div className="min-h-screen bg-[#050912] text-slate-200 p-8 pt-24 font-sans">
            <div className="max-w-7xl mx-auto space-y-8">

                <div className='flex items-center justify-between'>
                    <div>
                        <h1 className="text-3xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                            Automation Engine
                        </h1>
                        <p className="text-slate-400 mt-2">Manage Local Ansible Runners & Remote AWX Controllers</p>
                    </div>
                </div>

                <Tabs defaultValue="local" className="space-y-6">
                    <TabsList className="bg-slate-900 border border-slate-800 p-1">
                        <TabsTrigger value="local" className="data-[state=active]:bg-indigo-500/20 data-[state=active]:text-indigo-400 px-6">
                            <Terminal size={16} className="mr-2" /> Local Engine
                        </TabsTrigger>
                        <TabsTrigger value="awx" className="data-[state=active]:bg-blue-500/20 data-[state=active]:text-blue-400 px-6">
                            <Server size={16} className="mr-2" /> AWX Controller
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="local" className="space-y-6 animate-fade-in">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            {/* Main Editor Area */}
                            <div className="lg:col-span-2">
                                <BentoCard
                                    title="Local Playbook Runner"
                                    icon={<Terminal className="text-indigo-400" />}
                                    className="p-1 h-full"
                                >
                                    <div className='p-6 h-full'>
                                        <PlaybookRunner />
                                    </div>
                                </BentoCard>
                            </div>

                            {/* Sidebar / Widgets */}
                            <div className="space-y-6">
                                {status && (
                                    <div className={`p-4 rounded-lg border flex items-center gap-3 text-sm ${status.available
                                        ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400'
                                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                                        }`}>
                                        <div className={`p-2 rounded-full ${status.available ? 'bg-indigo-500/20' : 'bg-red-500/20'}`}>
                                            <Zap size={16} fill={status.available ? "currentColor" : "none"} />
                                        </div>
                                        <div>
                                            <div className="font-semibold">Engine Status</div>
                                            <div className="opacity-80">{status.message}</div>
                                        </div>
                                    </div>
                                )}

                                <BentoCard
                                    title="Safe Firmware Upgrade"
                                    icon={<ShieldCheck className="text-emerald-400" />}
                                    className="p-6"
                                >
                                    <div className="mt-4">
                                        <FirmwareUpgradeWidget />
                                    </div>
                                </BentoCard>

                                <BentoCard
                                    title="Engine Configuration"
                                    icon={<Settings className="text-slate-400" />}
                                    className="p-6"
                                >
                                    <div className="mt-4 space-y-4 text-sm text-slate-400">
                                        <div className="flex justify-between border-b border-slate-800 pb-2">
                                            <span>Inventory Source</span>
                                            <span className="text-white">NetBox / IPAM</span>
                                        </div>
                                        <div className="flex justify-between border-b border-slate-800 pb-2">
                                            <span>Runner Env</span>
                                            <span className="text-white">Python 3.13 (VirtualEnv)</span>
                                        </div>
                                    </div>
                                </BentoCard>
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="awx" className="space-y-6 animate-fade-in">
                        <BentoCard
                            title="Remote Controller Interface"
                            icon={<Server className="text-blue-400" />}
                            className="p-1 min-h-[600px]"
                        >
                            <div className='p-6 h-full'>
                                <AWXController />
                            </div>
                        </BentoCard>
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
}
