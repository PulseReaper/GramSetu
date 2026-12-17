import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole, logout } from './helpers'

async function startPacket(page: import('@playwright/test').Page, complaint: string) {
  await page.goto('/modules/telemed')
  await expect(page.getByRole('heading', { name: 'Telemedicine case packets', level: 1 })).toBeVisible()
  const patient = page.getByRole('combobox', { name: 'Patient', exact: true })
  await expect(patient).toBeEnabled({ timeout: 10000 })
  await expect(patient).not.toHaveValue('')
  await page.getByLabel(/Chief complaint/i).fill(complaint)
  await page.getByLabel(/Vitals/i).fill('Temp 99.5F, BP 120/80, SpO2 97%')
}

test.describe('Telemedicine', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('ASHA packet persists across roles and doctor advice returns to ASHA', async ({ page }) => {
    const complaint = `Persistent fever integration ${Date.now()}`
    const advice = 'Take paracetamol 500mg and rest. Return if fever persists beyond 48 hours.'
    await loginAsRole(page, 'ASHA Worker')
    await startPacket(page, complaint)
    await page.getByLabel(/Request a callback/i).check()
    await page.getByRole('button', { name: /Save case packet/i }).click()

    const ashaCase = page.locator('article', { hasText: complaint }).first()
    await expect(ashaCase).toBeVisible()
    await expect(ashaCase.getByText('Awaiting doctor', { exact: true })).toBeVisible()
    await expect(ashaCase.getByText('Callback requested', { exact: true })).toBeVisible()
    const ashaResponse = await page.request.get('/api/telemedicine?limit=50')
    expect(ashaResponse.ok()).toBeTruthy()
    const ashaPayload = await ashaResponse.json()
    const created = ashaPayload.items.find((item: { chiefComplaint: string }) => item.chiefComplaint === complaint)
    expect(created).toMatchObject({ status: 'awaiting_doctor', callbackRequested: true, messages: [] })

    await logout(page)
    await loginAsRole(page, 'PHC Doctor')
    await page.goto('/modules/telemed')
    const doctorCase = page.locator('article', { hasText: complaint }).first()
    await expect(doctorCase).toBeVisible()
    await doctorCase.getByLabel(/Reply to/i).fill(advice)
    await doctorCase.getByRole('button', { name: /Send advice/i }).click()
    await expect(doctorCase.getByText(advice)).toBeVisible()
    await expect(doctorCase.getByText('Advice received', { exact: true })).toBeVisible()

    const doctorResponse = await page.request.get('/api/telemedicine?limit=50')
    const doctorPayload = await doctorResponse.json()
    const reviewed = doctorPayload.items.find((item: { id: string }) => item.id === created.id)
    expect(reviewed.status).toBe('advice_received')
    expect(reviewed.messages).toHaveLength(1)
    expect(reviewed.messages[0].body).toBe(advice)

    await logout(page)
    await loginAsRole(page, 'ASHA Worker')
    await page.goto('/modules/telemed')
    const returnedCase = page.locator('article', { hasText: complaint }).first()
    await expect(returnedCase.getByText(advice)).toBeVisible()
    await expect(returnedCase.getByText('Advice received', { exact: true })).toBeVisible()
    await expect(returnedCase.getByRole('button', { name: /Send advice/i })).toHaveCount(0)
  })

  test('offline packet queues without appearing saved and syncs exactly once', async ({ page }) => {
    const complaint = `Offline telemedicine packet ${Date.now()}`
    await loginAsRole(page, 'ASHA Worker')
    await startPacket(page, complaint)
    await page.route('**/api/telemedicine', async (route) => {
      if (route.request().method() === 'POST') await route.abort('failed')
      else await route.continue()
    })
    await page.getByRole('button', { name: /Save case packet/i }).click()
    await expect(page.getByText(/Case packet queued on this device/i).first()).toBeVisible()
    await expect(page.locator('.offline-banner')).toContainText('1 pending server write')
    await expect(page.getByText(complaint)).toHaveCount(0)

    await page.unroute('**/api/telemedicine')
    await page.getByRole('button', { name: 'Sync now', exact: true }).click()
    await expect(page.getByText(/1 queued write acknowledged by the server/i)).toBeVisible()
    await expect(page.locator('.offline-banner')).toHaveCount(0)
    await expect(page.getByText(complaint)).toBeVisible()
    const response = await page.request.get('/api/telemedicine?limit=50')
    expect(response.ok()).toBeTruthy()
    const payload = await response.json()
    expect(payload.items.filter((item: { chiefComplaint: string }) => item.chiefComplaint === complaint)).toHaveLength(1)
  })
})
