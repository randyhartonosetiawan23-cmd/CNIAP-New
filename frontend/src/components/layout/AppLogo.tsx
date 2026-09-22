// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Resolve the shared branding asset through Vite's deployment base path.
// REASON  : The production static bundle is served below `/cniap/`, not the origin root.
// IMPACT  : Shared logo asset URL only; component layout and branding remain unchanged.
// REF     : FRONTEND-STATIC-ASSET-BASE-2026-09-17

import React, { memo } from "react";
;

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
  const logoSrc = `${import.meta.env.BASE_URL}logo-cniap-icon.svg`;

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

 <img src={logoSrc}
 alt="CNIAP"
 width={heightVal}
 height={heightVal}
 className="object-contain shrink-0"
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
