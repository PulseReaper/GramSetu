import path from 'path'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { inspectAttr } from 'kimi-plugin-inspect-react'

const PRODUCTION_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'"

async function injectServiceWorkerAssets() {
  const distDir = path.resolve(__dirname, 'dist')
  const assetsDir = path.join(distDir, 'assets')
  const assetFiles = (await readdir(assetsDir)).filter((file) => !file.endsWith('.map')).sort()
  const hash = createHash('sha256')
  for (const file of assetFiles) {
    hash.update(file)
    hash.update(await readFile(path.join(assetsDir, file)))
  }
  const buildId = hash.digest('hex').slice(0, 16)
  const assets = assetFiles.map((file) => `/assets/${file}`)
  const swPath = path.join(distDir, 'sw.js')
  const source = await readFile(swPath, 'utf8')
  const output = source
    .replace('__GRAMSETU_BUILD_ID__', buildId)
    .replace('__GRAMSETU_BUILD_ASSETS__', JSON.stringify(assets))
  await writeFile(swPath, output)
}

export default defineConfig(({ command }) => ({
  base: '/',
  plugins: [
    ...(command === 'serve' ? [inspectAttr()] : []),
    react(),
    {
      name: 'gramsetu-production-hardening',
      transformIndexHtml(html) {
        return command === 'build'
          ? html.replace('<!-- PRODUCTION_CSP -->', `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`)
          : html.replace('<!-- PRODUCTION_CSP -->', '')
      },
      closeBundle() {
        return command === 'build' ? injectServiceWorkerAssets() : undefined
      },
    },
  ],
  server: { port: 3000 },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { charts: ['recharts'] },
      },
    },
  },
}))
