# ClientFlow – Client & Project Management SaaS Platform

ClientFlow takes a business from first enquiry to final delivery: record enquiries, schedule follow-ups, convert confirmed enquiries into clients, run projects with milestones and tasks, store project documents, and report on everything from the dashboard.

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript + Vite, Tailwind CSS, Recharts, Axios, React Router |
| Backend | Node.js + Express |
| Database | PostgreSQL + Prisma ORM (5.22) |
| Auth | JWT, bcryptjs password hashing, Admin / Employee roles |
| Reports | CSV (built-in) and PDF (pdfkit) |

## Features

1. **Auth & users** – login/logout, JWT-protected API and routes, Admin/Employee roles, user management (admin), change password.
2. **Clients** – CRUD, search/filter, profile page with projects, enquiries and follow-up history, archive/restore (clients are never hard-deleted).
3. **Enquiries** – CRUD, status pipeline (New → Contacted → Follow-up Required → Confirmed / Rejected), source tracking, filters by status/source/service/date, **convert to client with duplicate protection**.
4. **Follow-ups** – schedule, history, overdue/upcoming views, complete + schedule the next one in one step.
5. **Projects** – linked to clients, priority, scope, deadlines, budget, status, overdue detection, filters, live progress.
6. **Milestones & tasks** – milestone progress, task assignment, overdue/pending views, "my tasks"; project progress = completed tasks / total tasks; milestone and project status update automatically.
7. **Documents** – real file upload/download, type + size restrictions, metadata in PostgreSQL, pluggable storage driver.
8. **Dashboard** – every number and chart is computed from the database.
9. **Reports** – clients, enquiries, projects, tasks and follow-ups with filters; preview, **CSV export, PDF download**.

## Prerequisites

- Node.js 18+ (tested on Node 22) and npm
- PostgreSQL 14+ (tested on 16)

## Folder structure

```
ClientFlow/
├── README.md  API.md  .gitignore
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.js                      # service categories + default admin
│   │   └── migrations/
│   │       ├── migration_lock.toml
│   │       └── 20261221000000_init/migration.sql
│   ├── scripts/smoke-test.js            # end-to-end API test (npm run smoke)
│   ├── uploads/                         # uploaded files (git-ignored)
│   └── src/
│       ├── app.js  server.js
│       ├── routes/       controllers/   middleware/
│       ├── services/     # filters, progress, dashboard, reports, storage
│       ├── validators/   # zod schemas
│       └── utils/        # config, prisma client, helpers
└── frontend/
    ├── .env.example  package.json  vite.config.ts  tailwind.config.js
    └── src/
        ├── components/ (+ forms/)   pages/    layouts/
        ├── services/   hooks/       types/    utils/
```

## Setup

### 1. Create the database

```bash
# psql as a PostgreSQL superuser
CREATE DATABASE clientflow;
```

### 2. Backend

```bash
cd backend
cp .env.example .env        # Windows: copy .env.example .env
# edit .env: DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npx prisma generate
npx prisma migrate deploy   # applies prisma/migrations (creates all tables)
npm run seed                # service categories + default admin account
npm run dev                 # http://localhost:5000/api
```

Shortcut after editing `.env`: `npm run setup` (generate + migrate deploy + seed).

Generate a strong `JWT_SECRET` with:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### 3. Frontend (separate terminal)

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

In development Vite proxies `/api` to `http://localhost:5000`, so no CORS setup is needed. For a production build served separately from the API, copy `frontend/.env.example` to `.env`, set `VITE_API_URL`, and set `CORS_ORIGIN` in the backend `.env`.

### 4. Sign in

Open http://localhost:5173 and log in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` values from `backend/.env`. The seed script only creates the admin if it does not exist (it never overwrites an existing password). Change the password under **Settings** after first login. Create employee accounts under **Settings → Users**.

## Automated testing

The project has three layers of tests. All of them run against a **separate test database** and a **separate API/Vite instance**, so your development data is never touched.

| Layer | Tool | Where | Covers |
|---|---|---|---|
| API | Node built-in test runner + `fetch` | `backend/tests/*.test.js` | auth & roles, clients, enquiries (convert / duplicates), follow-ups, projects, milestones & tasks (progress, overdue), documents (type/size/auth), reports (JSON/CSV/PDF, filters) |
| Database / integration | same runner + Prisma | `backend/tests/integration.test.js` | PostgreSQL connectivity, relations, FK rules, cascades, dashboard figures vs. records, safe cleanup |
| Browser (end-to-end) | Playwright (Chromium) | `frontend/tests/*.spec.ts` | login/logout, every sidebar page, client/enquiry/follow-up/project/milestone/task/document/report flows, validation messages, toasts, persistence after refresh, UI vs. API data, console errors, time zones |

The browser tests use the **real** frontend and the **real** API (nothing is mocked).

### One-time setup

1. Node.js 20.10 or newer, and a running PostgreSQL.
2. Create an empty test database (its name must contain `test`):
   `psql -U postgres -c "CREATE DATABASE clientflow_test;"`
3. `cp backend/.env.test.example backend/.env.test` and fill in `TEST_DATABASE_URL`, `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD` (choose any test-only values; nothing is hard-coded in the tests).
4. `npm install` in `backend/` and `frontend/`, then `cd frontend && npx playwright install chromium`
   (or from the project root: `npm run install:all`).

### Running the tests

From the project root:

| Command | What it does |
|---|---|
| `npm run test` | API + integration tests, then browser tests, then a combined summary |
| `npm run test:api` | backend API + database tests only (`backend/tests/reports/api-junit.xml` is written) |
| `npm run test:e2e` | Playwright browser tests (headless) |
| `npm run test:e2e:ui` | Playwright UI mode, for watching / debugging |
| `npm run test:report` | open the HTML report (`frontend/playwright-report`) |
| `npm run test:summary` | print total / passed / failed / skipped for the last runs |

The same scripts also exist in the sub-projects (`cd backend && npm run test:api`, `cd frontend && npm run test:e2e`). Failed browser tests keep a screenshot and a trace under `frontend/test-results/`.

### How the tests stay safe

- `TEST_DATABASE_URL` must name a database containing "test" and must differ from `DATABASE_URL` in `backend/.env`; otherwise the run is refused.
- The test API runs on port **5055** and the test web app on **5174** (your dev servers on 5000/5173 are not used or stopped). Ports can be changed with `TEST_API_PORT` / `TEST_WEB_PORT`.
- The test API gets a fresh random `JWT_SECRET` on every run, a temporary upload folder, a 1 MB upload limit and a raised login rate limit (`LOGIN_RATE_LIMIT`; production default stays 30 per 15 minutes).
- Migrations are applied (`prisma migrate deploy`) and the admin is seeded into the test database at the start of each run.
- Every record the tests create is named `ZZTEST …` / `zztest.…@example.test`. Cleanup deletes only such records, before and after a run; real data is never deleted.
- Credentials come only from `backend/.env.test` or environment variables. `.env.test` is git-ignored.

## Roles

| Action | Admin | Employee |
|---|:-:|:-:|
| View everything, create/edit clients, enquiries, follow-ups, projects, milestones, tasks | ✔ | ✔ |
| Upload documents, delete **own** documents | ✔ | ✔ |
| Delete any document | ✔ | ✖ |
| Delete enquiries, projects, milestones, tasks | ✔ | ✖ |
| Manage users and service categories | ✔ | ✖ |

## Data safety rules

- Clients are archived, never deleted; clients with projects cannot be removed (foreign keys use `RESTRICT`).
- Deleting a project cascades to its milestones, tasks and documents (files are removed from storage too).
- Deleting a milestone keeps its tasks; deleting a user keeps their records (`SET NULL`).
- A converted enquiry cannot be deleted; conversion never creates a duplicate client (you must link or explicitly confirm).

## Useful commands

| Command (in `backend/`) | Purpose |
|---|---|
| `npm run dev` / `npm start` | Run API with reload / in production |
| `npx prisma migrate dev --name <name>` | Create a new migration after editing `schema.prisma` |
| `npx prisma migrate deploy` | Apply existing migrations |
| `npm run seed` | Seed service categories + admin |
| `npm run smoke` | End-to-end test of the running API (≈78 checks) |

| Command (in `frontend/`) | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check + production build into `dist/` |

## File storage

Uploads go to `backend/uploads` through `src/services/storageService.js`. To add S3/Azure/GCS, add a driver object with `save / remove / exists / createReadStream` and select it with `STORAGE_DRIVER`. Allowed types: pdf, doc(x), xls(x), ppt(x), txt, csv, png, jpg, gif, zip. Size limit: `MAX_FILE_SIZE_MB` (default 10).

## Known limitations

- Single organisation (no multi-tenant isolation yet) – the data model is ready to add an `organizationId` for the SaaS version.
- No email notifications or password-reset-by-email; admins reset passwords from Settings → Users.
- JWTs are stored in `localStorage` and are not revocable before expiry (disabled users are blocked immediately because the API re-checks the account on every request).
- Uploads are validated by extension and declared MIME type, not by scanning file contents; add antivirus scanning before exposing uploads to untrusted users.
- No automated unit tests; `npm run smoke` covers the API end to end. The UI was type-checked and built but not covered by browser tests.
- Reports export at most 5,000 rows each.
