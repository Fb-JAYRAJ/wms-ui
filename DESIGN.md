# System Design — Warehouse Management System

This document is the unified design reference for both the **UI (`wms-ui`)** and **API (`wms-api`)** repositories, aligned with [Design_Round.md](./Design_Round.md) and [API_CONTRACT.md](./API_CONTRACT.md).

## 1. Interpretation of the Brief

- **Warehouse floor**: A 5×5 grid (`A–E` columns across, `1–5` rows down; locations `A1..E5`). `A1` is the transient transfer point (never storable, never unloadable), leaving **24 storage bays** (`A2..E5`), each holding at most one stored pallet.
- **Immediate operations**: Pallet `load` (palletization at `A1` and transfer to a free storage bay) and `unload` (return from a storage bay to `A1` and exit warehouse stock) complete immediately in a single atomic transaction without hardware simulation or animation. Shuttle status is persistent telemetry viewed on its dedicated page and never blocks load or unload operations.
- **Persistence & access control**: All warehouse, movement, shuttle, and user account state is persisted in a relational database (SQLite locally or PostgreSQL in hosted deployments). Role restrictions (`admin`, `auditor`, `technician`) are enforced on the backend and mirrored in the UI.

## 2. Architecture

- **Frontend (`wms-ui`)**: React 19 + TypeScript SPA built with Vite 8, Mantine 9 (`AppShell` + responsive components), React Router 8, TanStack Query 5, and Recharts 3. Deployed on Vercel with client-side route rewrites (`vercel.json`: `/(.*) -> /index.html`).
- **Backend (`wms-api`)**: Django 5.2 LTS + Django REST Framework + `djangorestframework-simplejwt` (`JWTAuthentication`), `django-cors-headers`, `whitenoise`, and `gunicorn`. Exposes JSON REST endpoints under `/api/` plus `GET /health/`.
- **Contract boundary**: Both repositories conform to [API_CONTRACT.md](./API_CONTRACT.md). All API URLs are injected into the UI at Vite build/dev time via `define.__API_BASE_URL__` (`VITE_API_BASE_URL` -> `REACT_APP_API_BASE_URL` -> `API_BASE_URL` -> `http://127.0.0.1:8000`).

## 3. Data Model & Constraints (`wms-api`)

- **`accounts.User` (`AbstractUser`)**:
  - Adds `role` (`admin | auditor | technician`, default `technician`) enforced at the database level via `CheckConstraint` (`accounts_user_valid_role`).
  - Uses `is_active` for soft deactivation instead of hard deletes so historical pallet and movement foreign keys remain intact.
  - Custom `UserManager.create_superuser` defaults `role="admin"`.
- **`warehouse.Location`**:
  - Stores `code` (`^[A-E][1-5]$`, unique), `row` (`1..5`), `col` (`A..E`), and `is_transfer_point`.
  - Database `CheckConstraint`s enforce `row` `1..5`, `col` `A..E`, and `is_transfer_point=True` if and only if `code="A1"`.
- **`warehouse.Pallet`**:
  - Stores `pallet_number`, `barcode`, `item_name`, `quantity` (`> 0`), `location` (`ForeignKey` with `on_delete=PROTECT` and `limit_choices_to={"is_transfer_point": False}`), `status` (`stored | unloaded`), `loaded_at`, `unloaded_at`, `loaded_by`, and `unloaded_by`.
  - **Partial unique constraints**: Three conditional `UniqueConstraint`s (`condition=Q(status="stored")`) on `location`, `pallet_number`, and `barcode` guarantee at most one active stored pallet per bay and unique active pallet numbers/barcodes, while allowing previously unloaded pallet numbers, barcodes, and bays to be reused cleanly over time.
  - `Pallet.clean()` rejects blank strings, rejects `location.is_transfer_point`, rejects `unloaded_*` fields on `stored` rows, and rejects `unloaded_at < loaded_at`.
- **`warehouse.Movement`**:
  - Immutable audit log (`load | unload`) referencing `Pallet` (`PROTECT`) and `User` (`PROTECT`), indexed on `created_at`.
  - Snapshots `location_code`, `pallet_number`, `barcode`, `item_name`, and `quantity` at event time so movement history stays self-contained.
- **`warehouse.Shuttle`**:
  - Stores `identifier` (unique), `status` (`idle | busy | charging | fault | offline`), `battery_percent` (`0..100` via `CheckConstraint`), and `updated_at`.

## 4. Roles & Permission Enforcement (Backend as Source of Truth)

- **Backend enforcement (`accounts/permissions.py`)**:
  - `IsAdminRole`, `IsAuditorOrAdmin`, and `IsTechnicianOrAdmin` verify `user.is_authenticated`, `user.is_active`, and `user.role`.
  - `SIMPLE_JWT["CHECK_USER_IS_ACTIVE"] = True` and `RefreshSerializer` reject deactivated users immediately on both existing access tokens and refresh attempts (`401`).
  - `GET /api/locations/`, `GET /api/pallets/`, `GET /api/pallets/<id>/`, `GET /api/shuttle/`, and `GET /api/auth/me/` are available to any active authenticated user.
  - `POST /api/operations/load/` and `POST /api/operations/unload/` require `technician` or `admin` (`auditor` receives `403`).
  - `GET /api/dashboard/` and `GET /api/movements/` require `auditor` or `admin` (`technician` receives `403`).
  - `/api/users/` (`GET`, `POST`, `PATCH`, `POST .../set-password/`) requires `admin`. Both creation and patching restrict assignable roles to `auditor | technician` (`admin` assignment via API returns `400`).
  - Admin safeguards inside `UserAdminSerializer`: rejects self-deactivation (`self_deactivation`), rejects self-role-change (`self_role_change`), and locks admin rows with `transaction.atomic()` + `select_for_update()` to block demoting or deactivating the last active admin (`last_active_admin`).
- **UI reflection (`wms-ui`)**:
  - `RequireAuth` redirects unauthenticated visitors to `/login`; after login, `LoginPage` and `GuestOnlyRoute` verify `canRoleVisitPath` so an unauthenticated visit to a role-restricted route does not bounce through a forbidden URL before landing on `/map`.
  - `RoleRoute` enforces route roles (`/map` and `/shuttle` for all; `/dashboard` for `auditor | admin`; `/users` for `admin`) and redirects direct visits to forbidden URLs straight to `/map` before mounting restricted components or firing restricted queries.
  - `DashboardPage` and `UsersPage` are lazy-loaded via `React.lazy` + `Suspense`, splitting Recharts into a separate async chunk.
  - Auditors see no Load or Unload controls; on `UsersPage`, the signed-in admin's own role selector and deactivate controls are disabled in the UI with explanatory tooltip/helper text (`aria-describedby`) while server safeguards remain active for other rows (e.g., last active admin).
  - Top-level `ErrorBoundary` renders a recoverable fallback UI without leaking internal error strings if an unexpected runtime error occurs.

## 5. Validation Policy

- **Load & unload (`warehouse/serializers.py` and `src/pages/map/validation.ts`)**:
  - `pallet_number`: trimmed, non-empty, max `50` characters.
  - `barcode`: trimmed, non-empty, max `50` characters.
  - `item_name`: trimmed, non-empty, max `120` characters.
  - `quantity`: strict integer (`StrictIntegerField` rejects booleans on API; integer parser on UI), `1..100000`.
  - `location`: pattern `^[A-E][1-5]$`, rejecting `A1` (`invalid_location`).
  - The UI mirrors these rules client-side on the Load dialog (`destination` select lists only currently free storage bays, excluding `A1`), preventing invalid requests while still surfacing any backend `400`/`409` `field_errors` beneath fields.
- **Users & passwords (`accounts/serializers.py` and `src/pages/users/`)**:
  - API disables password whitespace trimming (`trim_whitespace=False`), enforces `12..128` characters with zero whitespace, and runs Django's `AUTH_PASSWORD_VALIDATORS`.
  - UI checks required fields client-side and forwards non-empty inputs to the API so server password/uniqueness rules (`password_too_short`, `unique`) render under the corresponding fields.

## 6. Concurrency Approach & 409 Behaviour

- **Atomic locking (`warehouse/services.py`)**:
  - `load_pallet` and `unload_pallet` execute inside `transaction.atomic()` using `Location.objects.select_for_update()` (plus `Pallet.objects.select_for_update()` on unload).
  - SQLite configures `timeout=20` and `transaction_mode="IMMEDIATE"` so concurrent write transactions serialize cleanly at start rather than failing mid-transaction snapshot upgrades; PostgreSQL uses row-level locking.
  - `Pallet.objects.create(...)` is wrapped in an inner savepoint (`with transaction.atomic():`) that converts partial unique constraint `IntegrityError`s into HTTP `409` domain errors: `location_occupied`, `duplicate_pallet`, and `duplicate_barcode`. Unloading an empty bay raises `409` `location_empty`.
- **UI conflict handling**:
  - On `409` during load, `LoadPalletModal` displays the conflict message inside `load-error` and refreshes `GET /api/locations/` when `location_occupied` occurs so the destination list reflects current availability.
  - On `409 location_empty` during unload, `PalletDetailsModal` displays `unload-error` while retaining a snapshot of the pallet details and refreshes the map immediately.

## 7. Occupancy History Definition & Relationship to Current State

- Implemented in `warehouse.services.build_occupancy_history` (`wms-api/warehouse/services.py`):
  - Returns 7 chronological daily entries ending today in `Asia/Kolkata` (`KOLKATA_TZ`).
  - Each **past day** counts `Pallet` records active at `23:59:59.999999 IST` (`loaded_at <= cutoff` and (`unloaded_at is None` or `unloaded_at > cutoff`)).
  - **Today's entry** equals the live count of `Pallet` rows with `status="stored"`.
  - For every day, `free = 24 - occupied`.
- Because `seed_demo` populates real `Pallet` and `Movement` rows across the 7-day window rather than synthetic summary rows, past end-of-day occupancy and today's live state are computed from the exact same underlying table and stay mutually consistent after subsequent loads and unloads.

## 8. Seeding Strategy & Idempotency (`seed_demo`)

- `python manage.py seed_demo` validates all six `EVAL_*` variables and distinctness of usernames before touching the database, and never prints passwords.
- **Locations**: `A1..E5` are created via `get_or_create` (with `is_transfer_point=(code == "A1")`).
- **Demo users**: Only the three `EVAL_*_USERNAME` accounts are created/updated (`role`, `is_active=True`, staff/superuser flags for admin, password via `set_password`); existing non-demo accounts are untouched.
- **Shuttle**: `SHUTTLE-01` (`idle`, `87%`) is created only if `Shuttle.objects.exists()` is `False`.
- **Sample history**: Uses `random.Random(20261201)` anchored to `Asia/Kolkata` local time, seeding strictly monotonic load/unload movements ending at 8–12 stored pallets **only when both `Pallet` and `Movement` tables are empty**, so re-running `seed_demo` preserves live warehouse state.

## 9. Authentication, Token Storage Trade-Offs & Cold-Start Handling

- **Token storage (`src/api/tokenStorage.ts`, merged from previous `DESIGN_NOTES.md`)**:
  - The SimpleJWT **access token** (60-minute lifetime) is kept solely in JavaScript module memory and never written to `localStorage`, `sessionStorage`, or cookies.
  - The SimpleJWT **refresh token** (7-day lifetime) is stored in `window.sessionStorage` under `wms_refresh_token`, with all reads/writes wrapped in `try/catch` so restricted storage environments do not throw.
  - **Benefits**: Closing the browser tab ends the session automatically (`sessionStorage` is tab-scoped), reloading within the same tab restores the session silently via `POST /api/auth/refresh/` + `GET /api/auth/me/`, and short-lived access tokens stay off disk.
  - **Trade-offs & risks**: `sessionStorage` remains readable to same-origin JavaScript if an XSS flaw existed, and opening a link in a new tab starts unauthenticated. Moving refresh tokens to `HttpOnly; Secure; SameSite` cookies is a clear future hardening step, deferred here to preserve the cross-origin JSON `{access, refresh, user}` contract across separate local/hosted origins.
- **Session lifecycle (`src/api/client.ts`, `src/auth/AuthContext.tsx`)**:
  - Authenticated requests attach `Authorization: Bearer <access>`.
  - On `401`, concurrent requests share a single in-flight `refreshAccessToken()` promise (`POST /api/auth/refresh/`), retry once, and on failure clear tokens, cancel in-flight queries, clear `QueryClient` cache, return to `/login`, and display a short `sessionMessage` notice.
  - Manual logout clears memory tokens and `sessionStorage`, cancels in-flight queries (`AbortSignal`), clears `QueryClient` cache, and resets `sessionMessage` so a different user signing in on the same tab sees zero stale data.
- **Cold-start wakeup (`src/pages/LoginPage.tsx`)**:
  - Mounting `/login` triggers a silent unauthenticated `GET /health/` (ignoring errors) to wake sleeping free-tier API hosting early.
  - If login submission stays pending longer than 4 seconds, an `aria-live="polite"` notice under the form informs the user that free hosting can take up to a minute to wake; it hides immediately on completion or failure without permanently disabling the form.
  - Network, `408`, and `5xx` errors display a retry-in-a-moment message distinct from `401` invalid credentials.

## 10. Polling Approach

- `MapPage` (`GET /api/locations/`), `ShuttlePage` (`GET /api/shuttle/`), and `DashboardPage` (`GET /api/dashboard/`) poll via TanStack Query with `refetchInterval: 3000`, `refetchIntervalInBackground: false` (pausing when the browser tab is hidden), and `refetchOnWindowFocus: true`.
- This meets the brief's 5-second multi-session update target without WebSocket/SSE infrastructure, shows a subtle updating badge during background refreshes, and preserves the last known view beneath an error banner if a poll fails.

## 11. Uniform Error Format

- **Backend (`config/exceptions.py`, `config/urls.py`)**: `custom_exception_handler` plus JSON `handler404` and `handler500` normalize all DRF/Django validation, auth, permission, conflict, and 404/500 errors into `{"detail": string, "code": string, "field_errors": Record<string, string[]>}`.
- **Frontend (`src/api/errors.ts`, `src/api/client.ts`)**: `normalizeApiError` converts any HTTP error response or network failure (`status: 0`, `code: "network_error"`) into a typed `ApiError`; aborted `AbortSignal` requests propagate `AbortError` instead of triggering false network-error alerts, and `shuttleApi.getStatus` maps `404` `not_found` from `/api/shuttle/` to `null` so an empty shuttle table renders the empty state rather than an error banner.

## 12. Accessibility, Mobile & UX Decisions

- **Non-colour indicators & contrast**: Map cells (`Free`, `Occupied`, `Transfer point` dashed `A1`) and shuttle/movement badges combine distinct colours, borders, and explicit text labels meeting WCAG AA/AAA text contrast (`>= 4.5:1`).
- **Keyboard & screen readers**: Global `:focus-visible` outlines (`#124b82`), `aria-live="polite"` notifications and `aria-live="assertive"` error alerts, labelled Mantine modals with focus trapping and `returnFocus`, accessible `NativeSelect` inputs, and both `aria-label` summary + visually hidden `<table>` alternative for the Recharts 7-day chart.
- **Timestamps & routes**: Every displayed timestamp is formatted in `Asia/Kolkata` (`IST`) with visible zone labelling; each route sets `document.title`; unknown authenticated paths render a friendly `NotFoundPage` with a link back to `/map`.
- **Mobile (`360px`–`390px`)**: `AppShell` collapses navigation behind a `Burger` drawer; header items truncate safely (`minWidth: 0`, `flexShrink: 0` on badge/logout); the 5×5 map grid uses `minmax(0, 1fr)` columns with truncated pallet numbers; Dashboard chart and tables scroll inside `Table.ScrollContainer` / overflow wrappers rather than expanding the page; `UsersPage` uses `useMediaQuery('(max-width: 47.99em)')` to render a desktop `<Table>` or mobile `<Card>` list without duplicating `data-testid` attributes.

## 13. Trade-Offs & Deferred Work

- **Trade-offs**:
  - 3-second polling instead of WebSockets/SSE (simpler stateless WSGI deployment, slight network overhead while tab is active).
  - `sessionStorage` refresh tokens instead of `HttpOnly` cookies (works across separate origins without cookie `SameSite`/CSRF setup, exposes refresh token to same-origin JS).
  - Serial E2E execution (`workers: 1`) against a shared warehouse DB rather than isolated per-worker DBs.
- **Deferred / out of scope**:
  - No shuttle status editing, battery simulation, or hardware protocol integration (read-only per brief).
  - `GET /api/movements/` supports `?limit=1..500` without cursor pagination or CSV export; `DashboardPage` shows the 10 most recent movements from `/api/dashboard/`.
  - `evaluation.json` lives in `wms-api` (`setup_commands` + `ready_path: "/health/"`) rather than duplicating it in `wms-ui`.
  - No live refresh-token revocation list (`SIMPLE_JWT` blacklisting) beyond immediate `is_active` rejection (`CHECK_USER_IS_ACTIVE = True`).
