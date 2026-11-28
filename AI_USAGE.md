# AI usage

I used AI tools throughout this assessment. This is an accurate summary of how.

## Tools and what they supported
- **Claude (chat):** planning the architecture and design decisions, writing the step-by-step build prompts, reviewing agent output and test results against the brief, and troubleshooting setup and deployment.
- **Google Antigravity with a Gemini model:** generated and edited most of the code in both repositories from those prompts (Django REST API, React + TypeScript UI, Vitest and Playwright tests, documentation drafts).

## Workflow
1. Read the brief and fixed the key design decisions before coding: data model, concurrency approach, how the seven-day history is defined, and permissions.
2. Wrote a shared API contract (`API_CONTRACT.md`) so the API and UI repositories stay consistent.
3. Built the API, then the UI, one prompt at a time, committing after each step.
4. After each step, reviewed the output and asked for explanations of the critical flows (concurrent loads, token rejection after deactivation, history calculation).
5. Ran two review passes (one per repository) where the agent acted as a strict reviewer against the brief, and reviewed its findings before accepting the fixes.

## How I checked the output
- Ran the Django test suite, the Vitest suite and the Playwright suite myself, not only through the agent.
- Exercised the running local API with curl: login, permission denials, load, unload and conflict cases.
- Tested the UI manually in the browser as all three roles, including user deactivation and reactivation, the self-deactivation guard, and switching users in one tab.
- Cloned both pushed repositories into a fresh temporary directory, installed from scratch, seeded an empty database, started both servers on different ports and ran the Playwright suite. This passed on the final commits.
- Checked the deployed API health endpoint, all three hosted logins, and the CORS preflight from the hosted UI origin.

## Concrete corrections to the AI-generated work or plan
- Removed shuttle-status blocking of load and unload: the brief says operations complete immediately and nothing can change the shuttle status.
- Restricted role changes so admins can only assign auditor or technician.
- Made an explicitly supplied `SQLITE_PATH` take precedence over `DATABASE_URL`, as the brief requires.
- Changed `npm test` to run Playwright, as the brief requires, and moved the Vitest suite to `npm run test:unit`.
- Added the shared contract file after noticing the build prompts referred to one that did not exist yet.
- Review pass on the API found and fixed: a 500 response on non-numeric user IDs (now 404), a trailing-newline bypass in the location-code regex, a startup failure from a trailing slash in `CORS_ALLOWED_ORIGINS`, a missing proxy HTTPS header setting for the hosted deployment, and untested error-handler and `collectstatic` paths.
- Review pass on the UI found and fixed: the shuttle "no data" case not matching the API's 404 response, in-flight requests not being cancelled on logout, a stale dashboard after load/unload, no top-level error boundary, and a crowded chart on narrow screens.
- A test failure during the final check came from running my clean-clone script twice at once on the same ports and the same warehouse, not from the application. I added a port check to the script, and the suite passed on repeated single runs.

## Remaining uncertainty
- The coding agent could not run its own checks in a real Chrome session. Real-browser behaviour was covered by the Playwright suite and by my manual testing, not by the agent.
- The concurrency test runs on SQLite. On the hosted PostgreSQL database the same protection relies on the partial unique constraints and atomic transactions, but I did not run a concurrent-load test against PostgreSQL.
- The Playwright suite assumes exclusive use of the warehouse and should be run one at a time.
- Hosted free tiers sleep when idle, so the first request can take up to about a minute.
- Updates use 3-second polling, not websockets. I have not load-tested the system.
