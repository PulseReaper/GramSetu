import { test, expect } from '@playwright/test'
import { resetApp, loginAsRole } from './helpers'

test.describe('Keyboard accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
    await loginAsRole(page, 'ASHA / Field Worker')
  })

  test('Modal initial focus, Tab containment, Escape close, focus restoration', async ({ page }) => {
    await page.goto('/households')
    await page.waitForSelector('table.data-table tbody tr')
    await page.locator('table.data-table tbody tr td a').first().click()
    await expect(page).toHaveURL(/\/households\/HH-/)

    const triggerBtn = page.getByRole('button', { name: /Register pregnancy/i })
    await triggerBtn.focus()
    await triggerBtn.click()

    const dialog = page.getByRole('dialog', { name: /Register pregnancy/i })
    await expect(dialog).toBeVisible()

    // Initial focus should be on a focusable element inside the dialog
    const focusedSelector = await page.evaluate(() => {
      const el = document.activeElement
      if (!el) return null
      // Build a simple selector
      if (el.id) return `#${el.id}`
      if (el.className) return `.${el.className.split(' ').join('.')}`
      return el.tagName
    })
    expect(focusedSelector).toBeTruthy()

    // Verify initial focus is inside dialog
    const initialInside = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      const active = document.activeElement
      return dialog ? dialog.contains(active) : false
    })
    expect(initialInside).toBe(true)

    // Tab through focusable elements and verify containment
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]')
        const active = document.activeElement
        return dialog ? dialog.contains(active) : false
      })
      expect(inside, `Focus escaped dialog on Tab iteration ${i}`).toBe(true)
    }

    // Shift+Tab should also stay inside
    await page.keyboard.press('Shift+Tab')
    const insideShift = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      const active = document.activeElement
      return dialog ? dialog.contains(active) : false
    })
    expect(insideShift, 'Focus escaped dialog on Shift+Tab').toBe(true)

    // Escape closes the dialog
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()

    // Focus should be restored to the trigger button
    const restoredText = await page.evaluate(() => document.activeElement?.textContent)
    expect(restoredText).toContain('Register pregnancy')
  })

  test('HelpDrawer initial focus, Tab containment, Escape close, focus restoration', async ({ page }) => {
    const helpFab = page.locator('.help-fab')
    await helpFab.focus()
    await helpFab.click()

    const drawer = page.getByRole('dialog', { name: /How can we help/i })
    await expect(drawer).toBeVisible()

    // Initial focus inside drawer
    const initialInside = await page.evaluate(() => {
      const drawer = document.querySelector('[role="dialog"][aria-modal="true"]')
      const active = document.activeElement
      return drawer ? drawer.contains(active) : false
    })
    expect(initialInside).toBe(true)

    // Tab containment
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(() => {
        const drawer = document.querySelector('[role="dialog"][aria-modal="true"]')
        const active = document.activeElement
        return drawer ? drawer.contains(active) : false
      })
      expect(inside, `Focus escaped drawer on Tab iteration ${i}`).toBe(true)
    }

    // Shift+Tab containment
    await page.keyboard.press('Shift+Tab')
    const insideShift = await page.evaluate(() => {
      const drawer = document.querySelector('[role="dialog"][aria-modal="true"]')
      const active = document.activeElement
      return drawer ? drawer.contains(active) : false
    })
    expect(insideShift, 'Focus escaped drawer on Shift+Tab').toBe(true)

    // Escape closes
    await page.keyboard.press('Escape')
    await expect(drawer).not.toBeVisible()

    // Focus restored to help FAB
    const restoredText = await page.evaluate(() => document.activeElement?.textContent)
    expect(restoredText).toContain('Help')
  })
})
