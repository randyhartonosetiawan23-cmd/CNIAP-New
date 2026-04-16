'use client';

/**
 * [ENTERPRISE] Liquid Fill Chart - CNIAP Enterprise
 *
 * Percentage/capacity visualization for:
 * - Memory/CPU usage
 * - Storage capacity
 * - Network utilization
 *
 * Custom implementation (no external dependency)
 */

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface LiquidFillChartProps {
    value: number; // 0-100
    title?: string;
    size?: 'sm' | 'md' | 'lg';
    color?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
    showLabel?: boolean;
    className?: string;
}

const SIZES = {
    sm: { container: 100, fontSize: 18, titleSize: 10 },
    md: { container: 150, fontSize: 28, titleSize: 12 },
    lg: { container: 200, fontSize: 36, titleSize: 14 },
};

const COLORS = {
    indigo: { primary: '#6366f1', secondary: '#818cf8', bg: '#312e81' },
    emerald: { primary: '#10b981', secondary: '#34d399', bg: '#064e3b' },
    amber: { primary: '#f59e0b', secondary: '#fbbf24', bg: '#78350f' },
    rose: { primary: '#f43f5e', secondary: '#fb7185', bg: '#881337' },
    cyan: { primary: '#06b6d4', secondary: '#22d3ee', bg: '#164e63' },
};

export function LiquidFillChart({
    value,
    title = '',
    size = 'md',
    color = 'indigo',
    showLabel = true,
    className = '',
}: LiquidFillChartProps) {
    const s = SIZES[size];
    const c = COLORS[color];
    const clampedValue = Math.max(0, Math.min(100, value));

    return (
        <div className={cn('flex flex-col items-center gap-2', className)}>
            {/* Container */}
            <div
                className="relative rounded-full overflow-hidden"
                style={{
                    width: s.container,
                    height: s.container,
                    background: `linear-gradient(180deg, ${c.bg} 0%, rgba(0,0,0,0.3) 100%)`,
                    boxShadow: `0 0 30px ${c.primary}30, inset 0 0 20px rgba(0,0,0,0.3)`,
                }}
            >
                {/* Water Wave */}
                <motion.div
                    className="absolute bottom-0 left-0 right-0"
                    initial={{ height: 0 }}
                    animate={{ height: `${clampedValue}%` }}
                    transition={{ duration: 1, ease: 'easeOut' }}
                    style={{
                        background: `linear-gradient(180deg, ${c.secondary}80 0%, ${c.primary} 100%)`,
                    }}
                >
                    {/* Wave Animation */}
                    <motion.div
                        className="absolute top-0 left-0 right-0 h-4"
                        style={{
                            background: `radial-gradient(ellipse at center, ${c.secondary}60 0%, transparent 70%)`,
                        }}
                        animate={{
                            x: [0, 10, 0, -10, 0],
                        }}
                        transition={{
                            duration: 3,
                            repeat: Infinity,
                            ease: 'easeInOut',
                        }}
                    />
                </motion.div>

                {/* Border Ring */}
                <div
                    className="absolute inset-2 rounded-full border-2"
                    style={{ borderColor: `${c.primary}40` }}
                />

                {/* Value Label */}
                {showLabel && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <motion.span
                            className="font-black text-white drop-shadow-lg"
                            style={{ fontSize: s.fontSize }}
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: 0.5 }}
                        >
                            {Math.round(clampedValue)}%
                        </motion.span>
                    </div>
                )}
            </div>

            {/* Title */}
            {title && (
                <span
                    className="text-gray-400 font-medium"
                    style={{ fontSize: s.titleSize }}
                >
                    {title}
                </span>
            )}
        </div>
    );
}

export default LiquidFillChart;
