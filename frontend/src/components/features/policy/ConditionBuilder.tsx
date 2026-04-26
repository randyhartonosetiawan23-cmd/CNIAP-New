"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Plus, Trash2, GripVertical } from "lucide-react";

// Types for condition tree
// Types for condition tree
interface Condition {
    id: string;
    field: string;
    op: string;
    val: string;
}

interface ConditionGroup {
    id: string;
    op: "AND" | "OR";
    rules: (Condition | ConditionGroup)[];
}

// Available fields for conditions
const CONDITION_FIELDS = [
    { value: "User-Name", label: "Username", category: "Identity" },
    { value: "User-Group", label: "User Group", category: "Identity" },
    { value: "NAS-IP-Address", label: "NAS IP Address", category: "Network" },
    { value: "Calling-Station-Id", label: "Client MAC", category: "Network" },
    { value: "Framed-IP-Address", label: "Client IP", category: "Network" },
    { value: "Device-Type", label: "Device Type", category: "Device" },
    { value: "Device-Vendor", label: "Device Vendor", category: "Device" },
    { value: "Geo-Country", label: "Country", category: "GeoIP" },
    { value: "Geo-ASN", label: "ASN", category: "GeoIP" },
    { value: "Geo-Is-VPN", label: "VPN Detected", category: "GeoIP" },
    { value: "ML-Risk-Level", label: "Risk Level", category: "ML Risk" },
    { value: "ML-Risk-Score", label: "Risk Score", category: "ML Risk" },
    { value: "Time-Is-Holiday", label: "Is Holiday", category: "Time" },
];

// Available operators
const OPERATORS = [
    { value: "eq", label: "equals" },
    { value: "neq", label: "not equals" },
    { value: "in", label: "in list" },
    { value: "not_in", label: "not in list" },
    { value: "contains", label: "contains" },
    { value: "regex", label: "matches regex" },
    { value: "gt", label: "greater than" },
    { value: "lt", label: "less than" },
    { value: "ip_subnet", label: "in subnet" },
];

interface ConditionBuilderProps {
    value?: ConditionGroup;
    onChange?: (value: ConditionGroup) => void;
    readonly?: boolean;
}

// Single Condition Row
function ConditionRow({
    condition,
    onUpdate,
    onDelete,
    readonly,
}: {
    condition: Condition;
    onUpdate: (c: Condition) => void;
    onDelete: () => void;
    readonly?: boolean;
}) {
    return (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] group hover:border-[rgba(255,255,255,0.2)] transition-colors">
            <GripVertical className="h-4 w-4 text-gray-500 cursor-grab shrink-0" />

            <select
                value={condition.field}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ ...condition, field: e.target.value })}
                disabled={readonly}
                className="bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm text-white w-44 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
                <option value="">Select field...</option>
                {CONDITION_FIELDS.map((field) => (
                    <option key={field.value} value={field.value}>
                        [{field.category}] {field.label}
                    </option>
                ))}
            </select>

            <select
                value={condition.op}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ ...condition, op: e.target.value })}
                disabled={readonly}
                className="bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm text-white w-36 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
                <option value="">Operator...</option>
                {OPERATORS.map((op) => (
                    <option key={op.value} value={op.value}>
                        {op.label}
                    </option>
                ))}
            </select>

            <input
                value={condition.val}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ ...condition, val: e.target.value })}
                placeholder="Value"
                className="flex-1 bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                disabled={readonly}
            />

            {!readonly && (
                <button
                    onClick={onDelete}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-2 hover:bg-red-500/20 rounded-lg"
                >
                    <Trash2 className="h-4 w-4 text-red-400" />
                </button>
            )}
        </div>
    );
}

// Condition Group Component
function ConditionGroupComponent({
    group,
    onUpdate,
    onDelete,
    depth = 0,
    readonly,
}: {
    group: ConditionGroup;
    onUpdate: (g: ConditionGroup) => void;
    onDelete?: () => void;
    depth?: number;
    readonly?: boolean;
}) {
    const generateId = () => Math.random().toString(36).substr(2, 9);

    const addCondition = () => {
        onUpdate({
            ...group,
            rules: [
                ...group.rules,
                { id: generateId(), field: "", op: "eq", val: "" },
            ],
        });
    };

    const addGroup = () => {
        onUpdate({
            ...group,
            rules: [
                ...group.rules,
                { id: generateId(), op: "AND", rules: [] },
            ],
        });
    };

    const updateItem = (index: number, item: Condition | ConditionGroup) => {
        const newRules = [...group.rules];
        newRules[index] = item;
        onUpdate({ ...group, rules: newRules });
    };

    const deleteItem = (index: number) => {
        const newRules = group.rules.filter((_, i) => i !== index);
        onUpdate({ ...group, rules: newRules });
    };

    const toggleOp = () => {
        onUpdate({ ...group, op: group.op === "AND" ? "OR" : "AND" });
    };

    const borderColors = ["border-[rgba(79,70,229,0.3)]", "border-blue-400/30", "border-purple-400/30"];
    const borderColor = borderColors[Math.min(depth, borderColors.length - 1)];

    return (
        <div className={`border-2 ${borderColor} rounded-xl p-4 space-y-3 bg-[rgba(0,0,0,0.2)]`}>
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <button
                        onClick={toggleOp}
                        disabled={readonly}
                        className={`px-4 py-1.5 rounded-lg font-semibold text-sm transition-colors ${group.op === "AND"
                            ? "bg-indigo-600 text-white"
                            : "bg-orange-600 text-white"
                            }`}
                    >
                        {group.op}
                    </button>
                    <span className="text-sm text-gray-400">
                        {group.op === "AND"
                            ? "All conditions must match"
                            : "Any condition can match"}
                    </span>
                </div>
                {onDelete && !readonly && (
                    <button
                        onClick={onDelete}
                        className="p-2 hover:bg-red-500/20 rounded-lg"
                    >
                        <Trash2 className="h-4 w-4 text-red-400" />
                    </button>
                )}
            </div>

            {/* Conditions */}
            <div className="space-y-2">
                {group.rules.map((item, index) => (
                    <div key={"id" in item ? item.id : index}>
                        {"rules" in item ? (
                            <ConditionGroupComponent
                                group={item as ConditionGroup}
                                onUpdate={(g) => updateItem(index, g)}
                                onDelete={() => deleteItem(index)}
                                depth={depth + 1}
                                readonly={readonly}
                            />
                        ) : (
                            <ConditionRow
                                condition={item as Condition}
                                onUpdate={(c) => updateItem(index, c)}
                                onDelete={() => deleteItem(index)}
                                readonly={readonly}
                            />
                        )}
                    </div>
                ))}
            </div>

            {/* Add Buttons */}
            {!readonly && (
                <div className="flex gap-2 pt-2">
                    <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Plus className="h-4 w-4" />}
                        onClick={addCondition}
                    >
                        Add Condition
                    </Button>
                    {depth < 2 && (
                        <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Plus className="h-4 w-4" />}
                            onClick={addGroup}
                        >
                            Add Group
                        </Button>
                    )}
                </div>
            )}

            {/* Empty State */}
            {group.rules.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                    No conditions yet. Click &quot;Add Condition&quot; to start.
                </div>
            )}
        </div>
    );
}

// Main ConditionBuilder Component
/**
 * ConditionBuilder Component.
 *
 * Recursive component for building nested AND/OR policy conditions.
 * Supports various field types (Identity, Network, GeoIP, ML).
 */
export function ConditionBuilder({ value, onChange, readonly }: ConditionBuilderProps) {
    const [conditions, setConditions] = useState<ConditionGroup>(
        value || {
            id: "root",
            op: "AND",
            rules: [],
        }
    );

    const handleUpdate = (group: ConditionGroup) => {
        setConditions(group);
        onChange?.(group);
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">Conditions</h3>
                {!readonly && (
                    <Badge variant="muted">
                        {conditions.rules.length} condition(s)
                    </Badge>
                )}
            </div>

            <ConditionGroupComponent
                group={conditions}
                onUpdate={handleUpdate}
                readonly={readonly}
            />
        </div>
    );
}

export default ConditionBuilder;
