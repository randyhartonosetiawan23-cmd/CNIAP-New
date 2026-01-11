'use client';

import type { ReactNode } from 'react';
import React from 'react';
import { useFeatures } from '@/context/FeatureContext';
import type { FeatureFlag } from '@/config/features';

interface FeatureGuardProps {
  feature: FeatureFlag;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * A wrapper component that only renders its children if the specified feature is enabled.
 * Optionally renders a fallback component if disabled.
 */
export const FeatureGuard: React.FC<FeatureGuardProps> = ({
  feature,
  children,
  fallback = null
}) => {
  const { isEnabled } = useFeatures();

  if (!isEnabled(feature)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};
