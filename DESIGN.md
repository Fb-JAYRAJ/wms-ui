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
- Ambiguity resolution:
  - Direct visits to `/` or unknown authenticated routes redirect to `/map`.
  - Direct visits to a forbidden route (e.g. a technician navigating to `/users` or `/dashboard`) redirect immediately to `/map` as required, rather than showing a dead-end 403 screen.
  - Because `react-router` handles client-side routing cleanly on `BrowserRouter`, authenticated users visiting `/login` redirect to `/map` (or their allowed target).

## 5. Responsive Shell & Deferred Feature Work
- Built with Mantine `AppShell` (`Navbar` collapsible via `Burger` on mobile viewports), displaying current `username`, `role` badge, and a `Logout` button in the header.
- **Deferred work**: Full interactive warehouse 5x5 map, load/unload dialogs, shuttle polling details, full auditor dashboard tables, user administration CRUD, and Chromium Playwright end-to-end tests are deferred to subsequent feature milestones.
