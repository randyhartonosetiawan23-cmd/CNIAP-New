import { useState, useMemo, useCallback } from "react";
import type { TreeNode } from "./TreeItem";
import { TreeItem } from "./TreeItem";
import { Search, RotateCw } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface TopologyNodeResponse {
    id: string;
    type: string;
    label: string;
    parent_id?: string | null;
    data?: Record<string, unknown>;
}

interface TopologyGraphResponse {
    nodes: TopologyNodeResponse[];
    edges: Record<string, unknown>[];
}

export function OrgTree({ onSelectNode }: { onSelectNode?: (node: TreeNode) => void }) {
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedId, setSelectedId] = useState<string>("");
    const [treeData, setTreeData] = useState<TreeNode[]>([]);
    const [loading, setLoading] = useState(true);

    const mapType = (apiType: string): TreeNode["type"] => {
        switch (apiType) {
            case "site": return "root";
            case "room": return "room";
            case "rack": return "device"; // Fallback
            case "device": return "device";
            default: return "device"; // Fallback
        }
    };

    // Convert flat nodes to tree
    const buildTreeFromNodes = useCallback((nodes: TopologyNodeResponse[]): TreeNode[] => {
        const nodeMap = new Map<string, TreeNode>();
        const roots: TreeNode[] = [];

        // 1. Create all nodes
        nodes.forEach(n => {
            const statusValue = n.data?.status;
            const typedStatus: "online" | "offline" | "warning" = 
                (statusValue === "online" || statusValue === "offline" || statusValue === "warning") 
                    ? statusValue 
                    : "online";
            nodeMap.set(n.id, {
                id: n.id,
                label: n.label,
                type: mapType(n.type),
                status: typedStatus,
                children: []
            });
        });

        // 2. Link children
        nodes.forEach(n => {
            const node = nodeMap.get(n.id)!;
            if (n.parent_id && nodeMap.has(n.parent_id)) {
                nodeMap.get(n.parent_id)!.children!.push(node);
            } else {
                roots.push(node);
            }
        });

        return roots;
    }, []);

    const fetchTree = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiFetch<TopologyGraphResponse>("/topology/visual");
            if (res) {
                const nodes = res.nodes;
                const builtTree = buildTreeFromNodes(nodes);
                setTreeData(builtTree);
            }
        } catch (err) {
            console.error("Failed to fetch topology tree", err);
        } finally {
            setLoading(false);
        }
    }, [buildTreeFromNodes]);



    // Recursive search filter
    const filterTree = useCallback((nodes: TreeNode[], term: string): TreeNode[] => {
        return nodes.reduce((acc: TreeNode[], node) => {
            const matches = node.label.toLowerCase().includes(term.toLowerCase());
            const filteredChildren = node.children ? filterTree(node.children, term) : [];

            if (matches || filteredChildren.length > 0) {
                acc.push({
                    ...node,
                    children: filteredChildren
                });
            }
            return acc;
        }, []);
    }, []);

    const displayTree = useMemo(() =>
        searchTerm ? filterTree(treeData, searchTerm) : treeData
        , [searchTerm, treeData, filterTree]);

    const handleSelect = (node: TreeNode) => {
        setSelectedId(node.id);
        onSelectNode?.(node);
    };

    return (
        <div className="flex flex-col h-full bg-slate-900/50 backdrop-blur-md rounded-xl border border-white/10 overflow-hidden">
            {/* Search Header */}
            <div className="p-3 border-b border-white/10 flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        placeholder="Search assets..."
                        className="w-full bg-slate-800/50 text-sm text-slate-200 rounded-lg pl-9 pr-3 py-2 outline-none focus:ring-1 focus:ring-primary/50"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <button
                    onClick={fetchTree}
                    className="p-2 hover:bg-white/5 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title="Refresh Tree"
                >
                    <RotateCw size={16} className={loading ? "animate-spin" : ""} />
                </button>
            </div>

            {/* Tree Content */}
            <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-slate-700">
                {loading && treeData.length === 0 ? (
                    <div className="flex justify-center items-center h-20 text-slate-500 text-sm">
                        Loading...
                    </div>
                ) : (
                    <>
                        {displayTree.map(node => (
                            <TreeItem
                                key={node.id}
                                node={node}
                                onSelect={handleSelect}
                                selectedId={selectedId}
                            />
                        ))}

                        {displayTree.length === 0 && (
                            <div className="text-center text-slate-500 py-8 text-sm">
                                {searchTerm ? "No results found" : "No sites configured"}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
