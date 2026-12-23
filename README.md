# Systema Nomina

HR web application for shifts, schedules and payroll. This repository is a monolith with two apps:

```
Systema_NOMINA/
├── backend/    FastAPI (uv) · PostgreSQL · SQLAlchemy 2 (async) · Alembic · JWT · Cloudinary
├── frontend/   React 19 + TypeScript · Vite · Tailwind CSS 4 · TanStack Query · i18next (ES/EN)
└── docker-compose.yml   Production stack (Coolify)
```

**Milestone 1** delivered the project setup, the **Login** page and the **Turnos** (shifts) module.
**Milestone 2** adds the front end of the other five designed modules: **Asignar Horarios**, **Novedades**,
**Rol** (payroll), **Configuración** and **Usuarios**. They run on typed mock services until Milestone 3
connects them to the API (see [Milestone 2](#milestone-2-front-end-modules)). Login and Turnos keep using the real backend.
The sidebar lists these six modules plus **Reportes** and **Contratos** under Usuarios (re-added Dec 17, 2026, as in the
Figma sidebar). Those two open a "Próximamente" placeholder until they are designed and scoped. Liquidaciones is not required.

## Tech stack (latest stable versions, checked on npm / PyPI / Docker Hub on 2026-11-29)

| Layer | Versions |
| --- | --- |
| Runtime | Node 26 LTS, Python 3.15.2, PostgreSQL 19, nginx 1.30 |
| Frontend | React 19.3, React Router 8.5, Vite 8.4, Tailwind CSS 4.3, TanStack Query 5.108, i18next 27, react-hook-form 7.92, zod 4.6, lucide-react 1.84 |
| Backend | FastAPI 0.165, SQLAlchemy 2.1, asyncpg 0.32, Alembic 1.20, Pydantic 2.14, PyJWT 2.15, pwdlib (Argon2id) 0.4, Cloudinary 1.47, uv 0.13 |

TypeScript is pinned to **6.0.x** on purpose: TypeScript 7.0 is out, but `typescript-eslint` (the
linter) only supports `<6.1` today. Move to 7.x once `typescript-eslint` adds support.

## Run locally

Requirements: Node ≥ 22.22 (26 recommended), [uv](https://docs.astral.sh/uv/) **0.13 or newer** (older uv cannot download Python 3.15; run `uv self update`), PostgreSQL.

```bash
# 1. Database
createdb systema_nomina
# or with Docker:
# docker run --name sn-db -e POSTGRES_USER=nomina -e POSTGRES_PASSWORD=nomina -e POSTGRES_DB=systema_nomina -p 5432:5432 -d postgres:19-alpine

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
cd frontend && npm run lint && npm test && npm run build
```

## Deploy on Coolify

Full production guide (server, fluetec.org DNS, variables, first-deploy checklist, backups, rollback):
[DEPLOYMENT.md](DEPLOYMENT.md). Short version:

Deploy the whole stack as **one Docker Compose resource** (not separate Nixpacks apps).

1. New Resource → Public/Private Repository → URL `https://github.com/<owner>/Systema_NOMINA` (repo root, no `/tree/...`),
   branch `main`, **Build Pack: Docker Compose**, Base Directory `/`, Docker Compose Location `/docker-compose.yml`.
2. In **Environment Variables**, set the values from `.env.example`. Required: `POSTGRES_PASSWORD` (letters, digits,
   `-`, `_` only, it goes into a URL) and `SECRET_KEY` (≥ 32 random characters). Recommended: `FIRST_ADMIN_EMAIL`,
   `FIRST_ADMIN_PASSWORD`, `CLOUDINARY_URL`. The frontend needs **no** variables.
3. Set the **Domain** of the `frontend` service only (e.g. `https://nomina.example.com`). Coolify issues the HTTPS
   certificate. Keep `COOKIE_SECURE=true` with HTTPS; set it to `false` only while testing on a plain `http://` domain,
   otherwise users are logged out on page reload.
4. Deploy. Compose starts Postgres, then the backend (which runs `alembic upgrade head`), then nginx.

## Architecture notes

- **Auth**: short-lived access JWT (15 min) kept in memory only; refresh JWT in an `HttpOnly; Secure; SameSite=Strict`
  cookie scoped to `/api/v1/auth`. Logout increments `token_version`, revoking every token of that user.
  Passwords use Argon2id. Login is rate limited (5/minute per IP) and runs in constant time for unknown e-mails.
- **Roles**: `admin` and `th` (Talento Humano) can create, edit, import and approve shifts. `operativo` is read-only.
  The per-module permission matrix (Configuración → Permisos) is built in the front end in Milestone 2 and enforced by the API in Milestone 3.
- **Same origin**: with Docker/Coolify the SPA and API share one domain, so no CORS is needed and strict CSP / security
  headers are set in `frontend/nginx.conf`. To host the site apart from the API (e.g. DigitalOcean Static Site), set
  `VITE_API_BASE_URL` at build time (`frontend/.env.example`; `VITE_API_URL` still works) and `CORS_ORIGINS` on the API:
  see [DEPLOYMENT.md, section 7](DEPLOYMENT.md#7-alternative-static-site-on-digitalocean).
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

## Milestone 2: front-end modules

| Route | Module | What it does |
| --- | --- | --- |
| `/asignar-horarios` | Asignar Horarios | Weekly grid per local: assign shifts per day (arrow-down menu: LIBRE + the active Turnos shifts, narrowed by the header's searchable Etiquetas box unless Ver todos los Turnos is on), week pager under the grid (1–5 = weeks of the month, Anterior/Siguiente continue into the next month), rows scroll with a pinned day header and worker column, fixed schedules, copy from a worker or the previous week, CSV template/import, publish and approve. Highlights daily/weekly hour limits and missing rest days. |
| `/novedades` | Novedades | Differences between schedule and biometric marks (Dec 16 2026 redesign): filters Local / Mes / Semana / Día / Trabajador / Tipo novedades, row checkboxes + Acciones masivas, a ¿Aprobado? pill per row (✓ SI, ✕ NO or an empty box, coloured by status), Editar Horas (double chevron) opening the Editar Horas popup (kept at the client's request, Dec 17 2026) with Nueva Fecha/Hora Entrada, Nueva Fecha/Hora Salida and a required reason, attachments (PDF/image, ≤ 5 MB), CSV template/import, close the period. |
| `/rol` | Rol | Monthly payroll per local with every column of the client's template (PLANTILLA ROLES.xlsx › ROL DE PAGOS X SITIOS): salary, days, supplementary/extraordinary/night hours, income (sueldo, overtime, commissions, bonuses, reserve fund), IESS 9.45 % and 14 deduction columns, totals and líquido a recibir; approve (locks the month), send payslips, mark payments/entries, payslip print (PDF) and CSV exports (plantilla, asientos, pagos, planilla IESS). |
| `/configuracion` | Configuración | Tabs (Dec 16 2026 redesign): Permisos (per-user module × action matrix); Roles de Pago (rubros: Ingreso/Egreso, ¿Aportable?, ¿Activo?, new rubro; asientos contables: rubro → cuenta contable; pagos: company account per bank; plantilla del correo de roles with drag-and-drop `[NOMBRE]` / `[MES_ROL]`; plus the M2 payroll parameters); Centros de Costo (local → centro de costo, add local / centro, cost-center CRUD); Reglas de Horas (¿Cobrar Atrasos? monto por minuto, Descuento Descanso 1 and 2, Horas Nocturnas, Suplementarias, Extraordinarias, each with its own Guardar; plus the Asignar Horarios limits). Editable by admins only. |
| `/usuarios` | Usuarios | Search, filter by role, create/edit/delete users (Ecuadorian cédula check digit, unique e-mail), sync, CSV download. The "Edición de Usuarios" dialog follows the client's Figma: one scrolling form (Información Principal, Personal, Pagos, Nómina, Laboral, Hijo - N, Archivos) with Eliminar Usuario, Cargar Archivos, Descargar Información and ¿Activo? at the top. |

### Mock API layer

- Each module has a typed `*Service` interface in `frontend/src/features/<module>/service.ts`, a mock implementation of it,
  and TanStack Query hooks in `api.ts`. Pages only use the hooks.
- Mock data lives in `sessionStorage` (`sn-mock-v1:*` keys, see `src/lib/mock.ts`), so edits survive a page reload and
  are cleared when the tab closes. Pages that use mock data show a **Datos de demostración** badge.
- Mocks add a small network delay and return the same errors the API will (404, 409 conflict, 422 validation), so loading,
  error and empty states are already handled.
- **Milestone 3** replaces each mock object with calls to `request()` from `src/lib/api.ts`. The pages, hooks and types do not change.
- Asignar Horarios already reads the active shifts from the real `/api/v1/shifts` endpoint and the tags from `/api/v1/tags`.
  The shift-tag filter (URL param `etiquetas`) keeps shifts with any selected tag, like the Turnos filter; it never hides
  an existing assignment. "Ver todos los Turnos" (`todos=1`) pauses the filter and keeps the chosen tags. A day off is shown and exported as `LIBRE` (CSV import also accepts the older `DESCANSO`).

### Business rules used (configurable defaults)

Ecuador rules, editable in Configuración → Roles de Pago / Reglas de Horas: 8 h/day, 40 h/week, 12 h minimum rest
(Asignar Horarios alerts), overtime ×1.5 on weekdays and ×2 on Saturday/Sunday, hourly rate = monthly salary / 240, IESS
personal contribution 9.45 %. These are assumptions and must be confirmed by the client's accountant before Milestone 3.

**Reglas de Horas (redesign).** Defaults from the design: cobrar atrasos on at $0.02 per minute; descuento descanso 1:
4–6 h → 0.5 h, descuento descanso 2: from 8 h → 1 h; horas nocturnas off, 19:00–06:00 (×1.25); suplementarias 40–52 h a
week (×1.5); extraordinarias from 52 h a week (×2). Only **cobrar atrasos** changes the Rol today (see below). The other
rules are stored (and validated) but do not change the payroll formulas yet; `breakDiscount()` in
`frontend/src/features/settings/rules.ts` is ready for the backend's effective-hours logic.

**Atrasos [AK].** Calculated by backend logic, not from Novedades and not from the uploaded template (client, Dec 16
2026): `late_deduction = late_minutes × amount_per_minute` while "¿Cobrar Atrasos?" is active, 0 otherwise, half up to
cents (`payroll_calc.late_deduction`, mirrored by `lateDeduction` in `payroll/calc.ts`). The Rol shows the minutes in
a new "Minutos de Atraso" column. `late_minutes` comes from the biometric marks against the assigned schedule in
Milestone 3; the mock uses a stable demo number per employee and month (`demoLateMinutes`). The template still exports
`atrasos` for reference, but its value is ignored on upload.

**Comisiones, Préstamos IESS and Anticipo** (client, Dec 16 2026) are typed in the Rol table (green cells `commissions`
[P], `iess_unsecured_loan` [Z], `iess_mortgage_loan` [AA], `salary_advance` [AE]) or uploaded with Cargar Plantilla
(`comisiones`, `ptmo_quirografario`, `ptmo_hipotecario`, `anticipo_sueldo`). The Excel sheets COMISIONES, PRESTAMOS IESS
and ANTICIPO SUELDO are not imported.

**Rubros del rol.** The catalogue is seeded from the Rol columns, with ¿Aportable? matching the template (T = K + M + O +
P + R). A rubro that is a Rol column cannot switch between Ingreso and Egreso. The flags do not change the formulas yet,
and a new rubro gets no Rol column until the client defines how it is calculated. The accounting chart is a **demo**
list until the client shares theirs.

**Centros de Costo.** Each local maps to a cost center (Configuración). Rol still uses each person's cost center from
Usuarios; which one wins is an open question.

**Novedades status.** Each novedad has one of six statuses: the client's five colours `green`, `purple`, `grey`,
`yellow`, `blue` plus `red` from the Novedades redesign (UI: Verde, Morado, Gris, Amarillo, Azul, Rojo). The ¿Aprobado?
pill shows **SI** on green/purple/yellow/blue, **NO** on red and an empty box on grey (not reviewed); new and imported
rows start as `grey` (MAKTech decision, Dec 17 2026). The module only stores the status: closing a period does not
depend on it, and **Rol does not count any novedad** until the client defines which colours count (`COUNTED_STATUSES`
in `frontend/src/features/payroll/service.ts`, empty for now). The CSV `estado` column holds the code; import also
accepts the Spanish or English name. The redesign has no Estado filter, so it left the toolbar; the `estado` URL
parameter still filters. Editar Horas stores `entry_date` too (null in older adjustments = the novedad's date); the
entry may be one day before/after the novedad and the workday at most 24 h.

### Rol de pagos data model (client's Miro "Payroll" table + Excel template)

Backend: `backend/app/models/payroll.py` (`payroll_entries`, migration `0002`), `app/models/store.py` (`stores`),
calculator `app/services/payroll_calc.py` (Decimal, half-up to cents), schemas `app/schemas/payroll.py`. The front-end
mock (`frontend/src/features/payroll/calc.ts`) uses the same formulas. One row per employee, store and month
(unique). Money is `numeric(12,2)`, hours `numeric(6,2)`, inputs are checked `>= 0` in the database and the API schema,
calculated amounts are never accepted from clients. Salary and IESS rate are copied onto the row so a closed month never
changes. Approval and audit: `is_approved`, `approved_at`, `approved_by_id`, `updated_by_id`, `updated_at`.
Rows reference `users` (our Usuarios table plays the role of Miro "Employees") and `stores`, both `ON DELETE RESTRICT`.

| Template column | Miro column | Field | Formula |
| --- | --- | --- | --- |
| H Salario | (not in Miro) | `base_salary` | input (from the employee) |
| I Días trabajados | worked_days | `worked_days` | input |
| J Horas totales | worked_hours | `worked_hours` | input |
| L / N Suplementarias / Extraordinarias CANT | horas_suple / horas_extra | `overtime_50_hours` / `overtime_100_hours` | input |
| (none) | horas_noctu | `night_hours` | stored only |
| K Sueldo | sueldo | `earned_salary` | H × I / 30 |
| M / O Valor | (not in Miro) | `overtime_50_amount` / `overtime_100_amount` | H × hours × 1.5 (or 2) / 240 |
| P, Q, R, S | comisiones, bono_alimen, bono_eficien, otros_ingresos | `commissions`, `food_bonus`, `efficiency_bonus`, `other_income` | input |
| T Ingresos aportables IESS | (not in Miro) | `iess_taxable_income` | K + M + O + P + R |
| U ¿Fondos de reserva? / V | (not in Miro) | `pays_reserve_fund` / `reserve_fund` | V = T × 8.3 % if U |
| W Total ingresos | (not in Miro) | `total_income` | T + V + S (client, Dec 22 2026; the template has T + V) |
| X % / Y IESS personal | (not in Miro) | `iess_personal_rate` / `iess_personal` | Y = T × X % |
| Z, AA | ptmo_quiro, ptmo_hipo | `iess_unsecured_loan`, `iess_mortgage_loan` | input |
| AB, AC | (not in Miro) | `sickness_subsidy`, `company_loan` | input |
| AD … AM | imp_renta, anticipo_sueldo, desc_inventario, desc_caja, desc_plat, desc_multas, desc_alimen (Almuerzos), desc_atrasos, desc_consumos, otros_egresos | `income_tax`, `salary_advance`, `inventory_deduction`, `cash_deduction`, `platform_deduction`, `fines`, `meals_deduction`, `late_deduction`, `employee_purchases`, `other_deductions` | input |
| AN Total egresos | (not in Miro) | `total_deductions` | Y + Z … AM |
| AO Líquido a recibir | (not in Miro) | `net_pay` | W − AN |

Rol template CSV (Descargar / Cargar Plantilla): `cedula,nombre,fondos_reserva,comisiones,bono_alimentacion,bono_eficiencia,
otros_ingresos,ptmo_quirografario,ptmo_hipotecario,subsidio_enfermedad,ptmo_empresa,imp_renta,anticipo_sueldo,desc_inventario,
desc_caja,desc_plataformas,multas,almuerzos,atrasos,consumos_empleados,otros_egresos`. Columns are matched by header, so a
file with only some columns changes only those; `fondos_reserva` is `si`/`no`; the old `otros_descuentos` header is still accepted.
The template keeps every amount column, including `bono_alimentacion` [Q] and `atrasos` [AK], which are not editable
inline (see below).

#### Inline editing (the template's green cells)

In row 9 of the client's template the cells painted green (`FF00FF00`) are the ones HR may change by hand. Exactly
those 16 amounts are editable in the Rol table; every other column stays read-only or calculated:

| Excel | Field | Excel | Field |
| --- | --- | --- | --- |
| P Comisiones | `commissions` | AE Anticipo sueldos | `salary_advance` |
| R Bono eficiencia | `efficiency_bonus` | AF Descuento inventario | `inventory_deduction` |
| S Otros ingresos no aportables | `other_income` | AG Descuentos caja | `cash_deduction` |
| Z Ptmo. quirografario | `iess_unsecured_loan` | AH Descuentos plataformas | `platform_deduction` |
| AA Ptmo. hipotecarios | `iess_mortgage_loan` | AI Multas | `fines` |
| AB Subsidio enfermedad | `sickness_subsidy` | AJ Almuerzos | `meals_deduction` |
| AC Ptmo. empresa | `company_loan` | AL Consumos empleados | `employee_purchases` |
| AD Imp. renta | `income_tax` | AM Otros egresos | `other_deductions` |

The list lives in `EDITABLE_INPUTS` (`backend/app/models/payroll.py` and `frontend/src/features/payroll/types.ts`; tests
keep both equal to the green cells). The cells take amounts `>= 0` with at most two decimals, up to $ 100.000,00 in the
UI; a decimal comma or dot is accepted (`12,5`, `12.50`, `1.234,56`) and an empty cell means 0. Ambiguous input such as
`1.234` is rejected (three decimals), never reinterpreted. While typing, T, V, W, Y, AN, AO and the totals row are
recalculated live with the same formulas as `payroll_calc.calculate`; leaving the cell (Tab, Enter, click) saves it,
Enter/Shift+Enter move down/up, Esc restores the saved value. Cells are read-only once the rol is approved, for users
without manage permission, and while a sync, upload or approval is running.

Milestone 3 endpoint: `PATCH /api/v1/payroll/{store_id}/{year}/{month}/entries/{employee_id}` with a JSON body holding
only the changed fields, e.g. `{"commissions": "125.50"}`; validated by `PayrollEntryEdit` (`app/schemas/payroll.py`,
`extra="forbid"`, at least one field, `>= 0`, two decimals), applied by `payroll_calc.apply_edit`, which refuses approved
rows (`PayrollLockedError` → 409) and recalculates the row. It answers the recalculated rol, like `PayrollService.updateEntry`.
No database change was needed.

### Usuarios personal data (client's Miro Employees, Employee_labor_data, Sons, Employee_sons + Figma "Edición de Usuarios")

Added Dec 2026 because the client reported that the Editar usuario popup was missing fields. Dec 17 2026: rebuilt to
match the client's Figma PNG of Usuarios: the popup is now one scrolling "Edición de Usuarios" form with the design's
sections (Información Principal, Personal, Pagos, Laboral, Información de Hijo - N) instead of tabs, so every field
(including Estado Civil, Tipo de Cuenta, Nivel de Instrucción and Tipo de Sangre) is visible without switching tabs. The
person actions sit in a bar at the top as in the design: **Eliminar Usuario** (confirm), **Cargar Archivos** (person files,
PDF/image ≤ 5 MB, max 20), **Descargar Información** (the saved profile as a two-column CSV, built in the browser) and the
**¿Activo?** switch. Additions from the design: Discapacidad as Sí/No buttons, **Seleccionar Banco** as a list of
Ecuadorian banks plus "Otra institución…" (free text, for cooperativas), **Parentesco** as a list, **Trabajo Cónyuge**
(Sí/No, new `spouse_works`), and **Número de Hijos** as a select that adds or removes one "Información de Hijo - N" block per
child (name, birth date, acta upload). Fields the system needs but the design does not show (Local, Departamento, Centro de
costo, Salario, ID externo) are kept in an extra "Información de Nómina" section. The list screen already matched the design
(search, Rol Usuario, Sincronizar Datos, Agregar/Eliminar Usuario, Descargar Lista; columns Select … Edita); its CSV now also
has `id_externo`. The client's document "To Do's Sistema Nomina" (Dec 22 2026) shows the same fields as the Figma PNG.

Front end: `frontend/src/features/users/` (`UserFormDialog.tsx`, `validation.ts` rules shared by the form and the
mock, `options.ts` option lists, `formErrors.ts`, `profileExport.ts`), type `Person` in `features/catalog/types.ts`. Backend
(no endpoints yet, like Rol): `app/models/employee.py` (`employee_labor_data`, `children`, `employee_children`,
`employee_documents`; migrations `0003`, `0004`) and `app/schemas/employee.py`. Tests: `frontend/src/features/users/*.test.ts`
(Vitest), `backend/tests/test_employee_profile.py`.

| Miro column | `Person` field (front end) | Backend column | Input / rule |
| --- | --- | --- | --- |
| Employees.employee_name / employee_l_name | `first_name` / `last_name` | (users, M3) | required, ≤ 50 |
| Employees.country_id_num | `cedula` | (users, M3) | Ecuadorian cédula check digit, unique |
| Employees.phone_number | `phone` | (users, M3) | `09XXXXXXXX`, landline `0[2-7]XXXXXXX` or `+` 7–15 digits |
| Employees.email | `email` | users.email | ≤ 100, required for Admin/TH |
| Employees.user_type | `role` | users.role | Admin / TH / Operativo |
| Employees.entry_date / leave_date | `hire_date` / `leave_date` | (users, M3) | hire ≤ today; leave ≥ hire |
| Employees.foreign_id | `external_id` | (users, M3) | digits, ≤ 9, unique ("ID externo"; link to the company's other database, used by Sincronizar Datos) |
| Employees.sync_creat_date | (not shown) | (M3, set by sync) | read-only |
| Employee_labor_data.discapacidad | `labor.disability` | `disability` | Sí / No buttons |
| tipo_sangre | `labor.blood_type` | `blood_type` | select (ABO/Rh) |
| fecha_nacimiento | `labor.birth_date` | `birth_date` | date, not future, before hire date |
| pais / ciudad_nacimiento | `labor.birth_country` / `birth_city` | same | text ≤ 100 |
| dir / ciudad / pais_domicilio | `labor.home_address` / `home_city` / `home_country` | same | ≤ 255 / 100 / 100 |
| banco_pago / tipo_cuenta_pago / num_cuenta_pago | `labor.bank_name` / `bank_account_type` / `bank_account_number` | same | bank list or "Otra institución" text; all three or none; account 5–20 digits, stored without spaces/dashes |
| nivel_instruccion / titulo_estudio | `labor.education_level` / `degree_title` | same | select / text ≤ 50 |
| estado_civil | `labor.marital_status` | `marital_status` | select |
| nombre / empresa / cargo_conyugue | `labor.spouse_name` / `spouse_employer` / `spouse_position` | same | text ≤ 50, always shown (design) |
| (Figma "Trabajo Cónyuge") | `labor.spouse_works` | `spouse_works` | Sí / No / empty (bool or NULL) |
| nombre / relacion / telf_cont_emer | `labor.emergency_contact_*` | same | Parentesco select; name and phone required together |
| num_hijos | `labor.children_count` | `children_count` | select 0–30; the form keeps one child block per child |
| Sons.son_name / fecha_nacimiento | `children[].name` / `birth_date` | `children.name` / `birth_date` | one block per child, required, date not future |
| Sons.acta_nacimiento_file | `children[].birth_certificate` | `children.birth_certificate_file` | PDF/PNG/JPG/WebP ≤ 5 MB |
| Employee_sons | (children inside the person) | `employee_children` | a child can link to two employees |
| (Figma "Cargar Archivos") | `documents[]` | `employee_documents` | PDF/PNG/JPG/WebP ≤ 5 MB each, max 20 |

Option codes (stored) and labels: estado civil `single, married, civil_union, divorced, widowed`; tipo de cuenta
`savings, checking`; nivel de instrucción `none, primary, secondary, technical, university (Superior), postgraduate`; tipo de
sangre `O+ O- A+ A- B+ B- AB+ AB-`; parentesco `father, mother, spouse, partner, son, daughter, sibling, grandparent,
relative, friend, other`; banks (stored by name) in `BANKS`. These lists are **editable defaults** (the client gave only
varchar types and the design shows one example each: Soltero/soltera, Ahorros, Superior, A+, Padre, Produbanco): change
them in `frontend/src/features/users/options.ts`, the i18n `users.options` labels and the `Literal`s in
`app/schemas/employee.py`. A free-text Parentesco saved before the list existed opens as "Otro".

Privacy: this is sensitive personal data. Only admins open the dialog (same rule as before; TH and Operativo cannot edit
users), the Usuarios list CSV does **not** include it (only "Descargar Información" for one person, admin only), the mock
keeps only the file name/size of an acta or person file (never the file), and nothing is logged. For Milestone 3: return these fields only to admins, upload actas to Cloudinary as
`type="authenticated"` (`resource_type="raw"` for PDF) and serve them through short-lived signed URLs, delete orphan
`children` rows when a link is removed, keep `bank_account_number` out of logs (the schema hides it from `repr`), and
consider column encryption for the account number. Deleting a user cascades to its personal data.

### Endpoints planned for Milestone 3

| Service | Methods |
| --- | --- |
| Catálogos | `locations`, `costCenters`, `people`, `workers(locationId)` |
| Asignar Horarios | `week`, `setCells`, `addRows`, `removeRows`, `replaceRow`, `saveFixed`, `applyFixed`, `copyFromEmployee`, `copyPreviousWeek`, `clear`, `publish`, `approve` |
| Novedades | `list`, `all`, `setStatus`, `adjust` (body: `entry_date`, `entry_time`, `exit_date`, `exit_time`, `note`), `attach`, `period`, `closePeriod`, `import` |
| Rol | `get`, `sync`, `saveAdjustments`, `updateEntry` (PATCH, inline edit), `approve`, `send`, `markPayments`, `markEntries` |
| Configuración | `permissions`, `savePermissions`, `payroll`, `savePayroll`, `hourRules`, `saveHourRule(key, value)` (`PUT /settings/hour-rules/{rule}`), `payrollItems`, `createPayrollItem`, `updatePayrollItem`, `setItemAccount`, `accounts(q)`, `paymentAccounts`, `savePaymentAccount` (one per bank), `emailTemplate`, `saveEmailTemplate`, cost-center CRUD, `createLocation`, `setLocationCostCenter` |
| Usuarios | `list`, `all`, `create`, `update`, `remove`, `sync` → `SyncResult`, `uploadDocument` (acta de nacimiento, person files) |

The exact signatures are the `*Service` interfaces; they are the contract for the API. Novedades `setStatus` takes
`status` as a string enum: `green | purple | grey | yellow | blue | red`. Every rule, rubro, account, bank account and
template is validated again server-side with the checks in `settings/rules.ts` (422 on failure).

**Usuarios › Sincronizar Datos (M3 contract).** The client confirmed (Dec 16) that `foreign_id` links each employee to
another database of the company, used for syncing. `POST /people/sync` (admin only) reads that source through a
server-side adapter (connection settings in environment variables, never in the browser), matches people **only by
`external_id`** (never by name or cédula), updates the matched people and returns
`{ synced_at, matched, updated, created, unlinked, missing[] }` (`unlinked` = people here without `external_id`,
`missing` = `external_id`s not found in the source). The demo mock reports every linked person as matched and unchanged.
Still to agree with the client: the source's type and access (SQL view, REST API or file), which fields it owns (and so
become read-only here), whether unknown source records create people, and how often to sync (button only or scheduled).
`external_id` is unique so a sync can never update two people.

### Open questions for the client

- Novedades: the payroll rule for each colour status (which colours count in Rol, and whether any must be resolved
  before closing a period), and the final list of change types.
- Rol (from the Dec 2026 Miro diagram and PLANTILLA ROLES.xlsx): Total ingresos [W] leaves out bono alimentación [Q]
  (since Dec 22 2026 it includes otros ingresos no aportables [S], at the client's request; should Q be added too?); the reserve fund uses 8.3 % (law: 8.33 %); subsidio enfermedad [AB] and ptmo empresa [AC]
  are in the Excel but not in the visible Miro table; night hours have no formula; employer provisions [AQ–AU] have no
  formula; rounding; where base salary, IESS % and the reserve-fund flag live (they are not in Employee_labor_data); the Miro
  Stores (`foreign_id`, `store_location`), Employees (incomplete) and Schedules/Shifts tables are not modelled yet.
- Rol: bono alimentación [Q] is read-only in the table and comes from the CSV template; should it come from a rule?
- Atrasos: grace minutes, and which marks count (first entry only, or also the return from break).
- Novedades: what each colour means for payroll, and whether red (NO) should block or change anything.
- Reglas de Horas: confirm descansos, nocturnas (×1.25), suplementarias and extraordinarias should replace today's
  weekday ×1.5 / weekend ×2 overtime rule when the backend calculates hours.
- Rubros: how ¿Aportable? and new rubros should change the Rol formulas and columns; the company's chart of accounts.
- Centros de Costo: does the local's cost center replace the per-person one in Usuarios?
- Reportes and Contratos are placeholders: what each should do. Bonificaciones and Vacaciones (in some Figma frames) are
  not in the sidebar. The permission matrix still shows Liquidaciones in the designs; kept out as scoped on Dec 6.
- Usuarios (Edición de Usuarios): the option lists for estado civil, tipo de cuenta, nivel de
  instrucción, tipo de sangre, parentesco and banks (editable defaults above); what "Cargar Archivos" should hold (we
  store person files: contracts, ID copies) and the format of "Descargar Información" (we export a CSV; PDF possible);
  the Sincronizar Datos source details (see the M3 contract above) and why `foreign_id` is in both Employees and
  Employee_labor_data (we keep one); where Local, Departamento, Centro de costo and Salario go in the design (we added
  "Información de Nómina"); whether a disability needs a percentage or CONADIS card number; whether salary, IESS %
  and the reserve-fund flag belong in Employee_labor_data (Rol needs them); Miro name lengths (50) are shorter than the
  previous form (80), we now follow Miro.
- Asignar Horarios: confirm that the pager numbers are the weeks of the month, and that Ver todos los Turnos only turns the
  tag filter off (it does not show inactive shifts).
- Asignar Horarios: the meaning of the small mark in the corner of some cells.

