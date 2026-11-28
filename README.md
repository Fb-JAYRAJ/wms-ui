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
- `API_BASE_URL`: Secondary fallback API base URL (and target API URL for E2E test runners)
- `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD`: Local demo admin credentials (used only by local/evaluation tooling)
- `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD`: Local demo auditor credentials
- `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD`: Local demo technician credentials

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician` (passwords are never stored in this repository).

### Pointing the UI at a Local or Hosted API

Because `vite.config.ts` resolves the API base URL at dev/build time via `define.__API_BASE_URL__` (`VITE_API_BASE_URL` -> `REACT_APP_API_BASE_URL` -> `API_BASE_URL` -> `http://127.0.0.1:8000`):

- **Local API (default)**: start the Django API on `http://127.0.0.1:8000` and run `npm start` without overrides, or set `VITE_API_BASE_URL=http://127.0.0.1:8000` in `.env.local`.
- **Hosted API**: build or run with `VITE_API_BASE_URL=https://your-api-host.example.com npm run build` (and configure `CORS_ALLOWED_ORIGINS` on the API to allow your hosted UI origin).

## Setup, Run, Build & Test

```bash
npm install
npm start       # Starts Vite dev server on $HOST:$PORT (default 127.0.0.1:5173)
npm run build   # Type-checks with tsc -b and builds dist/
npm test        # Runs Vitest unit and component tests (non-interactive)
```

## Verification Status

- **Covered by automated Vitest + Testing Library suite (`npm test`)**:
  - `vite.config.ts` `HOST`/`PORT` binding and `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` / default URL resolution
  - `ApiError` normalisation and typed API client Bearer attachment, single-flight `401` token refresh + retry, and automatic logout with session notice on refresh/deactivation failure
  - `sessionStorage` `try/catch` resilience and QueryClient cache wipe on logout/user switch
  - Login form validation, API error banners, role-based navigation, direct-route redirects to `/map` without prefetching restricted endpoints (`/api/dashboard/`, `/api/users/`), friendly 404 route, and per-page `document.title`
  - Warehouse 5×5 map grid states (`A1` non-clickable transfer point, `Free`, `Occupied`, legend), role-gated controls, client-side load validation, `409` & `field_errors` display, unload confirmation & `409 location_empty` refresh, last-good-map retention on fetch failure, `Asia/Kolkata` formatting, and modal focus return
  - Shuttle status rendering (identifier, status text badge, battery progress + percentage), empty state, and error handling
  - Auditor dashboard cards, 7-day `Asia/Kolkata` chart accessible summary & caption, pallets summary, recent movements table, and error banner
  - Admin users table + mobile card collapse, disabled self-row deactivate/role controls with helper text, server safeguard errors (`last_active_admin`), create-user validation & `field_errors`, deactivate confirmation, reactivate, and set-password flows
- **Verified against live local API (`http://127.0.0.1:8000`)**:
  - CORS preflight for `http://127.0.0.1:5173`, login + `/api/auth/me/` for `admin`, `auditor`, and `technician`, `GET /api/locations/`, `GET /api/shuttle/`, `GET /api/dashboard/`, `GET /api/users/`, and live validation/safeguard responses (`409` load/unload conflicts, `400 self_deactivation`, `400 self_role_change`, `400 password_too_short`, `400 unique`)
- **Not yet verified / deferred**:
  - Playwright Chromium end-to-end test suite against live UI + API servers (`npm test` currently runs Vitest component/unit tests; Playwright + `PLAYWRIGHT_JSON_OUTPUT_FILE` E2E suite is not yet added)
  - Live interactive browser verification in Chrome (Chrome remote debugging `DevToolsActivePort` was unavailable)
  - Hosted deployment URLs and `AI_USAGE.md` documentation
