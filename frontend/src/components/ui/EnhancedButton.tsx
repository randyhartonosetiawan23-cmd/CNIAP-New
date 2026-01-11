'use client';

/**
 * [PREMIUM] Enhanced Button - Campus NMS
 * 
 * Features:
 * - Neumorphic + Glassmorphic variants
 * - Ripple effect
 * - Loading state
 * - Icon support with animation
 */

import type { ButtonHTMLAttributes, ReactNode} from 'react';
import { forwardRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'neu' | 'outline';
    size?: 'sm' | 'md' | 'lg';
    isLoading?: boolean;
    leftIcon?: ReactNode;
    rightIcon?: ReactNode;
    fullWidth?: boolean;
}

const VARIANT_CLASSES = {
    primary: `
        bg-gradient-to-r from-blue-700 to-cyan-500
        hover:from-blue-600 hover:to-cyan-400
        text-white font-bold tracking-wide
        shadow-[0_4px_14px_0_rgba(0,118,255,0.39)]
        hover:shadow-[0_6px_20px_rgba(0,118,255,0.23)]
        hover:scale-[1.02]
        border border-blue-500/20
    `,
    secondary: `
        bg-white/5 hover:bg-white/10
        text-gray-200 hover:text-white
        border border-white/10 hover:border-white/20
    `,
    ghost: `
        bg-transparent hover:bg-white/5
        text-gray-400 hover:text-white
        border border-transparent
    `,
    danger: `
        bg-gradient-to-r from-rose-600 to-rose-500
        hover:from-rose-500 hover:to-rose-400
        text-white font-semibold
        shadow-lg shadow-rose-500/25
        border border-rose-500/20
    `,
    success: `
        bg-gradient-to-r from-emerald-600 to-emerald-500
        hover:from-emerald-500 hover:to-emerald-400
        text-white font-semibold
        shadow-lg shadow-emerald-500/25
        border border-emerald-500/20
    `,
    neu: `
        neu-button
        text-gray-200 hover:text-white
        font-semibold
    `,
    outline: `
        bg-transparent
        text-[var(--color-primary)] hover:text-white
        border border-[var(--color-primary)] hover:bg-[var(--color-primary)]
        font-medium
        transition-colors
    `,
};

const SIZE_CLASSES = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
    lg: 'px-6 py-3 text-base rounded-xl gap-2.5',
};

export const EnhancedButton = forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            children,
            variant = 'primary',
            size = 'md',
            isLoading = false,
            leftIcon,
            rightIcon,
            fullWidth = false,
            className,
            disabled,
            onClick,
            type = 'button',
        },
        ref
    ) => {
        const [isPressed, setIsPressed] = useState(false);

        return (
            <motion.button
                ref={ref}
                type={type}
                className={cn(
                    'relative inline-flex items-center justify-center',
                    'transition-all duration-200 ease-out',
                    'focus-ring ripple btn-tactile',
                    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
                    VARIANT_CLASSES[variant],
                    SIZE_CLASSES[size],
                    fullWidth && 'w-full',
                    className
                )}
                disabled={disabled || isLoading}
                onClick={onClick}
                onMouseDown={() => setIsPressed(true)}
                onMouseUp={() => setIsPressed(false)}
                onMouseLeave={() => setIsPressed(false)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
            >
                {/* Loading Spinner */}
                {isLoading && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                )}

                {/* Left Icon */}
                {!isLoading && leftIcon && (
                    <motion.span
                        animate={{ x: isPressed ? -1 : 0 }}
                        transition={{ duration: 0.1 }}
                    >
                        {leftIcon}
                    </motion.span>
                )}

                {/* Label */}
                <span className={isLoading ? 'opacity-0' : ''}>
                    {children}
                </span>

                {/* Right Icon */}
                {!isLoading && rightIcon && (
                    <motion.span
                        animate={{ x: isPressed ? 1 : 0 }}
                        transition={{ duration: 0.1 }}
                    >
                        {rightIcon}
                    </motion.span>
                )}
            </motion.button>
        );
    }
);

EnhancedButton.displayName = 'EnhancedButton';

export default EnhancedButton;
