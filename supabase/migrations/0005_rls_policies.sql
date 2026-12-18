-- FINORA Phase 1 — migration 0005
-- Row Level Security. Members can read their own company rows.
-- Writes go through the backend with the service role. No write policies.
-- Idempotent: enables RLS, drops and recreates each read policy.

-- Enable RLS on every business table.
alter table companies enable row level security;
alter table company_members enable row level security;
alter table accounts enable row level security;
alter table contacts enable row level security;
alter table journal_entries enable row level security;
alter table journal_lines enable row level security;
alter table audit_logs enable row level security;
alter table invoices enable row level security;
alter table invoice_lines enable row level security;
alter table expenses enable row level security;
alter table bank_accounts enable row level security;
alter table reconciliations enable row level security;

-- Helper: is the current auth user a member of this company?
create or replace function is_company_member(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from company_members m
    where m.company_id = target and m.user_id = auth.uid()
  );
$$;

-- Company and membership visibility.
drop policy if exists "company read" on companies;
create policy "company read" on companies for select
  using (id in (select company_id from company_members where user_id = auth.uid()));

drop policy if exists "members read" on company_members;
create policy "members read" on company_members for select
  using (user_id = auth.uid() or is_company_member(company_id));

-- Tenant read on every company-scoped table.
do $$
declare t text;
begin
  foreach t in array array[
    'accounts','contacts','journal_entries','journal_lines','audit_logs',
    'invoices','invoice_lines','expenses','bank_accounts','reconciliations'
  ] loop
    execute format('drop policy if exists "tenant read" on %I;', t);
    execute format(
      'create policy "tenant read" on %I for select using (is_company_member(company_id));', t
    );
  end loop;
end $$;
