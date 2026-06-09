export type FeatureFlag =
    | 'analytics.advanced'
    | 'ui.3d_topology'
    | 'ui.geo_map'
    | 'ui.animations'
    | 'ui.glassmorphism'
    | 'system.debug_mode';

export interface FeatureConfig {
    id: FeatureFlag;
    label: string;
    description: string;
    defaultValue: boolean;
    category: 'analytics' | 'ui' | 'system';
}

export const FEATURE_FLAGS: Record<FeatureFlag, FeatureConfig> = {
    'analytics.advanced': {
        id: 'analytics.advanced',
        label: 'Advanced Analytics',
        description: 'Enables heavy statistical models and forecasting charts.',
        defaultValue: true,
        category: 'analytics',
    },
    'ui.3d_topology': {
        id: 'ui.3d_topology',
        label: '3D Token Topology',
        description: 'Renders network topology in 3D (high memory usage).',
        defaultValue: true,
        category: 'ui',
    },
    'ui.geo_map': {
        id: 'ui.geo_map',
        label: 'Geographic Map',
        description: 'Enables Leaflet-based geographic network visualization.',
        defaultValue: true,
        category: 'ui',
    },
    'ui.animations': {
        id: 'ui.animations',
        label: 'UI Animations',
        description: 'Enables smooth transitions and micro-interactions.',
        defaultValue: true,
        category: 'ui',
    },
    'ui.glassmorphism': {
        id: 'ui.glassmorphism',
        label: 'Glassmorphism Effects',
        description: 'Enables blur/transparency effects (requires GPU).',
        defaultValue: true,
        category: 'ui',
    },
    'system.debug_mode': {
        id: 'system.debug_mode',
        label: 'Debug Mode',
        description: 'Shows detailed error logs and debug overlays.',
        defaultValue: false,
        category: 'system',
    },
};

export const DEFAULT_FEATURES: Record<FeatureFlag, boolean> = Object.values(
    FEATURE_FLAGS
).reduce((acc, feature) => {
    acc[feature.id] = feature.defaultValue;
    return acc;
}, {} as Record<FeatureFlag, boolean>);
