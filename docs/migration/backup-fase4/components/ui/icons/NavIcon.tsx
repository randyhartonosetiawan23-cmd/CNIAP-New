"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular NavIcon (Pillar 1)
// REASON  : Enterprise scalability & performance optimization (React.memo)
// IMPACT  : Sidebar and high-level navigation.
// REF     : ADR-008

import React, { memo } from "react";
import { cn } from "@/lib/utils";

interface NavIconProps {
  icon: React.ElementType;
  className?: string;
  size?: number | string;
  [key: string]: unknown;
}

function NavIconComponent({ icon: Icon, className, size = 20, ...props }: NavIconProps) {
  if (!Icon) return null;
  
  return (
    <Icon
      size={size}
      className={cn("shrink-0 transition-colors duration-150", className)}
      {...props}
    />
  );
}

export const NavIcon = memo(NavIconComponent);
