# Design Decisions (UI Foundation)

This document records initial architectural choices and ambiguity resolutions for the Warehouse Management System frontend, aligned with `Design_Round.md` and `API_CONTRACT.md`.

## 1. Runtime Configuration
- **API Base URL**: Configured in `vite.config.ts` via `define.__API_BASE_URL__`, resolving `VITE_API_BASE_URL` -> `REACT_APP_API_BASE_URL` -> `API_BASE_URL` -> `http://127.0.0.1:8000` (with trailing slashes stripped). No API URLs are hard-coded inside `src/`.
- **Dev Server Binding**: `npm start` runs Vite (`vite`), honouring `HOST` (default `127.0.0.1`) and `PORT` (default `5173`). When `PORT` is explicitly set, `strictPort` is enabled so port collisions fail fast instead of silently shifting ports.

## 2. Typed API Client & Error Handling
- Implemented in `src/api/client.ts` and `src/api/errors.ts`.
- Automatically attaches `Authorization: Bearer <access>` on authenticated requests.
- Normalises all error payloads into `ApiError` (`status`, `detail`, `code`, `field_errors`), including non-JSON or network failures (`status: 0`, `code: "network_error"`).
- On a `401` response for authenticated endpoints, deduplicates concurrent refresh requests via a single in-flight promise (`POST /api/auth/refresh/`), retries the failed request once, and triggers logout (`clearTokens()` + query cache clear + auth state reset) if refresh fails or is unavailable.
- Login (`/api/auth/login/`) and refresh (`/api/auth/refresh/`) requests set `skipAuthRefresh: true` so invalid credentials surface their `ApiError` directly without triggering a refresh loop.

## 3. Authentication & Token Storage
- Access tokens live strictly in memory; refresh tokens live in `sessionStorage` with `try/catch` guards. See `DESIGN_NOTES.md` for trade-offs.
- On initial load, if a refresh token exists in `sessionStorage`, `AuthProvider` refreshes the access token and calls `GET /api/auth/me/` to hydrate the user before rendering protected routes.

## 4. Routing & Role-Based Access
- Protected routes require authentication; unauthenticated visitors are redirected to `/login` (preserving intended destination in location state).
- Role permissions:
  - `/map` and `/shuttle`: `admin`, `auditor`, `technician`
  - `/dashboard`: `admin`, `auditor`
  - `/users`: `admin`
- **Routing Ambiguities & Performance**:
  - Direct visits to `/` redirect to `/map`.
  - Direct visits to a forbidden route (e.g. a technician navigating to `/users` or `/dashboard`) redirect immediately to `/map` without mounting the page component or fetching restricted endpoints (`/api/dashboard/`, `/api/users/`).
  - Unrecognised authenticated routes render a friendly `NotFoundPage` with a link back to `/map`, while unauthenticated requests redirect to `/login`.
  - `DashboardPage` and `UsersPage` are lazy-loaded via `React.lazy` + `Suspense` so `recharts` is split into an async chunk instead of inflating the initial bundle.
  - Mid-session `401` refresh failures or deactivated accounts clear memory tokens and QueryClient cache, return to `/login`, and display a short `sessionMessage` alert.

## 5. Responsive Shell & Warehouse Map Decisions
- **Shell**: Built with Mantine `AppShell` (`Navbar` collapsible via `Burger` on mobile viewports), displaying current `username`, `role` badge, and a `Logout` button in the header.
- **Warehouse Map (`src/pages/MapPage.tsx`)**:
  - Uses a 5×5 CSS grid (`A–E` columns across, `1–5` rows down) with explicit row/column labels, `minmax(0, 1fr)` columns, and truncated pallet numbers so 360px screens fit without horizontal overflow.
  - `A1` is rendered as a non-interactive `<div>` (`Transfer point`, blue dashed styling) so it is never clickable for load or unload.
  - Free storage cells are green (`Free`); occupied storage cells are red (`Occupied` + pallet number) with WCAG AA text contrast (`>= 4.5:1`). For `technician` and `admin`, both occupied and free storage cells render as `<button>` controls (free cells open the Load dialog preselected to that location; occupied cells open the Details dialog). Keeping `<button>` across occupied/free transitions preserves DOM identity for Mantine `returnFocus`. For `auditor`, free cells are non-interactive `<div>` elements and no Load/Unload controls are rendered.
  - Polling runs via TanStack Query `refetchInterval: 3000`, `refetchIntervalInBackground: false`, and `refetchOnWindowFocus: true`. When a background poll fails, the last known grid remains rendered beneath the error banner.
  - Destination selection in the Load dialog uses `NativeSelect` listing only currently free storage bays (`A1` excluded) so keyboard navigation, mobile pickers, and standard `<select>` automation work natively.
  - If `POST /api/operations/unload/` fails with `409 location_empty`, the details dialog retains a snapshot of the pallet while refreshing the grid so the conflict error stays visible until dismissed.

## 6. Shuttle, Dashboard & User Administration Decisions
- **Shuttle (`src/pages/ShuttlePage.tsx`)**: Polls `GET /api/shuttle/` every 3 seconds (`refetchIntervalInBackground: false`, `refetchOnWindowFocus: true`), displays explicit status text inside the status badge (never colour alone), renders a progress bar plus numeric percentage, and shows distinct loading, error (keeping last good telemetry visible), and empty states.
- **Dashboard (`src/pages/DashboardPage.tsx`)**: Polls `GET /api/dashboard/` every 3 seconds; renders 3 capacity/occupancy cards, a Recharts `BarChart` for 7-day `Asia/Kolkata` history with a caption clarifying `23:59:59 IST` past snapshots vs live today, an `aria-label` summary plus visually-hidden `<table>` alternative, pallets summary, and recent movements wrapped in horizontal scroll containers (`Table.ScrollContainer`) so 360px viewports never scroll horizontally at the page level.
- **Users (`src/pages/UsersPage.tsx`)**: Uses `useMediaQuery('(max-width: 47.99em)')` (`getInitialValueInEffect: false`) to switch cleanly between a semantic `<Table>` on desktop and `<Card>` list on mobile without duplicating `data-testid` attributes in the DOM. For the signed-in admin's own row, role-change and deactivate controls are disabled in the UI with explanatory helper text/tooltip instead of failing after confirmation; server-side safeguard errors (`last_active_admin`) remain displayed cleanly for other rows. Client-side checks validate non-empty required inputs so server-side rules (e.g., 12-character minimum password, duplicate username) surface exact API `detail` and `field_errors`. Role dropdowns allow assigning only `auditor` or `technician`.

## 7. End-to-End Testing & Deferred Work
- **Playwright E2E Suite (`playwright.config.ts`, `tests/e2e/`)**:
  - Runs Chromium only with `workers: 1` and `fullyParallel: false` because tests share a single mutable warehouse/SQLite database.
  - Does not define a `webServer` block; UI (`UI_BASE_URL` / `BASE_URL` / `http://127.0.0.1:5173`) and API (`API_BASE_URL` / `http://127.0.0.1:8000`) are started externally.
  - Outputs both `list` and full `json` reports (`PLAYWRIGHT_JSON_OUTPUT_FILE` or `test-results/results.json`), keeping traces (`retain-on-failure`) and screenshots (`only-on-failure`).
  - Reads credentials strictly from `EVAL_*` environment variables, dynamically selects free bays from `GET /api/locations/`, generates unique pallet/barcode/username suffixes, and unloads any loaded locations in `afterEach` so runs are repeatable regardless of prior seed state.
- **Deferred Work**: Hosted deployment URLs and `AI_USAGE.md` remain for final submission packaging.
