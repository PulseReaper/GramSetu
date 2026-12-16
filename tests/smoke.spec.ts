import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole, collectConsoleErrors, collectFailedRequests } from './helpers'


test.describe('Core smoke gates', () => {
  test('cleared storage lands on login and shows no console errors or failed requests', async ({ page }) => {
    const consoleErrors = await collectConsoleErrors(page)
    const failedRequests = await collectFailedRequests(page)

    await resetApp(page)

    // With cleared storage the app correctly lands on /login
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('button', { name: /Sign in to demo workspace/i })).toBeVisible()
    await expect(page.getByLabel(/Email/i)).toBeVisible()
    await expect(page.getByLabel(/Password/i)).toBeVisible()

    expect(consoleErrors).toHaveLength(0)
    expect(failedRequests).toHaveLength(0)
  })

  test('dashboard loads with KPIs and navigation', async ({ page }) => {
    const consoleErrors = await collectConsoleErrors(page)
    const failedRequests = await collectFailedRequests(page)

    await loginAsRole(page, 'Super Admin')
    await expect(page.getByText(/Good morning/i)).toBeVisible()
    await expect(page.getByRole('navigation')).toBeVisible()
    await expect(page.getByRole('link', { name: /Dashboard/i })).toBeVisible()
    await expect(page.locator('nav a[href="/households"]')).toBeVisible()

    expect(consoleErrors).toHaveLength(0)
    expect(failedRequests).toHaveLength(0)
  })
})
