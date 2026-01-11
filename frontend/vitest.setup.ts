import '@testing-library/jest-dom';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { vi } from 'vitest';

// Global Mock for next/image
vi.mock('next/image', () => ({
    default: ({ priority: _priority, ...props }: { priority?: boolean; src: string; alt: string;[key: string]: unknown }) => React.createElement('img', props),
}));

// Global Mock for next/navigation (default simple mock, can be overridden per test)
vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/'),
    useRouter: vi.fn(() => ({
        push: vi.fn(),
        replace: vi.fn(),
        prefetch: vi.fn(),
    })),
}));

