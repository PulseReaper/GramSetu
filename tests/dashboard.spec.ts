import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Dashboard drill-down', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
  })

  test('state -> Khordha -> Jatni -> GP -> Chhanaghar -> household', async ({ page }) => {
    // Ensure we're on dashboard
    await expect(page.getByText(/Good morning/i)).toBeVisible()

    // Click on Khordha district in the map or table
    // The district table has a button with the district name
    const khordhaButton = page.locator('button.district-link:has-text("Khordha")').first()
    await khordhaButton.click()

    // Should show block selection
    await expect(page.getByText(/Jatni/i).first()).toBeVisible()

    // Drill into Jatni block
    const jatniRow = page.locator('.location-list button:has-text("Jatni")').first()
    await jatniRow.click()

    // Should show GP selection
    await expect(page.getByText(/Gram Panchayat/i).first()).toBeVisible()

    // Drill into GP
    const gpRow = page.locator('.location-list button').first()
    await gpRow.click()

    // Should show village selection
    await expect(page.getByText(/Chhanaghar/i).first()).toBeVisible()

    // Drill into Chhanaghar village
    const villageRow = page.locator('.location-list button:has-text("Chhanaghar")').first()
    await villageRow.click()

    // Should show household register table
    await expect(page.locator('table.data-table').first()).toBeVisible()
    await expect(page.getByText(/Household/i).first()).toBeVisible()

    // Open first household
    const firstHousehold = page.locator('table.data-table tbody tr td a').first()
    await expect(firstHousehold).toBeVisible()
    const householdName = await firstHousehold.textContent() || ''
    await firstHousehold.click()

    // Should be on household detail page
    await expect(page).toHaveURL(/\/households\/HH-/)
    await expect(page.getByText(householdName.trim()).first()).toBeVisible()
  })
})
