import React from "react";
import type { NodeTypes } from "reactflow";
import { Handle, Position } from "reactflow";
import { AlertTriangle, CheckCircle, Filter, GitBranch, XCircle } from "lucide-react";

// =============================================================================
// CUSTOM NODE TYPES
// =============================================================================

export interface ConditionNodeData {
    field: string;
    operator: string;
    value: string;
    label: string;
}

export const ConditionNode = ({ data, selected }: { data: ConditionNodeData; selected: boolean }) => {
    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all min-w-45 ${selected
                ? "border-indigo-500 bg-[rgba(79,70,229,0.8)] shadow-lg shadow-[rgba(79,70,229,0.2)]"
                : "border-[rgba(79,70,229,0.5)] bg-[rgba(79,70,229,0.6)]"
                }`}
        >
            <Handle type="target" position={Position.Top} className="bg-indigo-400!" />
            <div className="flex items-center gap-2 mb-2">
                <Filter className="h-4 w-4 text-indigo-400" />
                <span className="text-xs font-medium text-indigo-300">CONDITION</span>
            </div>
            <div className="space-y-1">
                <div className="text-sm font-medium text-white">{data.field}</div>
                <div className="text-xs text-gray-400">
                    {data.operator} <span className="text-indigo-300">{data.value}</span>
                </div>
            </div>
            <Handle type="source" position={Position.Bottom} className="bg-indigo-400!" />
        </div>
    );
};

export interface LogicNodeData {
    operator: "AND" | "OR";
}

export const LogicNode = ({ data, selected }: { data: LogicNodeData; selected: boolean }) => {
    const isAnd = data.operator === "AND";
    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all ${selected
                ? "border-purple-500 bg-purple-950/80 shadow-lg shadow-purple-500/20"
                : "border-purple-400/50 bg-purple-950/60"
                }`}
        >
            <Handle type="target" position={Position.Top} className="bg-purple-400!" id="a" />
            <Handle
                type="target"
                position={Position.Left}
                className="bg-purple-400!"
                id="b"
                style={{ top: "50%" }}
            />
            <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-purple-400" />
                <span
                    className={`text-sm font-bold ${isAnd ? "text-purple-300" : "text-orange-300"
                        }`}
                >
                    {data.operator}
                </span>
            </div>
            <Handle type="source" position={Position.Bottom} className="bg-purple-400!" />
        </div>
    );
};

export interface ActionNodeData {
    action: "allow" | "deny" | "log" | "rate_limit";
    label: string;
}

export const ActionNode = ({ data, selected }: { data: ActionNodeData; selected: boolean }) => {
    const isAllow = data.action === "allow";
    const isDeny = data.action === "deny";

    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all min-w-35 ${selected
                ? isDeny
                    ? "border-red-500 bg-red-950/80 shadow-lg shadow-red-500/20"
                    : "border-green-500 bg-green-950/80 shadow-lg shadow-green-500/20"
                : isDeny
                    ? "border-red-400/50 bg-red-950/60"
                    : "border-green-400/50 bg-green-950/60"
                }`}
        >
            <Handle type="target" position={Position.Top} className={isDeny ? "bg-red-400!" : "bg-green-400!"} />
            <div className="flex items-center gap-2">
                {isAllow && <CheckCircle className="h-5 w-5 text-green-400" />}
                {isDeny && <XCircle className="h-5 w-5 text-red-400" />}
                {data.action === "log" && <AlertTriangle className="h-5 w-5 text-yellow-400" />}
                <span className="text-sm font-bold text-white uppercase">{data.label}</span>
            </div>
        </div>
    );
};

// =============================================================================
// NODE TYPES REGISTRY
// =============================================================================

export const nodeTypes: NodeTypes = {
    condition: ConditionNode,
    logic: LogicNode,
    action: ActionNode,
};
