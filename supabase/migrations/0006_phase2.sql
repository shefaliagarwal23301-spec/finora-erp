-- FINORA Phase 2 — migration 0006
-- Auth profiles, company registration fields, financial years and RBAC.
-- Idempotent: add column if not exists / create table if not exists / upsert.

-- User-level profile. Passwords live only in Supabase Auth, never here.
create table if not exists profiles (
  user_id uuid primary key,
  email text not null,
  full_name text not null,
  mobile text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Company registration and onboarding fields.
alter table companies add column if not exists legal_name text;
alter table companies add column if not exists business_type text;
alter table companies add column if not exists pan text;
alter table companies add column if not exists gstin text;
alter table companies add column if not exists official_email text;
alter table companies add column if not exists mobile text;
alter table companies add column if not exists address_line1 text;
alter table companies add column if not exists city text;
alter table companies add column if not exists state text;
alter table companies add column if not exists pincode text;
alter table companies add column if not exists base_currency text not null default 'INR';
alter table companies add column if not exists date_format text not null default 'DD/MM/YYYY';
alter table companies add column if not exists fy_start_month int not null default 4;
alter table companies add column if not exists onboarding_status onboarding_status not null default 'pending';
-- Resumable onboarding: partial wizard state.
alter table companies add column if not exists onboarding_data jsonb not null default '{}'::jsonb;

create table if not exists financial_years (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  label text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, label)
);
create index if not exists financial_years_company_idx on financial_years(company_id);

-- Role permission matrix. A missing row means "denied".
create table if not exists role_permissions (
  role member_role not null,
  module text not null,
  action text not null,
  allowed boolean not null default false,
  primary key (role, module, action)
);

-- Seed the default matrix (idempotent upsert).
do $$
declare
  m text;
  a text;
  mods text[] := array[
    'dashboard','journal','accounts','invoices','expenses','banking','reports','audit','settings','users'
  ];
  acts text[] := array['view','create','edit','approve','delete','export','manage'];
begin
  -- Company Admin: everything.
  foreach m in array mods loop
    foreach a in array acts loop
      insert into role_permissions(role, module, action, allowed)
      values ('company_admin', m, a, true)
      on conflict (role, module, action) do update set allowed = true;
    end loop;
  end loop;

  -- Finance Manager: everything except company settings and user management.
  foreach m in array mods loop
    if m not in ('settings','users') then
      foreach a in array acts loop
        insert into role_permissions(role, module, action, allowed)
        values ('finance_manager', m, a, true)
        on conflict (role, module, action) do update set allowed = true;
      end loop;
    end if;
  end loop;

  -- Auditor: view and export everything, no writes.
  foreach m in array mods loop
    foreach a in array array['view','export'] loop
      insert into role_permissions(role, module, action, allowed)
      values ('auditor', m, a, true)
      on conflict (role, module, action) do update set allowed = true;
    end loop;
  end loop;

  -- Accountant: view everything; create/edit accounting and banking; no approve/delete.
  foreach m in array mods loop
    insert into role_permissions(role, module, action, allowed)
    values ('accountant', m, 'view', true)
    on conflict (role, module, action) do update set allowed = true;
  end loop;
  foreach m in array array['journal','accounts','banking'] loop
    foreach a in array array['create','edit'] loop
      insert into role_permissions(role, module, action, allowed)
      values ('accountant', m, a, true)
      on conflict (role, module, action) do update set allowed = true;
    end loop;
  end loop;

  -- Employee: create and view own expenses/claims only.
  insert into role_permissions(role, module, action, allowed) values
    ('employee','dashboard','view',true),
    ('employee','expenses','view',true),
    ('employee','expenses','create',true)
  on conflict (role, module, action) do update set allowed = true;
end $$;
