'use client';

/**
 * [PREMIUM] Enhanced KPI Widget - Campus NMS
 * 
 * Features:
 * - Neumorphism + Glassmorphism combination
 * - Animated number counter
 * - Trend indicator with micro-animation
 * - Tactile hover feedback
 */

import { useEffect, useState, useMemo } from 'react';
import { TrendingUp, TrendingDown, Minus, Sparkles } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';


interface EnhancedKPIProps {
    title: string;
    value: number | string;
    previousValue?: number;
    target?: number;
    unit?: string;
    icon?: string;
    color?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

const COLOR_CONFIG = {
    indigo: {
        gradient: 'from-indigo-500/20 to-purple-500/10',
        icon: 'bg-indigo-500/10 text-indigo-400',
        accent: 'text-indigo-400',
        glow: 'shadow-indigo-500/20',
    },
    emerald: {
        gradient: 'from-emerald-500/20 to-teal-500/10',
        icon: 'bg-emerald-500/10 text-emerald-400',
        accent: 'text-emerald-400',
        glow: 'shadow-emerald-500/20',
    },
    amber: {
        gradient: 'from-amber-500/20 to-orange-500/10',
        icon: 'bg-amber-500/10 text-amber-400',
        accent: 'text-amber-400',
        glow: 'shadow-amber-500/20',
    },
    rose: {
        gradient: 'from-rose-500/20 to-pink-500/10',
        icon: 'bg-rose-500/10 text-rose-400',
        accent: 'text-rose-400',
        glow: 'shadow-rose-500/20',
    },
    cyan: {
        gradient: 'from-cyan-500/20 to-blue-500/10',
        icon: 'bg-cyan-500/10 text-cyan-400',
        accent: 'text-cyan-400',
        glow: 'shadow-cyan-500/20',
    },
};

export function EnhancedKPIWidget({
    title,
    value,
    previousValue,
    target,
    unit = '',
    icon = 'Activity',
    color = 'indigo',
    size = 'md',
    className = '',
}: EnhancedKPIProps) {
    const [displayValue, setDisplayValue] = useState<number | string>(0);
    const [isHovered, setIsHovered] = useState(false);

    const colorConfig = COLOR_CONFIG[color];

    // Get icon component
    type IconComponent = React.ComponentType<{ className?: string }>;
    const IconMap = LucideIcons as unknown as Record<string, IconComponent>;
    const Icon = IconMap[icon] || LucideIcons.Activity;

    // Calculate trend
    const trend = useMemo(() => {
        if (typeof value === 'number' && previousValue !== undefined) {
            return previousValue !== 0 ? ((value - previousValue) / previousValue) * 100 : 0;
        }
        return undefined;
    }, [value, previousValue]);

    // Animate number counting
    useEffect(() => {
        if (typeof value !== 'number') {
            setDisplayValue(value);
            return;
        }

        const duration = 1000;
        const steps = 30;
        const stepValue = value / steps;
        let current = 0;
        let step = 0;

        const timer = setInterval(() => {
            step++;
            current = Math.min(stepValue * step, value);
            setDisplayValue(Math.round(current));

            if (step >= steps) {
                clearInterval(timer);
                setDisplayValue(value);
            }
        }, duration / steps);

        return () => clearInterval(timer);
    }, [value]);

    const sizeClasses = {
        sm: 'p-4',
        md: 'p-6',
        lg: 'p-8',
    };

    const valueSizes = {
        sm: 'text-2xl',
        md: 'text-4xl',
        lg: 'text-5xl',
    };

    return (
        <motion.div
            className={`
                widget-premium widget-glow hover-lift
                ${sizeClasses[size]}
                bg-gradient-to-br ${colorConfig.gradient}
                ${className}
            `}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            whileHover={{ scale: 1.02 }}
            transition={{ type: 'spring', stiffness: 300 }}
        >
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <div className={`p-2.5 rounded-xl icon-bounce ${colorConfig.icon}`}>
                    <Icon className="w-5 h-5" />
                </div>

                {/* Trend Indicator */}
                {trend !== undefined && (
                    <motion.div
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold ${trend > 0
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : trend < 0
                                ? 'bg-rose-500/10 text-rose-400'
                                : 'bg-gray-500/10 text-gray-400'
                            }`}
                    >
                        {trend > 0 ? (
                            <TrendingUp className="w-3 h-3" />
                        ) : trend < 0 ? (
                            <TrendingDown className="w-3 h-3" />
                        ) : (
                            <Minus className="w-3 h-3" />
                        )}
                        {trend > 0 ? '+' : ''}{trend.toFixed(1)}%
                    </motion.div>
                )}
            </div>

            {/* Value */}
            <div className="relative">
                <motion.div
                    className={`${valueSizes[size]} font-black text-white kpi-value number-animate`}
                    animate={{ opacity: 1 }}
                >
                    {displayValue}
                    {unit && <span className="text-lg text-gray-400 ml-1">{unit}</span>}
                </motion.div>

                {/* Sparkle on hover */}
                <AnimatePresence>
                    {isHovered && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0 }}
                            className="absolute -top-2 -right-2"
                        >
                            <Sparkles className={`w-4 h-4 ${colorConfig.accent}`} />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Title */}
            <p className="text-sm text-gray-400 mt-2 font-medium uppercase tracking-wider">
                {title}
            </p>

            {/* Target Progress Bar */}
            {target !== undefined && typeof value === 'number' && (
                <div className="mt-4">
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>Progress</span>
                        <span>{Math.min(100, Math.round((value / target) * 100))}%</span>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                        <motion.div
                            className={`h-full rounded-full bg-gradient-to-r ${colorConfig.gradient.replace('/20', '/60').replace('/10', '/40')}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, (value / target) * 100)}%` }}
                            transition={{ duration: 1, ease: 'easeOut' }}
                        />
                    </div>
                </div>
            )}
        </motion.div>
    );
}

export default EnhancedKPIWidget;
