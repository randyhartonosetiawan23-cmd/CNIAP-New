'use client';

import { AppLogo as BaseAppLogo } from '@/components/layout/AppLogo';

interface AppLogoProps {
    variant?: 'full' | 'compact' | 'text';
    size?: 'sm' | 'md' | 'lg' | 'xl';
    animated?: boolean;
    className?: string;
}

const SIZE_MAP = {
    sm: 28,
    md: 36,
    lg: 48,
    xl: 64,
} as const;

export function AppLogo({
    variant = 'full',
    size = 'md',
    animated = false,
    className = '',
}: AppLogoProps) {
    if (variant === 'text') {
        const textSizeMap = { sm: 'text-sm', md: 'text-lg', lg: 'text-2xl', xl: 'text-3xl' } as const;
        return <span className={`font-bold tracking-tight text-foreground ${textSizeMap[size]} ${className}`}>CNIAP</span>;
    }

    return (
        <BaseAppLogo
            size={SIZE_MAP[size]}
            variant={variant === 'compact' ? 'symbol' : 'lockup'}
            animate={animated}
            className={className}
        />
    );
}

export default AppLogo;
