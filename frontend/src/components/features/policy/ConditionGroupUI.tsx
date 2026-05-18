// [2026-05-18] engineer@sistem.id
// CHANGE  : Replaced tabler icons with Carbon icons (TrashCan, Flow, Code) and updated rounded-lg corners to standard 4px rounded corners.
// REASON  : Consistency with NAS visual system and CNIAP-wide standard.
// IMPACT  : Condition group logic editor within policy builder modal.
// REF     : none

import React from 'react';
import type { 
    PolicyConditionGroup, 
    PolicyConditionRule 
} from '@/services/policy-api';
import { 
    TrashCan as Trash,
    Flow as Hierarchy,
    Code as Variable
} from '@carbon/icons-react';
import { ConditionRuleUI } from './ConditionRuleUI';

interface ConditionGroupUIProps {
    group: PolicyConditionGroup;
    onChange: (group: PolicyConditionGroup) => void;
    isRoot?: boolean;
}

export const ConditionGroupUI: React.FC<ConditionGroupUIProps> = ({
    group,
    onChange,
    isRoot = false
}) => {
    const handleOpChange = (operator: 'AND' | 'OR') => {
        onChange({ ...group, operator });
    };

    const addRule = () => {
        const newRule: PolicyConditionRule = {
            field: 'User-Name',
            operator: 'eq',
            value: ''
        };
        onChange({ ...group, rules: [...group.rules, newRule] });
    };

    const addSubGroup = () => {
        const newGroup: PolicyConditionGroup = {
            operator: 'AND',
            rules: []
        };
        onChange({ ...group, rules: [...group.rules, newGroup] });
    };

    const removeChild = (index: number) => {
        const newRules = [...group.rules];
        newRules.splice(index, 1);
        onChange({ ...group, rules: newRules });
    };

    const updateChild = (index: number, child: PolicyConditionRule | PolicyConditionGroup) => {
        const newRules = [...group.rules];
        newRules[index] = child;
        onChange({ ...group, rules: newRules });
    };

    return (
        <div className={`space-y-4 rounded border p-4 ${
            isRoot ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-700 bg-black/20 ml-6'
        }`}>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="flex rounded border border-zinc-700 bg-zinc-900 p-0.5">
                        <button
                            type="button"
                            onClick={() => handleOpChange('AND')}
                            className={`px-3 py-1 text-[10px] font-bold rounded transition-all ${
                                group.operator === 'AND' ? 'bg-cyan-600 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                        >
                            AND
                        </button>
                        <button
                            type="button"
                            onClick={() => handleOpChange('OR')}
                            className={`px-3 py-1 text-[10px] font-bold rounded transition-all ${
                                group.operator === 'OR' ? 'bg-purple-600 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                        >
                            OR
                        </button>
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono italic">
                        {group.operator === 'AND' ? 'All conditions must match' : 'At least one condition must match'}
                    </span>
                </div>

                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={addRule}
                        className="flex items-center gap-1 px-2.5 py-1 text-[10px] text-emerald-500 bg-emerald-500/5 border border-emerald-500/10 rounded hover:bg-emerald-500/10 transition-colors"
                    >
                        <Variable className="w-3 h-3 text-emerald-400" /> Add Rule
                    </button>
                    <button
                        type="button"
                        onClick={addSubGroup}
                        className="flex items-center gap-1 px-2.5 py-1 text-[10px] text-cyan-500 bg-cyan-500/5 border border-cyan-500/10 rounded hover:bg-cyan-500/10 transition-colors"
                    >
                        <Hierarchy className="w-3 h-3 text-cyan-400" /> Add Group
                    </button>
                </div>
            </div>

            <div className="space-y-3">
                {group.rules.length === 0 && (
                    <div className="py-4 text-center border border-dashed border-zinc-800 rounded">
                        <p className="text-[10px] text-zinc-600 italic">No rules defined in this group.</p>
                    </div>
                )}
                {group.rules.map((rule, idx) => (
                    <div key={idx} className="relative group/item">
                        <div className="absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-[1px] bg-zinc-700" />
                        <div className="flex items-start gap-2">
                            <div className="flex-1">
                                {'rules' in rule ? (
                                    <ConditionGroupUI 
                                        group={rule} 
                                        onChange={(newVal: PolicyConditionGroup) => updateChild(idx, newVal)} 
                                    />
                                ) : (
                                    <ConditionRuleUI 
                                        rule={rule} 
                                        onChange={(newVal: PolicyConditionRule) => updateChild(idx, newVal)} 
                                    />
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => removeChild(idx)}
                                className="mt-2 p-1.5 text-zinc-600 hover:text-red-500 bg-zinc-900/50 hover:bg-red-500/5 border border-zinc-800 hover:border-red-500/20 rounded transition-all opacity-0 group-hover/item:opacity-100"
                            >
                                <Trash className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
