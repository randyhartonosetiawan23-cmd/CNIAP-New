'use client';

/**
 * [PREMIUM] Enhanced Stat Card - CNIAP Enterprise
 * 
 * Features:
 * - Gradient border on hover
 * - Micro-interactions
 * - Multiple variants
 * - Animated icon
 */

// ReactNode not needed in this component
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
    title: string;
    value: string | number;
    subtitle?: string;
    icon: LucideIcon;
    trend?: {
        value: number;
        label: string;
    };
    variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
    size?: 'sm' | 'md' | 'lg';
    className?: string;
    onClick?: () => void;
}

const VARIANT_CONFIG = {
    default: {
        iconBg: 'bg-indigo-500/10',
        iconColor: 'text-indigo-400',
        border: 'hover:border-indigo-500/30',
        glow: 'group-hover:shadow-indigo-500/10',
    },
    success: {
        iconBg: 'bg-emerald-500/10',
        iconColor: 'text-emerald-400',
        border: 'hover:border-emerald-500/30',
        glow: 'group-hover:shadow-emerald-500/10',
    },
    warning: {
        iconBg: 'bg-amber-500/10',
        iconColor: 'text-amber-400',
        border: 'hover:border-amber-500/30',
        glow: 'group-hover:shadow-amber-500/10',
    },
    danger: {
        iconBg: 'bg-rose-500/10',
        iconColor: 'text-rose-400',
        border: 'hover:border-rose-500/30',
        glow: 'group-hover:shadow-rose-500/10',
    },
    info: {
        iconBg: 'bg-cyan-500/10',
        iconColor: 'text-cyan-400',
        border: 'hover:border-cyan-500/30',
        glow: 'group-hover:shadow-cyan-500/10',
    },
};

export function EnhancedStatCard({
    title,
    value,
    subtitle,
    icon: Icon,
    trend,
    variant = 'default',
    size = 'md',
    className = '',
    onClick,
}: StatCardProps) {
    const config = VARIANT_CONFIG[variant];

    const paddingClasses = {
        sm: 'p-4',
        md: 'p-5',
        lg: 'p-6',
    };

    const valueSizes = {
        sm: 'text-xl',
        md: 'text-2xl',
        lg: 'text-3xl',
    };

    return (
        <motion.div
            className={`
                group relative
                stat-gradient-border
                neu-card
                ${paddingClasses[size]}
                ${config.border}
                ${onClick ? 'cursor-pointer' : ''}
                ${className}
            `}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            whileTap={onClick ? { scale: 0.98 } : undefined}
            onClick={onClick}
        >
            {/* Content */}
            <div className="relative z-10">
                {/* Header */}
                <div className="flex items-center justify-between mb-3">
                    <motion.div
                        className={`p-2.5 rounded-xl ${config.iconBg} ${config.iconColor}`}
                        whileHover={{ rotate: [0, -10, 10, 0], transition: { duration: 0.4 } }}
                    >
                        <Icon className="w-5 h-5" />
                    </motion.div>

                    {trend && (
                        <div className={`
                            px-2 py-1 rounded-lg text-xs font-bold
                            ${trend.value >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}
                        `}>
                            {trend.value >= 0 ? '+' : ''}{trend.value}%
                        </div>
                    )}
                </div>

                {/* Value */}
                <div className={`${valueSizes[size]} font-black text-white tracking-tight mb-1`}>
                    {value}
                </div>

                {/* Title */}
                <p className="text-xs text-gray-400 font-medium uppercase tracking-wider">
                    {title}
                </p>

                {/* Subtitle */}
                {subtitle && (
                    <p className="text-xs text-gray-500 mt-1">
                        {subtitle}
                    </p>
                )}
            </div>

            {/* Decorative Glow */}
            <div className={`
                absolute inset-0 rounded-2xl opacity-0 
                group-hover:opacity-100 transition-opacity duration-500
                bg-linear-to-br from-transparent via-transparent to-white/[0.02]
                pointer-events-none
            `} />
        </motion.div>
    );
}

export default EnhancedStatCard;
