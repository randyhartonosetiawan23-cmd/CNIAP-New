"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular ActionIcon (Pillar 3)
// REASON  : Control Plane interaction normalization (Lucide 1.5px)
// IMPACT  : Global buttons, triggers, and status badges.
// REF     : ADR-008

import React, { memo } from "react";
import type { LucideProps } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActionIconProps extends LucideProps {
  icon: React.ElementType;
}

function ActionIconComponent({ 
  icon: Icon, 
  className, 
  size = 18, 
  strokeWidth = 1.5, 
  ...props 
}: ActionIconProps) {
  if (!Icon) return null;

  return (
    <Icon
      size={size}
      strokeWidth={strokeWidth}
      className={cn("shrink-0 transition-colors duration-200", className)}
      {...props}
    />
  );
}

export const ActionIcon = memo(ActionIconComponent);
