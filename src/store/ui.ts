import { create } from "zustand";
import { languageOptions, type LanguageCode } from "../i18n";
import {
  applyTheme,
  getStoredTheme,
  resolveTheme,
  THEME_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "../lib/theme";

const LANGUAGE_KEY = "gramsetu-language-v1";

function initialLanguage(): LanguageCode {
  const stored = localStorage.getItem(LANGUAGE_KEY);
  return languageOptions.some((option) => option.code === stored) ? stored as LanguageCode : "or";
}

interface UiState {
  language: LanguageCode;
  demoOffline: boolean;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setLanguage: (language: LanguageCode) => void;
  setDemoOffline: (offline: boolean) => void;
  setTheme: (theme: ThemePreference) => void;
}

const initialTheme = getStoredTheme();

export const useUiStore = create<UiState>((set) => ({
  language: initialLanguage(),
  demoOffline: false,
  theme: initialTheme,
  resolvedTheme: resolveTheme(initialTheme),
  setLanguage: (language) => {
    localStorage.setItem(LANGUAGE_KEY, language);
    set({ language });
  },
  setDemoOffline: (demoOffline) => set({ demoOffline }),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // The selected theme still applies for this session when storage is blocked.
    }
    set({ theme, resolvedTheme: applyTheme(theme) });
  },
}));
