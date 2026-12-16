import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole, LANGUAGE_KEY } from './helpers'

test.describe('Server-backed household workflows', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'ASHA Worker')
  })

  test('list, scoped summary, and linked detail come from the API', async ({ page }) => {
    await page.goto('/households')
    await expect(page.locator('.household-summary-row > div').first()).not.toContainText('—')
    await expect(page.locator('table.data-table tbody tr').first()).toBeVisible()
    await expect(page.locator('table.data-table tbody tr')).toHaveCount(10)
    await page.locator('table.data-table tbody tr td a').first().click()
    await expect(page).toHaveURL(/\/households\/[0-9a-f-]+/)
    await expect(page.getByText(/Family & vulnerability register/i)).toBeVisible()
    await expect(page.getByText(/Household details/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /Register pregnancy/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Nutrition screening/i })).toHaveCount(0)
  })

  test('registration saves a real LGD household, member, water link, and outbox event', async ({ page }) => {
    const headName = `Browser Test ${Date.now()}`
    await page.goto('/households')
    await page.getByRole('button', { name: /Register household/i }).click()
    await page.getByLabel('Head of household').fill(headName)
    await page.getByLabel('Mobile number').fill('9876543210')
    await page.getByLabel('Date of birth').fill('1990-05-12')
    await page.locator('label.field').filter({ hasText: 'Sex' }).locator('select').selectOption('female')
    await page.locator('label.field').filter({ hasText: 'District' }).locator('select').selectOption('362')
    await page.locator('label.field').filter({ hasText: 'Block' }).locator('select').selectOption('3463')
    await page.locator('label.field').filter({ hasText: 'Gram Panchayat' }).locator('select').selectOption('119652')
    await page.locator('label.field').filter({ hasText: 'Village' }).locator('select').selectOption('408863')
    await page.locator('label.field').filter({ hasText: 'Drinking-water source' }).locator('select').selectOption({ index: 1 })
    await page.getByLabel('Skills').fill('Agriculture, Tailoring')
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: /Create shared record/i }).click()

    await expect(page).toHaveURL(/\/households\/[0-9a-f-]+/)
    await expect(page.getByRole('heading', { name: headName })).toBeVisible()
    await expect(page.locator('.eyebrow').first()).toContainText('HH-408863-')
    await expect(page.locator('.eyebrow').first()).not.toContainText('DEMO')
    await expect(page.getByText(/1 events awaiting processing/i)).toBeVisible()
    await expect(page.getByText(/Registration is queued for timeline processing/i)).toBeVisible()
    const keys = await page.evaluate(() => Object.keys(localStorage))
    expect(keys).toEqual([LANGUAGE_KEY])
  })

  test('citizen cannot open a household outside their own link', async ({ page }) => {
    await page.goto('/households')
    const response = await page.request.get('/api/households?limit=50')
    expect(response.ok()).toBeTruthy()
    const payload = await response.json()
    await resetApp(page)
    await loginAsRole(page, 'Citizen')
    const me = await (await page.request.get('/api/auth/me')).json()
    const other = payload.items.find((item: { id: string }) => item.id !== me.user.householdId)
    expect(other).toBeTruthy()
    await page.goto(`/households/${other.id}`)
    await expect(page.getByText(/No access to this household|403 · NO ACCESS/i)).toBeVisible()
  })
})
