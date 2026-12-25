# ClientFlow – Test Execution Report (24 Dec 2026)

| Suite | Total | Passed | Failed | Skipped |
|---|---|---|---|---|
| API + database/integration (`node:test`, 9 files) | 130 | 130 | 0 | 0 |
| Browser (Playwright, Chromium, 10 spec files) | 44 | 44 | 0 | 0 |
| **Total** | **174** | **174** | **0** | **0** |

TypeScript: `tsc -b` (app) and `tsc -p tests/tsconfig.json` (tests) are clean.

## How it was run (read this)
- Real PostgreSQL 16, dedicated database `clientflow_test`, real Express API, real Vite frontend, no mocks.
- The execution sandbox cannot download Prisma 5.22's engine binaries, so the runs used a **sandbox-only copy** of the project with Prisma 6.19 (engine-free + `@prisma/adapter-pg`). Test and application code were identical; only the Prisma client wiring differed.
- Consequently `prisma migrate deploy` and the Prisma 5.22 client path were **not executed here**. The test DB schema was created by applying the migration SQL with `psql`. On your machine, `npm run test:api` runs `migrate deploy` itself – please confirm it on first run.
- Google Fonts were unreachable in the sandbox; the console-error check ignores failures of third-party hosts but still fails on own-origin failures, console errors, page errors and HTTP 5xx.

## Genuine application bugs found
1. **Date-only fields shifted by a day west of UTC (fixed).** Deadlines / due dates are stored as midnight UTC but `formatDate` / `toDateInput` read them in local time, so in e.g. America/Los_Angeles a deadline of 13 Jan showed as 12 Jan and re-saved as 12 Jan when edited. Reproduced by `timezone.spec.ts` (4 failures), fixed in `frontend/src/utils/format.ts`; passes in 4 zones.

## Changes to application code (minimal)
- `frontend/src/utils/format.ts` – bug fix above.
- `backend/src/routes/authRoutes.js` – login limit now `LOGIN_RATE_LIMIT` (default unchanged: 30 per 15 min). The tests log in far more than 30 times from one IP.
- `frontend/vite.config.ts` – optional `VITE_DEV_PORT` / `VITE_PROXY_TARGET` (defaults unchanged: 5173 → 5000).

## Observations (not changed)
- CSV export prefixes `'` to values starting with `+`, so phone numbers such as `+91…` appear as `'+91…` (formula-injection protection; side effect on phones).
- Documents filter `type=jpg` does not match `.jpeg` files.
- The upload dialog skips type/size checks if the file is chosen before `/documents/meta` has loaded (server still rejects it).

## Not covered
Other browsers (Chromium only), mobile layouts, load/performance, and the production build (`vite preview`).
