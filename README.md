# FINORA 2.0

**One Platform. Complete Financial Control.**

A financial management ERP for Indian businesses. Built as a monorepo with a Next.js frontend, an Express API and a Supabase-compatible Postgres schema.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS, Recharts, React Hook Form + Zod, TanStack Query |
| Backend | Node.js, Express, TypeScript, Zod, Pino, `jsonwebtoken` |
| Database / Auth | Supabase (Postgres + Auth). Local development uses Postgres in Docker |
| Money | `numeric(18,2)` everywhere. No floats |

The frontend calls Supabase only for Auth. All financial data goes through the backend with the Supabase access token. The service role key exists only in `backend/.env`.

## Project layout

```
frontend/            Next.js app
  src/app/           login, dashboard, journal, accounts, audit
  src/components/    AppShell, shared UI
  src/lib/           API client, auth context, formatting, types
backend/
  src/routes/        auth, dashboard, journal-entries, accounts, audit-logs
  src/middleware/    JWT verification + role permissions
  src/lib/           errors, audit writer
supabase/
  migrations/        numbered schema: enums, core tables, operations, indexes, RLS
  seed.sql           demo company, accounts and 12 months of entries
  local/             auth.uid() shim for plain Postgres
docker-compose.yml   local Postgres on port 5433
scripts/             optional browser check
```

## Run locally

Requirements: Node 20+, Docker.

```bash
npm install
npm run db:up                 # Postgres on localhost:5433
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
npm run db:apply              # local auth shim + migrations + demo seed
npm run dev:backend           # http://localhost:4000
npm run dev:frontend          # http://localhost:3000
```

Open http://localhost:3000 and click **Open demo company**. The demo login only works when `DEV_AUTH=true`. Set it to `false` in production.

If port 5432 is already used on your machine, keep the compose mapping at `5433:5432` (already set) and use `postgresql://finora:finora@localhost:5433/finora`.

## Use a real Supabase project

1. Create a project at supabase.com.
2. Run the migrations in order in the SQL editor: `0001_extensions_and_enums.sql`, `0002_identity_and_core.sql`, `0003_operations.sql`, `0004_indexes.sql`, `0005_rls_policies.sql`, `0006_phase2.sql`, `0007_ledger_integrity.sql`. Do not run `supabase/local/0000_auth_shim.sql`; Supabase already has `auth.uid()`.
3. Optional: run `supabase/seed.sql` to load demo data. Demo rows carry `is_demo = true`.
4. Create an Auth user, then link it to a company:

```sql
insert into company_members (company_id, user_id, email, full_name, role)
values ('<company-id>', '<auth-user-id>', 'you@company.in', 'Your Name', 'company_admin');
```

5. Backend `.env`:
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`: Project Settings → API → JWT Secret. Optional. Without it the API verifies each token through Supabase Auth, which adds one request per call.
   - `DATABASE_URL`: Supabase pooler connection string
   - `DEV_AUTH=false`
6. Frontend `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DEMO_MODE=false`.

RLS allows members to read their company rows. All writes go through the backend, which uses a direct Postgres connection and filters every query by the membership `company_id` taken from the verified token.

## Roles

| Role | Read | Create draft | Post | Reverse |
| --- | --- | --- | --- | --- |
| `company_admin` | Yes | Yes | Yes | Yes |
| `finance_manager` | Yes | Yes | Yes | Yes |
| `accountant` | Yes | Yes | Yes | No |
| `employee` | Yes | No | No | No |
| `auditor` | Yes | No | No | No |

Permissions are enforced in backend middleware. The UI hides controls the role cannot use.

## API

All routes except `/health` and `/api/auth/dev-login` need `Authorization: Bearer <supabase-access-token>`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/auth/me` | User, company and role |
| POST | `/api/auth/dev-login` | Dev only, needs `DEV_AUTH=true` |
| GET | `/api/dashboard` | KPIs, 12-month trend, revenue mix, recent entries |
| GET | `/api/accounts` | Chart of accounts with posted balances |
| GET | `/api/journal-entries` | Filters: `status`, `search`, `page`, `pageSize` |
| GET | `/api/journal-entries/:id` | Entry with lines |
| POST | `/api/journal-entries` | Creates a draft. Zod validated, must balance |
| POST | `/api/journal-entries/:id/post` | Posts a balanced draft. Immutable after posting |
| POST | `/api/journal-entries/:id/reverse` | Creates swapped posted entry, marks original reversed |
| GET | `/api/audit-logs` | Latest audit events |
| POST | `/api/auth/register-company` | Creates auth user, profile, company, admin membership, financial year, default accounts |
| GET | `/api/auth/me` | Profile, company, role, permissions, current financial year |
| POST | `/api/auth/forgot-password` | Sends a Supabase reset email (rate limited) |
| POST | `/api/auth/reset-password` | Sets the password from a recovery session (rate limited) |
| GET | `/api/onboarding` | Current company, accounts, financial years, bank accounts and saved step |
| PATCH | `/api/onboarding` | Saves wizard progress (resumable) |
| POST | `/api/onboarding/finish` | Posts opening balances and bank accounts, marks onboarding complete |
| GET/PATCH | `/api/company` | Company profile |
| GET/POST | `/api/company/financial-years` | List or add financial years |
| PATCH | `/api/company/financial-years/:id/current` | Set the current financial year |
| GET | `/api/users` | Company members |
| POST | `/api/users/invite` | Invite a user by email with a role |
| PATCH | `/api/users/:id/role` | Change a member's role |
| PATCH | `/api/users/:id/status` | Activate or deactivate a member |
| GET/PATCH | `/api/profile` | Your profile |

## Registration, onboarding and RBAC (Phase 2)

- `/register` collects company details (PAN, GSTIN, address) and the admin account. The backend validates and, when Supabase is configured, creates the auth user (email verification required). In local `DEV_AUTH` mode no password is stored; a dev token is issued instead.
- `/onboarding` is a six-step, resumable wizard. Opening balances must balance before finishing; finishing posts an opening journal entry and saves bank accounts.
- Permissions come from the `role_permissions` table. Backend routes use `requirePermission(module, action)`. The frontend hides controls with the `usePermission()` hook and the `<Can>` component.
- Settings pages: Company Profile, Financial Year, Users & Roles, My Profile.
- Passwords live only in Supabase Auth. The reset flow uses Supabase recovery links; nothing stores or logs a password.

For real registration and email, set `SUPABASE_SERVICE_ROLE_KEY` (backend) and `SUPABASE_ANON_KEY`; the frontend uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Errors always return:

```json
{ "error": { "code": "validation_error", "message": "Some fields are not valid", "details": [] } }
```

## Accounting rules

- Every entry must have at least two lines and total debit = total credit before posting.
- Draft entries can be posted. Posted entries cannot change.
- A reversal writes a new posted entry with debit and credit swapped, then marks the original `reversed`. Reports include both, so the effect cancels.
- Every create, post and reverse writes to `audit_logs`.
- Dashboard figures come from posted ledger lines only. No hardcoded numbers.
- GST is shown as calculation support only. FINORA does not claim GST or statutory compliance.

## Checks

```bash
npm run build     # backend tsc + frontend next build
npm run lint      # tsc --noEmit for both workspaces
npm run db:test   # database integrity tests (needs the local Docker DB)
```

`npm run db:test` runs `supabase/tests/phase1_integrity.sql`. It proves that an
unbalanced entry cannot post, that a posted entry and its lines cannot be edited
or deleted, and that a user of Company A cannot read Company B rows. It runs in
one transaction and rolls back.

The schema summary is in [docs/schema.md](docs/schema.md).

Browser check (optional, needs Chrome and a running app):

```bash
npm i --no-save puppeteer-core
node scripts/visual-check.mjs   # saves screenshots to .screens/
```

## Current scope and known gaps

Built:

- Login (Supabase Auth + dev demo login), role-aware app shell, responsive drawer.
- Dashboard: revenue, gross profit, operating expenses and cash from the ledger; 12-month trend; revenue mix; recent entries; CSV export.
- Journal: list with search, status filter and pagination; create draft with balance check; post; reverse with reason; detail view.
- Chart of accounts with posted balances.
- Audit trail.
- Multi-tenant schema with RLS read policies; every table has `company_id`.
- Loading, empty and error states on each page.

Gaps:

- The schema declares invoices, expenses and reconciliations, but the API and UI for these modules are not built yet. Bank accounts are captured during onboarding.
- Migrations are split into numbered files and are safe to re-run.
- Real email verification and password reset need a Supabase project. Local `DEV_AUTH` mode skips email and stores no password.
- JWT verification accepts HS256 only. Projects using Supabase asymmetric JWT signing keys need JWKS verification.
- The backend connects as a database user and filters by membership itself. RLS protects direct Supabase reads, not this connection.
- No automated test suite. Flows were verified by hand against a running API and with browser screenshots.
- Demo login issues tokens for a seeded user. It must stay off in production.
- Company switching is not built. A user resolves to their first membership.
