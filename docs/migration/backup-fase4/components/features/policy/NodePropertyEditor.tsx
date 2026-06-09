import React from "react";
import { Card } from "@/components/ui/Card";
import type { Node } from "reactflow";
import { Panel } from "reactflow";
import { availableConditions, availableOperators } from "./policy-data";

interface NodePropertyEditorProps {
    selectedNode: Node | null;
    onUpdate: (data: Record<string, unknown>) => void;
}

export const NodePropertyEditor: React.FC<NodePropertyEditorProps> = ({
    selectedNode,
    onUpdate,
}) => {
    if (!selectedNode || selectedNode.type !== "condition") {
        return null;
    }

    return (
        <Panel position="bottom-left">
            <Card className="p-4 min-w-70">
                <div className="text-sm font-medium text-white mb-3">
                    Edit Condition
                </div>
                <div className="space-y-3">
                    <div>
                        <label className="text-xs text-gray-400">Field</label>
                        <select
                            className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                            value={selectedNode.data.field}
                            onChange={(e) => onUpdate({ ...selectedNode.data, field: e.target.value })}
                        >
                            {availableConditions.map((c) => (
                                <option key={c.field} value={c.field}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400">Operator</label>
                        <select
                            className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                            value={selectedNode.data.operator}
                            onChange={(e) => onUpdate({ ...selectedNode.data, operator: e.target.value })}
                        >
                            {availableOperators.map((o) => (
                                <option key={o.value} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400">Value</label>
                        <input
                            type="text"
                            className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                            value={selectedNode.data.value}
                            onChange={(e) => onUpdate({ ...selectedNode.data, value: e.target.value })}
                        />
                    </div>
                </div>
            </Card>
        </Panel>
    );
};
