# Warehouse Management System — UI

React + TypeScript + Mantine frontend for a 5×5 automated warehouse floor (`A1` transfer point and 24 storage bays) backed by a Django REST Framework API.
Supports role-based access for `admin`, `auditor`, and `technician` across the live-polled warehouse map, pallet load/unload workflows, shuttle telemetry, 7-day occupancy dashboard, and user administration.
Built to [Design_Round.md](./Design_Round.md) and the shared contract in [API_CONTRACT.md](./API_CONTRACT.md).

## Links & Demo Accounts

- **UI repository**: https://github.com/Fb-JAYRAJ/wms-ui
- **API repository**: https://github.com/Fb-JAYRAJ/wms-api ([API README](https://github.com/Fb-JAYRAJ/wms-api/blob/main/README.md))
- **Hosted UI**: https://wms-ui-amber.vercel.app
- **Hosted API**: https://wms-api-y3ji.onrender.com
- **Browser login URL**: https://wms-ui-amber.vercel.app (the hosted UI root redirects unauthenticated visitors to `/login`)
- **Primary design & AI docs**: [DESIGN.md](./DESIGN.md) · [AI_USAGE.md](./AI_USAGE.md) · [API_CONTRACT.md](./API_CONTRACT.md)
- **Demo usernames**: `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied via `EVAL_*` environment variables locally or via submission fields for hosted review, and are never committed to this repository)

## Runtime, Scripts & Environment Variables

- **Supported Node.js**: `>=22.12.0 <23` (Node 22 pinned in [package.json](./package.json) `engines` and [.nvmrc](./.nvmrc))

```bash
npm install         # Install UI and Playwright dependencies
npm start           # Start Vite dev server on $HOST:$PORT (default 127.0.0.1:5173)
npm run build       # Type-check with tsc -b and build production bundle into dist/
npm run test:unit   # Run Vitest unit and component tests
npm test            # Run Playwright Chromium end-to-end suite (non-interactive)
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Vite dev server bind host (`npm start`) |
| `PORT` | `5173` | Vite dev server bind port (`npm start`) |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Primary frontend API base URL injected at dev/build time |
| `REACT_APP_API_BASE_URL` | — | Fallback frontend API base URL if `VITE_API_BASE_URL` is unset |
| `API_BASE_URL` | `http://127.0.0.1:8000` | Secondary fallback API base URL for Vite and API target for Playwright setup/assertions |
| `UI_BASE_URL` | `http://127.0.0.1:5173` | Target UI `baseURL` for Playwright |
| `BASE_URL` | `http://127.0.0.1:5173` | Fallback Playwright `baseURL` if `UI_BASE_URL` is unset |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | `test-results/results.json` | Output file path for the full Playwright JSON report |
| `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD` | — | Demo admin username and password for seeding & E2E tests |
| `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD` | — | Demo auditor username and password for seeding & E2E tests |
| `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD` | — | Demo technician username and password for seeding & E2E tests |

### How the UI Maps the API URL

`vite.config.ts` loads `.env*` files via `loadEnv(mode, process.cwd(), '')` and resolves the API URL in priority order:

`VITE_API_BASE_URL` -> `REACT_APP_API_BASE_URL` -> `API_BASE_URL` -> `http://127.0.0.1:8000`

Trailing slashes are stripped and the resolved string is injected as `__API_BASE_URL__` through Vite `define` (`src/config.ts`). No API URL is hard-coded inside `src/`.

## Local Run Recipe (Both Repositories)

### 1. Start the API (`wms-api`, Python 3.12)

```bash
cd ../wms-api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

export CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
export EVAL_ADMIN_USERNAME=demo_admin
export EVAL_ADMIN_PASSWORD='<local-admin-password>'
export EVAL_AUDITOR_USERNAME=demo_auditor
export EVAL_AUDITOR_PASSWORD='<local-auditor-password>'
export EVAL_TECHNICIAN_USERNAME=demo_technician
export EVAL_TECHNICIAN_PASSWORD='<local-technician-password>'

python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

### 2. Start the UI (`wms-ui`, Node 22)

```bash
npm install
npx playwright install chromium   # Required once for npm test
HOST=127.0.0.1 PORT=5173 VITE_API_BASE_URL=http://127.0.0.1:8000 npm start
```

Open `http://127.0.0.1:5173` and sign in using the `EVAL_*` demo credentials.

## Tests & Recorded Results

### Running Tests

Playwright does not start servers (`webServer` is intentionally omitted in `playwright.config.ts`) and does not auto-load `.env.local` (`manage.py seed_demo` also reads only process environment variables). Ensure both local servers use the same database (`SQLITE_PATH` or default `wms-api/db.sqlite3`), re-run `python manage.py seed_demo` whenever `EVAL_*` credentials change (otherwise login fails with `401`), and export the matching six `EVAL_*` variables in the shell before running Playwright (for example `set -a && . ./.env.local && set +a`):

```bash
set -a && . ./.env.local && set +a   # If using local credentials in .env.local
npm run test:unit                    # Vitest unit/component suite
npm test                             # Playwright Chromium suite (list + full JSON report)
```

### Real Run Results (`2026-11-28`)

#### Production build (`npm run build`) & Vitest (`npm run test:unit`)

- `npm run build` (`tsc -b && vite build`): exited `0` in `228ms` (`DashboardPage` and `UsersPage` lazy-loaded into separate chunks; no large-chunk warnings).
- `npm run test:unit`: **9 test files passed, 49 tests passed, 0 failed, 0 skipped** (`2.44s`):
  - `src/api/__tests__/client.test.ts` (`11` passed)
  - `tests/viteConfig.test.ts` (`3` passed)
  - `src/components/__tests__/ErrorBoundary.test.tsx` (`1` passed)
  - `src/pages/__tests__/ShuttlePage.test.tsx` (`4` passed)
  - `src/pages/__tests__/LoginPage.test.tsx` (`4` passed)
  - `src/pages/__tests__/DashboardPage.test.tsx` (`2` passed)
  - `src/pages/__tests__/MapPage.test.tsx` (`8` passed)
  - `src/pages/__tests__/UsersPage.test.tsx` (`4` passed)
  - `src/auth/__tests__/AppRouting.test.tsx` (`12` passed)

#### Playwright Chromium E2E (`npm test` against `http://127.0.0.1:5173` & `http://127.0.0.1:8000`)

Full JSON report written to `test-results/results.json`: **`9` passed (`expected: 9`), `0` failed (`unexpected: 0`), `0` skipped (`skipped: 0`), `0` flaky (`flaky: 0`)** in `27.2s`.

| Scenario | Status | Duration | Notes |
| --- | --- | --- | --- |
| 1. Technician loads pallet, inspects details + API state, and unloads with confirmation | Passed | 2.8s | Dynamic free bay + `afterEach` cleanup |
| 2. Conflict errors for occupied location and duplicate pallet number without mutating state | Passed | 1.5s | Verified unchanged state via API |
| 3. Client-side load validation (empty fields, qty `0` and `-4`) | Passed | 1.4s | 0 `POST /api/operations/load/` calls |
| 4. Auditor read-only map, dashboard `occupied + free == 24`, shuttle page check, and `403` on load API | Passed | 2.3s | Also verified `/shuttle` status + battery |
| 5. Admin user lifecycle (create technician, login in fresh context, deactivate, login + API fail) | Passed | 4.2s | Unique username per run |
| 6. Role gating redirects (`/users`, `/dashboard` -> `/map`), unauthenticated `/` -> `/login`, bad login error | Passed | 1.9s | — |
| 7. Multi-session sync across technician and admin within 5s without reload | Passed | 8.3s | Verified load and unload sync |
| 8. Mobile viewport (`390x844`) renders 25 cells, load/unload work, no horizontal overflow | Passed | 2.5s | `scrollWidth <= clientWidth` |
| 9. Logout clears state across role switch on same page | Passed | 1.7s | Verified `sessionStorage` + route isolation |

- **Skipped / failing / flaky tests**: None (`0 skipped`, `0 failed`, `0 flaky`).

### What the Tests Cover vs. Do Not Cover

- **Covered**:
  - `npm run test:unit` (Vitest + Testing Library with mocked `fetch`, `matchMedia`, and fake timers): `vite.config.ts` env/host/port resolution, `ApiError` normalisation, Bearer token attachment, `AbortError` passthrough, single-flight `401` refresh + retry + empty access token guard, logout/mid-session deactivation cache wipe, `sessionStorage` `try/catch` resilience, `/login` background `/health/` wakeup + 4-second cold-start notice + transient error copy, role route guards (including post-login forbidden target bypass) without restricted prefetching, top-level `ErrorBoundary`, map grid/validation/conflicts/stale preselected location handling/focus return, shuttle `200`/`404 not_found` empty/error states, dashboard cards/chart accessible summary/movements, and user management validation + disabled self-controls + safeguards.
  - `npm test` (Playwright Chromium): live end-to-end authentication, load/unload workflows, conflict handling, client validation, auditor read-only map + dashboard + `/shuttle` view + `403` enforcement, admin user creation/deactivation, role redirects, 5-second multi-session polling sync, `390x844` mobile layout overflow checks, and logout isolation against local `127.0.0.1:5173` and `127.0.0.1:8000` backed by a fresh migrated & `seed_demo`-populated SQLite DB.
- **Not covered by these UI commands**:
  - Backend Django unit/concurrency test suite (`python manage.py test -v 2` in `wms-api`).
  - Automated E2E runs directly against the hosted Vercel + Render + Neon production URLs or Render cold-start latency in CI (verified locally with mocked timers for the 4-second UI wakeup notice).
  - Non-Chromium browsers (Firefox/WebKit; `playwright.config.ts` targets Chromium per `Design_Round.md`).

## Hosting Notes

- **Stack**: Frontend on **Vercel** ([vercel.json](./vercel.json) rewrites all client routes to `/index.html`); API on **Render** free web service backed by **Neon PostgreSQL**.
- **Cold start**: Render free-tier services sleep when idle and can take up to ~60 seconds to wake on the first request. `LoginPage` sends a silent unauthenticated `GET /health/` on mount to wake the API early, displays a polite `aria-live` notice if login stays pending past 4 seconds, and shows a retry message on network/`408`/`5xx` timeouts without locking the form.
- **Local vs. deployed differences** (in `wms-api/config/settings.py`):
  - **Database**: Local uses SQLite (`SQLITE_PATH` or `db.sqlite3`) with `timeout=20` and `transaction_mode="IMMEDIATE"`; hosted omits `SQLITE_PATH` and parses `DATABASE_URL` (`dj-database-url` + `psycopg[binary]`) with `conn_max_age=600` and PostgreSQL row-level `select_for_update()`.
  - **Static files & WSGI**: Hosted builds run `collectstatic` into `staticfiles/` served by `whitenoise` (`CompressedStaticFilesStorage`, `WHITENOISE_AUTOREFRESH=False`) under `gunicorn config.wsgi:application`; local runs `runserver --noreload` with `WHITENOISE_AUTOREFRESH=True`.
  - **Security**: Hosted requires an explicit `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, `DJANGO_ALLOWED_HOSTS`, and `CORS_ALLOWED_ORIGINS` including the Vercel UI origin; local SQLite tooling falls back to a per-process ephemeral key when `DJANGO_SECRET_KEY` is unset.
- **Hosted data persistence**: All warehouse pallets, movement history, shuttle state, and user accounts live in Neon PostgreSQL rather than Render's ephemeral container filesystem, so data persists across Render free-tier sleeps and restarts.

## Known Limitations & Deferred Work

- **Polling latency**: Map, shuttle, and dashboard poll every 3 seconds when the browser tab is active (up to ~3s update lag rather than push WebSockets/SSE; pauses when the tab is hidden).
- **Tab-scoped session**: Refresh tokens live in `sessionStorage` rather than `HttpOnly` cookies (see [DESIGN.md](./DESIGN.md)), so opening the app in a new browser tab requires signing in again.
- **Read-only shuttle & capped movements**: Shuttle identifier/status/battery are database-backed and read-only; `/api/movements/` is capped at `?limit=1..500` and `/api/dashboard/` shows the latest 10 movements without pagination or export.
- **Cold-start wait**: The first request after a Render free-tier sleep can take up to ~1 minute before the API responds.
