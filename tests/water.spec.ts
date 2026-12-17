import { randomUUID } from 'node:crypto'
import { test, expect, type Locator } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'
import type { WaterListResponse, WaterTestResult } from '../src/modules/water/types'
import type { WaterReadings } from '../src/types'

const safeReadings: WaterReadings = {
  ph: 7.2,
  tds: 300,
  fluoride: 0.5,
  arsenic: 0.005,
  iron: 0.3,
  ecoli: 0,
}

const readingLabels = [
  ['ph', /pH/i],
  ['tds', /TDS/i],
  ['fluoride', /Fluoride/i],
  ['arsenic', /Arsenic/i],
  ['iron', /Iron/i],
  ['ecoli', /E\. coli/i],
] as const

async function openTestDialog(source: Locator, readings: WaterReadings) {
  await source.getByRole('button', { name: /Record test/i }).click()
  const dialog = source.page().getByRole('dialog')
  await expect(dialog).toBeVisible()
  for (const [key, label] of readingLabels) {
    await dialog.getByLabel(label).fill(String(readings[key]))
  }
  return dialog
}

test.describe('Server-backed water quality alerts', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
  })

  test('failed and passing tests persist source status and linked-household fan-out', async ({ page }) => {
    await page.goto('/modules/water')
    await expect(page.getByText(/Source register/i).first()).toBeVisible()

    const safeSource = page.locator('.source-record.safe').first()
    await expect(safeSource).toBeVisible()
    const sourceDescription = await safeSource.locator('.source-title p').textContent() ?? ''
    const sourceCode = sourceDescription.match(/WS-\d+-\d+/)?.[0]
    if (!sourceCode) throw new Error('A seeded water source code was not rendered')
    const linkedCountText = await safeSource.locator('.source-footer span').nth(1).textContent() ?? ''
    const linkedCount = Number.parseInt(linkedCountText.match(/\d+/)?.[0] ?? '0', 10)
    expect(linkedCount).toBeGreaterThan(0)

    const failedDialog = await openTestDialog(safeSource, {
      ...safeReadings,
      ph: 9.2,
      arsenic: 0.02,
      ecoli: 5,
    })
    await expect(failedDialog.getByText(/screening failure/i)).toBeVisible()
    await failedDialog.getByRole('button', { name: /Save test & queue event/i }).click()
    await expect(page.getByText(/Test saved\./).first()).toBeVisible()

    const testedSource = page.locator('article.source-record').filter({ hasText: sourceCode })
    await expect(testedSource).toHaveClass(/unsafe/)
    await expect(testedSource.locator('.affected-households')).toContainText(
      `${linkedCount}/${linkedCount} timeline entries · processed`,
    )

    await testedSource.locator('.affected-households a').first().click()
    await expect(page).toHaveURL(/\/households\/[0-9a-f-]+/i)
    await expect(page.getByText(/WaterTestFailed/i).first()).toBeVisible()

    await page.goto('/modules/water')
    const unsafeSource = page.locator('article.source-record').filter({ hasText: sourceCode })
    const passedDialog = await openTestDialog(unsafeSource, safeReadings)
    await expect(passedDialog.getByText(/All checks within screening limits/i)).toBeVisible()
    await passedDialog.getByRole('button', { name: /Save test & queue event/i }).click()
    await expect(page.getByText(/All screening checks passed\./).first()).toBeVisible()
    await expect(page.locator('article.source-record').filter({ hasText: sourceCode })).toHaveClass(/safe/)

    const response = await page.request.get('/api/water')
    expect(response.ok()).toBeTruthy()
    const payload = await response.json() as WaterListResponse
    const persistedSource = payload.items.find((item) => item.code === sourceCode)
    expect(persistedSource?.status).toBe('safe')
    expect(persistedSource?.latestTest?.passed).toBe(true)
    expect(persistedSource?.latestTest?.outbox?.status).toBe('processed')
    expect(persistedSource?.latestTest?.outbox?.householdTimelineEntries).toBe(linkedCount)
  })

  test('one idempotency key returns the same persisted test and outbox event', async ({ page }) => {
    const listResponse = await page.request.get('/api/water')
    expect(listResponse.ok()).toBeTruthy()
    const list = await listResponse.json() as WaterListResponse
    const source = list.items.find((item) => item.canTest && item.status === 'safe' && item.linkedHouseholdCount > 0)
    expect(source).toBeTruthy()

    const idempotencyKey = `browser-water-${randomUUID()}`
    const input = { waterSourceId: source!.id, readings: safeReadings, idempotencyKey }
    const firstResponse = await page.request.post('/api/water/tests', { data: input })
    expect(firstResponse.status()).toBe(201)
    const first = await firstResponse.json() as WaterTestResult
    expect(first.idempotent).toBe(false)
    expect(first.test.idempotencyKey).toBe(idempotencyKey)
    expect(first.test.outbox?.status).toBe('processed')

    const retryResponse = await page.request.post('/api/water/tests', { data: input })
    expect(retryResponse.status()).toBe(200)
    const retry = await retryResponse.json() as WaterTestResult
    expect(retry.idempotent).toBe(true)
    expect(retry.test.id).toBe(first.test.id)
    expect(retry.test.outbox?.id).toBe(first.test.outbox?.id)
    expect(retry.test.outbox?.householdTimelineEntries).toBe(first.test.outbox?.householdTimelineEntries)

    const rereadResponse = await page.request.get('/api/water')
    const reread = await rereadResponse.json() as WaterListResponse
    expect(reread.recentTests.filter((item) => item.idempotencyKey === idempotencyKey)).toHaveLength(1)
  })
})
