import React from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Panel } from "reactflow";
import { Filter, GitBranch, CheckCircle, XCircle, AlertTriangle } from "lucide-react";

interface FlowToolbarProps {
    onAddCondition: () => void;
    onAddLogic: (op: "AND" | "OR") => void;
    onAddAction: (action: "allow" | "deny" | "log") => void;
}

export const FlowToolbar: React.FC<FlowToolbarProps> = ({
    onAddCondition,
    onAddLogic,
    onAddAction
}) => {
    return (
        <Panel position="top-left" className="space-y-2">
            <Card className="p-3 space-y-3">
                <div className="text-xs font-medium text-gray-400 uppercase">Add Nodes</div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Filter className="h-3 w-3" />}
                        onClick={onAddCondition}
                    >
                        Condition
                    </Button>
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<GitBranch className="h-3 w-3" />}
                        onClick={() => onAddLogic("AND")}
                    >
                        AND
                    </Button>
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<GitBranch className="h-3 w-3" />}
                        onClick={() => onAddLogic("OR")}
                    >
                        OR
                    </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<CheckCircle className="h-3 w-3 text-green-400" />}
                        onClick={() => onAddAction("allow")}
                    >
                        Allow
                    </Button>
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<XCircle className="h-3 w-3 text-red-400" />}
                        onClick={() => onAddAction("deny")}
                    >
                        Deny
                    </Button>
                    <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<AlertTriangle className="h-3 w-3 text-yellow-400" />}
                        onClick={() => onAddAction("log")}
                    >
                        Log
                    </Button>
                </div>
            </Card>
        </Panel>
    );
};
