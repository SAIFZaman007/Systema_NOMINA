# Systema Nomina

HR web application for shifts, schedules and payroll. This repository is a monolith with two apps:

```
Systema_NOMINA/
├── backend/    FastAPI (uv) · PostgreSQL · SQLAlchemy 2 (async) · Alembic · JWT · Cloudinary
├── frontend/   React 19 + TypeScript · Vite · Tailwind CSS 4 · TanStack Query · i18next (ES/EN)
└── docker-compose.yml   Production stack (Coolify)
```

**Milestone 1** delivers the project setup, the **Login** page and the **Turnos** (shifts) module.
The other sidebar modules are routed to a placeholder until Milestone 2.

## Tech stack (latest stable versions, checked on npm / PyPI / Docker Hub on 2026-11-29)

| Layer | Versions |
| --- | --- |
| Runtime | Node 26 LTS, Python 3.15.2, PostgreSQL 19, nginx 1.30 |
| Frontend | React 19.3, React Router 8.5, Vite 8.4, Tailwind CSS 4.3, TanStack Query 5.108, i18next 27, react-hook-form 7.92, zod 4.6, lucide-react 1.84 |
| Backend | FastAPI 0.165, SQLAlchemy 2.1, asyncpg 0.32, Alembic 1.20, Pydantic 2.14, PyJWT 2.15, pwdlib (Argon2id) 0.4, Cloudinary 1.47, uv 0.13 |

TypeScript is pinned to **6.0.x** on purpose: TypeScript 7.0 is out, but `typescript-eslint` (the
linter) only supports `<6.1` today. Move to 7.x once `typescript-eslint` adds support.

## Run locally

Requirements: Node ≥ 22.22 (26 recommended), [uv](https://docs.astral.sh/uv/), PostgreSQL.

```bash
# 1. Database
createdb systema_nomina            # or use: docker compose up -d db

# 2. Backend  (http://localhost:8000, API docs at /api/docs in development)
cd backend
cp .env.example .env               # set DATABASE_URL, SECRET_KEY, FIRST_ADMIN_*
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload

# 3. Frontend (http://localhost:5173, proxies /api to the backend)
cd ../frontend
npm install
npm run dev
```

Sign in with `FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD`. The admin user is created on startup
if that e-mail does not exist yet.

### Quality checks

```bash
cd backend  && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd frontend && npm run lint && npm run build
```

## Deploy on Coolify

1. Push this repository to GitHub/GitLab and create a **Docker Compose** resource in Coolify pointing at it
   (compose file: `docker-compose.yml`).
2. In **Environment Variables**, set the values from `.env.example`. Required: `POSTGRES_PASSWORD`,
   `SECRET_KEY` (≥ 32 random characters). Recommended: `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_PASSWORD`,
   `CLOUDINARY_URL`. Use a URL-safe `POSTGRES_PASSWORD` (letters, digits, `-`, `_`) because it is placed in a connection URL.
3. Assign your domain to the **frontend** service (port 80). Coolify terminates HTTPS. The backend and database are
   not exposed; nginx proxies `/api` to the backend on the internal network.
4. Deploy. The backend runs `alembic upgrade head` before starting, so migrations apply automatically.

## Architecture notes

- **Auth**: short-lived access JWT (15 min) kept in memory only; refresh JWT in an `HttpOnly; Secure; SameSite=Strict`
  cookie scoped to `/api/v1/auth`. Logout increments `token_version`, revoking every token of that user.
  Passwords use Argon2id. Login is rate limited (5/minute per IP) and runs in constant time for unknown e-mails.
- **Roles**: `admin` and `th` (Talento Humano) can create, edit, import and approve shifts. `operativo` is read-only.
  The per-module permission matrix from the Configuración design is planned for Milestone 2.
- **Same origin**: the SPA and API share one domain, so no CORS is needed in production and strict CSP / security
  headers are set in `frontend/nginx.conf`.
- **Turnos**: inline editing saves on blur/Enter; any change to times or break hours resets the approval.
  CSV import/export (UTF-8, with formula-injection protection). Filters and page live in the URL.
- **i18n**: Spanish is the default UI language (client requirement); English is available from the language switch.
  All code, comments and docs are in English.
- **Cloudinary**: `POST /api/v1/users/me/avatar` uploads a validated PNG/JPEG/WebP (max 5 MB) for the user avatar.

### API (v1)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/auth/login` · `/refresh` · `/logout` | `GET /auth/me` |
| GET / POST | `/api/v1/shifts` | list (paginated, filters: `search`, `has_transport`, `is_active`, `is_approved`, `tag_ids`) / create |
| PATCH / DELETE | `/api/v1/shifts/{id}` | partial update / delete |
| POST | `/api/v1/shifts/approve` | `{ "ids": [...] }` |
| GET / POST | `/api/v1/shifts/export` · `/shifts/import` | CSV |
| GET / POST | `/api/v1/tags` | |
| POST | `/api/v1/users/me/avatar` | Cloudinary |
| GET | `/api/health` | DB health check |

CSV columns: `name,entry_time,exit_time,entry_time_2,exit_time_2,break_minutes,has_transport,tags`
(times `HH:MM`, `has_transport` = `si`/`no`, tags separated by `|`). Rows are matched by shift name.
