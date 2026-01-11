'use client';

/**
 * [ENTERPRISE] CNIAP Brand Logo Component
 * 
 * Uses the new CNIAP branding with:
 * - Navy (#0f172a) + Emerald (#059669) color palette
 * - SVG icon from /public/logo-cniap-icon.svg
 * - Clean, enterprise typography
 */

import Image from 'next/image';

interface AppLogoProps {
    variant?: 'full' | 'compact' | 'text';
    size?: 'sm' | 'md' | 'lg' | 'xl';
    animated?: boolean;
    className?: string;
}

const SIZES = {
    sm: { icon: 28, text: 14, gap: 8 },
    md: { icon: 36, text: 18, gap: 10 },
    lg: { icon: 48, text: 22, gap: 12 },
    xl: { icon: 64, text: 28, gap: 14 },
};

export function AppLogo({
    variant = 'full',
    size = 'md',
    className = '',
}: AppLogoProps) {
    const s = SIZES[size];

    return (
        <div className={`flex items-center ${className}`} style={{ gap: s.gap }}>
            {variant !== 'text' && (
                <Image
                    src="/logo-cniap-icon.svg"
                    alt="CNIAP"
                    width={s.icon}
                    height={s.icon}
                    className="shrink-0"
                    priority
                />
            )}

            {variant !== 'compact' && (
                <div className="flex flex-col justify-center overflow-hidden">
                    <span
                        className="font-bold tracking-tight text-foreground"
                        style={{ fontSize: s.text, lineHeight: 1.1 }}
                    >
                        CNIAP
                    </span>
                    {(size === 'lg' || size === 'xl') && (
                        <span
                            className="text-foreground-muted font-medium uppercase tracking-wider truncate"
                            style={{ fontSize: Math.max(s.text * 0.45, 9), marginTop: 2 }}
                        >
                            Network Intelligence
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

export default AppLogo;
