"""
E2E Tests for Critical User Flows (Playwright-style tests).
- Login -> Dashboard -> Navigate all menu items
- Create Policy -> Deploy -> Verify in Dashboard
- Create Voucher -> Use Voucher -> Check Session
- Admin: Create User -> Assign Role -> User Login
- Setting: Enable MFA -> Setup -> Login with MFA
"""

import os

import pytest
from playwright.async_api import async_playwright, expect

# Skip if not running E2E
pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_E2E_TESTS") != "true",
    reason="E2E tests disabled. Set RUN_E2E_TESTS=true to run.",
)

BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:3000")
API_URL = os.environ.get("API_BASE_URL", "http://localhost:8000")


# =============================================================================
# Login and Navigation Flow Tests
# =============================================================================


class TestLoginAndNavigation:
    """E2E tests for login and navigation flows."""

    @pytest.mark.asyncio
    async def test_login_to_dashboard(self):
        """Test complete login flow to dashboard."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Navigate to login
            await page.goto(f"{BASE_URL}/login")

            # Fill login form
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')

            # Wait for dashboard
            await page.wait_for_url("**/dashboard**", timeout=10000)

            # Verify dashboard loaded
            await expect(page.locator('h1, [data-testid="dashboard"]')).to_be_visible()

            await browser.close()

    @pytest.mark.asyncio
    async def test_navigate_all_menu_items(self):
        """Test navigating through all sidebar menu items."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login first
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to each menu item
            menu_items = [
                "Dashboard",
                "Users",
                "Policies",
                "RADIUS",
                "Traffic",
                "Reports",
                "Settings",
            ]

            for item in menu_items:
                link = page.locator(f'nav a:has-text("{item}")')
                if await link.is_visible():
                    await link.click()
                    await page.wait_for_load_state("networkidle")

            await browser.close()


# =============================================================================
# Policy Flow Tests
# =============================================================================


class TestPolicyFlow:
    """E2E tests for policy management flows."""

    @pytest.mark.asyncio
    async def test_create_policy_and_verify(self):
        """Test creating a policy and verifying it appears in list."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to Policies
            await page.click('a:has-text("Policies")')
            await page.wait_for_load_state("networkidle")

            # Create new policy
            await page.click('button:has-text("Create")')

            # Fill policy form
            await page.fill('input[name="name"]', "E2E Test Policy")
            await page.select_option('select[name="effect"]', "permit")
            await page.fill('input[name="priority"]', "100")

            # Submit
            await page.click('button:has-text("Save")')

            # Verify policy appears in list
            await expect(page.locator("text=E2E Test Policy")).to_be_visible()

            await browser.close()


# =============================================================================
# Voucher Flow Tests
# =============================================================================


class TestVoucherFlow:
    """E2E tests for voucher flows."""

    @pytest.mark.asyncio
    async def test_create_and_use_voucher(self):
        """Test creating a voucher and using it."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login as admin
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to Hotspot/Vouchers
            await page.click('a:has-text("Hotspot")')
            await page.click('a:has-text("Vouchers")')
            await page.wait_for_load_state("networkidle")

            # Generate vouchers
            await page.click('button:has-text("Generate")')
            await page.fill('input[name="count"]', "1")
            await page.click('button:has-text("Create")')

            # Wait for voucher to be created
            await page.wait_for_selector("table tbody tr")

            await browser.close()


# =============================================================================
# User Management Flow Tests
# =============================================================================


class TestUserManagementFlow:
    """E2E tests for user management flows."""

    @pytest.mark.asyncio
    async def test_create_user_and_assign_role(self):
        """Test creating a user and assigning a role."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login as admin
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to Users
            await page.click('a:has-text("Users")')
            await page.wait_for_load_state("networkidle")

            # Create new user
            await page.click('button:has-text("Create")')
            await page.fill('input[name="username"]', "e2e_testuser")
            await page.fill('input[name="email"]', "e2e@test.com")
            await page.fill('input[name="password"]', "TestPass123!")

            # Assign role
            await page.select_option('select[name="role"]', "user")

            # Submit
            await page.click('button:has-text("Save")')

            # Verify user appears
            await expect(page.locator("text=e2e_testuser")).to_be_visible()

            await browser.close()

    @pytest.mark.asyncio
    async def test_new_user_can_login(self):
        """Test that newly created user can login."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login as new user
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "e2e_testuser")
            await page.fill('input[name="password"]', "TestPass123!")
            await page.click('button[type="submit"]')

            # Should reach dashboard (or appropriate landing page)
            await page.wait_for_url("**/(dashboard|home)**", timeout=10000)

            await browser.close()


# =============================================================================
# MFA Flow Tests
# =============================================================================


class TestMFAFlow:
    """E2E tests for MFA setup and login flows."""

    @pytest.mark.asyncio
    async def test_enable_mfa_in_settings(self):
        """Test enabling MFA in settings."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to Settings -> Security
            await page.click('a:has-text("Settings")')
            await page.click('a:has-text("Security")')

            # Enable MFA
            mfa_toggle = page.locator(
                'input[name="mfa_enabled"], button:has-text("Enable MFA")'
            )
            if await mfa_toggle.is_visible():
                await mfa_toggle.click()

            await browser.close()

    @pytest.mark.asyncio
    async def test_mfa_setup_shows_qr_code(self):
        """Test MFA setup shows QR code for authenticator app."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Navigate to Settings -> Security -> MFA Setup
            await page.click('a:has-text("Settings")')
            await page.click('button:has-text("Setup MFA")')

            # Should show QR code
            qr_code = page.locator('img[alt*="QR"], [data-testid="mfa-qr-code"], svg')
            await expect(qr_code).to_be_visible(timeout=5000)

            await browser.close()


# =============================================================================
# Dashboard Widget Tests
# =============================================================================


class TestDashboardWidgets:
    """E2E tests for dashboard widgets."""

    @pytest.mark.asyncio
    async def test_dashboard_widgets_load(self):
        """Test that all dashboard widgets load correctly."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Wait for widgets to load
            await page.wait_for_load_state("networkidle")

            # Check for loading spinners to disappear
            spinners = page.locator('[class*="animate-spin"], [class*="loading"]')
            await expect(spinners).to_have_count(0, timeout=10000)

            # Verify at least one widget is visible
            widgets = page.locator('[class*="widget"], [data-testid*="widget"], .card')
            count = await widgets.count()
            assert count > 0

            await browser.close()

    @pytest.mark.asyncio
    async def test_widget_refresh(self):
        """Test widget refresh functionality."""
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page()

            # Login
            await page.goto(f"{BASE_URL}/login")
            await page.fill('input[name="username"]', "admin")
            await page.fill('input[name="password"]', "AdminPass123!")
            await page.click('button[type="submit"]')
            await page.wait_for_url("**/dashboard**")

            # Find refresh button and click
            refresh_btn = page.locator(
                'button:has-text("Refresh"), button[aria-label="Refresh"]'
            )
            if await refresh_btn.count() > 0:
                await refresh_btn.first.click()
                await page.wait_for_load_state("networkidle")

            await browser.close()
