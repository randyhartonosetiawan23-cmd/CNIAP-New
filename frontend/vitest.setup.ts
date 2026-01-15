import '@testing-library/jest-dom';
import { vi } from 'vitest';
import React from 'react';

// Global specific mocks
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
    useSearchParams: () => ({ get: vi.fn() }),
    usePathname: () => '/',
}));

vi.mock('lucide-react', async () => {
    return new Proxy(
        {},
        {
            get: (_, prop) => {
                if (prop === '__esModule') return true;
                if (prop === 'default') {
                    // Default export is also a proxy (or object of icons)
                    return new Proxy({}, {
                        get: (_, p) => {
                            const IconStub = (props: React.ComponentProps<'svg'>) => React.createElement('svg', {
                                ...props,
                                'data-testid': `icon-${String(p).toLowerCase()}`
                            });
                            IconStub.displayName = String(p);
                            return IconStub;
                        }
                    });
                }

                // Named exports
                const IconStub = (props: React.ComponentProps<'svg'>) => React.createElement('svg', {
                    ...props,
                    'data-testid': `icon-${String(prop).toLowerCase()}`
                });
                IconStub.displayName = String(prop);
                return IconStub;
            }
        }
    );
});
