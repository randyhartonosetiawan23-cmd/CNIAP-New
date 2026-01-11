import { render, screen } from '@testing-library/react';
import { FeatureGuard } from '../FeatureGuard';
// FeatureProvider not needed as we mock useFeatures
// describe, it, expect, vi are globals from vitest

// Mock Feature Context
const mockFeatures = {
    'ui.3d_topology': true,
    'system.debug_mode': false, // valid disabled feature from features.ts
};

vi.mock('@/context/FeatureContext', async () => {
    return {
        useFeatures: () => ({
            isEnabled: (key: string) => {
                // Safe cast since we control the mock
                return mockFeatures[key as keyof typeof mockFeatures] ?? false;
            },
            features: mockFeatures
        }),
        FeatureProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    };
});

describe('FeatureGuard Component', () => {
    it('renders children when feature is enabled', () => {
        render(
            <FeatureGuard feature="ui.3d_topology">
                <div>Protected Content</div>
            </FeatureGuard>
        );
        expect(screen.getByText('Protected Content')).toBeInTheDocument();
    });

    it('renders fallback when feature is disabled', () => {
        render(
            <FeatureGuard feature="system.debug_mode" fallback={<div>Fallback Content</div>}>
                <div>Protected Content</div>
            </FeatureGuard>
        );
        expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
        expect(screen.getByText('Fallback Content')).toBeInTheDocument();
    });

    it('renders nothing when feature is disabled and no fallback provided', () => {
        const { container } = render(
            <FeatureGuard feature="system.debug_mode">
                <div>Protected Content</div>
            </FeatureGuard>
        );
        expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
        expect(container).toBeEmptyDOMElement();
    });
});
