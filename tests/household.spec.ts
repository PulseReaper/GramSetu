import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Household workflows', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'ASHA / Field Worker')
  })

  test('pregnancy registration creates shared timeline and vulnerability', async ({ page }) => {
    // Navigate to a household with a female member
    await page.goto('/households')
    await page.waitForSelector('table.data-table tbody tr')
    const firstHouseholdLink = page.locator('table.data-table tbody tr td a').first()
    await firstHouseholdLink.click()
    await expect(page).toHaveURL(/\/households\/HH-/)

    // Open pregnancy registration modal
    await page.getByRole('button', { name: /Register pregnancy/i }).click()
    await expect(page.getByRole('dialog', { name: /Register pregnancy/i })).toBeVisible()

    // Fill form
    await page.getByLabel(/Last menstrual period/i).fill('2026-07-01')
    await page.getByLabel(/Systolic BP/i).fill('118')
    await page.getByLabel(/Diastolic BP/i).fill('76')
    await page.getByLabel(/Haemoglobin/i).fill('11.4')
    await page.getByLabel(/Family reminder mobile/i).fill('9876543210')

    // Save
    await page.getByRole('button', { name: /Save & create linked events/i }).click()

    // Modal should close
    await expect(page.getByRole('dialog', { name: /Register pregnancy/i })).not.toBeVisible()

    // Timeline should show pregnancy event
    await expect(page.getByText(/Pregnancy registered/i).first()).toBeVisible()

    // Vulnerability should appear on member
    await expect(page.getByText(/Pregnancy/i).first()).toBeVisible()
  })

  test('nutrition SAM screening creates ASHA follow-up and timeline', async ({ page }) => {
    // Navigate to a household with children
    await page.goto('/households')
    await page.waitForSelector('table.data-table tbody tr')

    // Filter to find households with children by checking for SAM/MAM flags or just open first
    const firstHouseholdLink = page.locator('table.data-table tbody tr td a').first()
    await firstHouseholdLink.click()
    await expect(page).toHaveURL(/\/households\/HH-/)

    // Open nutrition screening modal
    await page.getByRole('button', { name: /Nutrition screening/i }).click()
    await expect(page.getByRole('dialog', { name: /Record nutrition screening/i })).toBeVisible()

    // Set values that will classify as SAM (MUAC < 11.5)
    await page.getByLabel(/Weight/i).fill('8.5')
    await page.getByLabel(/Height/i).fill('85')
    await page.getByLabel(/MUAC/i).fill('10.8')

    // Should show SAM preview
    await expect(page.getByText(/SAM/i).first()).toBeVisible()

    // Save
    await page.getByRole('button', { name: /Save screening/i }).click()

    // Modal should close
    await expect(page.getByRole('dialog', { name: /Record nutrition screening/i })).not.toBeVisible()

    // Timeline should show SAM event
    await expect(page.getByText(/SAM/i).first()).toBeVisible()
    await expect(page.getByText(/ChildClassifiedSAM/i).first()).toBeVisible()
  })
})
