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
    const dialog = page.getByRole('dialog', { name: 'Register a household' })
    await dialog.getByLabel('Head of household').fill(headName)
    await dialog.getByLabel('Mobile number').fill('9876543210')
    await dialog.getByLabel('Date of birth').fill('1990-05-12')
    await dialog.getByRole('combobox', { name: 'Sex', exact: true }).selectOption('female')
    await dialog.getByRole('combobox', { name: 'District', exact: true }).selectOption('362')
    await dialog.getByRole('combobox', { name: 'Block', exact: true }).selectOption('3463')
    await dialog.getByRole('combobox', { name: 'Gram Panchayat', exact: true }).selectOption('119652')
    await dialog.getByRole('combobox', { name: 'Village', exact: true }).selectOption('408863')
    await dialog.getByRole('combobox', { name: /Drinking-water source/ }).selectOption({ index: 1 })
    await dialog.getByLabel('Skills').fill('Agriculture, Tailoring')
    await dialog.getByRole('checkbox').check()
    await dialog.getByRole('button', { name: /Create shared record/i }).click()

    await expect(page).toHaveURL(/\/households\/[0-9a-f-]+/)
    await expect(page.getByRole('heading', { name: headName, level: 1 })).toBeVisible()
    await expect(page.locator('.eyebrow').first()).toContainText('HH-408863-')
    await expect(page.locator('.eyebrow').first()).not.toContainText('DEMO')
    const householdId = page.url().split('/').pop()
    await expect.poll(async () => {
      const response = await page.request.get(`/api/households/${householdId}`)
      const detail = await response.json()
      return detail.pendingEvents + detail.events.filter((event: { type: string }) => event.type === 'HouseholdRegistered').length
    }).toBeGreaterThan(0)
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
