"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular NavIcon (Pillar 1)
// REASON  : Enterprise scalability & performance optimization (React.memo)
// IMPACT  : Sidebar and high-level navigation.
// REF     : ADR-008

import React, { memo } from "react";
import type { IconProps as PhosphorProps } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

interface NavIconProps extends PhosphorProps {
  icon: React.ElementType;
}

function NavIconComponent({ icon: Icon, className, size = 20, weight = "duotone", ...props }: NavIconProps) {
  if (!Icon) return null;
  
  return (
    <Icon
      weight={weight}
      size={size}
      className={cn("shrink-0 transition-all duration-200", className)}
      {...props}
    />
  );
}

export const NavIcon = memo(NavIconComponent);
