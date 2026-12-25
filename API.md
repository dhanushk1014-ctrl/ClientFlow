# ClientFlow API

Base URL: `http://localhost:5000/api` · JSON in/out · All routes except `/health` and `/auth/login` need `Authorization: Bearer <token>`.

**Responses** – success: `{ "success": true, "data": ... }` (lists add `"meta": { page, limit, total, totalPages }`). Error: `{ "success": false, "message": "...", "code"?: "...", "details"?: [{ field, message }] }`.

**Status codes** – 200/201 ok · 400 validation · 401 not signed in / expired · 403 forbidden (role) · 404 not found · 409 conflict (duplicate, linked records) · 500 server error.

**Pagination & sorting** – `?page=1&limit=10&sortBy=createdAt&order=desc`. Dates in filters use `YYYY-MM-DD` (inclusive).

## Auth

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | `{ "email", "password" }` → `{ token, user }` (rate limited) |
| GET | `/auth/me` | Current user |
| PUT | `/auth/profile` | `{ "name" }` |
| PUT | `/auth/password` | `{ "currentPassword", "newPassword" }` (min 8, letter + number) |

```bash
curl -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@clientflow.local","password":"<ADMIN_PASSWORD>"}'
```

## Users *(admin writes)*

| Method | Path | Notes |
|---|---|---|
| GET | `/users` | Active users (`?includeInactive=true` for admins) |
| POST | `/users` | Admin. `{ name, email, password, role: ADMIN\|EMPLOYEE }` |
| PUT | `/users/:id` | Admin. `{ name?, role?, isActive?, password? }` |

## Service categories

`GET /services` · `POST /services` (admin, `{ name }`) · `DELETE /services/:id` (admin)

## Clients

| Method | Path | Notes |
|---|---|---|
| GET | `/clients` | `q` (company/contact/email/phone/location), `status=ACTIVE\|ARCHIVED`, `from`,`to` (created) |
| GET | `/clients/options` | Dropdown list (`includeArchived=true`) |
| GET | `/clients/:id` | Profile with `projects` (+progress), `enquiries`, `followUps` |
| POST | `/clients` | `{ companyName, contactPerson, email, phone?, website?, address?, location?, serviceRequirements?, notes? }` – 409 `DUPLICATE_CLIENT` for same company + email |
| PUT | `/clients/:id` | Partial update |
| PATCH | `/clients/:id/archive` · `/restore` | |

## Enquiries

| Method | Path | Notes |
|---|---|---|
| GET | `/enquiries` | `q`, `status` (comma list), `source`, `serviceCategoryId`, `from`,`to` (enquiry date) |
| GET | `/enquiries/:id` | Includes follow-ups |
| POST | `/enquiries` | `{ title, companyName, contactPerson, email, phone?, serviceCategoryId?, source, enquiryDate?, description?, status }` |
| PUT | `/enquiries/:id` | Partial update |
| DELETE | `/enquiries/:id` | Admin; not allowed once converted |
| POST | `/enquiries/:id/convert` | Enquiry must be `CONFIRMED`. Body (all optional): `{ linkToClientId }` or `{ forceCreate: true }` |

Convert responses: `201 { data: { client, enquiry } }` · `409 ALREADY_CONVERTED` · `409 DUPLICATE_CLIENT { matches: [...], canForceCreate }`.

## Follow-ups

| Method | Path | Notes |
|---|---|---|
| GET | `/followups` | `view=overdue\|upcoming`, `status`, `clientId`, `enquiryId`, `q`, `from`,`to` |
| POST | `/followups` | `{ clientId? \| enquiryId?, followUpDate (ISO), notes, method, nextAction?, status? }` (one of client/enquiry required) |
| PUT | `/followups/:id` | Partial update |
| POST | `/followups/:id/complete` | `{ notes?, next?: { followUpDate, notes, method, nextAction } }` – completes and optionally schedules the next |
| DELETE | `/followups/:id` | |

## Projects

| Method | Path | Notes |
|---|---|---|
| GET | `/projects` | `q`, `clientId`, `serviceCategoryId`, `priority`, `status` (comma lists), `from`,`to` (deadline), `overdue=true`. Rows include `progress` and `isOverdue` |
| GET | `/projects/:id` | With client, milestones (+progress), tasks, documents |
| POST | `/projects` | `{ title, clientId, serviceCategoryId?, scope?, description?, startDate?, deadline?, priority, status, budget? }` – client must be active |
| PUT / PATCH | `/projects/:id` | Partial update (status, priority …) |
| DELETE | `/projects/:id` | Admin; cascades milestones, tasks, documents |
| GET / POST | `/projects/:projectId/milestones` | `{ title, description?, dueDate?, status }` |
| POST | `/projects/:projectId/documents` | multipart: field `category` (optional, **before** the file) then `file` |

## Milestones, tasks

| Method | Path | Notes |
|---|---|---|
| GET | `/milestones` | `projectId`, `status` |
| PUT | `/milestones/:id` | Partial update |
| DELETE | `/milestones/:id` | Admin; tasks are kept |
| GET | `/tasks` | `q`, `projectId`, `milestoneId`, `assignedToId`, `mine=true`, `status`, `priority`, `from`,`to` (due), `overdue=true` |
| POST | `/tasks` | `{ projectId, milestoneId?, title, description?, assignedToId?, dueDate?, priority, status }` |
| PUT | `/tasks/:id` | Partial update |
| PATCH | `/tasks/:id/status` | `{ "status": "TODO\|IN_PROGRESS\|COMPLETED" }` – recalculates milestone/project state |
| DELETE | `/tasks/:id` | Admin |

## Documents

| Method | Path | Notes |
|---|---|---|
| GET | `/documents` | `projectId`, `category`, `type` (extension), `q` (file name) |
| GET | `/documents/meta` | Allowed extensions and max size |
| GET | `/documents/:id/download` | Streams the file (attachment) |
| DELETE | `/documents/:id` | Admin any; employee own uploads |

```bash
curl -X POST http://localhost:5000/api/projects/<projectId>/documents \
  -H "Authorization: Bearer $TOKEN" -F category=Contract -F file=@contract.pdf
```

## Dashboard & reports

`GET /dashboard` → `{ stats, charts: { projectStatus, enquiryStatus, enquirySource }, recentEnquiries, recentProjects, upcomingDeadlines, overdueTasks, overdueFollowUps, upcomingFollowUps }`

`GET /reports/:type` – `type` = `clients | enquiries | projects | tasks | followups`. Accepts the same filters as the matching list endpoint plus `format=json|csv|pdf` (default json).

```bash
curl -H "Authorization: Bearer $TOKEN" "http://localhost:5000/api/reports/projects?status=IN_PROGRESS&format=csv" -o projects.csv
curl -H "Authorization: Bearer $TOKEN" "http://localhost:5000/api/reports/enquiries?from=2026-01-01&format=pdf" -o enquiries.pdf
```
