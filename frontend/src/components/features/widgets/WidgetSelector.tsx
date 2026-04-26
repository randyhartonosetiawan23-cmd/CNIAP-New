'use client';

/**
 * [ENTERPRISE] Widget Selector - CNIAP Enterprise
 *
 * Configurable widget picker for dashboard customization.
 * Allows users to add/configure widgets dynamically.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import {
    LayoutGrid,
    X,
    BarChart3,
    PieChart,
    Activity,
    Map,
    Network,
    Calendar,
    Clock,
    Gauge,
    TrendingUp,
    Radar,
    Droplets,
} from 'lucide-react';

export interface WidgetConfig {
    id: string;
    type: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    category: 'charts' | 'metrics' | 'topology' | 'timeline';
    defaultSize?: { w: number; h: number };
}

export const AVAILABLE_WIDGETS: WidgetConfig[] = [
    // Charts
    {
        id: 'treemap',
        type: 'TreeMapChart',
        title: 'TreeMap',
        description: 'Hierarchical topology: Building > Floor > Room',
        icon: <Map className="w-5 h-5" />,
        category: 'topology',
        defaultSize: { w: 6, h: 4 },
    },
    {
        id: 'sankey',
        type: 'SankeyChart',
        title: 'Sankey Flow',
        description: 'Network traffic flow visualization',
        icon: <Activity className="w-5 h-5" />,
        category: 'charts',
        defaultSize: { w: 6, h: 3 },
    },
    {
        id: 'sunburst',
        type: 'SunburstChart',
        title: 'Sunburst',
        description: 'User/device distribution by category',
        icon: <PieChart className="w-5 h-5" />,
        category: 'charts',
        defaultSize: { w: 4, h: 4 },
    },
    {
        id: 'barrace',
        type: 'BarRaceChart',
        title: 'Bar Race',
        description: 'Animated top bandwidth users/devices',
        icon: <BarChart3 className="w-5 h-5" />,
        category: 'charts',
        defaultSize: { w: 4, h: 4 },
    },
    {
        id: 'radar',
        type: 'RadarChart',
        title: 'Radar',
        description: 'Multi-dimensional performance comparison',
        icon: <Radar className="w-5 h-5" />,
        category: 'metrics',
        defaultSize: { w: 4, h: 4 },
    },
    {
        id: 'network',
        type: 'NetworkGraph',
        title: 'Network Graph',
        description: 'Force-directed network topology',
        icon: <Network className="w-5 h-5" />,
        category: 'topology',
        defaultSize: { w: 6, h: 5 },
    },

    // Metrics
    {
        id: 'gauge',
        type: 'GaugeChart',
        title: 'Gauge',
        description: 'Single metric with threshold coloring',
        icon: <Gauge className="w-5 h-5" />,
        category: 'metrics',
        defaultSize: { w: 2, h: 2 },
    },
    {
        id: 'liquid',
        type: 'LiquidFillChart',
        title: 'Liquid Fill',
        description: 'Animated percentage/capacity indicator',
        icon: <Droplets className="w-5 h-5" />,
        category: 'metrics',
        defaultSize: { w: 2, h: 2 },
    },
    {
        id: 'trend',
        type: 'TrendChart',
        title: 'Trend Line',
        description: 'Time-series data with anomaly detection',
        icon: <TrendingUp className="w-5 h-5" />,
        category: 'metrics',
        defaultSize: { w: 4, h: 3 },
    },

    // Timeline
    {
        id: 'calendar',
        type: 'CalendarHeatmap',
        title: 'Calendar Heatmap',
        description: 'Activity patterns over the year',
        icon: <Calendar className="w-5 h-5" />,
        category: 'timeline',
        defaultSize: { w: 6, h: 2 },
    },
    {
        id: 'timeline',
        type: 'TimelineChart',
        title: 'Event Timeline',
        description: 'Incident and maintenance history',
        icon: <Clock className="w-5 h-5" />,
        category: 'timeline',
        defaultSize: { w: 6, h: 3 },
    },
];

interface WidgetSelectorProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (widget: WidgetConfig) => void;
}

export function WidgetSelector({
    isOpen,
    onClose,
    onSelect,
}: WidgetSelectorProps) {
    const [selectedCategory, setSelectedCategory] = useState<string>('all');

    const categories = [
        { id: 'all', label: 'All Widgets' },
        { id: 'charts', label: 'Charts' },
        { id: 'metrics', label: 'Metrics' },
        { id: 'topology', label: 'Topology' },
        { id: 'timeline', label: 'Timeline' },
    ];

    const filteredWidgets = selectedCategory === 'all'
        ? AVAILABLE_WIDGETS
        : AVAILABLE_WIDGETS.filter(w => w.category === selectedCategory);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.9, opacity: 0 }}
                        className="w-full max-w-4xl max-h-[80vh] overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        <Card className="p-6">
                            {/* Header */}
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-xl bg-[rgba(79,70,229,0.2)]">
                                        <LayoutGrid className="w-6 h-6 text-indigo-400" />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-white">
                                            Add Widget
                                        </h2>
                                        <p className="text-sm text-gray-400">
                                            Choose a widget to add to your dashboard
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
                                >
                                    <X className="w-5 h-5 text-gray-400" />
                                </button>
                            </div>

                            {/* Category Tabs */}
                            <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
                                {categories.map(cat => (
                                    <button
                                        key={cat.id}
                                        onClick={() => setSelectedCategory(cat.id)}
                                        className={`px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${selectedCategory === cat.id
                                                ? 'bg-[rgba(79,70,229,0.2)] text-indigo-400 border border-[rgba(79,70,229,0.3)]'
                                                : 'text-gray-400 hover:bg-[rgba(255,255,255,0.05)]'
                                            }`}
                                    >
                                        {cat.label}
                                    </button>
                                ))}
                            </div>

                            {/* Widget Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-h-[50vh] overflow-y-auto">
                                {filteredWidgets.map(widget => (
                                    <motion.button
                                        key={widget.id}
                                        whileHover={{ scale: 1.02 }}
                                        whileTap={{ scale: 0.98 }}
                                        onClick={() => {
                                            onSelect(widget);
                                            onClose();
                                        }}
                                        className="p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-[rgba(79,70,229,0.3)] hover:bg-[rgba(255,255,255,0.1)] text-left transition-all group"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="p-2 rounded-lg bg-[rgba(79,70,229,0.1)] text-indigo-400 group-hover:bg-[rgba(79,70,229,0.2)] transition-colors">
                                                {widget.icon}
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-white">
                                                    {widget.title}
                                                </h3>
                                                <p className="text-xs text-gray-400 mt-1">
                                                    {widget.description}
                                                </p>
                                            </div>
                                        </div>
                                    </motion.button>
                                ))}
                            </div>
                        </Card>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

export default WidgetSelector;
