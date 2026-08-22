import { defineConfig, devices } from '@playwright/test';

const e2ePort = Number(process.env.PLAYWRIGHT_PORT || 3100);
const rawBaseUrl = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${e2ePort}`;
const normalizedBaseUrl = rawBaseUrl.includes('/cniap')
    ? rawBaseUrl.replace(/\/$/, '')
    : `${rawBaseUrl.replace(/\/$/, '')}/cniap`;

/**
 * Playwright Configuration for CNIAP E2E Tests
 * See https://playwright.dev/docs/test-configuration
 */

export default defineConfig({
    // Covers both: e2e/ (original structured specs) and tests/e2e/ (comprehensive/widget specs)
    testDir: '.',
    testMatch: ['**/e2e/**/*.spec.ts', '**/tests/e2e/**/*.spec.ts'],

    /* Run tests in files in parallel */
    fullyParallel: true,

    /* Fail the build on CI if you accidentally left test.only in the source code. */
    forbidOnly: !!process.env.CI,

    /* Retry on CI only */
    retries: process.env.CI ? 2 : 0,

    /* Opt out of parallel tests on CI. */
    workers: process.env.CI ? 1 : undefined,

    /* Reporter to use. See https://playwright.dev/docs/test-reporters */
    reporter: [
        ['html', { outputFolder: 'playwright-report' }],
        ['list'],
        ['json', { outputFile: 'test-results/results.json' }]
    ],

    /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
    use: {
        /* Base URL to use in actions like `await page.goto('/')`. */
        baseURL: normalizedBaseUrl,

        /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
        trace: 'on-first-retry',

        /* Screenshot on failure */
        screenshot: 'only-on-failure',

        /* Video on failure */
        video: 'retain-on-failure',

        /* Maximum time each action such as `click()` can take */
        actionTimeout: 10000,

        /* Maximum time each navigation can take */
        navigationTimeout: 30000,
    },

    /* Configure timeout */
    timeout: 60000,
    expect: {
        timeout: 10000
    },

    /* Configure projects for major browsers */
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },

        /*{
          name: 'firefox',
          use: { ...devices['Desktop Firefox'] },
        },
    
        {
          name: 'webkit',
          use: { ...devices['Desktop Safari'] },
        },*/

        /* Test against mobile viewports. */
        {
            name: 'Mobile Chrome',
            use: { ...devices['Pixel 5'] },
        },
        /*{
          name: 'Mobile Safari',
          use: { ...devices['iPhone 12'] },
        },*/

        /* Test against branded browsers. */
        // {
        //   name: 'Microsoft Edge',
        //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
        // },
        // {
        //   name: 'Google Chrome',
        //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
        // },
    ],

    /* Run an isolated Vite production preview before starting local tests. */
    webServer: process.env.CI ? undefined : {
        // [2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Replace obsolete Next.js start commands with an isolated Vite build and preview.
        // REASON  : This frontend is Vite-only, has no `start` script, and the shared `dist` directory can be Docker-owned.
        // IMPACT  : Local Playwright startup and NAS E2E reproducibility; CI still targets its externally managed server.
        // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
        command: `pnpm exec vite build --outDir .vite/e2e-dist && pnpm exec vite preview --outDir .vite/e2e-dist --port ${e2ePort} --strictPort`,
        url: `${normalizedBaseUrl}/login/`,
        reuseExistingServer: !process.env.CI,
        timeout: 900000,
    },
});
