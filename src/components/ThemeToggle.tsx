import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemePreference } from '../lib/theme'
import { useUiStore } from '../store/ui'

const nextTheme: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
}

const preferenceLabel: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
}

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useUiStore()
  const Icon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun
  const next = nextTheme[theme]
  const label = `Theme: ${preferenceLabel[theme]}${theme === 'system' ? ` (${resolvedTheme})` : ''}. Switch to ${preferenceLabel[next]}.`

  return <button className="icon-button theme-toggle" onClick={() => setTheme(next)} aria-label={label} title={label}>
    <Icon size={18} aria-hidden="true" />
  </button>
}
