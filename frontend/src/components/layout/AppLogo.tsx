import React, { memo } from "react";
import Image from "next/image";

export interface AppLogoProps {
    /**
     * Logo size (height).
     * @default 48
     */
    size?: number | string;
    /**
     * Layout variant.
     * @default "symbol"
     */
    variant?: "symbol" | "lockup";
    /**
     * Enable subtle animation.
     * @default false
     */
    animate?: boolean;
    className?: string;
    style?: React.CSSProperties;
}

/**
 * CNIAP Logo Component
 * 
 * Brand colors:
 * - Navy: #0f172a (Primary)
 * - Emerald: #059669 (Accent)
 */
const CniapLogoComponent: React.FC<AppLogoProps> = ({
    size = 48,
    variant = "symbol",
    animate = false,
    className,
    style,
}) => {
    const isLockup = variant === "lockup";
    // Updated to use new CNIAP logo asset
    const logoSrc = "/logo-cniap-icon.svg";

    const heightVal = typeof size === 'number' ? size : parseInt(size as string, 10) || 48;

    return (
        <div
            className={`relative select-none flex items-center ${animate ? "animate-pulse-soft" : ""} ${className || ""}`}
            style={{
                height: heightVal,
                width: isLockup ? 'auto' : heightVal,
                ...style
            }}
        >
            {animate && (
                <style>{`
                    @keyframes pulse-soft {
                        0%, 100% { opacity: 1; }
                        50% { opacity: 0.9; }
                    }
                    .animate-pulse-soft {
                        animation: pulse-soft 3s ease-in-out infinite;
                    }
                `}</style>
            )}

            <Image
                src={logoSrc}
                alt="CNIAP"
                width={heightVal}
                height={heightVal}
                className="object-contain shrink-0"
                priority
            />

            {isLockup && (
                <span
                    className="ml-3 font-bold text-foreground tracking-tight"
                    style={{ fontSize: heightVal * 0.45 }}
                >
                    CNIAP
                </span>
            )}
        </div>
    );
};

export const AppLogo = memo(CniapLogoComponent);
export const VxLogo = AppLogo; // Backward compatibility