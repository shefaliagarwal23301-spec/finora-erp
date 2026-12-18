-- FINORA Phase 1 — migration 0003
-- Operational tables that build on the ledger: invoices, expenses,
-- bank accounts and bank reconciliations.
-- Idempotent: plain create table if not exists.

-- Sales and purchase invoices. Financial effect still flows through journal_entries.
create table if not exists invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  invoice_no text not null,
  type invoice_type not null default 'sales',
  contact_id uuid references contacts(id) on delete set null,
  issue_date date not null default current_date,
  due_date date,
  status invoice_status not null default 'draft',
  currency text not null default 'INR',
  subtotal numeric(18,2) not null default 0,
  tax_amount numeric(18,2) not null default 0,
  total numeric(18,2) not null default 0,
  notes text not null default '',
  is_demo boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, invoice_no)
);

create table if not exists invoice_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  description text not null default '',
  quantity numeric(18,2) not null default 1 check (quantity >= 0),
  rate numeric(18,2) not null default 0 check (rate >= 0),
  amount numeric(18,2) not null default 0 check (amount >= 0)
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  account_id uuid references accounts(id) on delete set null,
  expense_date date not null default current_date,
  status expense_status not null default 'draft',
  amount numeric(18,2) not null default 0 check (amount >= 0),
  description text not null default '',
  is_demo boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Bank and cash accounts. gl_account_id links to the chart of accounts.
create table if not exists bank_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  type bank_account_type not null default 'bank',
  gl_account_id uuid references accounts(id) on delete set null,
  opening_balance numeric(18,2) not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists reconciliations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  bank_account_id uuid not null references bank_accounts(id) on delete cascade,
  statement_date date not null default current_date,
  status reconciliation_status not null default 'in_progress',
  opening_balance numeric(18,2) not null default 0,
  closing_balance numeric(18,2) not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
