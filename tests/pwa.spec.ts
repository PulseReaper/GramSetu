import { test, expect } from '@playwright/test'
import { loginAsRole } from './helpers'

test.describe('PWA offline behaviour', () => {
  test('dashboard and water module survive network-offline after SW caches shell', async ({ browser }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    const consoleErrors: string[] = []
    const failedRequests: string[] = []

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('response', (res) => {
      const status = res.status()
      const url = res.url()
      if (url.startsWith('http://127.0.0.1:3000') && status >= 400) {
        failedRequests.push(`${status} ${url}`)
      }
    })
    page.on('requestfailed', (req) => {
      const url = req.url()
      if (url.startsWith('http://127.0.0.1:3000')) {
        failedRequests.push(`FAILED ${url}`)
      }
    })

    // 1. Online visit — log in and let SW install
    await page.goto('http://127.0.0.1:3000/login')
    await loginAsRole(page, 'Super Admin')
    await expect(page.getByText(/Good morning/i)).toBeVisible()

    // Wait for service worker registration AND controller
    await page.waitForFunction(() => {
      return navigator.serviceWorker?.ready != null && navigator.serviceWorker?.controller != null
    }, { timeout: 10000 })

    // 2. Cut network
    await context.setOffline(true)

    // 3. Hard reload dashboard (simulate returning user offline)
    await page.goto('http://127.0.0.1:3000/dashboard')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/Good morning/i)).toBeVisible()
    await expect(page.getByRole('navigation')).toBeVisible()

    // 4. FIRST-TIME navigate to water while offline (lazy route, not pre-visited)
    await page.goto('http://127.0.0.1:3000/modules/water')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/Source register & household alerts/i)).toBeVisible()

    // 5. Manifest and icons must be retrievable from SW cache while offline
    const manifestOk = await page.evaluate(async () => {
      const res = await fetch('/manifest.webmanifest')
      return res.status === 200 && res.headers.get('content-type')?.includes('json')
    })
    expect(manifestOk).toBe(true)

    const icon192Ok = await page.evaluate(async () => {
      const res = await fetch('/icons/icon-192.png')
      return res.status === 200
    })
    expect(icon192Ok).toBe(true)

    const icon512Ok = await page.evaluate(async () => {
      const res = await fetch('/icons/icon-512.png')
      return res.status === 200
    })
    expect(icon512Ok).toBe(true)

    // 6. Release gates
    expect(consoleErrors).toHaveLength(0)
    expect(failedRequests).toHaveLength(0)

    await context.close()
  })
})
