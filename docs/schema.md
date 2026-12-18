# FINORA schema

Postgres schema summary for the FINORA database. Money columns are
`numeric(18,2)`; every business table carries `company_id` and has Row Level
Security enabled.

Migrations run in order from `supabase/migrations`:

| File | Contents |
| --- | --- |
| `0001_extensions_and_enums.sql` | `pgcrypto`, enum types |
| `0002_identity_and_core.sql` | companies, members, accounts, contacts, journal tables, audit log |
| `0003_operations.sql` | invoices, expenses, bank accounts, reconciliations |
| `0004_indexes.sql` | indexes on `company_id` and common filters |
| `0005_rls_policies.sql` | RLS enable + read policies |
| `0006_phase2.sql` | profiles, company registration fields, financial years, role matrix |
| `0007_ledger_integrity.sql` | posting, reversal, immutability triggers, default chart of accounts |

## Enums

`member_role` (company_admin, finance_manager, accountant, employee, auditor),
`member_status` (invited, active, suspended),
`onboarding_status` (pending, in_progress, completed),
`account_type` (asset, liability, equity, income, expense),
`normal_balance` (debit, credit),
`journal_status` (draft, posted, reversed),
`party_type` (customer, vendor),
`invoice_type` (sales, purchase),
`invoice_status` (draft, sent, partially_paid, paid, overdue, cancelled),
`expense_status` (draft, submitted, approved, rejected, paid),
`bank_account_type` (bank, cash),
`reconciliation_status` (in_progress, completed).

## Tables

### Identity and tenancy

**companies** — the tenant. `id`, `name`, `currency` (default `INR`),
`is_demo`, plus Phase 2 registration fields: `legal_name`, `business_type`,
`pan`, `gstin`, `official_email`, `mobile`, `address_line1`, `city`, `state`,
`pincode`, `base_currency`, `date_format`, `fy_start_month`,
`onboarding_status`, `onboarding_data` (resumable wizard state).

**profiles** — one row per auth user. `user_id` (primary key, the Supabase
`auth.users.id`, no foreign key so it works on plain Postgres), `email`,
`full_name`, `mobile`. No password column: passwords live only in Supabase Auth.

**company_members** — links a user to a company. `company_id`, `user_id`,
`email`, `full_name`, `role`, `status`, `onboarding`. Unique on
`(company_id, user_id)`. The backend reads the role and company from this table,
never from the request body.

### Accounting

**financial_years** — `company_id`, `label`, `start_date`, `end_date`,
`is_current`. Unique on `(company_id, label)`.

**accounts** — chart of accounts. `company_id`, `code`, `name`, `type`,
`subtype` (cash, current, fixed, direct, operating, other), `normal_balance`.
Unique on `(company_id, code)`. Code prefix drives reports: 1 asset, 2 liability,
3 equity, 4 income, 5 direct cost, 6 operating expense.

**contacts** — customers and vendors. `company_id`, `name`, `kind`
(customer/vendor), `gstin`. (Called `parties` in the Phase 1 text.)

**journal_entries** — entry header. `company_id`, `entry_no` (`JE-0001`),
`entry_date`, `memo`, `status`, `source` (manual, reversal, …), `reversal_of`
(self reference), `created_by`, `posted_at`. Unique on `(company_id, entry_no)`.

**journal_lines** — entry lines. `journal_entry_id`, `account_id`, `debit`,
`credit`, `description`. Checks: both amounts are `>= 0`, only one of them is
non-zero, and at least one is above zero.

**audit_logs** — append-only. `company_id`, `user_id`, `user_email`, `action`
(create, post, reverse, approve, …), `entity`, `entity_id`, `meta` (jsonb).

### Operations

**invoices** — `company_id`, `invoice_no`, `type` (sales/purchase),
`contact_id`, `issue_date`, `due_date`, `status`, `currency`, `subtotal`,
`tax_amount`, `total`, `notes`. Unique on `(company_id, invoice_no)`.

**invoice_lines** — `invoice_id`, `account_id`, `description`, `quantity`,
`rate`, `amount`. (Called `invoice_items` in the Phase 1 text.)

**expenses** — `company_id`, `contact_id`, `account_id`, `expense_date`,
`status`, `amount`, `description`.

**bank_accounts** — `company_id`, `name`, `type` (bank/cash), `gl_account_id`
(the ledger account the bank posts to), `opening_balance`.

**reconciliations** — `company_id`, `bank_account_id`, `statement_date`,
`status`, `opening_balance`, `closing_balance`.

### Access control

**role_permissions** — permission matrix, primary key
`(role, module, action)`, column `allowed`. A missing row means denied. Modules:
dashboard, journal, accounts, invoices, expenses, banking, reports, audit,
settings, users. Actions: view, create, edit, approve, delete, export, manage.

## Relationships

```
companies 1─* company_members *─1 (auth user, via user_id)
companies 1─* accounts
companies 1─* financial_years
companies 1─* contacts
companies 1─* journal_entries 1─* journal_lines *─1 accounts
companies 1─* invoices 1─* invoice_lines
companies 1─* expenses *─1 accounts, contacts
companies 1─* bank_accounts *─1 accounts (gl_account_id)
companies 1─* reconciliations *─1 bank_accounts
companies 1─* audit_logs
role_permissions — global matrix, keyed by role (no company_id)
```

All child tables cascade on company delete. `journal_lines.account_id`,
`invoice_lines.account_id`, `expenses.account_id` and `bank_accounts.gl_account_id`
use `on delete set null`; journal lines require an account, so accounts that are
referenced cannot be deleted.

## Database logic (migration 0007)

- `seed_default_chart_of_accounts(company_id)` — inserts the standard Indian SME
  chart (Cash, Bank, Accounts Receivable, Inventory, GST Input, Fixed Assets,
  Accounts Payable, GST Payable, Loans, Capital, Retained Earnings, Sales, Other
  Income, Purchases, Salaries, Rent, Utilities, Travel, Office Expenses, Bank
  Charges). Existing codes are kept. Returns the number of rows inserted.
- `post_journal_entry(entry_id)` — posts a draft entry inside the caller's
  transaction. Rejects fewer than two lines, unequal debit and credit, a zero or
  negative total, a non-draft entry, and a date outside every financial year of
  the company (only when the company has financial years).
- `reverse_journal_entry(entry_id)` — posts a new entry with debit and credit
  swapped, marks the original `reversed`, and returns the reversal id. Posts only
  posted entries.
- Triggers `journal_entries_immutable` and `journal_lines_immutable` block
  UPDATE and DELETE on posted and reversed entries and their lines. The only
  allowed change is `posted → reversed`.
- `get_user_company_ids()` and `is_company_member(uuid)` support the RLS
  policies. The local `supabase/local/0000_auth_shim.sql` adds `auth.uid()` for
  plain Postgres.

## Security

RLS is enabled on every table in 0005. Policies allow members to read rows of
their own company only; `company_members` also lets a user read their own
membership. Writes go through the backend, which connects with the database
service role and filters every query by the membership `company_id`.

The backend never trusts a `company_id` from the request body, and the service
role key and database password exist only in `backend/.env`.

## Not built yet

These Phase 1 tables were listed in the spec but are not in the schema: departments,
expense_categories, budgets, payments, expense_claims, bank_transactions, and the
`is_system` / `is_active` / `parent_id` account columns. Invoice line tax columns
(`gst_rate`, `tax_amount`) are not present; tax is stored once on the invoice as
`tax_amount`. Add them in the module phases that need them.
