import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Telemedicine', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('ASHA creates telemedicine packet and doctor replies', async ({ page }) => {
    // ASHA creates a case packet
    await loginAsRole(page, 'ASHA / Field Worker')
    await page.goto('/modules/telemed')
    await expect(page.getByText(/Telemedicine case packets/i)).toBeVisible()

    // Fill new case packet form
    const complaint = `Test fever complaint ${Date.now()}`
    await page.getByLabel(/Chief complaint/i).fill(complaint)
    await page.getByLabel(/Vitals/i).fill('Temp 99.5F, BP 120/80, SpO2 97%')
    await page.getByRole('button', { name: /Queue case packet/i }).click()

    // Should appear in case list
    await expect(page.getByText(complaint)).toBeVisible()
    await expect(page.getByText(/Awaiting doctor/i).first()).toBeVisible()

    // Doctor replies
    await page.goto('/login')
    await loginAsRole(page, 'PHC Doctor')
    await page.goto('/modules/telemed')
    await expect(page.getByText(complaint)).toBeVisible()

    // Find reply textarea for this case
    const caseArticle = page.locator('article', { hasText: complaint }).first()
    await caseArticle.locator('textarea').fill('Take paracetamol 500mg and rest. Return if fever persists beyond 48 hours.')
    await caseArticle.getByRole('button', { name: /Send advice/i }).click()

    // Should show doctor reply
    await expect(caseArticle.getByText(/Take paracetamol/i)).toBeVisible()
    await expect(caseArticle.getByText(/Advice received/i)).toBeVisible()
  })
})
