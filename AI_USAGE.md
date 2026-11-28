# AI usage

I used AI tools throughout this assessment. Summary of the actual workflow:

## Tools
- Claude (chat): planning the architecture and design decisions, writing the step-by-step build prompts, reviewing the agent output and test results against the brief, and troubleshooting setup and deployment.
- Google Antigravity with a Gemini model: generated and edited most of the code in both repositories from those prompts (Django REST API, React + TypeScript UI, Vitest and Playwright tests).

## Workflow
1. Read the brief and fixed the key design decisions myself before coding (data model, concurrency approach, history definition, permissions).
2. Wrote a shared API contract (API_CONTRACT.md) so the API and UI repositories stay consistent.
3. Built the API and the UI in small steps, one prompt at a time, committing after each step.
4. Reviewed output after each step and asked for explanations of the critical flows (concurrent loads, token rejection after deactivation, history calculation).

## Verification I performed
- Ran the Django test suite, the Vitest unit suite and the Playwright end-to-end suite myself, not only through the agent.
- Exercised the running local API with curl for authentication, permission denials, load, unload and conflict cases.
- Tested the UI manually in the browser as all three roles, including user deactivation and reactivation, switching users in one tab, two-window synchronisation and phone-width layout.
- Verified the deployed API health endpoint, all three hosted logins and CORS from the hosted UI origin.

## Corrections I made to AI output or to the plan
- Removed shuttle-status blocking of load and unload because the brief says operations complete immediately.
- Restricted role changes so admins can only assign auditor or technician.
- Made an explicitly supplied SQLITE_PATH take precedence over DATABASE_URL, as the brief requires.
- Changed npm test to run Playwright (the brief requires it) and moved the Vitest suite to npm run test:unit.
- Added the shared contract file after noticing the build prompts referenced one that did not exist.

## Limitations
- Automated browser checks by the agent could not run in a real Chrome session; real-browser behaviour was verified by me manually and by the Playwright suite.
- See README.md for known limitations and test results.
