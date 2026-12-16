# GramSetu

**One village platform, not ten disconnected tools.** GramSetu is an Odia-first, offline-capable functional prototype for KIIT 4th Hackathon 2027, Track 1: Healthy & Empowered Villages. It connects ten service modules through one shared Household Record and an idempotent event/outbox model.

> **Demo boundary:** this repository is a React + TypeScript browser-local prototype. All programme figures and household records are synthetic. Authentication, OTP, SMS, IVR, government integrations, AI assistance and sync delivery are demonstrations. Do not enter real personal or health data. The production Next.js / FastAPI / PostgreSQL architecture is documented below as a rollout target, not claimed as deployed infrastructure.

## What is implemented

- All 30 Odisha districts with LGD-derived district codes, a selectable five-metric choropleth, rankings, 30/90-day trends, and state → district → block → GP → village → household drill-down.
- Exactly 60 detailed demo households across Chhanaghar (Jatni), Balipatna and Begunia in Khordha; other district rollups are deterministic synthetic summaries.
- Seven role demos with role-filtered navigation and direct-route module checks, Super Admin view-as-role, staff approval/user administration demonstrations, audit views, content review and service health.
- Ten modules: primary screening, maternal health, telemedicine, sanitation, water, nutrition, education, skills, women safety/SHG, and disaster preparedness.
- Shared household pages with members, vulnerabilities, water links, linked module records and a combined event/outbox timeline.
- Automatic event chains:
  - `PregnancyRegistered` adds pregnancy vulnerability and creates a reminder/alert.
  - SAM screening adds an ASHA follow-up alert and household timeline entry.
  - `WaterTestFailed` fans out only to households linked to the failed source.
- Explainable screening reasons, tested maternal/water/nutrition/readiness calculations, and “screening support, not a diagnosis” labelling.
- Contextual Help on application screens, a rule-based offline assistant, guided tour, FAQs, support tickets and helplines.
- Twenty-seven language options, Odia default, 62 validated shared interface keys per language, Santali/Ol Chiki options, RTL metadata, read-aloud and voice-input fallback where the browser supports it.
- Installable PWA manifest, native service worker, build-generated content-hashed precache for entry/lazy chunks, CSS and fonts, same-origin static runtime caching, offline indicator, local event queue and explicit demo sync.
- Keyboard-operable dialogs and district paths, visible focus states, responsive layouts, reduced-motion support and print summaries.

## Quick start

Requires **Node.js 22.12+** and npm.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. A new or expired session starts at the explicit sign-in screen; choose a one-click demo role or enter an account from the table below. Demo sessions retain only an email reference and an eight-hour local expiry.

Production build and preview:

```bash
npm run build
npm run preview
```

The service worker is registered only for production builds. Load the preview once online before testing an offline reload.

## Demo accounts

Every account uses password **`Demo@123`**. One-click role buttons do not require the password. Mock OTP: **`246810`**.

| Role | Email | Primary demonstration |
|---|---|---|
| Super Admin | `admin@gramsetu.demo` | State view, all modules, users, permissions, view-as-role, audit |
| District / Block Officer | `district@gramsetu.demo` | District programme view and cross-module services |
| Panchayat Officer | `panchayat@gramsetu.demo` | Sanitation SLA, water and disaster workflows |
| PHC Doctor | `doctor@gramsetu.demo` | Screening, maternal, telemedicine reply, nutrition |
| ASHA Worker | `asha@gramsetu.demo` | Household records, pregnancy, SAM, referrals, water |
| Teacher | `teacher@gramsetu.demo` | Shared-device attendance and learning levels |
| Citizen | `citizen@gramsetu.demo` | Telemedicine, complaints, water, skills, safety and disaster |

The account and staff-approval flows are local demonstrations, not secure production identity. See [SECURITY.md](./SECURITY.md).

## Verification

```bash
npm run lint                 # ESLint / React hooks checks
npm test                     # Health, event and idempotency unit tests
npm run test:translations    # 27 languages × 62 shared keys
npx playwright install chromium
npm run test:e2e             # Production-build browser workflows
npm run build                # Strict TypeScript + Vite production build
npm audit                    # Dependency advisory check
```

The unit suite contains **48 passing tests**: 42 health-calculation tests and six event/outbox tests covering idempotent retries, SAM follow-up, exact water-alert fan-out and correct passing-water semantics. The final production-build Playwright run contains **45 passing browser tests** covering explicit authentication, all seven roles, direct-route restrictions, drill-down, linked pregnancy/SAM/water events, household registration, SOS, support and sanitation resolution, disaster alerts, persisted attendance, telemedicine, local outbox behavior, keyboard focus containment, RTL layouts, exact responsive overflow checks and true network-offline recovery—including first-time offline navigation to a lazy-loaded module. `npm run test:e2e:ui` opens the interactive runner.

For a manual offline check, use a production preview rather than the development server: clear site data, load the app once online, wait for the service worker to activate, then disable the browser network and reload. The build injects the complete hashed asset manifest into `dist/sw.js`; runtime caching excludes API and user-data requests.

## Screenshots

| State command dashboard | Shared Household Record | Mobile water workflow |
|---|---|---|
| ![State command dashboard](./docs/screenshots/dashboard-desktop.png) | ![Shared Household Record](./docs/screenshots/household-desktop.png) | ![Mobile water workflow](./docs/screenshots/water-mobile.png) |

## Three-minute judge script

**0:00–0:25 — State to household.** Open the dashboard. Change the map KPI, select Khordha, then drill through Jatni → Gram Panchayat → Chhanaghar → a household. Point out the 30-district rollup and the synthetic-data notice.

**0:25–0:55 — One shared record.** Open a household. Show its members, vulnerabilities, linked water source, telemedicine cases and event timeline. This is the record reused by every module.

**0:55–1:25 — Pregnancy → disaster vulnerability.** Register or show a pregnancy from the household. Highlight the automatic pregnancy/high-risk vulnerability, ANC information, family reminder contact and the timeline event. Open Disaster Preparedness to show the derived vulnerable-person register.

**1:25–1:50 — SAM → ASHA follow-up.** Open Nutrition, screen a child with MUAC below 11.5 cm, and save. Show the transparent result, ASHA follow-up alert and household timeline. State clearly that this is screening support, not a WHO z-score diagnosis.

**1:50–2:20 — One failed water test → exact households.** Open Water, choose a source and record a fluoride or E. coli failure. The preview lists failures before saving. Save once, then show only source-linked households receiving alerts and timeline entries. Retry the same packet to demonstrate idempotency. A passing test creates `WaterTestPassed`, not a failure.

**2:20–2:45 — Offline field work.** Toggle Offline in the top bar, create a support ticket or event, and show the queued outbox state. Return online and sync. Explain that browser-local delivery is simulated and production medical conflicts require review rather than silent overwrite.

**2:45–3:00 — Access and scale.** Switch language, open contextual Help, then show Integrations and Scale & Impact. Close with the distinction between the working browser prototype, mocked external adapters and the documented production rollout.

## Implemented prototype architecture

```text
React 19 + strict TypeScript + Vite
  ├─ Role-filtered screens and direct-route module checks
  ├─ Shared AppContext state and browser-local persistence
  ├─ Pure health calculators and pure event engine
  │    └─ Timeline + alerts + outbox + audit in one state transition
  ├─ Native service worker
  │    ├─ Network-first HTML + offline app-shell fallback
  │    ├─ Build-hashed entry/lazy/font precache
  │    └─ Static-only same-origin runtime asset cache
  └─ Local JSON/GeoJSON/language resources
```

The current demo persists data in `localStorage`; it does **not** use IndexedDB/Dexie, a remote database, server sessions or real notification delivery. Synced status changes after a short local delay. Identical idempotency keys do not create duplicate events, alerts or outbox entries.

## Production rollout architecture

```mermaid
flowchart LR
  subgraph Client[Installable PWA]
    UI[Role-based Odia-first screens]
    OUTBOX[IndexedDB outbox and conflict queue]
    UI --> OUTBOX
  end
  OUTBOX -->|HTTPS + validated sync contracts| APP[Next.js 14 modular monolith]
  APP --> PG[(PostgreSQL / Supabase / PostGIS)]
  APP --> REDIS[(Redis)]
  APP --> STORE[Signed object storage]
  PG --> WORKER[pg-boss transactional outbox worker]
  WORKER --> WATER[Exact-household water alerts]
  WORKER --> VULN[Vulnerable-person registry]
  WORKER --> ANC[ANC and ASHA reminders]
  WATER --> NOTIFY[SMS / IVR / push / in-app]
  VULN --> NOTIFY
  ANC --> NOTIFY
  APP --> AI[FastAPI AI service]
  AI --> BHASHINI[Bhashini adapter]
  APP --> GOV[Government adapters: ABHA / BSKY / JJM / OSDMA]
```

Production requirements not implemented in this preview include server-side authentication and session expiry, OTP rate limiting, PostgreSQL RLS by role/location, encrypted health/SOS/incident fields, real transactional sync, conflict review, media upload, external AI consent/anonymisation enforcement, live government adapters, central observability, CI/CD and container deployment.

## Privacy and clinical boundaries

- Synthetic records only; browser storage is not encrypted and must not be used for real beneficiary data.
- No personal health data is sent to an external AI provider by this prototype. The assistant is rule-based and local.
- Nutrition uses transparent MUAC-first screening heuristics, not a validated WHO LMS/z-score implementation.
- Water thresholds are demonstration screening checks, not laboratory confirmation or a complete potability assessment.
- No medical record is silently merged with a server record because there is no server; production synchronization must surface conflicts for review.
- SOS, quick exit and anonymous reporting are interaction demonstrations. They do not contact emergency services automatically. Visible `tel:` links require the user to place the call.

## Data and attribution

- District names/codes: LGD-derived data from `planemad/india-local-government-directory` district CSV. Odisha State code is `21`; district codes are `344–373` as listed in `src/data/districts.ts`.
- Boundaries: `datta07/INDIAN-SHAPEFILES`, CC BY 4.0, simplified with mapshaper; local paths and attribution are in `src/data/odishaGeo.ts`.
- Block, GP, village and household codes marked `DEMO` are synthetic and must not be represented as official LGD identifiers.
- District KPI figures, rankings and trends are deterministic synthetic demo figures, not official statistics.
- IBM Plex Sans, Noto Sans Oriya and Noto Sans Ol Chiki are self-hosted through their Fontsource packages; each package’s SIL Open Font License is shipped in its `LICENSE` file. No Google Fonts or other third-party font request is made at runtime.
- The local help assistant, notifications, SMS/IVR, government endpoints and IoT ingestion are explicitly mocked or rule-based; no external AI or government service is contacted.

See [SECURITY.md](./SECURITY.md) for the full OWASP A01–A10 assessment, corrected findings, privacy limits and mandatory production controls.

## Key source map

```text
src/types.ts                  Shared domain contracts
src/data/seed.ts              60 detailed households and linked seed events
src/data/districts.ts         30 district codes and synthetic rollups
src/data/odishaGeo.ts         Local district boundaries and attribution
src/store/eventEngine.ts      Idempotent events, alerts, outbox and water fan-out
src/store/AppContext.tsx      Session, language, persistence and app mutations
src/lib/health.ts             Pure screening and readiness calculations
src/lib/access.ts             Role/module access matrix
src/i18n/                     Language resources and review metadata
src/components/OdishaMap.tsx  Keyboard-accessible choropleth
public/sw.js                  Native production service worker
scripts/check-translations.mjs Translation-completeness validation
```
