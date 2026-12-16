import { Page, expect } from '@playwright/test'

export const STORAGE_KEY = 'gramsetu-demo-data-v1'
export const SESSION_KEY = 'gramsetu-demo-session-v1'
export const LANGUAGE_KEY = 'gramsetu-language-v1'

export const ROLES = [
  { role: 'super_admin', label: 'Super Admin', email: 'admin@gramsetu.demo' },
  { role: 'district_officer', label: 'District / Block Officer', email: 'district@gramsetu.demo' },
  { role: 'panchayat_officer', label: 'Panchayat Officer', email: 'panchayat@gramsetu.demo' },
  { role: 'doctor', label: 'PHC Doctor', email: 'doctor@gramsetu.demo' },
  { role: 'asha', label: 'ASHA / Field Worker', email: 'asha@gramsetu.demo' },
  { role: 'teacher', label: 'Teacher', email: 'teacher@gramsetu.demo' },
  { role: 'citizen', label: 'Villager / Citizen', email: 'citizen@gramsetu.demo' },
] as const

export async function clearStorage(page: Page) {
  await page.evaluate((keys) => {
    keys.forEach((k) => localStorage.removeItem(k))
  }, [STORAGE_KEY, SESSION_KEY, LANGUAGE_KEY])
}

export async function resetApp(page: Page) {
  await page.goto('/')
  await clearStorage(page)
  // Set English language to avoid Odia default in tests
  await page.evaluate((langKey) => {
    localStorage.setItem(langKey, 'en')
  }, LANGUAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })
}

export async function loginAsRole(page: Page, roleLabel: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: new RegExp(roleLabel, 'i') }).first().click()
  await expect(page).toHaveURL(/\/dashboard/)
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: /Open navigation/i }).first().click()
  await page.getByRole('button', { name: /profile/i }).first().click()
  await page.getByRole('button', { name: /logout/i }).click()
  await expect(page).toHaveURL(/\/login/)
}

export async function collectConsoleErrors(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  return errors
}

export async function collectFailedRequests(page: Page): Promise<string[]> {
  const failed: string[] = []
  page.on('response', (res) => {
    const status = res.status()
    const isSameOrigin = res.url().startsWith(page.url().split('/')[0] + '//' + page.url().split('/')[2])
    if (isSameOrigin && status >= 400) {
      failed.push(`${status} ${res.url()}`)
    }
  })
  return failed
}
