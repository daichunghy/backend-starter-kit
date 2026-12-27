# Backend Starter Kit

A production-ready, modular **Node.js + TypeScript + Express + PostgreSQL** foundation you can build real projects on — not just a JWT/RBAC template. Add modules as you need them, or generate new ones with one command.

## Quick start (one command setup)

```bash
npm run setup     # install deps + create .env
npm run dev       # API on http://localhost:3000  (docs: /api/docs)
npm test          # full test suite — no database or Redis required
```

With Docker (PostgreSQL + Redis + API + worker):

```bash
docker compose up --build
```

## What's inside

### Modular architecture
`src/modules/{auth,users,roles,notifications,files,audit}` — every module has
`routes / controller / service / repository / dto / validation`, so features stay
isolated and the codebase doesn't turn into spaghetti.

Generate a new module instantly:

```bash
npm run generate:module -- products
# creates src/modules/products/{products.routes,controller,service,repository,dto,validation,test}.ts
```

### Advanced authentication
- Access token (15m) + refresh token with **rotation** and **reuse detection** (a replayed refresh token revokes the whole session family)
- Token revocation / logout, **session management** (list + revoke sessions)
- Email verification, forgot/reset password (hashed, expiring, single-use tokens; reset revokes all sessions)
- **Account lockout** after repeated failed logins
- Optional **2FA (TOTP)** setup/verify/disable, enforced at login

### Advanced RBAC + permissions
Create your own roles and link permissions like `users:create`, `users:read`,
`roles:update`, `audit:read`. `requirePermission("users:create")` middleware plus
**resource-level authorization** (owner-or-permission) helpers.

### Background jobs
Redis + **BullMQ** queue with retries (exponential backoff), failed-job records,
delayed/scheduled jobs, a separate worker (`npm run worker`), and `GET /api/v1/jobs`
monitoring. If Redis is unavailable it gracefully falls back to an in-process queue
with the same semantics — the API never blocks waiting for 10,000 emails.

### Caching
Redis cache layer (in-memory fallback) with an explicit invalidation strategy:
cached reads are invalidated by prefix after every mutation (see users list).
Also powers rate limiting counters.

### API design
- Versioning: `/api/v1/...` (v2 pattern included)
- Unified errors everywhere:
  ```json
  { "success": false, "message": "Validation failed", "code": "VALIDATION_ERROR",
    "errors": [{ "field": "email", "message": "Invalid email format" }], "requestId": "..." }
  ```
- Custom error classes, Zod validation, Swagger/OpenAPI at `/api/docs` (+ `/api/openapi.json`)
- **Idempotency**: send `Idempotency-Key` on POSTs; retries replay the stored response,
  same key + different body → `409`, records expire (default 24h)

### Observability
Structured JSON logging with request IDs (`x-request-id`), health/readiness endpoints,
`GET /api/v1/metrics` (uptime, request totals by status/route). OpenTelemetry can be
added at the logger/metrics seam.

### Testing
Vitest + Supertest unit/integration/API tests covering the hard paths — token reuse,
lockout, 2FA, permission denial, cache invalidation, idempotency conflicts, job
retries/rollback — with coverage config (`npm run test:coverage`). Tests need **no**
external DB/Redis.

### Developer experience
Docker Compose (PostgreSQL 16 + Redis 7 + API + worker), Zod env validation,
Prisma schema with indexes + seed, GitHub Actions CI (lint/typecheck/test/build with
Postgres+Redis services), ESLint + Prettier, Husky pre-commit, one-command setup.

### Database
`prisma/schema.prisma` mirrors every model with indexes (sessions by family/expiry,
audit by actor/action/time, idempotency expiry, job status/runAt…), migration +
seed scripts, and a transaction helper example with rollback. **Repositories are
Prisma-backed when `DATABASE_URL` is set** (client lazy-loaded, built-in
roles/permissions auto-seeded) and fall back to the in-memory store when it is
absent, so tests/dev need zero setup.

### Email & file storage
Verification/reset emails go through a provider abstraction (`src/lib/email.ts`):
set `SMTP_HOST` (+ `SMTP_PORT/USER/PASS`, `EMAIL_FROM`) to send real mail via
nodemailer/SMTP from the background `email` job; unset, mail is logged in dev.
Uploads go through `src/lib/storage.ts`: set `S3_BUCKET` (+ `S3_REGION`,
optional `S3_ENDPOINT`/`S3_FORCE_PATH_STYLE` for MinIO/R2) for S3-compatible
object storage; unset, bytes are held in memory. The DB stores only `storageKey`.

## Going to production (read this)

With no `DATABASE_URL`, the kit runs on an **in-memory store** so it works and tests
pass with zero setup. To persist data, point `DATABASE_URL` at PostgreSQL and run
`npm run db:generate && npm run db:migrate && npm run db:seed` — repositories then
use Prisma automatically. Set `REDIS_URL` for Redis + BullMQ, `SMTP_HOST` for real
email, and `S3_BUCKET` for object storage (see `.env.example`).

## Security checklist before you ship
- [ ] Set strong `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (app refuses dev secrets in production)
- [ ] Restrict `CORS_ORIGIN` to your frontend origins
- [ ] Serve over HTTPS; put the API behind your reverse proxy/load balancer
- [ ] Tune rate limits (`RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`) and lockout settings
- [ ] Set `S3_BUCKET` for object storage; scan/validate file types for your use case
- [ ] Set `SMTP_HOST` for real email; never return verification/reset tokens (dev-only)
- [ ] Review roles/permissions; keep `admin` assignments minimal
- [ ] Enable log shipping + error tracking; alert on failed jobs (`GET /api/v1/jobs`)
- [ ] Back up PostgreSQL; test restores

Built-in protections: Helmet secure headers, CORS config, rate limiting, input
validation, bcrypt password hashing, request-size limits (1mb JSON, 5mb uploads),
parameterized queries via Prisma (SQL-injection safe), hashed tokens at rest.

## API overview
| Area | Endpoints |
|---|---|
| Auth | `POST /api/v1/auth/register|login|refresh|logout|verify-email|forgot-password|reset-password`, `POST /auth/2fa/setup|verify|disable`, `GET/DELETE /auth/sessions` |
| Users | `GET/POST /api/v1/users`, `GET/PATCH/DELETE /users/:id`, `POST /users/:id/roles` |
| Roles | `GET/POST /api/v1/roles`, `GET /roles/permissions`, `PATCH/DELETE /roles/:id` |
| Notifications | `GET/POST /api/v1/notifications`, `PATCH /notifications/:id/read` |
| Files | `POST/GET /api/v1/files`, `GET /files/:id`, `GET /files/:id/download`, `DELETE /files/:id` |
| Audit | `GET /api/v1/audit` |
| Ops | `GET /api/v1/health`, `/health/ready`, `/metrics`, `/jobs`, `/api/docs` |

## Scripts
`dev` · `build` · `start` · `worker` · `test` · `test:coverage` · `lint` · `typecheck` ·
`generate:module` · `db:migrate` · `db:seed` · `setup`

## Example requests
```bash
# Register + login
curl -X POST localhost:3000/api/v1/auth/register -H 'content-type: application/json' \
  -d '{"email":"a@example.com","name":"A","password":"password123"}'
curl -X POST localhost:3000/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"a@example.com","password":"password123"}'
# Paginated, filtered, sorted users (needs users:read)
curl 'localhost:3000/api/v1/users?page=1&limit=20&q=ali&emailVerified=true&sortBy=name&sortOrder=asc' \
  -H 'authorization: Bearer <accessToken>'
# Idempotent create
curl -X POST localhost:3000/api/v1/users -H 'authorization: Bearer <accessToken>' \
  -H 'Idempotency-Key: 123e4567-e89b-12d3-a456-426614174000' -H 'content-type: application/json' \
  -d '{"email":"b@example.com","name":"B","password":"password123"}'
curl localhost:3000/api/v1/health
```
List endpoints return `{ items, total, page, limit, totalPages }` and support
`page`, `limit` (max 100), `sortBy`, `sortOrder`, plus resource filters.

## Diagrams
Architecture, ERD, auth, authorization, request lifecycle, jobs, CI/CD and
module diagrams (Mermaid): [docs/diagrams](docs/diagrams/README.md).

## Troubleshooting
| Symptom | Fix |
|---|---|
| `prisma generate` network error | Retry on a network that can reach Prisma's CDN; in-memory mode needs no generate |
| 401 on every request | Access token expired (15m) — call `POST /auth/refresh`; check `JWT_*_SECRET` unchanged |
| 403 | Missing permission — check the user's roles via `GET /roles/permissions` |
| Jobs not running | Set `REDIS_URL` and run `npm run worker`; check `GET /api/v1/jobs` |
| Data lost on restart | In-memory mode — set `DATABASE_URL`, run `db:generate && db:migrate && db:seed` |
| Port in use | Change `PORT` in `.env` |
| Emails only logged | Set `SMTP_HOST` (+ user/pass) for real delivery |

## License
MIT
