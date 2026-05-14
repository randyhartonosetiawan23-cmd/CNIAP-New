"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular VendorIcon (Specialized Pillar)
// REASON  : Infrastructure manufacturer branding & identification
// IMPACT  : NAS Inventory, Asset lists.
// REF     : ADR-008

import React, { memo } from "react";
import { 
  Router, 
  RouterWifi, 
  BareMetalServer, 
  Gateway,
  Network_2,
  Chip
} from "@carbon/icons-react";
import { cn } from "@/lib/utils";

interface VendorIconProps {
  vendor?: string;
  size?: number | string;
  className?: string;
}

/**
 * Maps vendor strings to industrial-grade IBM Carbon icons.
 * If vendor is not recognized, falls back to a generic Router/Chip icon.
 */
function VendorIconComponent({ vendor, size = 16, className }: VendorIconProps) {
  const v = vendor?.toLowerCase() || "";

  let Icon = Router;

  if (v.includes("mikrotik")) Icon = Router;
  else if (v.includes("cisco")) Icon = Network_2;
  else if (v.includes("ubiquiti") || v.includes("unifi")) Icon = RouterWifi;
  else if (v.includes("huawei") || v.includes("zte")) Icon = Gateway;
  else if (v.includes("linux") || v.includes("server")) Icon = BareMetalServer;
  else if (v.includes("generic") || !v) Icon = Chip;

  return (
    <Icon
      size={size}
      className={cn("shrink-0", className)}
    />
  );
}

export const VendorIcon = memo(VendorIconComponent);
