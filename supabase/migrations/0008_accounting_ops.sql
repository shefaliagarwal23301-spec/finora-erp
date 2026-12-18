-- FINORA Phase 4-6 — migration 0008
-- Accounting operations: chart of accounts flags, parties, GST invoices,
-- payments, general ledger support, budgets, expenses, banking and
-- reconciliation. Idempotent: add column if not exists / create table if not exists.

-- ---------------------------------------------------------------------------
-- Chart of accounts
-- ---------------------------------------------------------------------------
alter table accounts add column if not exists is_system boolean not null default false;
alter table accounts add column if not exists is_active boolean not null default true;
alter table accounts add column if not exists description text;
alter table accounts add column if not exists updated_at timestamptz not null default now();

-- Default template accounts are system accounts: editable names, never deletable.
update accounts set is_system = true
 where code in ('1000','1010','1100','1200','1300','1500','2000','2100','2200',
                '3000','3100','4000','4100','5000','6000','6100','6200','6300',
                '6400','6500');

-- ---------------------------------------------------------------------------
-- Parties (customers and vendors)
-- ---------------------------------------------------------------------------
alter table contacts add column if not exists pan text;
alter table contacts add column if not exists email text;
alter table contacts add column if not exists phone text;
alter table contacts add column if not exists state text;
alter table contacts add column if not exists address text;
alter table contacts add column if not exists is_active boolean not null default true;
alter table contacts add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- Closed accounting periods
-- ---------------------------------------------------------------------------
alter table financial_years add column if not exists is_closed boolean not null default false;
alter table financial_years add column if not exists closed_at timestamptz;
alter table financial_years add column if not exists closed_by uuid;

-- ---------------------------------------------------------------------------
-- Journal entries: link back to the source document and keep reversal reasons
-- ---------------------------------------------------------------------------
alter table journal_entries add column if not exists source_id uuid;
alter table journal_entries add column if not exists reversal_reason text;
alter table journal_entries add column if not exists reversal_entry_id uuid;
create index if not exists journal_entries_source_idx on journal_entries(company_id, source, source_id);

-- Entry numbers are JE-<year>-<sequence>, for example JE-2026-0001.
-- Older JE-0001 numbers stay valid.

-- ---------------------------------------------------------------------------
-- Sales invoices and purchase bills (GST support)
-- ---------------------------------------------------------------------------
alter table invoices add column if not exists party_state text;
alter table invoices add column if not exists place_of_supply text;
alter table invoices add column if not exists cgst numeric(18,2) not null default 0;
alter table invoices add column if not exists sgst numeric(18,2) not null default 0;
alter table invoices add column if not exists igst numeric(18,2) not null default 0;
alter table invoices add column if not exists amount_paid numeric(18,2) not null default 0;
alter table invoices add column if not exists journal_entry_id uuid references journal_entries(id);
alter table invoices add column if not exists posted_at timestamptz;

alter table invoice_lines add column if not exists gst_rate numeric(5,2) not null default 0;
alter table invoice_lines add column if not exists cgst numeric(18,2) not null default 0;
alter table invoice_lines add column if not exists sgst numeric(18,2) not null default 0;
alter table invoice_lines add column if not exists igst numeric(18,2) not null default 0;
alter table invoice_lines add column if not exists line_total numeric(18,2) not null default 0;
alter table invoice_lines add column if not exists sort_order int not null default 0;

-- ---------------------------------------------------------------------------
-- Payments against invoices and expenses
-- ---------------------------------------------------------------------------
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  type text not null check (type in ('receipt','payment')),
  invoice_id uuid references invoices(id) on delete set null,
  expense_id uuid references expenses(id) on delete set null,
  bank_account_id uuid references bank_accounts(id) on delete set null,
  payment_date date not null default current_date,
  amount numeric(18,2) not null check (amount > 0),
  method text not null default 'neft' check (method in ('cash','upi','neft','cheque','card','other')),
  reference text,
  status text not null default 'cleared' check (status in ('pending','cleared')),
  journal_entry_id uuid references journal_entries(id),
  notes text not null default '',
  is_demo boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_company_idx on payments(company_id, payment_date);
create index if not exists payments_invoice_idx on payments(invoice_id);

-- ---------------------------------------------------------------------------
-- Departments, expense categories, budgets
-- ---------------------------------------------------------------------------
create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

create table if not exists expense_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  account_id uuid references accounts(id) on delete set null,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  financial_year_id uuid references financial_years(id) on delete cascade,
  department_id uuid references departments(id) on delete cascade,
  category_id uuid references expense_categories(id) on delete cascade,
  period text not null default 'annual' check (period in ('monthly','quarterly','annual')),
  amount numeric(18,2) not null default 0 check (amount >= 0),
  spending_limit numeric(18,2),
  notes text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, financial_year_id, department_id, category_id, period)
);

-- ---------------------------------------------------------------------------
-- Expenses and employee claims
-- ---------------------------------------------------------------------------
create table if not exists expense_claims (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null,
  claimant_name text not null default '',
  title text not null,
  status text not null default 'draft' check (status in ('draft','submitted','approved','rejected','paid')),
  total_amount numeric(18,2) not null default 0,
  submitted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table expenses add column if not exists category_id uuid references expense_categories(id) on delete set null;
alter table expenses add column if not exists department_id uuid references departments(id) on delete set null;
alter table expenses add column if not exists claim_id uuid references expense_claims(id) on delete set null;
alter table expenses add column if not exists receipt_path text;
alter table expenses add column if not exists original_amount numeric(18,2);
alter table expenses add column if not exists justification text;
alter table expenses add column if not exists submitted_by uuid;
alter table expenses add column if not exists submitted_at timestamptz;
alter table expenses add column if not exists approved_by uuid;
alter table expenses add column if not exists approved_at timestamptz;
alter table expenses add column if not exists rejection_reason text;
alter table expenses add column if not exists paid_at timestamptz;
alter table expenses add column if not exists journal_entry_id uuid references journal_entries(id);
alter table expenses add column if not exists payment_id uuid references payments(id);

-- ---------------------------------------------------------------------------
-- Banking
-- ---------------------------------------------------------------------------
alter table bank_accounts add column if not exists is_active boolean not null default true;
alter table bank_accounts add column if not exists updated_at timestamptz not null default now();

alter table reconciliations add column if not exists book_balance numeric(18,2) not null default 0;
alter table reconciliations add column if not exists difference numeric(18,2) not null default 0;
alter table reconciliations add column if not exists finalized_at timestamptz;
alter table reconciliations add column if not exists finalized_by uuid;

create table if not exists bank_transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  bank_account_id uuid not null references bank_accounts(id) on delete cascade,
  txn_date date not null,
  description text not null default '',
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  reference text not null default '',
  status text not null default 'unreconciled' check (status in ('unreconciled','reconciled')),
  reconciliation_id uuid references reconciliations(id) on delete set null,
  import_hash text,
  journal_entry_id uuid references journal_entries(id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check ((debit > 0) <> (credit > 0))
);
create index if not exists bank_transactions_account_idx on bank_transactions(company_id, bank_account_id, txn_date);
create unique index if not exists bank_transactions_import_hash_uidx
  on bank_transactions(company_id, bank_account_id, import_hash)
  where import_hash is not null;

-- ---------------------------------------------------------------------------
-- Integrity: a posted entry must balance. Deferred trigger checks at commit,
-- after the lines are inserted.
-- ---------------------------------------------------------------------------
create or replace function assert_journal_entry_balanced()
returns trigger
language plpgsql set search_path = public as $$
declare
  v_id uuid;
  v_status journal_status;
  v_debit numeric(18,2);
  v_credit numeric(18,2);
begin
  v_id := coalesce(new.id, old.id);
  select status into v_status from journal_entries where id = v_id;
  if v_status is null or v_status <> 'posted' then
    return null;
  end if;
  select coalesce(sum(debit), 0), coalesce(sum(credit), 0)
    into v_debit, v_credit
    from journal_lines where journal_entry_id = v_id;
  if v_debit <> v_credit then
    raise exception 'Posted entry % is unbalanced: debit % <> credit %', v_id, v_debit, v_credit
      using errcode = 'P0001';
  end if;
  return null;
end $$;

drop trigger if exists journal_entry_balanced on journal_entries;
create constraint trigger journal_entry_balanced
  after insert or update on journal_entries
  deferrable initially deferred
  for each row execute function assert_journal_entry_balanced();

-- Posting blocks closed and unknown periods.
create or replace function post_journal_entry(p_entry_id uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_entry journal_entries;
  v_debit numeric(18,2);
  v_credit numeric(18,2);
  v_lines integer;
begin
  select * into v_entry from journal_entries where id = p_entry_id for update;
  if not found then
    raise exception 'Journal entry % not found', p_entry_id using errcode = 'P0002';
  end if;
  if v_entry.status <> 'draft' then
    raise exception 'Only draft entries can be posted (entry is %)', v_entry.status
      using errcode = 'P0001';
  end if;

  select coalesce(sum(debit), 0), coalesce(sum(credit), 0), count(*)
    into v_debit, v_credit, v_lines
    from journal_lines where journal_entry_id = p_entry_id;

  if v_lines < 2 then
    raise exception 'A journal entry needs at least two lines' using errcode = 'P0001';
  end if;
  if v_debit <> v_credit then
    raise exception 'Unbalanced entry: total debit % <> total credit %', v_debit, v_credit
      using errcode = 'P0001';
  end if;
  if v_debit <= 0 then
    raise exception 'Entry total must be greater than zero' using errcode = 'P0001';
  end if;

  -- Period control: dates must fall inside an open financial year.
  if exists (select 1 from financial_years where company_id = v_entry.company_id) then
    if not exists (
      select 1 from financial_years
       where company_id = v_entry.company_id
         and v_entry.entry_date between start_date and end_date
    ) then
      raise exception 'Entry date % is not inside a financial year', v_entry.entry_date
        using errcode = 'P0001';
    end if;
    if exists (
      select 1 from financial_years
       where company_id = v_entry.company_id
         and is_closed
         and v_entry.entry_date between start_date and end_date
    ) then
      raise exception 'Financial year for % is closed', v_entry.entry_date using errcode = 'P0001';
    end if;
  end if;

  update journal_entries
     set status = 'posted', posted_at = now(), updated_at = now()
   where id = p_entry_id;

  return p_entry_id;
end $$;

revoke all on function post_journal_entry(uuid) from public;

-- Reversal keeps the same JE-<year>-<sequence> numbering rule.
create or replace function reverse_journal_entry(p_entry_id uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_entry journal_entries;
  v_next integer;
  v_entry_no text;
  v_reversal_id uuid;
begin
  select * into v_entry from journal_entries where id = p_entry_id for update;
  if not found then
    raise exception 'Journal entry % not found', p_entry_id using errcode = 'P0002';
  end if;
  if v_entry.status <> 'posted' then
    raise exception 'Only posted entries can be reversed (entry is %)', v_entry.status
      using errcode = 'P0001';
  end if;

  select coalesce(max(split_part(entry_no, '-', 3)::int), 0) + 1
    into v_next
    from journal_entries
   where company_id = v_entry.company_id
     and entry_no ~ ('^JE-' || to_char(current_date, 'YYYY') || '-[0-9]+$');
  v_entry_no := 'JE-' || to_char(current_date, 'YYYY') || '-' || lpad(v_next::text, 4, '0');

  insert into journal_entries (
    company_id, entry_no, entry_date, memo, status, source,
    reversal_of, created_by, posted_at, is_demo
  ) values (
    v_entry.company_id, v_entry_no, current_date,
    'Reversal of ' || v_entry.entry_no, 'posted', 'reversal',
    p_entry_id, v_entry.created_by, now(), v_entry.is_demo
  ) returning id into v_reversal_id;

  insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit, description)
  select company_id, v_reversal_id, account_id, credit, debit, description
    from journal_lines where journal_entry_id = p_entry_id;

  update journal_entries
     set status = 'reversed', updated_at = now(), reversal_entry_id = v_reversal_id
   where id = p_entry_id;

  return v_reversal_id;
end $$;

revoke all on function reverse_journal_entry(uuid) from public;

-- ---------------------------------------------------------------------------
-- Row Level Security for the new tables
-- ---------------------------------------------------------------------------
alter table payments enable row level security;
alter table departments enable row level security;
alter table expense_categories enable row level security;
alter table budgets enable row level security;
alter table expense_claims enable row level security;
alter table bank_transactions enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'payments','departments','expense_categories','budgets','expense_claims','bank_transactions'
  ] loop
    execute format('drop policy if exists "tenant read" on %I;', t);
    execute format(
      'create policy "tenant read" on %I for select using (is_company_member(company_id));', t
    );
  end loop;
end $$;

-- Storage: receipts live in a private bucket, served with signed URLs.
-- Skipped when the storage extension is not installed (local Postgres).
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public)
    values ('receipts', 'receipts', false)
    on conflict (id) do nothing;
  end if;
end $$;
