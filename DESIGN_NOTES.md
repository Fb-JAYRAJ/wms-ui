# Design Notes

## Token Storage Trade-off (Access Token in Memory, Refresh Token in `sessionStorage`)

- **Current implementation**:
  - The SimpleJWT **access token** is held only in module-level JavaScript memory (`src/api/tokenStorage.ts`). It is never written to `localStorage`, `sessionStorage`, or cookies.
  - The SimpleJWT **refresh token** is persisted in `window.sessionStorage` under `wms_refresh_token`, with all reads and writes wrapped in `try/catch` so restricted environments do not throw.
- **Benefits**:
  - Closing the tab ends the session automatically (`sessionStorage` is tab-scoped and ephemeral compared to `localStorage`).
  - Reloading the page within the same tab transparently restores the session via `POST /api/auth/refresh/` followed by `GET /api/auth/me/`.
  - The short-lived access token is never persisted on disk or in Web Storage.
- **Trade-offs & Risks**:
  - `sessionStorage` is still accessible to same-origin JavaScript, so an XSS vulnerability could read the refresh token while the tab is open.
  - Opening a link in a new tab starts without an active session and requires signing in again because `sessionStorage` is not shared across tabs.
- **Later improvement**:
  - Move the refresh token to an `HttpOnly`, `Secure`, `SameSite` cookie set by the backend so JavaScript never handles refresh tokens directly. This was deferred to stay aligned with the current JSON `{access, refresh, user}` API contract and separate local origins (`127.0.0.1:5173` and `127.0.0.1:8000`).
