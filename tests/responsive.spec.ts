import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

async function assertNoOverflow(page: import('@playwright/test').Page) {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth)
  expect(scrollWidth, `scrollWidth(${scrollWidth}) must equal clientWidth(${clientWidth})`).toBe(clientWidth)
}

const viewports = [
  { label: '375px', width: 375, height: 667 },
  { label: '768px', width: 768, height: 1024 },
  { label: '1024px', width: 1024, height: 768 },
  { label: '1440px', width: 1440, height: 900 },
] as const

const pages = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/households', name: 'Households' },
  { path: '/modules/water', name: 'Water' },
] as const

test.describe('Responsive design', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'Super Admin')
  })

  for (const vp of viewports) {
    for (const p of pages) {
      test(`${p.name} at ${vp.label} has exact zero horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await page.goto(p.path)
        await page.waitForLoadState('networkidle')
        await assertNoOverflow(page)
      })
    }
  }

  test('375px mobile nav open/close and focusability', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')

    // Mobile hamburger must be visible
    const menuBtn = page.getByRole('button', { name: /Open navigation/i })
    await expect(menuBtn).toBeVisible()
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'false')

    // Sidebar links must NOT be focusable while closed
    const sidebarLinks = page.locator('#primary-sidebar nav a')
    const closedFocusable = await sidebarLinks.evaluateAll((els) =>
      els.map((el) => window.getComputedStyle(el).visibility !== 'hidden' && el.tabIndex !== -1),
    )
    expect(closedFocusable.some((v) => v)).toBe(false)

    // Open nav
    await menuBtn.click()
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('#primary-sidebar.sidebar-open')).toBeVisible()

    // Sidebar links ARE now focusable/visible
    const openFocusable = await sidebarLinks.evaluateAll((els) =>
      els.map((el) => window.getComputedStyle(el).visibility !== 'hidden'),
    )
    expect(openFocusable.every((v) => v)).toBe(true)

    // Close by clicking a nav link
    await page.locator('#primary-sidebar nav a[href="/dashboard"]').click()
    await expect(page.locator('#primary-sidebar.sidebar-open')).not.toBeVisible()
    await expect(menuBtn).toHaveAttribute('aria-expanded', 'false')
  })

  test('1440px desktop sidebar is always visible and nav links focusable', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')

    // Sidebar should be visible without opening
    await expect(page.locator('#primary-sidebar')).toBeVisible()
    // Hamburger should NOT be visible on desktop
    await expect(page.getByRole('button', { name: /Open navigation/i })).not.toBeVisible()

    // Nav links are visible and focusable
    const sidebarLinks = page.locator('#primary-sidebar nav a')
    const visible = await sidebarLinks.evaluateAll((els) =>
      els.map((el) => window.getComputedStyle(el).visibility !== 'hidden'),
    )
    expect(visible.every((v) => v)).toBe(true)
  })
})
