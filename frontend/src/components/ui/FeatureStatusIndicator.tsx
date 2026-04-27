import React from 'react';
import {
    FeatureStatusBadge as BaseFeatureStatusBadge,
    FeatureStatusBanner as BaseFeatureStatusBanner,
} from '@/components/features/monitoring/FeatureStatusIndicator';

interface FeatureStatusIndicatorProps {
    status: 'active' | 'inactive' | 'beta' | 'deprecated';
    className?: string;
}

export type FeatureStatus = 'active' | 'inactive' | 'beta' | 'deprecated';
export type IntegrationConnectionStatus = 'connected' | 'disconnected' | 'error' | 'syncing';

const mapStatus = (status: FeatureStatus) => {
    if (status === 'inactive') {
        return 'disabled';
    }
    return status;
};

export const FeatureStatusIndicator: React.FC<FeatureStatusIndicatorProps> = ({ status, className }) => {
    return <BaseFeatureStatusBadge status={mapStatus(status)} className={className} />;
};

export const FeatureStatusBadge = FeatureStatusIndicator;

export const FeatureStatusBanner = ({ status, children }: { status: FeatureStatus; children: React.ReactNode }) => (
    <BaseFeatureStatusBanner status={mapStatus(status)} message={typeof children === 'string' ? children : undefined} />
);

export const IntegrationStatus = FeatureStatusIndicator;
