#!/usr/bin/env node
/**
 * GramSetu translation completeness checker.
 * Validates that every language has exactly all base keys and no extras.
 * Exits with non-zero status on any failure.
 */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const translationsPath = resolve(__dirname, '../src/i18n/translations.ts')

const content = readFileSync(translationsPath, 'utf-8')

// ---- Extract base keys from TRANSLATION_KEYS ----
const keysMatch = content.match(/export const TRANSLATION_KEYS = \[([\s\S]*?)\] as const/)
if (!keysMatch) {
  console.error('FAIL: Could not find TRANSLATION_KEYS array')
  process.exit(1)
}

const baseKeys = keysMatch[1]
  .split('\n')
  .flatMap((line) => line.split(','))
  .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
  .filter((s) => s.length > 0)

baseKeys.sort()

// ---- Verify every RTL language used by the document-direction logic ----
const expectedRtlLanguages = ['ur', 'sd', 'ks']
const rtlEntries = new Map(expectedRtlLanguages.map((code) => {
  const entry = content.match(new RegExp(`\\{ code: '${code}',[^}]+\\}`))
  return [code, entry ? /rtl:\s*true/.test(entry[0]) : false]
}))

// ---- Extract each language block and its keys ----
const langBlockRegex = /  ([a-z][a-z0-9]*): \{/g
const langKeys = new Map()
let m

while ((m = langBlockRegex.exec(content)) !== null) {
  const langCode = m[1]
  const startIdx = m.index + m[0].length
  let braceDepth = 1
  let endIdx = startIdx
  while (braceDepth > 0 && endIdx < content.length) {
    const ch = content[endIdx]
    if (ch === '{') braceDepth++
    else if (ch === '}') braceDepth--
    endIdx++
  }
  const block = content.slice(startIdx, endIdx - 1)
  // Extract keys: match `keyName:'...',` or `keyName:"...",` patterns
  const keyRegex = /([a-zA-Z][a-zA-Z0-9]*)\s*:/g
  const keys = []
  let km
  while ((km = keyRegex.exec(block)) !== null) {
    keys.push(km[1])
  }
  langKeys.set(langCode, keys)
}

// ---- Validate ----
let errors = 0
const expectedCount = baseKeys.length

console.log(`Base keys: ${expectedCount}`)
console.log(`Languages found: ${langKeys.size}`)
console.log('')

for (const [langCode, keys] of langKeys) {
  const sortedKeys = [...keys].sort()
  const missing = baseKeys.filter((k) => !keys.includes(k))
  const extra = keys.filter((k) => !baseKeys.includes(k))

  if (missing.length === 0 && extra.length === 0 && keys.length === expectedCount) {
    console.log(`  OK   ${langCode} — ${keys.length} keys`)
  } else {
    errors++
    console.error(`  FAIL ${langCode} — ${keys.length} keys (expected ${expectedCount})`)
    if (missing.length) console.error(`       Missing: ${missing.join(', ')}`)
    if (extra.length) console.error(`       Extra:   ${extra.join(', ')}`)
    if (!missing.length && !extra.length && keys.length !== expectedCount) {
      console.error(`       Count mismatch despite same key set (possible duplicates)`)
    }
  }
}

for (const [code, isRtl] of rtlEntries) {
  if (!isRtl) {
    errors++
    console.error(`  FAIL ${code} — RTL must be true`)
  } else {
    console.log(`  OK   ${code} — RTL is true`)
  }
}

// Check that all expected languages are present
const expectedLangs = new Set([
  'en','or','hi','bn','te','ta','kn','ml','mr','gu','pa','as','ur',
  'sa','sd','ne','mni','brx','doi','ks','kok','mai','sat','spv','hoc','unr','kxu',
])
for (const code of expectedLangs) {
  if (!langKeys.has(code)) {
    errors++
    console.error(`  FAIL ${code} — language block missing`)
  }
}

console.log('')
if (errors > 0) {
  console.error(`Translation check failed with ${errors} error(s).`)
  process.exit(1)
} else {
  console.log(`All ${langKeys.size} languages validated successfully.`)
  process.exit(0)
}
