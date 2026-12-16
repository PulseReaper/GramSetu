import { create } from "zustand";
import { languageOptions, type LanguageCode } from "../i18n";

const LANGUAGE_KEY = "gramsetu-language-v1";

function initialLanguage(): LanguageCode {
  const stored = localStorage.getItem(LANGUAGE_KEY);
  return languageOptions.some((option) => option.code === stored) ? stored as LanguageCode : "or";
}

interface UiState {
  language: LanguageCode;
  demoOffline: boolean;
  setLanguage: (language: LanguageCode) => void;
  setDemoOffline: (offline: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  language: initialLanguage(),
  demoOffline: false,
  setLanguage: (language) => {
    localStorage.setItem(LANGUAGE_KEY, language);
    set({ language });
  },
  setDemoOffline: (demoOffline) => set({ demoOffline }),
}));
