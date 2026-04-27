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

    /* Run your local dev server before starting the tests */
    webServer: process.env.CI ? undefined : {
        // Use production build for stability (avoids turbopack + PostCSS edge cases in dev mode).
        // Also ensures NEXT_DIST_DIR is writable (some environments leave `.next/` root-owned).
        command: `NEXT_DIST_DIR=.next-e2e pnpm build && PORT=${e2ePort} NEXT_DIST_DIR=.next-e2e pnpm start`,
        url: `${normalizedBaseUrl}/login/`,
        reuseExistingServer: !process.env.CI,
        timeout: 900000,
    },
});
