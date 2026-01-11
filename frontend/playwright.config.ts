/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E Test Configuration - Ultra Low Resource Mode
 * Optimized for fast execution and minimal RAM usage
 */
export default defineConfig({
    testDir: './e2e',
    fullyParallel: false, // FORCE SEQUENTIAL EXECUTION
    forbidOnly: !!process.env.CI,
    retries: 0, // No retries to save time/cpu
    workers: 1, // Single worker to prevent OOM
    reporter: 'list', // Minimal reporter
    timeout: 60 * 1000, // 60s per test
    expect: { timeout: 10000 }, // 10s for assertions

    use: {
        baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
        trace: 'off',
        screenshot: 'off',
        video: 'off',
        headless: true, // Ensure headless mode
        viewport: { width: 1280, height: 720 }, // Fixed viewport
        launchOptions: {
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-extensions',
                '--disable-background-networking',
                '--disable-sync',
                '--no-first-run',
                '--single-process', // Memory optimization
            ],
        },
    },

    projects: [
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                channel: undefined, // Use bundled Chromium
            },
        },
    ],

    /* No webServer - run tests against already-running dev server */
});

