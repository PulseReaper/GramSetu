import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

async function assertNoOverflow(page: import('@playwright/test').Page) {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth)
  expect(scrollWidth, `scrollWidth(${scrollWidth}) must equal clientWidth(${clientWidth})`).toBe(clientWidth)
}

const rtlLanguages = [
  { code: 'ur', name: 'Urdu' },
  { code: 'sd', name: 'Sindhi' },
  { code: 'ks', name: 'Kashmiri' },
]

test.describe('Internationalisation', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
  })

  for (const { code, name } of rtlLanguages) {
    test(`${code} (${name}) sets document dir=rtl`, async ({ page }) => {
      const langSelect = page.locator('.language-control select').first()
      await langSelect.selectOption(code)

      const dir = await page.evaluate(() => document.documentElement.dir)
      expect(dir).toBe('rtl')

      const lang = await page.evaluate(() => document.documentElement.lang)
      expect(lang).toBe(code)
    })

    test(`${code} (${name}) at 375px has exact zero horizontal overflow`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await page.goto('/dashboard')
      await page.waitForLoadState('networkidle')

      const langSelect = page.locator('.language-control select').first()
      await langSelect.selectOption(code)
      await page.waitForTimeout(300) // allow re-render

      await assertNoOverflow(page)

      // Also verify household detail page
      await page.goto('/households')
      await page.waitForSelector('table.data-table tbody tr')
      await page.locator('table.data-table tbody tr td a').first().click()
      await expect(page).toHaveURL(/\/households\/HH-/)
      await page.waitForTimeout(300)
      await assertNoOverflow(page)
    })
  }

  test('language select available on login page', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel(/Choose another language/i)).toBeVisible()
    await page.getByLabel(/Choose another language/i).selectOption('hi')
    await expect(page.getByText(/हिन्दी/i).first()).toBeVisible()
  })
})
