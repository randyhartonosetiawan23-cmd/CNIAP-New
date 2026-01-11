"use client";

import React, { useState } from "react";
import * as LucideIcons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";

// Type for accessing icons dynamically
type IconMap = Record<string, LucideIcon | undefined>;

/**
 * Enterprise Icon Picker
 * Allows users to select from a curated list of semantic icons.
 */

// Curated list for Enterprise Context (Network, Security, Ops)
const ALLOWED_ICONS = [
    "Activity", "AlertCircle", "AlertTriangle", "Anchor", "Aperture", "Archive",
    "ArrowDown", "ArrowUp", "ArrowLeftRight", "BarChart", "BarChart2", "Battery",
    "Bell", "Bluetooth", "Box", "Briefcase", "Building", "Building2", "Calendar",
    "Camera", "Cast", "Check", "CheckCircle", "CheckSquare", "ChevronDown", "ChevronRight",
    "Circle", "Clock", "Cloud", "CloudLightning", "CloudOff", "CloudRain", "Code",
    "Command", "Compass", "Cpu", "CreditCard", "Database", "Disc", "Download",
    "DownloadCloud", "Droplet", "Edit", "Edit2", "Edit3", "ExternalLink", "Eye",
    "EyeOff", "File", "FileText", "Filter", "Flag", "Folder", "FolderMinus", "FolderPlus",
    "Frown", "Gift", "GitBranch", "GitCommit", "GitMerge", "GitPullRequest", "Globe",
    "Grid", "HardDrive", "Hash", "Headphones", "Heart", "HelpCircle", "Hexagon",
    "Home", "Image", "Inbox", "Info", "Key", "Layers", "Layout", "LifeBuoy", "Link",
    "List", "Loader", "Lock", "LogIn", "LogOut", "Mail", "Map", "MapPin", "Maximize",
    "Maximize2", "Meh", "Menu", "MessageCircle", "MessageSquare", "Mic", "MicOff",
    "Minimize", "Minimize2", "Minus", "MinusCircle", "MinusSquare", "Monitor", "Moon",
    "MoreHorizontal", "MoreVertical", "MousePointer", "Move", "Music", "Navigation",
    "Network", "Octagon", "Package", "Paperclip", "Pause", "PauseCircle", "PenTool",
    "Percent", "Phone", "PhoneCall", "PhoneForwarded", "PhoneIncoming", "PhoneMissed",
    "PhoneOff", "PhoneOutgoing", "PieChart", "Play", "PlayCircle", "Plus", "PlusCircle",
    "PlusSquare", "Pocket", "Power", "Printer", "Radio", "RefreshCcw", "RefreshCw",
    "Repeat", "Rewind", "RotateCcw", "RotateCw", "Rss", "Save", "Scissors", "Search",
    "Send", "Server", "Settings", "Share", "Share2", "Shield", "ShieldOff", "ShoppingBag",
    "ShoppingCart", "Shuffle", "Sidebar", "SkipBack", "SkipForward", "Slack", "Slash",
    "Sliders", "Smartphone", "Smile", "Speaker", "Square", "Star", "StopCircle", "Sun",
    "Sunrise", "Sunset", "Tablet", "Tag", "Target", "Terminal", "Thermometer", "ThumbsDown",
    "ThumbsUp", "ToggleLeft", "ToggleRight", "Tool", "Trash", "Trash2", "TrendingDown",
    "TrendingUp", "Triangle", "Truck", "Tv", "Twitch", "Twitter", "Type", "Umbrella",
    "Underline", "Unlock", "Upload", "UploadCloud", "User", "UserCheck", "UserMinus",
    "UserPlus", "UserX", "Users", "Video", "VideoOff", "Voicemail", "Volume", "Volume1",
    "Volume2", "VolumeX", "Watch", "Wifi", "WifiOff", "Wind", "X", "XCircle", "XOctagon",
    "XSquare", "Youtube", "Zap", "ZapOff", "ZoomIn", "ZoomOut"
];

interface IconPickerProps {
    value?: string;
    onChange: (iconName: string) => void;
    className?: string;
}

export function IconPicker({ value, onChange, className }: IconPickerProps) {
    const [search, setSearch] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    const filteredIcons = ALLOWED_ICONS.filter(icon =>
        icon.toLowerCase().includes(search.toLowerCase())
    );

    const iconMap = LucideIcons as unknown as IconMap;
    const SelectedIcon = value && iconMap[value] ? iconMap[value] : LucideIcons.HelpCircle;

    return (
        <div className={cn("relative", className)}>
            {/* Trigger Button */}
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors w-full"
            >
                <SelectedIcon className="w-5 h-5 text-primary" />
                <span className="text-sm text-foreground-muted flex-1 text-left">
                    {value || "Select Icon..."}
                </span>
                <LucideIcons.ChevronDown className="w-4 h-4 opacity-50" />
            </button>

            {/* Dropdown */}
            {isOpen && (
                <div className="absolute top-full left-0 mt-2 w-[300px] bg-[#0f172a] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    {/* Search */}
                    <div className="p-3 border-b border-white/10 sticky top-0 bg-[#0f172a] z-10">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                                type="text"
                                placeholder="Search icons..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Grid */}
                    <div className="grid grid-cols-5 gap-1 p-2 max-h-[240px] overflow-y-auto custom-scrollbar">
                        {filteredIcons.map((iconName) => {
                            const Icon = iconMap[iconName];
                            if (!Icon) return null;

                            const isSelected = value === iconName;

                            return (
                                <button
                                    key={iconName}
                                    onClick={() => {
                                        onChange(iconName);
                                        setIsOpen(false);
                                    }}
                                    title={iconName}
                                    className={cn(
                                        "p-2 rounded-lg flex items-center justify-center transition-all hover:scale-110",
                                        isSelected
                                            ? "bg-primary/20 text-primary ring-1 ring-primary/50"
                                            : "hover:bg-white/10 text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <Icon className="w-5 h-5" />
                                </button>
                            );
                        })}

                        {filteredIcons.length === 0 && (
                            <div className="col-span-5 py-8 text-center text-xs text-muted-foreground">
                                No icons found
                            </div>
                        )}
                    </div>
                </div>
            )}

            {isOpen && (
                <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsOpen(false)}
                />
            )}
        </div>
    );
}
