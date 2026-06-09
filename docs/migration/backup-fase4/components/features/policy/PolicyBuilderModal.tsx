// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized PolicyBuilderModal to use IBM Carbon icons (Security, Filter, Activity), unified 4px rounded corners, and premium winbox-style form elements.
// REASON  : Consistency with NAS registration and edit modals.
// IMPACT  : Policy Engine rule creation and modification builder modal.
// REF     : none

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { 
    Security as Shield,
    Filter,
    Activity
} from '@carbon/icons-react';
import type { 
    PolicyRule, 
    PolicyConditionGroup
} from '@/services/policy-api';
import { ConditionGroupUI } from './ConditionGroupUI';

interface PolicyBuilderModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: Partial<PolicyRule>) => Promise<void>;
    initialData?: PolicyRule | null;
    isSubmitting: boolean;
}

export const PolicyBuilderModal: React.FC<PolicyBuilderModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    initialData,
    isSubmitting
}) => {
    const [formData, setFormData] = useState<Partial<PolicyRule>>({
        name: '',
        description: '',
        scope: 'authorization',
        effect: 'permit',
        priority: 100,
        is_active: true,
        conditions: {
            operator: 'AND',
            rules: []
        },
        actions: []
    });

    const [prevInitialData, setPrevInitialData] = useState(initialData);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

    if (isOpen && (initialData !== prevInitialData || isOpen !== prevIsOpen)) {
        setPrevInitialData(initialData);
        setPrevIsOpen(isOpen);
        setFormData(initialData || {
            name: '',
            description: '',
            scope: 'authorization',
            effect: 'permit',
            priority: 100,
            is_active: true,
            conditions: {
                operator: 'AND',
                rules: []
            },
            actions: []
        });
    }
    
    if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
    }

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.name?.trim()) return;
        await onSubmit(formData);
    };

    const scopeHint =
        formData.scope === 'authorization'
            ? 'Triggered before access is granted.'
            : formData.scope === 'accounting'
                ? 'Triggered on accounting events (start/stop/interim).'
                : formData.scope === 'coa'
                    ? 'Triggered during CoA/change events.'
                    : 'Triggered after successful authentication.';

    const updateConditions = (newConditions: PolicyConditionGroup) => {
        setFormData({ ...formData, conditions: newConditions });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={initialData ? "Edit Security Policy" : "Build New Policy Rule"}
            size="2xl"
        >
            <form onSubmit={handleFormSubmit} className="space-y-8">
                {/* 1. Basic Metadata */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <Shield className="w-3.5 h-3.5 text-zinc-400" /> Policy Definition
                        </h4>
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-zinc-400">Rule Name</label>
                            <Input
                                placeholder="e.g. Deny High Risk IoT Access"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-zinc-400 mb-1.5">Effect</label>
                                <select 
                                    value={formData.effect}
                                    onChange={(e) => setFormData({ ...formData, effect: e.target.value })}
                                    className="w-full bg-[#111113] border border-zinc-800 rounded py-2 px-3 text-sm text-zinc-200 focus:outline-none focus:border-sky-500/80 transition-colors"
                                >
                                    <option value="permit">Permit</option>
                                    <option value="deny">Deny</option>
                                    <option value="drop">Drop (Silent)</option>
                                    <option value="redirect">Redirect</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-zinc-400">Priority</label>
                                <Input
                                    type="number"
                                    value={formData.priority}
                                    onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <Activity className="w-3.5 h-3.5 text-zinc-400" /> Execution Context
                        </h4>
                        <div>
                            <label className="block text-sm font-medium text-zinc-400 mb-1.5">Scope</label>
                            <select 
                                value={formData.scope}
                                onChange={(e) => setFormData({ ...formData, scope: e.target.value })}
                                className="w-full bg-[#111113] border border-zinc-800 rounded py-2 px-3 text-sm text-zinc-200 focus:outline-none focus:border-sky-500/80 transition-colors"
                            >
                                <option value="authorization">Authorization (Login)</option>
                                <option value="post_auth">Post-Auth (Session)</option>
                                <option value="accounting">Accounting (Usage)</option>
                                <option value="coa">CoA (Change Event)</option>
                            </select>
                            <p className="mt-2 text-xs text-zinc-500">{scopeHint}</p>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-zinc-400">Description</label>
                            <Input
                                placeholder="Optional technical notes..."
                                value={formData.description || ''}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                    </div>
                </div>

                {/* 2. Visual Logic Builder */}
                <div className="space-y-4 p-6 bg-zinc-950/40 border border-zinc-900 rounded">
                    <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                        <Filter className="w-3.5 h-3.5 text-sky-400 animate-pulse" /> Logical Conditions (Smart Filter)
                    </h4>
                    
                    <div className="mt-4">
                        <ConditionGroupUI 
                            group={formData.conditions || { operator: 'AND', rules: [] }}
                            onChange={updateConditions}
                            isRoot={true}
                        />
                    </div>
                </div>

                <div className="pt-6 border-t border-zinc-850 flex justify-end gap-3">
                    <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button 
                        type="submit" 
                        isLoading={isSubmitting}
                        className="bg-sky-600 hover:bg-sky-500 text-zinc-100 min-w-[140px] shadow-lg shadow-sky-600/10"
                    >
                        {initialData ? 'Update Policy' : 'Deploy Policy'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};
