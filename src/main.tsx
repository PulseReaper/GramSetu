import "@/lib/logger";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-700.css'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/noto-sans-oriya/oriya-400.css'
import '@fontsource/noto-sans-oriya/oriya-500.css'
import '@fontsource/noto-sans-oriya/oriya-600.css'
import '@fontsource/noto-sans-oriya/oriya-700.css'
import '@fontsource/noto-sans-ol-chiki/ol-chiki-400.css'
import '@fontsource/noto-sans-ol-chiki/ol-chiki-600.css'
import './index.css'
import { TRPCProvider } from "@/providers/trpc"
import App from './App.tsx'
import { startOfflineQueue } from './lib/offline-queue'
import { initialiseTheme } from './lib/theme'
import { useUiStore } from './store/ui'

initialiseTheme((theme, resolvedTheme) => useUiStore.setState({ theme, resolvedTheme }))
startOfflineQueue()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app remains usable online if service-worker registration is unavailable.
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <TRPCProvider>
        <App />
      </TRPCProvider>
    </BrowserRouter>
  </StrictMode>,
)
