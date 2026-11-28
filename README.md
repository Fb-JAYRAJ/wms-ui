# Warehouse Management System — UI

Frontend scaffold for the Warehouse Management System built with Vite, React, TypeScript, Mantine, TanStack Query, React Router, and Recharts.

- Specification: [Design_Round.md](./Design_Round.md)
- API contract: [API_CONTRACT.md](./API_CONTRACT.md)
- Design decisions: [DESIGN.md](./DESIGN.md)
- Token storage trade-off notes: [DESIGN_NOTES.md](./DESIGN_NOTES.md)

## Runtime Requirements

- Node.js 22 (`>=22.12.0 <23`, pinned in `package.json` and `.nvmrc`)

## Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit secrets or passwords):

- `VITE_API_BASE_URL` (fallback: `REACT_APP_API_BASE_URL`, fallback: `http://127.0.0.1:8000`)
- `HOST` (default: `127.0.0.1`)
- `PORT` (default: `5173`)
- `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD`
- `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD`
- `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD`

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied via `EVAL_*` environment variables and never stored in this repository).

## Commands

```bash
npm install
npm start       # Starts Vite dev server on $HOST:$PORT (default 127.0.0.1:5173)
npm run build   # Type-checks and builds production bundle into dist/
npm test        # Runs Vitest unit and component tests
```

## Test Coverage & Known Untested Behaviour

- **Covered by `npm test` (Vitest + Testing Library)**:
  - `vite.config.ts` `HOST`/`PORT` binding and `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / default URL resolution
  - `ApiError` normalisation for contract errors and malformed/network failures
  - Typed API client JWT attachment, single-flight `401` token refresh + retry, and automatic logout on refresh failure
  - `sessionStorage` safe `try/catch` handling when storage throws
  - Login validation/error display, role-based navigation links, forbidden-route redirects to `/map`, header identity, and logout
  - Warehouse map 5×5 grid rendering (`A1` transfer point, `Free`, `Occupied`, legend), role-gated controls (auditor read-only vs technician/admin load & unload), client-side load validation, `409` conflict/`field_errors` display, unload confirmation & `409 location_empty` refresh, last-good-map retention on fetch failure, `Asia/Kolkata` timestamp formatting, and dialog focus return
  - Shuttle status rendering (identifier, status text badge, battery progress + percentage), empty state, and error handling
  - Auditor dashboard cards, 7-day `Asia/Kolkata` chart accessible summary & caption, pallets summary, recent movements table, and error banner
  - Admin users table + mobile card collapse, create-user validation & API `field_errors`, deactivate confirmation, reactivate, set-password, and safeguard error display (`self_deactivation`, `self_role_change`, `last_active_admin`)
- **Verified against live local API (`http://127.0.0.1:8000`)**:
  - CORS preflight for `http://127.0.0.1:5173`, login + `/api/auth/me/` for `admin`, `auditor`, and `technician`, `GET /api/locations/`, `GET /api/shuttle/`, `GET /api/dashboard/`, `GET /api/users/`, and live validation/safeguard responses (`409` load/unload conflicts, `400 self_deactivation`, `400 self_role_change`, `400 password_too_short`, `400 unique`)
- **Currently untested / deferred**:
  - Automated Playwright Chromium E2E suite against live UI + API servers (deferred; `playwright-report` / `test-results` gitignored) and live Chrome visual/360px/polling verification (Chrome remote debugging was unavailable; verified via CSS rules, responsive containers, and jsdom component tests)
