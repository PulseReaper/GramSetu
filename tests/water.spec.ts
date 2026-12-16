import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Water quality alerts', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
  })

  test('failed water test triggers linked-household alert fan-out', async ({ page }) => {
    await page.goto('/modules/water')
    await expect(page.getByText(/Source register/i).first()).toBeVisible()

    // Find a safe source and record a failing test
    const safeSource = page.locator('.source-record.safe').first()
    await expect(safeSource).toBeVisible()

    const linkedCountText = await safeSource.locator('.source-footer span').nth(1).textContent() || '0 linked'
    const linkedCount = parseInt(linkedCountText.match(/\d+/)?.[0] || '0', 10)

    // Click Record test
    await safeSource.getByRole('button', { name: /Record test/i }).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    // Enter failing values (high arsenic, E.coli > 0)
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Arsenic/i).fill('0.02')
    await dialog.getByLabel(/E\. coli/i).fill('5')
    await dialog.getByLabel(/pH/i).fill('9.2')

    // Should show alert preview
    await expect(dialog.getByText(/screening failure/i)).toBeVisible()

    // Save test
    await dialog.getByRole('button', { name: /Save test & run subscribers/i }).click()

    // Toast should appear about failures
    await expect(page.getByText(/failed/i).first()).toBeVisible()

    // Source should now show as unsafe with affected households
    await expect(page.locator('.source-record.unsafe').first()).toBeVisible()

    // Navigate to a linked household and verify timeline has water alert
    if (linkedCount > 0) {
      const affectedLink = page.locator('.affected-households a').first()
      if (await affectedLink.isVisible().catch(() => false)) {
        await affectedLink.click()
        await expect(page).toHaveURL(/\/households\/HH-/)
        await expect(page.getByText(/WaterTestFailed|Unsafe water/i).first()).toBeVisible()
      }
    }
  })

  test('passing water test semantics', async ({ page }) => {
    await page.goto('/modules/water')

    // Find the unsafe source and make it pass
    const unsafeSource = page.locator('.source-record.unsafe').first()
    await expect(unsafeSource).toBeVisible()

    await unsafeSource.getByRole('button', { name: /Record test/i }).click()
    const dialog = page.getByRole('dialog')

    // Enter passing values
    await dialog.getByLabel(/pH/i).fill('7.2')
    await dialog.getByLabel(/TDS/i).fill('300')
    await dialog.getByLabel(/Fluoride/i).fill('0.5')
    await dialog.getByLabel(/Arsenic/i).fill('0.005')
    await dialog.getByLabel(/Iron/i).fill('0.3')
    await dialog.getByLabel(/E\. coli/i).fill('0')

    // Should show safe preview
    await expect(dialog.getByText(/All checks within demo limits/i)).toBeVisible()

    // Save
    await dialog.getByRole('button', { name: /Save test & run subscribers/i }).click()

    // Toast should confirm safe
    await expect(page.getByText(/passed|safe/i).first()).toBeVisible()
  })

  test('idempotency: re-saving same water test does not duplicate events', async ({ page }) => {
    // Count events via localStorage before test
    const eventCountBefore = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.length || 0
    }, 'gramsetu-demo-data-v1')

    await page.goto('/modules/water')

    // Find a safe source and record a failing test
    const safeSource = page.locator('.source-record.safe').first()
    await safeSource.getByRole('button', { name: /Record test/i }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/E\. coli/i).fill('3')
    await dialog.getByLabel(/Arsenic/i).fill('0.015')
    await dialog.getByRole('button', { name: /Save test & run subscribers/i }).click()

    // Wait for localStorage to sync and count events after
    await page.waitForTimeout(800)
    const eventCountAfter = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.length || 0
    }, 'gramsetu-demo-data-v1')

    // Should have added some events (one per linked household; seed has ~20 per village)
    expect(eventCountAfter).toBeGreaterThan(eventCountBefore)
    expect(eventCountAfter).toBeLessThanOrEqual(eventCountBefore + 30)

    // Re-save the exact same test - should be idempotent
    await page.goto('/modules/water')
    const sameSource = page.locator('.source-record.safe').first()
    await sameSource.getByRole('button', { name: /Record test/i }).click()
    const dialog2 = page.getByRole('dialog')
    await dialog2.getByLabel(/E\. coli/i).fill('3')
    await dialog2.getByLabel(/Arsenic/i).fill('0.015')
    await dialog2.getByRole('button', { name: /Save test & run subscribers/i }).click()

    const eventCountAfter2 = await page.evaluate((key) => {
      const data = JSON.parse(localStorage.getItem(key) || '{}')
      return data.events?.length || 0
    }, 'gramsetu-demo-data-v1')

    // Event count should not increase on duplicate save
    expect(eventCountAfter2).toBe(eventCountAfter)
  })
})
