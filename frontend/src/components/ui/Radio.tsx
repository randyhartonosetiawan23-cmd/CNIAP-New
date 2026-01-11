"use client";

/**
 * [ENTERPRISE] Radio Component - Campus NMS
 * 
 * Features:
 * - Neon dot effect
 * - Radio group support
 * - Multiple sizes
 * - Label support
 */

import type { InputHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
    label?: string;
    description?: string;
    size?: 'sm' | 'md' | 'lg';
}

const SIZE_CONFIG = {
    sm: { box: 'w-4 h-4', dot: 'w-1.5 h-1.5', text: 'text-sm', gap: 'gap-2' },
    md: { box: 'w-5 h-5', dot: 'w-2 h-2', text: 'text-base', gap: 'gap-2.5' },
    lg: { box: 'w-6 h-6', dot: 'w-2.5 h-2.5', text: 'text-lg', gap: 'gap-3' },
};

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
    ({ label, description, size = 'md', className, disabled, checked, onChange, ...props }, ref) => {
        const config = SIZE_CONFIG[size];

        return (
            <label
                className={cn(
                    'inline-flex items-start cursor-pointer select-none',
                    config.gap,
                    disabled && 'opacity-50 cursor-not-allowed',
                    className
                )}
            >
                <div className="relative flex-shrink-0">
                    <input
                        ref={ref}
                        type="radio"
                        className="sr-only peer"
                        checked={checked}
                        onChange={onChange}
                        disabled={disabled}
                        {...props}
                    />
                    <motion.div
                        className={cn(
                            config.box,
                            'rounded-full border-2 transition-all duration-200',
                            'border-[var(--color-border)] bg-[var(--color-input)]',
                            'peer-checked:border-[var(--color-primary)]',
                            'peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--color-primary)]/50',
                            'flex items-center justify-center'
                        )}
                        whileTap={{ scale: 0.95 }}
                    >
                        <motion.div
                            className={cn(
                                config.dot,
                                'rounded-full bg-[var(--color-primary)]'
                            )}
                            initial={false}
                            animate={{
                                scale: checked ? 1 : 0,
                                opacity: checked ? 1 : 0,
                            }}
                            transition={{ duration: 0.15, ease: 'easeOut' }}
                        />
                    </motion.div>
                    {checked && (
                        <div className="absolute inset-0 rounded-full shadow-[0_0_8px_var(--color-primary-glow)] pointer-events-none" />
                    )}
                </div>

                {(label || description) && (
                    <div className="flex flex-col">
                        {label && (
                            <span className={cn(config.text, 'font-medium text-[var(--color-foreground)]')}>
                                {label}
                            </span>
                        )}
                        {description && (
                            <span className="text-sm text-[var(--color-foreground-muted)]">
                                {description}
                            </span>
                        )}
                    </div>
                )}
            </label>
        );
    }
);

Radio.displayName = 'Radio';

export default Radio;
