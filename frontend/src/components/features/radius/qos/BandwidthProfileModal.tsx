// [2026-05-04] Antigravity
// CHANGE  : Created BandwidthProfileModal with advanced QoS controls
// REASON  : Supporting complex Burst and Priority configurations in an industrial UI
// IMPACT  : RADIUS Management Plane
// REF     : BANDWIDTH-MGMT-IMPL

import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { 
    IconBolt as Bolt,
    IconInfoCircle as Info,
    IconClock as Clock,
    IconSettings as Settings
} from '@tabler/icons-react';
import type { BandwidthProfile, BandwidthProfileCreate } from '@/types';

interface BandwidthProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: BandwidthProfileCreate) => Promise<void>;
    initialData?: BandwidthProfile | null;
    isSubmitting: boolean;
}

export const BandwidthProfileModal: React.FC<BandwidthProfileModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isSubmitting
}) => {
    const [formData, setFormData] = useState<BandwidthProfileCreate>({
        name: '',
        description: '',
        upload_limit: 1048576, // 1 Mbps default
        download_limit: 10485760, // 10 Mbps default
        upload_burst_limit: null,
        download_burst_limit: null,
        upload_burst_threshold: null,
        download_burst_threshold: null,
        upload_burst_time: null,
        download_burst_time: null,
        priority: 8,
        upload_min_limit: null,
        download_min_limit: null,
        max_data_mb: null
    });

    const [showAdvanced, setShowAdvanced] = useState(false);

    const [prevInitialData, setPrevInitialData] = useState(initialData);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen && (initialData !== prevInitialData || isOpen !== prevIsOpen)) {
        setPrevInitialData(initialData);
        setPrevIsOpen(isOpen);
        if (initialData) {
            setFormData({
                name: initialData.name,
                description: initialData.description || '',
                upload_limit: initialData.upload_limit,
                download_limit: initialData.download_limit,
                upload_burst_limit: initialData.upload_burst_limit,
                download_burst_limit: initialData.download_burst_limit,
                upload_burst_threshold: initialData.upload_burst_threshold,
                download_burst_threshold: initialData.download_burst_threshold,
                upload_burst_time: initialData.upload_burst_time,
                download_burst_time: initialData.download_burst_time,
                priority: initialData.priority,
                upload_min_limit: initialData.upload_min_limit,
                download_min_limit: initialData.download_min_limit,
                max_data_mb: initialData.max_data_mb
            });
            if (initialData.download_burst_limit) setShowAdvanced(true);
        } else {
            setFormData({
                name: '',
                description: '',
                upload_limit: 1048576,
                download_limit: 10485760,
                upload_burst_limit: null,
                download_burst_limit: null,
                upload_burst_threshold: null,
                download_burst_threshold: null,
                upload_burst_time: null,
                download_burst_time: null,
                priority: 8,
                upload_min_limit: null,
                download_min_limit: null,
                max_data_mb: null
            });
            setShowAdvanced(false);
        }
    }
    
    if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await onSubmit(formData);
    };

    const convertToMbps = (bps: number) => (bps / 1048576).toFixed(1);
    const convertFromMbps = (mbps: string) => Math.round(parseFloat(mbps) * 1048576);

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={initialData ? "Update Bandwidth Template" : "Create Bandwidth Template"}
            size="xl"
        >
            <form onSubmit={handleFormSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Basic Info */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <Settings className="w-3 h-3" /> Basic Configuration
                        </h4>
                        
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-zinc-400">Template Name</label>
                            <Input
                                placeholder="e.g., Gold 10Mbps / 1Mbps"
                                value={formData.name}
                                onChange={(e) => setFormData({...formData, name: e.target.value})}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-zinc-400">Description</label>
                            <Input
                                placeholder="Optional metadata..."
                                value={formData.description || ''}
                                onChange={(e) => setFormData({...formData, description: e.target.value})}
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-zinc-400">Download Limit (Mbps)</label>
                                <Input
                                    type="number"
                                    step="0.1"
                                    value={convertToMbps(formData.download_limit)}
                                    onChange={(e) => setFormData({...formData, download_limit: convertFromMbps(e.target.value)})}
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-zinc-400">Upload Limit (Mbps)</label>
                                <Input
                                    type="number"
                                    step="0.1"
                                    value={convertToMbps(formData.upload_limit)}
                                    onChange={(e) => setFormData({...formData, upload_limit: convertFromMbps(e.target.value)})}
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-zinc-400 mb-1.5">
                                Quality of Service (Priority)
                            </label>
                            <select 
                                value={formData.priority}
                                onChange={(e) => setFormData({...formData, priority: parseInt(e.target.value)})}
                                className="w-full bg-black/40 border border-zinc-700 rounded-lg py-2 px-3 text-sm text-zinc-200 focus:outline-none focus:border-cyan-500/50"
                            >
                                <option value="1">1 - Real-time (Critical)</option>
                                <option value="2">2 - High Priority</option>
                                <option value="4">4 - Medium Priority</option>
                                <option value="8">8 - Best Effort (Standard)</option>
                            </select>
                            <p className="mt-1 text-[10px] text-zinc-500 font-mono">
                                Lower number means higher priority on the router queue.
                            </p>
                        </div>
                    </div>

                    {/* Advanced / Burst Settings */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                                <Bolt className="w-3 h-3" /> Advanced QoS (Burst)
                            </h4>
                            <button 
                                type="button"
                                onClick={() => setShowAdvanced(!showAdvanced)}
                                className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                                    showAdvanced ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-500' : 'bg-zinc-800 border-zinc-700 text-zinc-500'
                                }`}
                            >
                                {showAdvanced ? 'Enabled' : 'Disabled'}
                            </button>
                        </div>

                        {!showAdvanced ? (
                            <div className="bg-zinc-900/50 border border-dashed border-zinc-800 rounded-xl p-8 flex flex-col items-center justify-center text-center opacity-60">
                                <Info className="w-8 h-8 text-zinc-700 mb-2" />
                                <p className="text-xs text-zinc-600">
                                    Burst allows users to exceed their limit temporarily during initial page loads.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">Burst DL Limit (Mbps)</label>
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={formData.download_burst_limit ? convertToMbps(formData.download_burst_limit) : ''}
                                            onChange={(e) => setFormData({...formData, download_burst_limit: e.target.value ? convertFromMbps(e.target.value) : null})}
                                            placeholder="Max burst speed"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">Burst UL Limit (Mbps)</label>
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={formData.upload_burst_limit ? convertToMbps(formData.upload_burst_limit) : ''}
                                            onChange={(e) => setFormData({...formData, upload_burst_limit: e.target.value ? convertFromMbps(e.target.value) : null})}
                                            placeholder="Max burst speed"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">DL Threshold (Mbps)</label>
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={formData.download_burst_threshold ? convertToMbps(formData.download_burst_threshold) : ''}
                                            onChange={(e) => setFormData({...formData, download_burst_threshold: e.target.value ? convertFromMbps(e.target.value) : null})}
                                            placeholder="Switch back limit"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">UL Threshold (Mbps)</label>
                                        <Input
                                            type="number"
                                            step="0.1"
                                            value={formData.upload_burst_threshold ? convertToMbps(formData.upload_burst_threshold) : ''}
                                            onChange={(e) => setFormData({...formData, upload_burst_threshold: e.target.value ? convertFromMbps(e.target.value) : null})}
                                            placeholder="Switch back limit"
                                        />
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 p-3 bg-amber-500/5 border border-amber-500/10 rounded-lg">
                                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                                    <p className="text-[10px] text-amber-500/80 leading-relaxed italic">
                                        Burst Time is the period over which average data rate is calculated to decide burst state.
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">Burst Time (Sec)</label>
                                        <Input
                                            type="number"
                                            value={formData.download_burst_time || ''}
                                            onChange={(e) => setFormData({...formData, download_burst_time: e.target.value ? parseInt(e.target.value) : null, upload_burst_time: e.target.value ? parseInt(e.target.value) : null})}
                                            placeholder="e.g. 10"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-sm font-medium text-zinc-400">Max Data (MB)</label>
                                        <Input
                                            type="number"
                                            value={formData.max_data_mb || ''}
                                            onChange={(e) => setFormData({...formData, max_data_mb: e.target.value ? parseInt(e.target.value) : null})}
                                            placeholder="Hard quota limit"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                    <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button 
                        type="submit" 
                        isLoading={isSubmitting}
                        className="bg-cyan-600 hover:bg-cyan-500 text-white min-w-[120px]"
                    >
                        {initialData ? 'Update Template' : 'Create Template'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
