// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Return contract-valid empty API fixtures for authenticated E2E pages.
// REASON      : The catch-all mock returned `{}`, causing typed array/object consumers to crash the app shell.
// RISK        : Incorrect fixture defaults could hide API contract regressions in browser tests.
// MITIGATION  : Keep endpoint defaults explicit, preserve test-specific route precedence, and run focused/full E2E suites.
// TESTING     : Dashboard, analytics, billing, monitoring, and route-focused E2E tests still required after this change.
// APPROVAL    : Pending senior engineer review.
// REF         : CNIAP-0155
// ============================================================

import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Mock the authoritative public terms request for authenticated E2E fixtures.
// REASON  : Authenticated pages still mount shared login/legal components, while isolated E2E runs have no backend service.
// IMPACT  : E2E isolation only; production API routing remains unchanged.
// REF     : E2E-LOGIN-TERMS-ISOLATION-2026-09-17

/**
 * Test fixtures for authentication and common utilities
 */

// Extend base test with custom fixtures
type TestFixtures = {
    authenticatedPage: Page;
    adminPage: Page;
};

export function getDefaultApiPayload(url: string): unknown {
    const pathname = new URL(url).pathname.replace(/\/+$/, '');

    if (
        pathname.endsWith('/traffic/top-domains') ||
        pathname.endsWith('/traffic/top-talkers') ||
        pathname.endsWith('/traffic/bandwidth') ||
        pathname.endsWith('/traffic/anomalies') ||
        pathname.endsWith('/zabbix/hosts') ||
        pathname.endsWith('/zabbix/problems') ||
        pathname.endsWith('/zabbix/triggers') ||
        pathname.endsWith('/zabbix/maps') ||
        pathname.endsWith('/hotspot/vouchers/batches') ||
        pathname.endsWith('/hotspot/templates') ||
        pathname.endsWith('/radius/profiles') ||
        pathname.endsWith('/billing/internet-plans') ||
        pathname.endsWith('/billing/bandwidth-profiles') ||
        pathname.endsWith('/topology/sites') ||
        pathname.endsWith('/analytics/reports/types')
    ) {
        return [];
    }

    if (pathname.endsWith('/analytics/executive/summary')) {
        return {
            generated_at: '2026-08-28T00:00:00Z',
            health_score: 0,
            health_grade: 'N/A',
            infrastructure: {
                total_hosts: 0,
                online_hosts: 0,
                offline_hosts: 0,
                managed_sites: 0,
                managed_devices: 0,
            },
            security: {
                critical_alerts: 0,
                compliance_score: 0,
                active_threats: 0,
            },
            traffic: {
                avg_throughput: '0 B/s',
                peak_throughput: '0 B/s',
                trend: 'stable',
            },
        };
    }

    if (pathname.endsWith('/zabbix/maps/1')) {
        return {
            sysmapid: '1',
            name: 'Empty Test Map',
            width: '100',
            height: '100',
            selements: [],
            links: [],
        };
    }

    if (pathname.endsWith('/rust-proxy/collectors/status')) {
        return {
            collectors: {
                netflow: false,
                sflow: false,
                ipfix: false,
                syslog: false,
                snmp_trap: false,
            },
            total_flows_ingested: 0,
            status: 'idle',
        };
    }

    if (pathname.endsWith('/rust-proxy/cache/stats')) {
        return {
            mac_cache: { hits: 0, misses: 0 },
            session_cache: { active_sessions: 0 },
            collector: { running: false },
        };
    }

    if (pathname.endsWith('/rust-proxy/flows')) {
        return {
            status: 'ok',
            total_flows_ingested: 0,
            recent_flows: [],
            message: 'No test flows available',
        };
    }

    return {};
}

async function mockPublicTerms(page: Page) {
    await page.route('**/api/public/portal/terms**', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: { content: 'Authoritative portal terms' } }),
        });
    });
}

export const test = base.extend<TestFixtures>({
    // [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Include the explicit NAS write permission in the administrator E2E identity.
    // REASON  : The UI correctly fails closed without permissions, while NAS-management assertions require a write-authorized subject.
    // IMPACT  : Browser-test authentication fixtures only; production RBAC and API authorization remain unchanged.
    // REF     : NAS-PROBE-RBAC-2026-09-03
    /**
     * Fixture: authenticatedPage
     * Provides a page with deterministic administrator authentication.
     */
    authenticatedPage: async ({ page }, testFixture) => {
        const username = process.env.TEST_USER_USERNAME || 'admin_core';
        const password = process.env.TEST_USER_PASSWORD ?? '';
        const seededToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdGVzdF91c2VyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.e2e_fixture_no_real_credential';

        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Match fixture login mocks with FastAPI's optional trailing slash.
        // REASON  : The shared auth client posts to `/auth/login/`; the glob must also match the trailing slash.
        // IMPACT  : Authenticated E2E fixture routing; production routing is unchanged.
        // REF     : CNIAP-0155
        await page.route('**/api/v1/auth/login**', async (route) => {
            const body = (route.request().postDataJSON?.() as { username?: string; password?: string } | undefined) ?? {};
            const loginUser = body.username ?? username;
            const loginPassword = body.password ?? password;

            if (!loginUser || !loginPassword || loginUser.includes('invalid') || loginPassword.includes('wrong')) {
                await route.fulfill({
                    status: 401,
                    contentType: 'application/json',
                    body: JSON.stringify({ detail: 'Invalid credentials' }),
                });
                return;
            }

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    access_token: seededToken,
                    user: {
                        id: 1,
                        username: loginUser,
                        role: 'admin',
                        permissions: ['radius:write'],
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    user: {
                        id: 1,
                        username,
                        role: 'admin',
                        permissions: ['radius:write'],
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/logout', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ success: true }),
            });
        });

        await mockPublicTerms(page);

        // Seed auth token directly for non-auth flow tests.
        await page.addInitScript((token: string) => {
            window.localStorage.setItem('campus_nms_token', token);
        }, seededToken);

        // [2026-05-17] Antigravity
        // CHANGE  : Added global catch-all mock for non-auth /api/v1/ calls
        // REASON  : Prevent unmocked endpoints from hitting real backend and causing 401 redirects
        // IMPACT  : E2E test isolation and stability
        // REF     : none
        await page.route('**/api/v1/**', async (route) => {
            const url = route.request().url();
            if (url.includes('/api/v1/auth/')) return route.fallback();
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(getDefaultApiPayload(url)),
            });
        });

        console.info(`[E2E] Seeding session for ${username}...`);

        // Avoid booting the entire dashboard shell for every test — it can be slow and flaky in dev mode.
        // Navigate to a lightweight authenticated route instead.
        await page.goto('/cniap/radius/users', { waitUntil: 'domcontentloaded', timeout: 60000 });

        await testFixture(page);
    },

    /**
     * Fixture: adminPage
     * Provides a page with admin user authentication
     */
    adminPage: async ({ page }, testFixture) => {
        const username = process.env.TEST_ADMIN_USERNAME || 'admin_core';
        const seededToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdGVzdF91c2VyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.e2e_fixture_no_real_credential';

        await page.route('**/api/v1/auth/login**', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    access_token: seededToken,
                    user: {
                        id: 999,
                        username,
                        role: 'admin',
                        permissions: ['radius:write'],
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    user: {
                        id: 999,
                        username,
                        role: 'admin',
                        permissions: ['radius:write'],
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/logout', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ success: true }),
            });
        });

        await mockPublicTerms(page);

        await page.addInitScript((token: string) => {
            window.localStorage.setItem('campus_nms_token', token);
        }, seededToken);

        // [2026-05-17] Antigravity
        // CHANGE  : Added global catch-all mock for non-auth /api/v1/ calls
        // REASON  : Prevent unmocked endpoints from hitting real backend and causing 401 redirects
        // IMPACT  : E2E test isolation and stability
        // REF     : none
        await page.route('**/api/v1/**', async (route) => {
            const url = route.request().url();
            if (url.includes('/api/v1/auth/')) return route.fallback();
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(getDefaultApiPayload(url)),
            });
        });

        console.info(`[E2E] Seeding admin session for ${username}...`);

        await page.goto('/cniap/radius/users', { waitUntil: 'domcontentloaded', timeout: 60000 });

        await testFixture(page);
    },
});

export { expect };

/**
 * Helper function to wait for API response
 */
export async function waitForAPIResponse(page: Page, urlPattern: string | RegExp) {
    return page.waitForResponse(
        response => {
            const url = response.url();
            if (typeof urlPattern === 'string') {
                return url.includes(urlPattern);
            }
            return urlPattern.test(url);
        },
        { timeout: 10000 }
    );
}

/**
 * Helper function to check for console errors
 */
export async function expectNoConsoleErrors(page: Page) {
    const errors: string[] = [];

    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
    });

    return () => {
        expect(errors).toHaveLength(0);
    };
}

/**
 * Helper function to take accessible snapshots
 */
export async function expectAccessibleSnapshot(page: Page, name: string) {
    await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
        animations: 'disabled',
    });
}

/**
 * Helper to fill form fields by label
 */
export async function fillFormByLabel(page: Page, label: string, value: string) {
    const input = page.locator(`label:has-text("${label}") + input, label:has-text("${label}") + textarea, input[aria-label="${label}"], textarea[aria-label="${label}"]`).first();
    await input.fill(value);
}

/**
 * Helper to click button by text
 */
export async function clickButtonByText(page: Page, text: string) {
    await page.click(`button:has-text("${text}"), a[role="button"]:has-text("${text}")`);
}

/**
 * Helper to wait for toast notification
 */
export async function waitForToast(page: Page, expectedText?: string) {
    const toast = page.locator('[role="alert"], .toast, [class*="toast"]').first();
    await toast.waitFor({ state: 'visible', timeout: 5000 });

    if (expectedText) {
        await expect(toast).toContainText(expectedText);
    }

    return toast;
}

/**
 * Helper to check loading state
 */
export async function expectLoadingState(page: Page) {
    const loader = page.locator('[aria-label="Loading"], [role="progressbar"], .loading, [class*="loading"], [class*="spinner"]').first();
    await expect(loader).toBeVisible();
}

/**
 * Helper to wait for loading to finish
 */
export async function waitForLoadingToFinish(page: Page) {
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(async () => {
        // Some pages keep live polling sockets open; fallback to a less strict readiness state.
        await page.waitForLoadState('domcontentloaded');
    });
    const loader = page.locator('[aria-label="Loading"], [role="progressbar"], .loading, [class*="loading"], [class*="spinner"]').first();
    await loader.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {
        // Ignore if loader doesn't exist
    });
}
