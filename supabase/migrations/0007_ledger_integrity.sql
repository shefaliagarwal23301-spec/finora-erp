-- FINORA Phase 1 — migration 0007
-- Ledger integrity in the database: posting, reversal, immutability and the
-- default Indian SME chart of accounts.
-- The backend also checks these rules, but the database is the last line of
-- defence. Any writer — backend, SQL editor, future job runner — is covered.
-- Idempotent: create or replace, drop trigger/function if exists.

-- ---------------------------------------------------------------------------
-- Helper: company ids the current auth user belongs to (used by RLS policies).
-- ---------------------------------------------------------------------------
create or replace function get_user_company_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.company_id from company_members m where m.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Default chart of accounts for a new Indian SME company.
-- Codes follow the reporting prefix: 1 asset, 2 liability, 3 equity,
-- 4 income, 5 direct cost, 6 operating expense.
-- Existing codes are kept, so the function is safe to call more than once.
-- ---------------------------------------------------------------------------
create or replace function seed_default_chart_of_accounts(p_company_id uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_inserted integer;
begin
  if not exists (select 1 from companies where id = p_company_id) then
    raise exception 'Company % not found', p_company_id using errcode = 'P0002';
  end if;

  with rows (code, name, type, subtype) as (
    values
      ('1000', 'Cash',                         'asset'::account_type,     'cash'),
      ('1010', 'Bank',                         'asset',                   'current'),
      ('1100', 'Accounts Receivable',          'asset',                   'current'),
      ('1200', 'Inventory',                    'asset',                   'current'),
      ('1300', 'GST Input Credit',             'asset',                   'current'),
      ('1500', 'Fixed Assets',                 'asset',                   'fixed'),
      ('2000', 'Accounts Payable',             'liability',               'current'),
      ('2100', 'GST Payable',                  'liability',               'current'),
      ('2200', 'Loans',                        'liability',               'current'),
      ('3000', 'Capital',                      'equity',                  'other'),
      ('3100', 'Retained Earnings',            'equity',                  'other'),
      ('4000', 'Sales',                        'income',                  'other'),
      ('4100', 'Other Income',                 'income',                  'other'),
      ('5000', 'Purchases',                    'expense',                 'direct'),
      ('6000', 'Salaries & Wages',             'expense',                 'operating'),
      ('6100', 'Rent',                         'expense',                 'operating'),
      ('6200', 'Utilities',                    'expense',                 'operating'),
      ('6300', 'Travel',                       'expense',                 'operating'),
      ('6400', 'Office Expenses',              'expense',                 'operating'),
      ('6500', 'Bank Charges',                 'expense',                 'operating')
  )
  insert into accounts (company_id, code, name, type, subtype, normal_balance)
  select p_company_id, r.code, r.name, r.type, r.subtype,
         case when r.type in ('asset', 'expense') then 'debit'::normal_balance
              else 'credit'::normal_balance end
    from rows r
  on conflict (company_id, code) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end $$;

-- ---------------------------------------------------------------------------
-- Post a draft entry. Raises if the entry is unbalanced, has fewer than two
-- lines, is not draft, or falls outside every financial year of the company.
-- Runs inside the caller's transaction, so a failure changes nothing.
-- ---------------------------------------------------------------------------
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
    from journal_lines
   where journal_entry_id = p_entry_id;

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

  -- Only enforce the calendar when the company has financial years set up,
  -- so an unfinished setup does not block bookkeeping in local development.
  if exists (select 1 from financial_years where company_id = v_entry.company_id) then
    if not exists (
      select 1 from financial_years
       where company_id = v_entry.company_id
         and v_entry.entry_date between start_date and end_date
    ) then
      raise exception 'Entry date % is not inside an open financial year', v_entry.entry_date
        using errcode = 'P0001';
    end if;
  end if;

  update journal_entries
     set status = 'posted', posted_at = now(), updated_at = now()
   where id = p_entry_id;

  return p_entry_id;
end $$;

-- ---------------------------------------------------------------------------
-- Reverse a posted entry: a new posted entry with debit and credit swapped.
-- The original stays in place and is marked 'reversed' — never edited.
-- Returns the id of the reversal entry.
-- ---------------------------------------------------------------------------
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

  -- Same numbering rule as the backend: JE-0001, JE-0002, ...
  select coalesce(max(substring(entry_no from 4)::int), 0) + 1
    into v_next
    from journal_entries
   where company_id = v_entry.company_id and entry_no ~ '^JE-[0-9]+$';
  v_entry_no := 'JE-' || lpad(v_next::text, 4, '0');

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
    from journal_lines
   where journal_entry_id = p_entry_id;

  update journal_entries
     set status = 'reversed', updated_at = now()
   where id = p_entry_id;

  return v_reversal_id;
end $$;

-- ---------------------------------------------------------------------------
-- Immutability: posted and reversed entries, and their lines, cannot be
-- edited or deleted. The only allowed change is posted -> reversed, which is
-- what reverse_journal_entry does. Corrections go through reversal entries.
-- ---------------------------------------------------------------------------
create or replace function block_posted_entry_change()
returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status in ('posted', 'reversed') then
      raise exception 'Posted entries cannot be deleted; create a reversal entry'
        using errcode = 'P0001';
    end if;
    return old;
  end if;

  -- UPDATE
  if old.status = 'reversed' then
    raise exception 'Reversed entries are immutable' using errcode = 'P0001';
  end if;

  if old.status = 'posted' then
    -- Allow only the single posted -> reversed transition, with no other edits.
    if new.status = 'reversed'
       and new.company_id = old.company_id
       and new.entry_no = old.entry_no
       and new.entry_date = old.entry_date
       and new.memo = old.memo
       and new.posted_at is not distinct from old.posted_at
       and new.reversal_of is not distinct from old.reversal_of then
      return new;
    end if;
    raise exception 'Posted entries cannot be edited; create a reversal entry'
      using errcode = 'P0001';
  end if;

  return new;
end $$;

drop trigger if exists journal_entries_immutable on journal_entries;
create trigger journal_entries_immutable
  before update or delete on journal_entries
  for each row execute function block_posted_entry_change();

create or replace function block_posted_line_change()
returns trigger
language plpgsql set search_path = public as $$
declare
  v_entry_id uuid := coalesce(old.journal_entry_id, new.journal_entry_id);
  v_status journal_status;
begin
  select status into v_status from journal_entries where id = v_entry_id;
  if v_status in ('posted', 'reversed') then
    raise exception 'Lines of a % entry cannot be changed', v_status using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists journal_lines_immutable on journal_lines;
create trigger journal_lines_immutable
  before update or delete on journal_lines
  for each row execute function block_posted_line_change();

-- ---------------------------------------------------------------------------
-- API access. The backend connects as a privileged role; keep these functions
-- closed to anon and authenticated clients in Supabase, which must go through
-- the Node API.
-- ---------------------------------------------------------------------------
revoke all on function post_journal_entry(uuid) from public;
revoke all on function reverse_journal_entry(uuid) from public;
revoke all on function seed_default_chart_of_accounts(uuid) from public;
