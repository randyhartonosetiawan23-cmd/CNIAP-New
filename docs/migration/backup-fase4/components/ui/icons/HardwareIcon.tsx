"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular HardwareIcon (Pillar 2)
// REASON  : Data Plane entity visualization (IBM Carbon style)
// IMPACT  : Assets, technical telemetry, hardware tables.
// REF     : ADR-008

import React, { memo } from "react";
import { cn } from "@/lib/utils";

interface HardwareIconProps {
  icon: React.ElementType;
  size?: number | string;
  className?: string;
  [key: string]: unknown;
}

function HardwareIconComponent({ icon: Icon, className, size = 16, ...props }: HardwareIconProps) {
  if (!Icon) return null;

  return (
    <Icon
      size={size}
      className={cn("shrink-0", className)}
      {...props}
    />
  );
}

export const HardwareIcon = memo(HardwareIconComponent);
