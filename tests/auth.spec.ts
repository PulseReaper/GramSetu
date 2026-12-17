import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole, logout, ROLES, DEMO_PASSWORD, LANGUAGE_KEY } from './helpers'

test.describe('Server authentication & role routes', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('explicit password login creates a server session without business storage', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email', { exact: true }).fill('super.admin@gramsetu.example')
    await page.getByLabel('Password', { exact: true }).fill(DEMO_PASSWORD)
    await page.locator('form button[type="submit"]', { hasText: /^Sign in$/ }).click()
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.locator('.profile-copy')).toContainText('Demo Super Admin')
    const keys = await page.evaluate(() => Object.keys(localStorage))
    expect(keys).toEqual([LANGUAGE_KEY])
  })

  test('all eight one-click judge accounts can sign in and logout', async ({ page }) => {
    for (const { label, home } of ROLES) {
      await page.goto('/login')
      await page.locator('.demo-accounts summary').click()
      await page.getByRole('button', { name: new RegExp(label, 'i') }).first().click()
      await expect(page).toHaveURL(home)
      await expect(page.getByRole('navigation')).toBeVisible()
      await logout(page)
    }
  })

  test('demo phone OTP is labelled and creates a citizen session', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Email / phone OTP' }).click()
    await page.getByRole('button', { name: 'Phone', exact: true }).click()
    await page.getByLabel('Registered mobile').fill('9000000008')
    await page.getByRole('button', { name: /Send verification code/i }).click()
    await expect(page.getByText(/Demo mode: no SMS sent/i)).toBeVisible()
    await page.getByLabel('Six-digit OTP').fill('246810')
    await page.getByRole('button', { name: /Verify and continue/i }).click()
    await expect(page).toHaveURL(/\/households\//)
  })

  test('direct routes show no-access and 404 pages instead of silent redirects', async ({ page }) => {
    await loginAsRole(page, 'Teacher')
    await page.goto('/modules/education')
    await expect(page.getByText(/Shared-device classroom/i)).toBeVisible()
    await page.goto('/admin')
    await expect(page.getByText(/403 · NO ACCESS/i)).toBeVisible()
    await page.goto('/modules/water')
    await expect(page.getByText(/403 · NO ACCESS/i)).toBeVisible()
    await page.goto('/integrations')
    await expect(page.getByText(/403 · NO ACCESS/i)).toBeVisible()
    await page.goto('/this-route-does-not-exist')
    await expect(page.getByText(/404 · NOT FOUND/i)).toBeVisible()
  })
})
