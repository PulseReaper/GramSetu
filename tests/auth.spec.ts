import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole, ROLES } from './helpers'

test.describe('Authentication & roles', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('explicit login with email and password', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/Email/i).fill('admin@gramsetu.demo')
    await page.getByLabel(/Password/i).fill('Demo@123')
    await page.getByRole('button', { name: /Sign in to demo workspace/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByText(/State Programme Admin/i)).toBeVisible()
  })

  test('seven one-click demo accounts and logout', async ({ page }) => {
    for (const { label } of ROLES) {
      await page.goto('/login')
      await page.getByRole('button', { name: new RegExp(label, 'i') }).first().click()
      await expect(page).toHaveURL(/\/dashboard/)
      await expect(page.getByRole('navigation')).toBeVisible()

      // Logout via profile menu (topbar, no need to open mobile nav)
      await page.locator('.profile-trigger').first().click()
      await page.locator('.profile-popover').waitFor({ state: 'visible' })
      // Click the Logout button inside the profile popover specifically
      await page.locator('.profile-popover button', { hasText: /Logout/i }).click()
      await expect(page).toHaveURL(/\/login/)
    }
  })

  test('direct-route role restrictions', async ({ page }) => {
    // Teacher can only access education module
    await loginAsRole(page, 'Teacher')
    await page.goto('/modules/education')
    await expect(page.getByText(/Education/i).first()).toBeVisible()

    // Teacher cannot access admin
    await page.goto('/admin')
    // The AdminGuard redirects to /dashboard when not super_admin
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByText(/Good morning/i)).toBeVisible()

    // Teacher cannot access water module (not in roleModules)
    await page.goto('/modules/water')
    await expect(page.getByText(/This role does not have module access/i)).toBeVisible()
  })

  test('Super Admin view-as-role', async ({ page }) => {
    await loginAsRole(page, 'Super Admin')

    // Open profile menu
    await page.locator('.profile-trigger').first().click()
    await page.locator('.profile-role-select select').first().selectOption('asha')

    // View-as banner appears
    await expect(page.getByText(/Viewing as/i)).toBeVisible()
    await expect(page.locator('.view-as-banner').getByText(/ASHA \/ Field Worker/i)).toBeVisible()

    // Navigation should reflect ASHA role modules
    await expect(page.locator('nav a[href="/modules/water"]')).toBeVisible()
    // Admin link should not be in nav when viewing as ASHA
    await expect(page.locator('nav a[href="/admin"]')).not.toBeVisible()

    // Exit view-as
    await page.getByRole('button', { name: /Exit view as/i }).click()
    await expect(page.getByText(/Viewing as/i)).not.toBeVisible()
    await expect(page.locator('nav a[href="/admin"]')).toBeVisible()
  })
})
