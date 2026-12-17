import { Page, expect } from '@playwright/test'

export const LANGUAGE_KEY = 'gramsetu-language-v1'
export const DEMO_PASSWORD = 'GramSetu2027!'

export const ROLES = [
  { role: 'super_admin', label: 'Super Admin', email: 'super.admin@gramsetu.example', home: /\/dashboard/ },
  { role: 'district_officer', label: 'District Officer', email: 'district@gramsetu.example', home: /\/dashboard/ },
  { role: 'block_officer', label: 'Block Officer', email: 'block@gramsetu.example', home: /\/dashboard/ },
  { role: 'panchayat_officer', label: 'Panchayat Officer', email: 'panchayat@gramsetu.example', home: /\/dashboard/ },
  { role: 'doctor', label: 'PHC Doctor', email: 'doctor@gramsetu.example', home: /\/dashboard/ },
  { role: 'asha', label: 'ASHA Worker', email: 'asha@gramsetu.example', home: /\/households/ },
  { role: 'teacher', label: 'Teacher', email: 'teacher@gramsetu.example', home: /\/dashboard/ },
  { role: 'citizen', label: 'Citizen', email: 'citizen@gramsetu.example', home: /\/households\// },
] as const

export async function resetApp(page: Page) {
  await page.goto('/login')
  await page.context().clearCookies()
  await page.evaluate((languageKey) => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem(languageKey, 'en')
  }, LANGUAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })
}

export async function loginAsRole(page: Page, roleLabel: string) {
  await page.goto('/login')
  await page.locator('.demo-accounts summary').click()
  await page.getByRole('button', { name: new RegExp(roleLabel, 'i') }).first().click()
  await expect(page).not.toHaveURL(/\/login/)
  await expect(page.locator('.profile-trigger')).toBeVisible()
}

export async function logout(page: Page) {
  await page.locator('.profile-trigger').click()
  await page.locator('.profile-popover button', { hasText: /logout/i }).click()
  await expect(page).toHaveURL(/\/login/)
}

export async function collectConsoleErrors(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('console', (msg) => {
    const expectedAnonymousSessionCheck = msg.location().url.endsWith('/api/auth/me') && msg.text().includes('401')
    if (msg.type() === 'error' && !expectedAnonymousSessionCheck) errors.push(msg.text())
  })
  return errors
}

export async function collectFailedRequests(page: Page): Promise<string[]> {
  const failed: string[] = []
  page.on('response', (res) => {
    const url = new URL(res.url())
    const expectedAnonymousSessionCheck = url.pathname === '/api/auth/me' && res.status() === 401
    if (url.origin === 'http://127.0.0.1:3000' && res.status() >= 400 && !expectedAnonymousSessionCheck) failed.push(`${res.status()} ${res.url()}`)
  })
  return failed
}
