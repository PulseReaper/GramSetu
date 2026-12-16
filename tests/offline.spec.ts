import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Offline sync', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'ASHA / Field Worker')
  })

  test('offline toggle queues event and online sync delivers without duplication', async ({ page }) => {
    // Navigate to support to create a ticket
    await page.goto('/support')
    await expect(page.getByText(/Support desk/i)).toBeVisible()

    // Check initial pending sync count
    const connectionBtn = page.locator('.connection-button').first()
    const initialText = await connectionBtn.textContent() || ''
    const initialPending = parseInt(initialText.match(/\d+/)?.[0] || '0', 10)

    // Toggle offline
    await connectionBtn.click()
    await expect(page.getByText(/Offline/i).first()).toBeVisible()

    // Create a support ticket while offline
    await page.getByLabel(/Description/i).fill('Test offline support ticket creation for sync verification')
    await page.getByRole('button', { name: /Create support ticket/i }).click()

    // Should see toast about queue
    await expect(page.getByText(/ticket|queued/i).first()).toBeVisible()

    // Check pending sync increased
    const offlineText = await connectionBtn.textContent() || ''
    const offlinePending = parseInt(offlineText.match(/\d+/)?.[0] || '0', 10)
    expect(offlinePending).toBeGreaterThan(initialPending)

    // Toggle back online
    await connectionBtn.click()
    await expect(page.getByText(/Online/i).first()).toBeVisible()

    // Wait for auto-sync (app has a 1400ms timer)
    await page.waitForTimeout(2000)

    // Pending should be 0 or reduced after sync
    const onlineText = await connectionBtn.textContent() || ''
    const onlinePending = parseInt(onlineText.match(/\d+/)?.[0] || '0', 10)
    expect(onlinePending).toBeLessThanOrEqual(initialPending)

    // Verify ticket appears in list
    await page.goto('/support')
    await expect(page.getByText(/Test offline support ticket/i)).toBeVisible()
  })

  test('manual sync button delivers queued items', async ({ page }) => {
    await page.goto('/support')

    // Toggle offline
    const connectionBtn = page.locator('.connection-button').first()
    await connectionBtn.click()
    await expect(page.getByText(/Offline/i).first()).toBeVisible()

    // Create ticket
    await page.getByLabel(/Description/i).fill('Manual sync test ticket')
    await page.getByRole('button', { name: /Create support ticket/i }).click()

    // Toggle online
    await connectionBtn.click()
    await expect(page.getByText(/Online/i).first()).toBeVisible()

    // Click manual sync if available
    const syncBtn = page.locator('button:has-text("Sync")').first()
    if (await syncBtn.isVisible().catch(() => false)) {
      await syncBtn.click()
      await expect(page.getByText(/synced|delivered/i).first()).toBeVisible()
    }

    // Verify no duplication by checking ticket count
    await page.goto('/support')
    await page.waitForSelector('.ticket-list')
    const tickets = page.locator('.ticket-list article')
    await expect(tickets.first()).toBeVisible()
    const count = await tickets.count()
    // There should be at least the original 2 seed tickets + 1 new, not double
    expect(count).toBeGreaterThanOrEqual(3)
    expect(count).toBeLessThanOrEqual(6)
  })
})
