-- FINORA Phase 1 — migration 0002
-- Core identity, chart of accounts and double-entry ledger tables.
-- Idempotent: safe to run on an empty database or an existing one.

-- Companies (tenants)
create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'INR',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- Membership links a Supabase auth user to a company with a role.
create table if not exists company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null,
  email text not null,
  full_name text not null,
  role member_role not null,
  status member_status not null default 'active',
  onboarding onboarding_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

-- Chart of accounts. Code prefix drives reporting:
-- 1 asset, 2 liability, 3 equity, 4 income, 5 direct cost, 6 operating expense
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  code text not null,
  name text not null,
  type account_type not null,
  subtype text check (subtype in ('cash','current','fixed','direct','operating','other')),
  normal_balance normal_balance,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  kind party_type not null,
  gstin text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists journal_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  entry_no text not null,
  entry_date date not null,
  memo text not null default '',
  status journal_status not null default 'draft',
  source text not null default 'manual',
  is_demo boolean not null default false,
  reversal_of uuid references journal_entries(id),
  created_by uuid,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, entry_no)
);

create table if not exists journal_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  journal_entry_id uuid not null references journal_entries(id) on delete cascade,
  account_id uuid not null references accounts(id),
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  description text not null default '',
  check (debit = 0 or credit = 0),
  check (debit > 0 or credit > 0)
);

create table if not exists audit_logs (
  id bigserial primary key,
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid,
  user_email text,
  action text not null,
  entity text not null,
  entity_id text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Upgrade path: add Phase 1 columns when the tables already exist (older installs).
alter table company_members add column if not exists status member_status not null default 'active';
alter table company_members add column if not exists onboarding onboarding_status not null default 'pending';
alter table accounts add column if not exists normal_balance normal_balance;
