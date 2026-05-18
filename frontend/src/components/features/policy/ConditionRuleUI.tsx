// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized border radius from rounded-lg and rounded-md to rounded (4px level 2 rounding) for policy condition input fields and groups.
// REASON  : Satisfy visual parity request with NAS operational dashboard.
// IMPACT  : Policy Engine condition editor styling.
// REF     : BORDER-RADIUS-HARMONIZATION-2

import React from 'react';
import type { PolicyConditionRule } from '@/services/policy-api';

interface ConditionRuleUIProps {
    rule: PolicyConditionRule;
    onChange: (rule: PolicyConditionRule) => void;
}

const FIELDS = [
    { value: 'User-Name', label: 'Username', type: 'string' },
    { value: 'Calling-Station-Id', label: 'MAC Address', type: 'string' },
    { value: 'NAS-IP-Address', label: 'NAS IP', type: 'string' },
    { value: 'Service-Type', label: 'Service Type', type: 'string' },
    { value: 'ctx.time.hour', label: 'Current Hour (24h)', type: 'number' },
    { value: 'ctx.time.day_of_week', label: 'Day of Week (0-6)', type: 'number' },
    { value: 'ctx.geoip.country_code', label: 'GeoIP: Country', type: 'string' },
    { value: 'ctx.risk.score', label: 'ML Risk Score (0-100)', type: 'number' },
    { value: 'ctx.device.category', label: 'Device Category', type: 'string' },
    { value: 'ctx.session.concurrent_count', label: 'Active Sessions', type: 'number' }
];

const OPERATORS = [
    { value: 'eq', label: 'Equals' },
    { value: 'neq', label: 'Not Equals' },
    { value: 'gt', label: 'Greater Than' },
    { value: 'lt', label: 'Less Than' },
    { value: 'regex', label: 'Matches Regex' },
    { value: 'in', label: 'Is In List' },
    { value: 'not_in', label: 'Not In List' }
];

export const ConditionRuleUI: React.FC<ConditionRuleUIProps> = ({
    rule,
    onChange
}) => {
    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-3 bg-zinc-900 border border-zinc-800 rounded group hover:border-zinc-700 transition-all shadow-sm">
            {/* Field */}
            <div>
                <select
                    value={rule.field}
                    onChange={(e) => onChange({ ...rule, field: e.target.value })}
                    className="w-full bg-black/40 border border-zinc-700 rounded py-1.5 px-2 text-xs text-zinc-300 focus:outline-none focus:border-cyan-500/50"
                >
                    {FIELDS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
            </div>

            {/* Operator */}
            <div>
                <select
                    value={rule.operator}
                    onChange={(e) => onChange({ ...rule, operator: e.target.value })}
                    className="w-full bg-black/40 border border-zinc-700 rounded py-1.5 px-2 text-xs text-zinc-400 font-mono focus:outline-none focus:border-cyan-500/50"
                >
                    {OPERATORS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
            </div>

            {/* Value */}
            <div>
                <input
                    type="text"
                    value={String(rule.value)}
                    onChange={(e) => onChange({ ...rule, value: e.target.value })}
                    placeholder="Enter value..."
                    className="w-full bg-black/40 border border-zinc-700 rounded py-1.5 px-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-500/50"
                />
            </div>
        </div>
    );
};
