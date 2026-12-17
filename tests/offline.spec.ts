import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Offline sync', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'ASHA Worker')
  })

  test('network failure queues locally and reconnect delivers exactly once', async ({ page }) => {
    const description = `Offline sync verification ${Date.now()}`
    await page.goto('/support')
    await expect(page.getByText(/Support desk/i)).toBeVisible()

    await page.route('**/api/support', async (route) => {
      if (route.request().method() === 'POST') await route.abort('failed')
      else await route.continue()
    })
    await page.getByLabel(/Description/i).fill(description)
    await page.getByRole('button', { name: /Create support ticket/i }).click()

    await expect(page.getByText(/Support ticket queued on this device/i)).toBeVisible()
    await expect(page.locator('.offline-banner')).toContainText('1 pending server write')
    await expect(page.getByText(description)).toHaveCount(0)

    await page.unroute('**/api/support')
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(page.locator('.offline-banner')).toHaveCount(0, { timeout: 15000 })

    await page.goto('/support')
    await expect(page.getByText(description)).toBeVisible()
    const response = await page.request.get('/api/support?limit=50')
    expect(response.ok()).toBeTruthy()
    const payload = await response.json()
    expect(payload.items.filter((item: { description: string }) => item.description === description)).toHaveLength(1)
  })

  test('manual sync button delivers a queued ticket without duplication', async ({ page }) => {
    const description = `Manual sync verification ${Date.now()}`
    await page.goto('/support')

    await page.route('**/api/support', async (route) => {
      if (route.request().method() === 'POST') await route.abort('failed')
      else await route.continue()
    })
    await page.getByLabel(/Description/i).fill(description)
    await page.getByRole('button', { name: /Create support ticket/i }).click()
    await expect(page.getByText(/Support ticket queued on this device/i)).toBeVisible()
    await expect(page.locator('.offline-banner')).toContainText('1 pending server write')

    await page.unroute('**/api/support')
    await page.getByRole('button', { name: 'Sync now', exact: true }).click()
    await expect(page.getByText(/1 queued write acknowledged by the server/i)).toBeVisible()
    await expect(page.locator('.offline-banner')).toHaveCount(0)

    await page.goto('/support')
    await expect(page.getByText(description)).toBeVisible()
    const response = await page.request.get('/api/support?limit=50')
    expect(response.ok()).toBeTruthy()
    const payload = await response.json()
    expect(payload.items.filter((item: { description: string }) => item.description === description)).toHaveLength(1)
  })
})
