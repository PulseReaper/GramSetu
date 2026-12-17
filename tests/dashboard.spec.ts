import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Live dashboard drill-down', () => {
  test('state -> Khordha -> Jatni -> Chhanghara GP -> Chhanaghar village', async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
    await expect(page.getByText(/ODISHA STATE|Super Admin/i).first()).toBeVisible()
    await expect(page.locator('.location-list button').first()).toBeVisible()
    await page.locator('.location-list button:has-text("Khordha")').click()
    await expect(page.locator('.location-list button:has-text("Jatni")')).toBeVisible()
    await page.locator('.location-list button:has-text("Jatni")').click()
    await expect(page.locator('.location-list button:has-text("Chhanghara")')).toBeVisible()
    await page.locator('.location-list button:has-text("Chhanghara")').click()
    await expect(page.locator('.location-list button:has-text("Chhanaghar")')).toBeVisible()
    await page.locator('.location-list button:has-text("Chhanaghar")').click()
    await expect(page.locator('.drilldown-panel .empty-state')).toContainText('No child locations')
    await page.getByRole('button', { name: /Household register/i }).click()
    await expect(page.locator('table.data-table tbody tr').first()).toBeVisible()
  })

  test('district officer starts inside Khordha and ASHA starts at assigned villages', async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'District Officer')
    await expect(page.locator('.district-title')).toContainText('Khordha')
    await expect(page.locator('.map-panel')).toHaveCount(0)
    await page.locator('.location-list button:has-text("Jatni")').click()
    await expect(page.locator('.location-list button:has-text("Chhanghara")')).toBeVisible()

    await resetApp(page)
    await loginAsRole(page, 'ASHA Worker')
    await page.goto('/dashboard')
    await expect(page.locator('.district-title')).toContainText('Assigned villages')
    await expect(page.locator('.location-list button')).toHaveCount(1)
    await expect(page.locator('.location-list button')).toContainText('Chhanaghar')
  })

  test('zero-activity districts remain honest and 404/no-access are explicit', async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
    await expect(page.getByText(/Districts with no seeded activity have a real zero value/i)).toBeVisible()
    await page.goto('/dashboard?level=district&code=354')
    await expect(page.locator('.district-title')).toContainText('Odisha')
    await resetApp(page)
    await loginAsRole(page, 'Citizen')
    await page.goto('/dashboard')
    await expect(page.getByText(/403 · NO ACCESS/i)).toBeVisible()
  })
})
