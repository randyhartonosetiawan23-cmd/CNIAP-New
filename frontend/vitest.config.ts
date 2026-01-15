import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./vitest.setup.ts'],
        alias: {
            '@': path.resolve(__dirname, './src'),
            'lucide-react': path.resolve(__dirname, './tests/__mocks__/lucide-react.js'),
        },
        exclude: [...configDefaults.exclude, 'tests/e2e/**', 'e2e/**', '**/.pnpm-store/**'],
        server: {
            deps: {
                inline: ['lucide-react'],
            },
        },
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            exclude: [
                ...configDefaults.exclude,
                'e2e/**',
                'next.config.js',
                'tailwind.config.ts',
                'postcss.config.js',
                'src/components/ui/**', // Identify if we want to test shadcn/ui components (usually mocked or ignored if code-generated)
                'src/app/layout.tsx',
            ],
        },
    },
});
