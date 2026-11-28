# Warehouse Management System — UI

Frontend application for the Warehouse Management System built with Vite, React, TypeScript, Mantine, TanStack Query, React Router, and Recharts.

- Specification: [Design_Round.md](./Design_Round.md)
- API contract: [API_CONTRACT.md](./API_CONTRACT.md)
- Design decisions: [DESIGN.md](./DESIGN.md)
- Token storage trade-off notes: [DESIGN_NOTES.md](./DESIGN_NOTES.md)

## Supported Runtime

- Node.js 22 (`>=22.12.0 <23`, pinned in `package.json` `engines` and `.nvmrc`)

## Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit secrets or real passwords).

- `HOST`: Dev server bind host (default: `127.0.0.1`)
- `PORT`: Dev server bind port (default: `5173`)
- `VITE_API_BASE_URL`: Primary frontend API base URL (injected at Vite build/dev time)
- `REACT_APP_API_BASE_URL`: Fallback API base URL if `VITE_API_BASE_URL` is unset
- `API_BASE_URL`: Secondary fallback API base URL, and target API base URL for Playwright setup/assertions (default: `http://127.0.0.1:8000`)
- `UI_BASE_URL` / `BASE_URL`: Target UI base URL for Playwright (default: `http://127.0.0.1:5173`)
- `PLAYWRIGHT_JSON_OUTPUT_FILE`: Optional path for Playwright full JSON report (default: `test-results/results.json`)
- `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD`: Demo admin credentials
- `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD`: Demo auditor credentials
- `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD`: Demo technician credentials

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied via `EVAL_*` environment variables and never stored in this repository).

### Pointing the UI at a Local or Hosted API

`vite.config.ts` resolves the API base URL at dev/build time via `define.__API_BASE_URL__` (`VITE_API_BASE_URL` -> `REACT_APP_API_BASE_URL` -> `API_BASE_URL` -> `http://127.0.0.1:8000`):

- **Local API (default)**: start the Django API on `http://127.0.0.1:8000` and run `npm start` without overrides, or set `VITE_API_BASE_URL=http://127.0.0.1:8000` in `.env.local`.
- **Hosted API**: build or run with `VITE_API_BASE_URL=https://your-api-host.example.com npm run build` (and configure `CORS_ALLOWED_ORIGINS` on the API to allow your hosted UI origin).

## Setup, Run, Build & Unit Tests

```bash
npm install
npm start           # Starts Vite dev server on $HOST:$PORT (default 127.0.0.1:5173)
npm run build       # Type-checks with tsc -b and builds dist/
npm run test:unit   # Runs Vitest unit and component tests (38 tests across 7 files)
npm test            # Runs Playwright Chromium E2E suite non-interactively
```

## End-to-end tests

### Prerequisites

- Node.js 22 (`>=22.12.0 <23`)
- Install npm dependencies and Playwright Chromium:

```bash
npm install
npx playwright install chromium
```

### Starting the API and UI locally

Playwright does not start servers (`webServer` is intentionally omitted in `playwright.config.ts`). Start the API and UI in separate terminals first:

1. **Start the Django API** (in the API repository):

```bash
python manage.py migrate --noinput
# Prepare demo accounts / seed data per the API repo README
python manage.py runserver 127.0.0.1:8000 --noreload
```

2. **Start the UI** (in this repository):

```bash
HOST=127.0.0.1 PORT=5173 VITE_API_BASE_URL=http://127.0.0.1:8000 npm start
```

### Environment variables to export

```bash
export UI_BASE_URL=http://127.0.0.1:5173
export API_BASE_URL=http://127.0.0.1:8000
export PLAYWRIGHT_JSON_OUTPUT_FILE=test-results/results.json
export EVAL_ADMIN_USERNAME=demo_admin
export EVAL_ADMIN_PASSWORD='<local-admin-password>'
export EVAL_AUDITOR_USERNAME=demo_auditor
export EVAL_AUDITOR_PASSWORD='<local-auditor-password>'
export EVAL_TECHNICIAN_USERNAME=demo_technician
export EVAL_TECHNICIAN_PASSWORD='<local-technician-password>'
```

(`BASE_URL` is also supported as a fallback if `UI_BASE_URL` is unset.)

### Running the suite & JSON report location

```bash
npm test
```

- Runs `playwright test` against Chromium with `workers: 1`, `fullyParallel: false`, and `retries: 0`.
- Outputs both the console `list` reporter and a full JSON report to `PLAYWRIGHT_JSON_OUTPUT_FILE` (default: `test-results/results.json`).
- Traces (`retain-on-failure`) and screenshots (`only-on-failure`) are stored under `test-results/`.

### Recorded results (two consecutive runs against local UI + API)

Executed consecutively against `http://127.0.0.1:5173` and `http://127.0.0.1:8000` with `EVAL_*` loaded from `.env.local`:

| Scenario | Run 1 | Run 2 | Duration (Run 2) | Notes |
| --- | --- | --- | --- | --- |
| 1. Technician load, details + API state check, and unload confirmation | Passed | Passed | 2.4s | Dynamic free bay + API cleanup |
| 2. Conflict errors (occupied bay & duplicate pallet) | Passed | Passed | 1.6s | State verified unchanged via API |
| 3. Client validation (empty fields, qty 0 & negative) | Passed | Passed | 1.4s | 0 `POST /api/operations/load/` requests |
| 4. Auditor read-only map, dashboard `occupied + free == 24`, API 403 | Passed | Passed | 2.2s | Verified `403` on load API |
| 5. Admin user lifecycle (create, login, deactivate, fail login + API) | Passed | Passed | 4.6s | Unique username per run |
| 6. Role gating redirects, unauthenticated `/`, bad login error | Passed | Passed | 2.0s | Direct `/users` & `/dashboard` -> `/map` |
| 7. Multi-session sync across technician and admin within 5s | Passed | Passed | 8.3s | Load & unload synced without reload |
| 8. Mobile viewport (`390x844`) 25 cells, load/unload, no horizontal overflow | Passed | Passed | 2.5s | `scrollWidth <= clientWidth` |
| 9. Logout clears state across role switch on same page | Passed | Passed | 1.7s | Verified token & control isolation |

- **Totals (Run 1)**: `9 passed`, `0 failed`, `0 skipped`, `0 flaky` (`26.8s`)
- **Totals (Run 2)**: `9 passed`, `0 failed`, `0 skipped`, `0 flaky` (`27.2s`)
- **Skipped / failing / flaky tests**: None (`0 skipped`, `0 failed`, `0 flaky`).

## Remaining Deferred Submission Items

- Hosted HTTPS UI/API deployment URLs and `AI_USAGE.md` (to be finalised at submission time).
