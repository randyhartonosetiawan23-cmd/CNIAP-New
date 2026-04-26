"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import {
    ChevronRight,
    ChevronDown,
    Server,
    BoxSelect,
    AlignHorizontalJustifyStart,
    Building2
} from 'lucide-react';
import { cn } from "@/lib/utils";

// Types
export interface TreeNode {
    id: string;
    label: string;
    type: "root" | "building" | "floor" | "room" | "device";
    status?: "online" | "offline" | "warning";
    children?: TreeNode[];
}

interface TreeItemProps {
    node: TreeNode;
    level?: number;
    onSelect?: (node: TreeNode) => void;
    selectedId?: string;
}

const icons = {
    root: Building2,
    building: Building2,
    floor: AlignHorizontalJustifyStart,
    room: BoxSelect,
    device: Server,
};

export function TreeItem({ node, level = 0, onSelect, selectedId }: TreeItemProps) {
    const isSelected = selectedId === node.id;
    const hasChildren = node.children && node.children.length > 0;
    const [isOpen, setIsOpen] = useState(level < 1); // Open top levels by default

    // Icon Selection
    const Icon = icons[node.type] || Server;

    // Status Color
    const statusColor = node.status === "online" ? "text-emerald-500" :
        node.status === "offline" ? "text-red-500" :
            node.status === "warning" ? "text-amber-500" : "text-slate-400";

    return (
        <div className="select-none">
            <div
                className={cn(
                    "flex items-center py-1.5 px-2 cursor-pointer transition-colors rounded-lg mx-1",
                    isSelected ? "bg-[rgba(6,182,212,0.1)] text-primary font-medium" : "hover:bg-[rgba(2,6,23,0.5)] text-slate-300"
                )}
                style={{ paddingLeft: `${level * 16 + 8}px` }}
                onClick={() => {
                    if (hasChildren) setIsOpen(!isOpen);
                    onSelect?.(node);
                }}
            >
                {/* Expand Toggle */}
                <div className="w-4 h-4 mr-1 flex items-center justify-center opacity-[0.7] hover:opacity-100">
                    {hasChildren && (
                        isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                    )}
                </div>

                {/* Type Icon */}
                <Icon size={16} className={`mr-2 ${isSelected ? "text-primary" : "text-slate-400"}`} />

                {/* Label */}
                <span className="text-sm truncate flex-1">{node.label}</span>

                {/* Status Dot */}
                {node.status && (
                    <div className={`w-2 h-2 rounded-full ml-2 ${statusColor.replace("text-", "bg-")}`} />
                )}
            </div>

            <AnimatePresence>
                {isOpen && hasChildren && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                    >
                        {node.children!.map((child) => (
                            <TreeItem
                                key={child.id}
                                node={child}
                                level={level + 1}
                                onSelect={onSelect}
                                selectedId={selectedId}
                            />
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}


