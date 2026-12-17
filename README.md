# GramSetu

**One village platform, not ten disconnected tools.** GramSetu is an Odia-first, offline-capable village-services application built for **KIIT 4th Hackathon 2027 — Track 1: Healthy & Empowered Villages**. It connects household records, health and nutrition screening, water safety, telemedicine, education, livelihoods, safety, and disaster preparedness through a shared role- and location-scoped data model.

> **Demo boundary:** the included records are synthetic and must not be replaced with real beneficiary data. The current application uses a real Hono API, MySQL database, secure server sessions, and transactional persistence for the workflows listed below. Some service modules remain browser-local demonstrations; no government programme integration is claimed as active.

## What is implemented

### Working application foundation

- **Server-backed authentication:** password and OTP sign-in, expiring challenges, attempt throttling, hashed session tokens, and `HttpOnly` / `SameSite` cookies. Production cookies use the `Secure` and `__Host-` protections.
- **Server-side authorization:** protected APIs enforce role and State → District → Block → GP → Village scope. Client-side navigation is only a presentation aid, not the security boundary.
- **MySQL persistence:** Drizzle ORM with validated transactions, audit records, idempotency keys, and a durable transactional outbox.
- **Official location structure:** an LGD-derived Odisha hierarchy with real location codes, including all 30 districts and the complete imported district/block/GP/village structure.
- **Household workflows:** scoped registration, search, member details, water-source links, encrypted contact fields, and a combined household timeline.
- **Water safety:** source registration and persisted screenings with safe/unsafe status, idempotent retries, audit records, outbox events, and exact linked-household fan-out.
- **Telemedicine:** authorized case packets, doctor replies, facility/village scoping, idempotency, audit records, and household timeline entries.
- **Programme operations:** role-rooted dashboards, staff approval workflows, support tickets, administration endpoints, and scheduled background jobs.
- **Durable offline writes:** supported water, telemedicine, and support mutations use an IndexedDB/Dexie queue. Queued writes are explicitly shown as unsaved until the server acknowledges them.

### Demo and analysis experience

- A deterministic baseline of **12 LGD villages, 240 households, 1,224 members, 48 water sources, and 24 water screenings** across 12 Odisha districts. Additional workflow records can increase these live totals.
- A keyboard-accessible **30-district Odisha choropleth**, live district drill-down, location-ranking bars, and current-scope attention charts.
- Persistent **Light / Dark / System** themes on both login and authenticated screens.
- Ten service modules with role-filtered navigation, responsive layouts, visible focus states, reduced-motion support, and mobile overflow checks.
- Twenty-seven language options, 62 validated shared interface keys per language, Odia and Santali/Ol Chiki support, RTL metadata, and browser-dependent read-aloud/voice-input fallbacks.
- An installable PWA with a production service worker, content-hashed static precache, and runtime caching restricted to same-origin static assets.
- Ten-second polling for live dashboard, household-detail, and telemedicine updates instead of a claimed realtime channel.

### Persistence boundary

| Area                                                                                                | Current implementation                                                                   |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Authentication, sessions, locations, dashboard                                                      | Hono API + MySQL                                                                         |
| Households and members                                                                              | Hono API + MySQL                                                                         |
| Water sources, tests, audit, outbox, timeline                                                       | Hono API + MySQL transactions                                                            |
| Telemedicine cases and replies                                                                      | Hono API + MySQL transactions                                                            |
| Support, staff requests, administration                                                             | Hono API + MySQL                                                                         |
| Primary screening, maternal, sanitation, nutrition, education, skills, safety, and disaster modules | Still contain browser-local demonstration workflows; not all writes are server-persisted |
| ABHA, BSKY, Mission Shakti, Subhadra, JJM, OSDMA, SMS/voice gateways                                | Optional adapters only; no external programme data exchange is active                    |

## Architecture

```mermaid
flowchart LR
  subgraph CLIENT["CLIENT · INSTALLABLE PWA"]
    direction TB
    UI["React 18 + TypeScript<br/>Role-scoped screens · charts · themes"]
    STATE["TanStack Query + Zustand<br/>Server state · language · preferences"]
    OFFLINE["Dexie / IndexedDB<br/>Supported offline writes"]
    PWA["Service worker<br/>Static application shell"]
    UI --> STATE
    UI --> OFFLINE
    PWA -.-> UI
  end

  subgraph SERVER["SERVER · NODE.JS + HONO"]
    direction TB
    AUTH["Password + OTP sessions<br/>HttpOnly cookies"]
    GUARD["Zod + authorization<br/>Role and LGD location scope"]
    SERVICES["Transactional domain services<br/>Households · water · telemedicine · support"]
    JOBS["Tracked background jobs<br/>Notifications · OTP cleanup · rollups"]
    AUTH --> GUARD
    GUARD --> SERVICES
  end

  subgraph DATA["DATA · MYSQL THROUGH DRIZZLE ORM"]
    direction TB
    RECORDS[("Application + official LGD records")]
    SECURE[("Encrypted contact fields")]
    AUDIT[("Audit + idempotency records")]
    OUTBOX[("Durable outbox events")]
    TIMELINE[("Household timelines")]
    RECORDS --- SECURE
    OUTBOX --> TIMELINE
  end

  ADAPTERS["Optional government adapters<br/>Authorization required · no active exchange"]

  STATE ==>|"HTTPS · JSON<br/>10-second polling"| AUTH
  OFFLINE -->|"Idempotent retry<br/>only until acknowledged"| GUARD
  SERVICES -->|"Validated transactions"| RECORDS
  SERVICES --> AUDIT
  SERVICES --> OUTBOX
  JOBS --> OUTBOX
  SERVICES -.->|"Activation required"| ADAPTERS
```

Solid arrows show implemented application flows. Dotted arrows indicate the static-shell relationship or optional adapters that remain inactive until authorized.

The backend is self-contained in this repository and requires no external backend-as-a-service.

## Quick start

### Requirements

- **Node.js 22.12+** and npm
- **MySQL 8+**
- Network access for the first LGD import; downloaded Parquet files are cached under `/tmp/gramsetu-lgd` by default

### 1. Install and configure

```bash
npm install
cp .env.example .env
```

Set the required values in `.env`:

| Variable                 | Purpose                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `APP_ID`                 | Application identifier                                                               |
| `APP_SECRET`             | Long random server secret used for session/OTP hashing and selected field encryption |
| `DATABASE_URL`           | MySQL URL: `mysql://user:password@host:3306/database`                                |
| `DEMO_MODE`              | Set to `true` only for synthetic demo accounts and fixed demo phone OTP              |
| `ENABLE_BACKGROUND_JOBS` | Defaults to `true`; set to `false` to disable in-process scheduled jobs              |

Optional email/SMS delivery settings are documented in `.env.example`. Provider credentials are server-only; unconfigured providers return an honest unavailable response rather than simulated delivery.

### 2. Migrate, import locations, and seed the demo

```bash
npm run db:migrate
npm run import:lgd
npm run db:seed
```

The importer verifies the expected Odisha hierarchy counts. The seed verifies encrypted read-back, deterministic IDs, household/member counts, water screenings, audit rows, processed outbox events, and household timeline fan-out. Re-running it is idempotent.

### 3. Run the application

```bash
npm run dev
```

Open **http://localhost:3000**. Vite serves the frontend and attaches the Hono API in development.

For a full production build and server:

```bash
npm run build
npm start
```

`npm start` serves both the built frontend from `dist/public` and the API on port 3000. `npm run preview` is a frontend-only Vite preview and is not the full-stack production path.

## Demo accounts

With `DEMO_MODE=true`, the seed creates eight active role accounts. Every account uses password **`GramSetu2027!`**. The login page also provides one-click account selection.

| Role              | Email                          |
| ----------------- | ------------------------------ |
| Super Admin       | `super.admin@gramsetu.example` |
| District Officer  | `district@gramsetu.example`    |
| Block Officer     | `block@gramsetu.example`       |
| Panchayat Officer | `panchayat@gramsetu.example`   |
| PHC Doctor        | `doctor@gramsetu.example`      |
| ASHA Worker       | `asha@gramsetu.example`        |
| Teacher           | `teacher@gramsetu.example`     |
| Citizen           | `citizen@gramsetu.example`     |

For demo phone OTP sign-in, use a seeded demo phone and OTP **`246810`**. Fixed demo OTP behavior is disabled when `DEMO_MODE` is not `true`.

These public credentials are only for synthetic demonstrations. Disable demo mode before any non-demo deployment.

## Offline and background behavior

- The service worker caches static application assets, not API responses or beneficiary records.
- Supported failed network writes are queued locally with an idempotency key and visible pending status.
- A queued item is removed only after server acknowledgement. Authentication/authorization failures remain visible rather than being presented as successful writes.
- Reusing one idempotency key with a different payload is rejected.
- The production Node process schedules outbox processing, notification processing, OTP cleanup, and dashboard rollups. Job runs are recorded in MySQL.
- Offline support does not make browser-local module demonstrations equivalent to server-persisted workflows.

## Verification

```bash
npm run check                 # Strict TypeScript
npm run lint                  # ESLint
npm test                      # Unit and policy suites
npm run test:translations     # 27 languages × 62 shared keys
npm run build                 # Frontend + bundled production server
```

Database verification and integration tests:

```bash
npm run db:verify             # Clean isolated migration/import/seed verification
npm run test:integration      # Isolated MySQL API integration suites
```

These commands require a `DATABASE_URL` user permitted to create and drop temporary databases. Each harness removes its temporary database after the run.

Browser workflows:

```bash
# The default configuration uses /usr/bin/chromium.
# Set this when Chromium is installed elsewhere:
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chromium

npm run test:e2e              # Production-build Playwright workflows
npm run test:e2e:ui           # Interactive Playwright runner
```

Focused suites can be run with Playwright file arguments, for example:

```bash
npx playwright test tests/demo-experience.spec.ts
npx playwright test tests/dashboard.spec.ts tests/water.spec.ts
npx playwright test tests/household.spec.ts tests/telemed.spec.ts
npx playwright test tests/responsive.spec.ts tests/offline.spec.ts
```

Some older extended-workflow and authentication integration fixtures still require alignment with the server-backed contracts. Passing focused suites must not be reported as a passing full-suite run.

## Security and privacy

- Use **synthetic records only** in the supplied demo.
- Keep `APP_SECRET`, database credentials, and delivery-provider credentials on the server. Never expose them through `VITE_*` variables, source files, Git remotes, logs, or screenshots.
- Protected API endpoints perform server-side role/location checks; browser route guards are not relied upon for authorization.
- Passwords, OTP challenges, and session tokens are not stored as plaintext equivalents. Selected household contact fields are encrypted at rest.
- Water and nutrition outputs are screening aids, not diagnoses or laboratory confirmation.
- SOS, quick exit, anonymous reporting, and visible `tel:` links must not be interpreted as automatic emergency-service dispatch.
- No personal health data is sent to an external AI provider by this application.
- Government adapters require approved interfaces, authorization, retention rules, and scoped verification before activation. Their presence in the UI is not a connectivity claim.

## Data and attribution

- **Locations:** LGD-derived Odisha data imported from the `ramSeraph/opendata` LGD Parquet release pinned in `scripts/import-lgd.ts`. Odisha State code is `21`; seeded villages use real LGD location codes.
- **Map boundaries:** `datta07/INDIAN-SHAPEFILES`, **CC BY 4.0**, simplified with mapshaper. Local geometry and attribution are in `src/data/odishaGeo.ts`.
- **Demo records:** deterministic synthetic households, members, water sources, screenings, and accounts. They are not official statistics or real people.
- **Fonts:** IBM Plex Sans, Instrument Serif, Noto Sans Oriya, and Noto Sans Ol Chiki are self-hosted through Fontsource packages; no third-party font request is required at runtime.

## Key source map

```text
api/boot.ts                     Hono server, routes, logging, and production startup
api/routes/                     Validated REST endpoints
api/water/service.ts            Transactional water tests, audit, and outbox
api/jobs/scheduler.ts           Tracked background jobs
server/authz.ts                 Central role/location authorization
contracts/                      Shared API contracts
db/schema.ts                    MySQL/Drizzle schema
db/seed-generator.ts            Deterministic synthetic demo generator
db/seed.ts                      Idempotent seed and read-back verification
scripts/import-lgd.ts           Odisha LGD import and hierarchy checks
src/modules/                    Server-state queries and mutations
src/lib/offline-queue.ts        Durable supported-write queue
src/components/OdishaMap.tsx    Accessible district choropleth
src/components/DashboardAnalytics.tsx Live charts
src/lib/theme.ts                Light/Dark/System preference handling
public/theme.js                 CSP-compatible no-flash theme initializer
public/sw.js                    Production static-asset service worker
tests/                          Playwright and isolated MySQL integration suites
```
