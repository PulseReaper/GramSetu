# OWASP Top 10 (2021) Review — GramSetu Browser-Local Prototype

**Scope:** `/mnt/agents/output/app` — React + Vite PWA, browser-local storage, no backend.  
**Review type:** Read-only, focused on real issues in a functional browser demo.  
**Date:** 2025-01-18

---

## Executive Summary

This is a well-structured offline-first React prototype with clear demo boundaries, role-based navigation, and explicit mock labels. As expected for a browser-local hackathon/demo build, it has **no production auth, RLS, encryption, or server-side enforcement**. The findings below focus on issues that would matter if this code were deployed or if the prototype leaks sensitive demo data patterns.

**Severities:** Critical / High / Medium / Low / Info

---

## Critical Findings

### C1. Auto-Login as Super Admin on First Visit (A01, A07)
- **File:** `src/store/AppContext.tsx:92`
- **Code:** `if (stored === null) return demoAccounts[0]`
- **Impact:** Any user opening the app for the first time is silently logged in as `super_admin` (State Programme Admin) with full access to all modules, admin controls, and demo data. No authentication gate on first load.
- **Remediation:** Default to `null` (unauthenticated). Force explicit login. If demo convenience is required, gate it behind a URL parameter or a single explicit "Enter demo" button, never automatic.

### C2. Hardcoded Demo Credentials and OTP in Source (A07, A04)
- **Files:** `src/data/accounts.ts:4-10`, `src/pages/Login.tsx:17`, `src/pages/Login.tsx:39`
- **Code:** All passwords = `'Demo@123'`; OTP = `'246810'`; default email/password pre-filled in login form.
- **Impact:** If this repo is published or the build is shared, credentials are trivially extractable from the JS bundle. The pre-filled defaults train users to accept weak/demo credentials.
- **Remediation:** Remove hardcoded credentials from source. Load demo accounts from an environment-specific config that is excluded from public builds. Remove default values from login form inputs. Randomize the demo OTP per session.

---

## High Findings

### H1. Sensitive Health/SOS Data Stored Unencrypted in localStorage (A02, A04)
- **File:** `src/store/AppContext.tsx:28-30`, `:82-98`, `:129-134`
- **Code:** `localStorage.setItem(STORAGE_KEY, JSON.stringify(data))` stores the entire `AppData` object including pregnancy records, nutrition (SAM/MAM), SOS events, telemedicine cases, and complaints.
- **Impact:** Any script running in the origin (including via XSS or malicious browser extension) can read `localStorage` and extract all health and safety data. No encryption at rest.
- **Remediation:** For a production build, encrypt sensitive fields with a user-derived key (e.g., from a real password via PBKDF2) before writing to `localStorage`/`IndexedDB`. At minimum, flag this clearly in the About page and do not claim HIPAA/DPDP compliance.

### H2. Service Worker Caches Responses Without Integrity Checks (A05, A08)
- **File:** `public/sw.js:38-48`
- **Code:**
  ```js
  const network = fetch(request).then(async (response) => {
    if (response.ok) {
      const cache = await caches.open(RUNTIME_CACHE)
      await cache.put(request, response.clone())
    }
    return response
  })
  ```
- **Impact:** Any response from the origin is cached and served to future sessions. If the origin is compromised or a man-in-the-middle attack occurs, poisoned JS/HTML can be persisted in the cache and served offline indefinitely.
- **Remediation:** Implement cache-busting with content-hash validation. In production, use a build-time precache manifest with integrity hashes (e.g., Workbox with `cleanupOutdatedCaches` and `skipWaiting` management). Add a `Cache-Control: no-store` for sensitive API responses.

### H3. No Content Security Policy (CSP) in index.html (A03, A05)
- **File:** `index.html`
- **Impact:** No CSP header or `<meta>` tag to restrict script sources, inline execution, or object embedding. Combined with dynamic content rendering, this increases the blast radius of any injection vulnerability.
- **Remediation:** Add a strict CSP meta tag, e.g.:
  ```html
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';">
  ```

### H4. Google Fonts Loaded Without Subresource Integrity (SRI) (A05, A08)
- **File:** `index.html:13`
- **Code:** `<link href="https://fonts.googleapis.com/css2?family=..." rel="stylesheet" />`
- **Impact:** If fonts.gstatic.com or the CSS response is compromised, malicious CSS/font payloads could be injected. No integrity attribute is possible for dynamically generated Google CSS, but the risk is reduced by `crossorigin`.
- **Remediation:** Self-host fonts in production. If external fonts are required, use `rel="preconnect"` (already present) but add a fallback self-hosted font stack. Document the external dependency risk.

---

## Medium Findings

### M1. CSV Import in Admin Lacks Sanitization and Validation (A03, A04)
- **File:** `src/pages/Admin.tsx:45-58`
- **Code:** `importCsv` splits by comma, trims, and directly inserts into the local user list. No length limits, no character filtering, no validation that `role` is a valid enum value beyond a string check.
- **Impact:** A malicious CSV could inject long strings or unusual characters into the demo state. While this is client-side only, it could be used to pollute the local demo or cause UI disruption.
- **Remediation:** Add strict validation: max length per field (e.g., 100 chars for name, 254 for email), regex for email, explicit enum check for role, and sanitize/escape any rendered values.

### M2. User-Generated Text Rendered Without Additional Sanitization (A03)
- **Files:** Multiple — `src/pages/modules/SafetyModule.tsx` (incident text), `src/pages/modules/TelemedModule.tsx` (complaint, vitals, doctor reply), `src/pages/modules/SanitationModule.tsx` (description), `src/pages/Support.tsx` (ticket description), `src/pages/HelpDrawer.tsx` (chat messages, ticket description)
- **Code:** React JSX interpolation of user strings, e.g., `{incident}`, `{complaint}`, `{description}`, `{item.doctorReply}`.
- **Impact:** React's default escaping prevents basic HTML/JS injection. However, if any future developer uses `dangerouslySetInnerHTML` or renders SVG with dynamic paths, this could become exploitable. No DOMPurify or additional sanitization layer is present.
- **Remediation:** Add a centralized sanitization utility (e.g., DOMPurify) for any future rich-text rendering. Audit all `innerHTML`, `outerHTML`, or SVG `d` attribute assignments. Currently safe but brittle.

### M3. Geolocation Request Without Explicit User Consent Flow (A05)
- **File:** `src/pages/modules/SanitationModule.tsx:18-26`
- **Code:** `navigator.geolocation.getCurrentPosition(...)` is called on button click, which is good, but the error handler silently falls back to no coordinates.
- **Impact:** If the permission is denied, the app continues without GPS. However, the coordinates (when granted) are stored in plaintext in the complaint description and persisted in localStorage.
- **Remediation:** Warn users that GPS coordinates will be stored in the device-local record before requesting permission. In production, coordinates should be encrypted and sent to a secure server, not stored in plaintext localStorage.

### M4. File Uploads Store Only Filenames — Misleading UX (A04, A02)
- **Files:** `src/pages/modules/TelemedModule.tsx:44`, `src/pages/modules/SanitationModule.tsx:52`, `src/pages/HelpDrawer.tsx:142`
- **Code:** `<input type="file" ... onChange={(event) => setFiles(Array.from(event.target.files ?? []).map((file) => file.name))} />`
- **Impact:** Users may believe images/audio are uploaded and stored, but only filenames are retained. In a telemedicine context, this is a severe UX/security mismatch — a field worker might think they attached a photo of a throat rash, but the actual image is discarded.
- **Remediation:** Either implement real encrypted file storage with signed URLs (production target) or add a very prominent warning: "File names only — images are NOT stored in this demo."

### M5. Session Token Stored in localStorage (A07, A02)
- **File:** `src/store/AppContext.tsx:29`, `:136-138`
- **Code:** `localStorage.setItem(SESSION_KEY, account === null ? 'null' : JSON.stringify(account))`
- **Impact:** `localStorage` is accessible to any JavaScript in the origin. If an XSS vector existed, session hijacking would be trivial.
- **Remediation:** Use `httpOnly` cookies for real sessions. For this demo, document the limitation. Do not store full account objects (including role and location) in `localStorage`; store only a minimal session reference.

### M6. Admin Panel Allows Arbitrary Role Assignment Without Audit (A01, A09)
- **File:** `src/pages/Admin.tsx:64`
- **Code:** Any `super_admin` can change any user's role via a `<select>`; the audit log entry is a generic toast, not a persistent immutable record.
- **Impact:** In the demo, role escalation is trivial and the audit trail is client-side mutable (anyone can clear localStorage).
- **Remediation:** In production, role changes must require re-authentication, be signed server-side, and written to an append-only audit log with cryptographic integrity.

---

## Low Findings

### L1. No Rate Limiting on Login Attempts (A07)
- **File:** `src/pages/Login.tsx:29-33`
- **Code:** `signIn` allows unlimited attempts with no delay or lockout.
- **Impact:** Brute-force of the 7 demo accounts is trivial.
- **Remediation:** Add client-side rate limiting (e.g., max 5 attempts, then 30-second cooldown). In production, enforce server-side rate limiting.

### L2. `resetDemo` Accessible Without Confirmation (A04)
- **File:** `src/store/AppContext.tsx:454-459`
- **Code:** `resetDemo` is exposed via context and invoked directly in `Admin.tsx` without a confirmation modal.
- **Impact:** A single click resets all data.
- **Remediation:** Add a typed confirmation (e.g., "Type RESET to confirm") before clearing data.

### L3. Error Boundary Does Not Report Errors (A09)
- **File:** `src/App.tsx:19-27`
- **Code:** `componentDidCatch() { /* Production: send scrubbed error... */ }`
- **Impact:** Errors are silently swallowed in the demo. No observability.
- **Remediation:** Integrate a client-side error reporter (e.g., Sentry) with PII scrubbing for production.

### L4. `vite.config.ts` Uses `kimi-plugin-inspect-react` in Production Build (A05)
- **File:** `vite.config.ts:8`
- **Code:** `plugins: [inspectAttr(), react()]`
- **Impact:** The `kimi-plugin-inspect-react` plugin is included in all builds. It may add metadata or dev-only behavior. Unknown if it leaks build info.
- **Remediation:** Conditionally include the plugin only in development:
  ```ts
  plugins: [import.meta.env.DEV && inspectAttr(), react()].filter(Boolean)
  ```

### L5. Build Output Uses Relative Base Path (`base: './'`) (A05)
- **File:** `vite.config.ts:7`
- **Impact:** Relative paths can cause issues when the app is served from nested paths or when combined with service-worker routing.
- **Remediation:** Use an absolute base path (e.g., `/`) for production deployments to ensure consistent asset resolution.

---

## OWASP A01–A10 Explicit Assessment

| OWASP ID | Category | Status | Notes |
|----------|----------|--------|-------|
| A01 | Broken Access Control | **Partial Pass** | Client-side role checks exist (`AdminGuard`, `canAccessModule`), but no server-side enforcement. Auto-login as admin is a critical flaw. |
| A02 | Cryptographic Failures | **Fail** | No encryption of health/SOS data in localStorage. No HTTPS enforcement mechanism. |
| A03 | Injection | **Pass** | React escapes by default. No `dangerouslySetInnerHTML`, `eval`, or dynamic SVG paths from user input found. CSV import lacks sanitization (Medium). |
| A04 | Insecure Design | **Fail** | Auto-login, hardcoded OTP, plaintext credential storage, misleading file-upload UX, no confirmation on data reset. |
| A05 | Security Misconfiguration | **Fail** | No CSP. External fonts without SRI. Service worker caches without integrity. Dev plugin in production build. |
| A06 | Vulnerable and Outdated Components | **Pass** | Dependencies (React 19, Vite 7) are current. No known-vulnerable packages identified in `package.json`. |
| A07 | Identification and Authentication Failures | **Fail** | Auto-login, weak passwords, hardcoded OTP, session in localStorage, no rate limiting. |
| A08 | Software and Data Integrity Failures | **Fail** | No SRI on external resources. Service worker caches arbitrary responses. Client-side audit log is mutable. |
| A09 | Security Logging and Monitoring Failures | **Fail** | Audit log is client-side only and can be cleared by deleting localStorage. Error boundary is silent. |
| A10 | Server-Side Request Forgery (SSRF) | **Pass** | No server-side code. All integrations are explicitly mocked and labeled. |

---

## Passes (Explicit)

1. **No SQL Injection vectors** — The app has no database; all data is in-memory or localStorage. No query construction from user input.
2. **No OS Command Injection** — No shell execution or child processes.
3. **React default escaping prevents basic XSS** — All user-generated text is rendered via JSX interpolation. No `dangerouslySetInnerHTML` found.
4. **SVG/Map paths are static data** — `odishaGeo.ts` contains hardcoded path strings. No user input influences SVG `d` attributes.
5. **Integration mocks are clearly labeled** — Every mock endpoint has a "Mock" badge and a production boundary description (`Integrations.tsx`, `About.tsx`).
6. **No secret keys in source** — No API keys, tokens, or database credentials in the codebase (appropriate for a client-only demo).
7. **Dependency hygiene** — No obviously outdated or vulnerable dependencies in `package.json`.
8. **Form validation exists** — Phone numbers, email, min lengths, and numeric ranges are validated client-side.
9. **PWA manifest and icons present** — Proper PWA scaffolding (`manifest.webmanifest`, icons, service worker).
10. **Accessibility considerations** — `aria-label`, `role`, `sr-only` classes used throughout.

---

## Remediation Priority Matrix

| Priority | Item | Effort |
|----------|------|--------|
| P0 (Critical) | Remove auto-login; default to unauthenticated | Low |
| P0 (Critical) | Remove hardcoded credentials/OTP from source | Low |
| P1 (High) | Add CSP meta tag to `index.html` | Low |
| P1 (High) | Encrypt sensitive localStorage data or add prominent warning | Medium |
| P1 (High) | Add cache integrity checks to service worker | Medium |
| P2 (Medium) | Sanitize CSV import and add field limits | Low |
| P2 (Medium) | Add prominent "file names only" warning to all file inputs | Low |
| P2 (Medium) | Move session token out of localStorage | Medium |
| P3 (Low) | Add login rate limiting | Low |
| P3 (Low) | Add confirmation to `resetDemo` | Low |
| P3 (Low) | Conditionally load `kimi-plugin-inspect-react` in dev only | Low |

---

*Review conducted against actual source. No files were modified.*
