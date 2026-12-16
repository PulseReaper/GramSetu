# GramSetu security and privacy assessment

**Assessment date:** 16 December 2026  
**Scope:** the React + TypeScript + Vite browser-local demonstration in this repository, including its production service worker and build configuration.  
**Assurance boundary:** this is a source review and browser-test assessment of a synthetic-data prototype, not a penetration test or certification of a deployed service.

GramSetu currently has no application server, remote database, real identity provider, external AI request, or live government/SMS/IVR adapter. Client-side role checks improve demonstration behavior but are not a security boundary. The production controls listed at the end remain mandatory before operational use.

## Data-handling rules

- Use synthetic demonstration records only. **Do not enter real personal or health data.**
- Household, pregnancy, nutrition, telemedicine, complaint, SOS and audit records are stored as plaintext JSON in device `localStorage`. Browser extensions, anyone with device/profile access, or script executing in the origin could read or alter them.
- Demo sessions contain only an email reference and an eight-hour expiry timestamp. They are not signed tokens and do not provide secure authentication.
- Public demo credentials and the fixed mock OTP are intentional judging conveniences, not secrets or production authentication. `VITE_ENABLE_DEMO_ACCOUNTS=false` hides the one-click account panel only; it does not create a secure identity system.
- The help assistant is rule-based and local. **No personal health data is sent to external AI providers without consent and anonymisation.** This prototype sends no health data to an external AI provider.
- **No silent overwrite of medical records during synchronization.** The current sync indicator only changes local outbox status after a delay; it performs no server merge. Production synchronization must detect conflicts and require authorized review.
- File inputs retain filenames only. Images, audio and screenshots are not uploaded or stored. Sanitation GPS is optional, requested only after a user action, disclosed in advance, and stored unencrypted in the local demo complaint text.
- SOS, anonymous incident reporting, quick exit, support delivery, SMS/IVR and government connections are interaction demonstrations. They do not contact emergency services or a government system automatically. A visible `tel:` link still requires the user to place the call.

## Remediated review findings

The following concrete issues found during the OWASP review were corrected:

| Area | Correction |
|---|---|
| Privileged first visit | Removed automatic Super Admin login. Missing, malformed, unknown and expired sessions now lead to explicit sign-in. |
| Session contents | Replaced serialized full account/password objects with a canonical-email reference and expiry; legacy records are accepted only through canonical account lookup. |
| Login abuse and form defaults | Removed pre-filled privileged credentials and added a five-attempt, 30-second browser-local cooldown with an explicit server-side production requirement. |
| Content injection and third parties | Added a production CSP, kept React-escaped rendering, removed runtime Mermaid/HTML injection, and self-hosted all fonts. No `dangerouslySetInnerHTML` or `eval` sink is used. |
| Build exposure | Limited the inspection plugin to the development server and changed the build base to `/`. |
| Offline cache scope | Added a build-generated, content-hashed asset manifest covering entry/lazy chunks, CSS and fonts. Runtime caching is restricted to successful same-origin static assets, icons and the manifest; API and user-data requests are not cached. |
| Administrative import | Added CSV size/row/field limits, email and role validation, duplicate rejection, file-error feedback and input reset. Account creation also validates name/email length, shape and uniqueness. |
| Destructive reset | Added an explicit confirmation dialog before replacing demonstration records. |
| Upload and location clarity | Added prominent filename-only disclosures and advance plaintext-GPS disclosure. |
| Audit wording and diagnostics | Removed immutable-log claims; service health now accurately names `localStorage`. The error boundary logs only an error name, not record payloads. |
| Safe event semantics | Passing water tests no longer create failure events, MAM no longer emits SAM, and water idempotency keys include all readings. |

## OWASP Top 10 (2021) assessment

Status describes this **browser-local prototype**, not production readiness.

| ID | Status | Current assessment and residual requirement |
|---|---|---|
| **A01 Broken Access Control** | **Partial / production gate** | Navigation, direct module routes and `/admin` check the active role; view-as-role is Super Admin only. These checks run entirely in the browser and can be bypassed by modifying local state or JavaScript. Production must enforce authentication, role and State → District → Block → GP → Village scope on every API and database query, with deny-by-default RLS and server-tested IDOR cases. |
| **A02 Cryptographic Failures** | **Production gate** | No sensitive-field encryption exists; plaintext synthetic records and the demo session use `localStorage`. The build does not itself enforce HTTPS, HSTS or secure cookies. Production requires TLS, secure `HttpOnly`/`SameSite` sessions, managed keys, encrypted health/SOS/location/incident fields and encrypted media/object storage. |
| **A03 Injection** | **Pass for reviewed prototype sinks** | No SQL/OS command execution, dynamic HTML rendering, `eval`, or user-controlled SVG path construction was found. React escapes rendered strings. CSV input is bounded and validated. Preserve parameterized server queries, schema validation and output encoding; sanitize any future rich text rather than introducing raw HTML. |
| **A04 Insecure Design** | **Partial / production gate** | Deterministic idempotency, exact water-source fan-out, reset confirmation, cooldown and explicit demo labels are present. Public credentials, mock OTP, simulated approval/sync and local rate limits are not abuse-resistant. Production needs server rate limits, secure enrollment/approval, consent and purpose enforcement, transaction boundaries, conflict review, secondary confirmation for sensitive actions and anti-automation controls. |
| **A05 Security Misconfiguration** | **Hardened prototype / deployment gate** | Production builds include a restrictive CSP, `referrer=no-referrer`, no external font dependency, no development inspector and same-origin asset limits. Inline style remains allowed for React/chart styling. A meta CSP cannot replace response headers and does not support every directive; production must send CSP, HSTS, `X-Content-Type-Options`, `Permissions-Policy` and `frame-ancestors` as headers, disable debug/error detail and harden hosting. |
| **A06 Vulnerable and Outdated Components** | **Pass at assessment time** | `npm audit` reported zero vulnerabilities after dependency pruning and lockfile updates. This is point-in-time evidence, not continuous assurance. Retain lockfiles, automated updates and CI advisory/license scans; pin and verify production build images. |
| **A07 Identification and Authentication Failures** | **Demonstration only / production gate** | Sign-in is explicit, sessions expire locally, credentials are not pre-filled and a short demo cooldown exists. Passwords/OTP are public and fixed, and a local email reference is forgeable. Production requires real identity proofing or OAuth/OIDC, secure cookie sessions, server-side expiry/revocation, OTP throttling, MFA for privileged actions and protection against enumeration/credential stuffing. |
| **A08 Software and Data Integrity Failures** | **Partial / production gate** | Static resources are same-origin and self-hosted; the service worker precaches build assets under a content-derived build ID and never caches API/user-data requests. Browser data and audit entries remain mutable, and cache integrity ultimately depends on origin/TLS trust. Production needs signed CI artifacts, dependency provenance, protected deployment credentials, append-only server audit and integrity-checked update/conflict workflows. |
| **A09 Security Logging and Monitoring Failures** | **Demonstration only / production gate** | Domain actions create useful local timeline/audit entries, but users can alter or clear them and there is no central monitoring/alerting. Production needs tamper-evident server logs, security-event capture, clock synchronization, PII redaction, access-controlled retention, metrics/traces and incident alerting without plaintext passwords, tokens or health details. |
| **A10 Server-Side Request Forgery** | **Not applicable to current runtime** | There is no server-side URL fetch or live integration. Production adapters must use allowlisted destinations, resolve and block private/link-local addresses, validate redirects, bound response size/time and isolate outbound network access. |

## Privacy and DPDP Act 2023 production design

The prototype demonstrates consent/purpose language, local-only help, anonymous-report interactions and export/deletion-request concepts; this is **not a claim of DPDP compliance**. Before real deployment, the implementing authority must establish lawful roles and notices, granular consent where required, withdrawal, purpose limitation, minimization, retention schedules, grievance workflows, export/correction/erasure handling, processor contracts, breach response and child-data safeguards. Access to health, safety and location records must be need-to-know and auditable.

## Required production remediation sequence

1. Replace browser identity with server-validated sessions and implement deny-by-default API authorization plus PostgreSQL/Supabase RLS by role and location.
2. Move records to the production Next.js 14 / FastAPI / PostgreSQL design; add Zod/shared schema validation, CSRF protection where cookie-authenticated mutations require it, HTTPS/security headers and server-side login/OTP throttling.
3. Implement encrypted field/media storage, managed keys, signed object URLs, retention/deletion jobs and documented DPDP consent/purpose workflows.
4. Implement transactional writes and the pg-boss outbox in one database transaction, idempotent consumers, exact-household alert targeting and authorized conflict review. **No silent overwrite of medical records during synchronization.**
5. Keep external AI disabled until explicit consent, minimization and anonymisation are enforced and logged. **No personal health data is sent to external AI providers without consent and anonymisation.**
6. Add tamper-evident audit, central scrubbed observability, backups/restore tests, incident response, dependency/container/IaC scans and adversarial API/RLS/offline-sync tests in CI.
7. Conduct an independent penetration test, accessibility audit, clinical/government workflow review and privacy assessment before any real beneficiary data is introduced.

## Verification evidence

Release checks are documented in `README.md`. Browser tests cover explicit login, role access, connected household events, idempotent water behavior, local outbox behavior, RTL layouts and production offline recovery. These tests validate prototype behavior; they do not prove production authentication, encryption, RLS, cross-device synchronization or clinical validity.
