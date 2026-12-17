import { test, expect } from '@playwright/test'
import { collectConsoleErrors, collectFailedRequests, loginAsRole, resetApp } from './helpers'

const THEME_KEY = 'gramsetu-theme-v1'

async function useDarkTheme(page: import('@playwright/test').Page) {
  await page.evaluate((key) => localStorage.setItem(key, 'dark'), THEME_KEY)
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
}

test.describe('Demo experience', () => {
  test('theme applies on login, persists through authentication, and returns to system', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await resetApp(page)
    await useDarkTheme(page)

    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(5, 8, 16)')
    await expect(page.locator('.login-card')).toHaveCSS('background-color', 'rgb(12, 18, 32)')
    await expect(page.getByRole('button', { name: /Theme: Dark\. Switch to System/i })).toBeVisible()

    await loginAsRole(page, 'Super Admin')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByRole('button', { name: /Theme: Dark\. Switch to System/i }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY)).toBe('system')

    await page.reload({ waitUntil: 'networkidle' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'system')
  })

  test('dark dashboard renders live counts, two charts, and all 30 district paths without runtime errors', async ({ page }) => {
    const consoleErrors = await collectConsoleErrors(page)
    const failedRequests = await collectFailedRequests(page)
    await resetApp(page)
    await useDarkTheme(page)
    await loginAsRole(page, 'Super Admin')
    const liveMetrics = await page.evaluate(async () => {
      const response = await fetch('/api/dashboard?limit=50')
      if (!response.ok) throw new Error(`Dashboard read failed: ${response.status}`)
      const body = await response.json() as { metrics: { households: number; unsafeWaterSources: number } }
      return body.metrics
    })
    expect(liveMetrics.households).toBeGreaterThanOrEqual(240)

    await expect(page.locator('.kpi-item').filter({ hasText: 'Households' }).first()).toContainText(liveMetrics.households.toLocaleString('en-IN'))
    const desktopKpiRows = await page.locator('.kpi-strip .kpi-item').evaluateAll((items) =>
      new Set(items.map((item) => Math.round(item.getBoundingClientRect().top))).size,
    )
    expect(desktopKpiRows).toBe(1)
    await expect(page.getByRole('heading', { name: 'Location ranking' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Current-scope attention mix' })).toBeVisible()
    await expect(page.locator('.dashboard-analytics .recharts-responsive-container')).toHaveCount(2)
    await expect(page.locator('.odisha-district')).toHaveCount(30)
    await expect(page.locator('.composition-legend li').filter({ hasText: 'Unsafe water sources' })).toContainText(liveMetrics.unsafeWaterSources.toLocaleString('en-IN'))

    await page.getByLabel('Map KPI').selectOption('unsafeWaterSources')
    await expect(page.locator('.dashboard-analytics .panel-header').first()).toContainText('Highest unsafe water sources counts')
    await expect(page.locator('.map-tooltip')).toHaveCount(0)
    await page.locator('.odisha-district').first().focus()
    await expect(page.locator('.map-tooltip')).toBeVisible()

    expect(consoleErrors).toHaveLength(0)
    expect(failedRequests).toHaveLength(0)
  })

  test('integration register shows working foundations and honest adapter requirements', async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
    await page.goto('/integrations')

    await expect(page.getByRole('heading', { name: 'Working services, honest connection boundaries' })).toBeVisible()
    await expect(page.locator('.foundation-status')).toHaveCount(4)
    await expect(page.locator('.connection-status')).toHaveCount(7)
    await expect(page.locator('.connection-status').first()).toHaveText('Authorization required')
    await expect(page.getByText('Not connected', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /test connection/i })).toHaveCount(0)
  })

  test('375px dark dashboard keeps charts and controls within the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await resetApp(page)
    await useDarkTheme(page)
    await loginAsRole(page, 'Super Admin')
    await expect(page.getByRole('heading', { name: 'Location ranking' })).toBeVisible()

    const dimensions = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(dimensions.scroll).toBe(dimensions.client)
    await expect(page.getByRole('button', { name: /Theme: Dark/i })).toBeVisible()
    const toggleBox = await page.getByRole('button', { name: /Theme: Dark/i }).boundingBox()
    expect(toggleBox?.width).toBeGreaterThanOrEqual(44)
    expect(toggleBox?.height).toBeGreaterThanOrEqual(44)
  })
})
