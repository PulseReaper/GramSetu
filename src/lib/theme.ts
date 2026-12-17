export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'gramsetu-theme-v1'

export function getStoredTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
  } catch {
    return 'system'
  }
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference !== 'system') return preference
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.dataset.themePreference = preference
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#050810' : '#1F5F3F')
  return resolved
}

export function initialiseTheme(onChange: (preference: ThemePreference, resolved: ResolvedTheme) => void): void {
  const preference = getStoredTheme()
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const update = () => {
    const current = getStoredTheme()
    onChange(current, applyTheme(current))
  }
  onChange(preference, applyTheme(preference))
  media?.addEventListener('change', update)
}
