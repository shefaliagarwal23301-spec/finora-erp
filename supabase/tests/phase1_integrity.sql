-- FINORA Phase 1 — database integrity tests
-- Proves three rules from the Phase 1 spec:
--   (a) an unbalanced entry cannot be posted
--   (b) a posted entry cannot be edited or deleted
--   (c) a user from Company A cannot read Company B rows
-- Run with: npm run db:test   (local Docker Postgres)
-- Every change happens inside one transaction and is rolled back at the end.

\set ON_ERROR_STOP on

begin;

-- ---------------------------------------------------------------------------
-- Fixtures: two companies, two users, one open financial year each.
-- Fixed ids keep the checks readable.
-- ---------------------------------------------------------------------------
insert into companies (id, name, is_demo) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'Test Company A', false),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'Test Company B', false);

insert into company_members (company_id, user_id, email, full_name, role) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-0000000000a1',
   'owner-a@example.test', 'Owner A', 'company_admin'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-0000000000b1',
   'owner-b@example.test', 'Owner B', 'company_admin');

insert into financial_years (company_id, label, start_date, end_date, is_current) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'FY 2026-27 A', '2026-04-01', '2027-03-31', true),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'FY 2026-27 B', '2026-04-01', '2027-03-31', true);

select seed_default_chart_of_accounts('aaaaaaaa-0000-4000-8000-00000000000a');
select seed_default_chart_of_accounts('bbbbbbbb-0000-4000-8000-00000000000b');

-- Accounts used by the tests: cash (asset) and sales (income) in Company A.
create or replace function pg_temp.acct(p_company uuid, p_code text) returns uuid
language sql stable as $$
  select id from accounts where company_id = p_company and code = p_code;
$$;

-- ---------------------------------------------------------------------------
-- (a) Unbalanced entry cannot be posted by the database function.
-- ---------------------------------------------------------------------------
insert into journal_entries (id, company_id, entry_no, entry_date, memo, status)
values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-00000000000a',
        'JE-TEST-A1', '2026-06-01', 'Unbalanced test entry', 'draft');

insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-0000000000e1',
   pg_temp.acct('aaaaaaaa-0000-4000-8000-00000000000a', '1000'), 1000.00, 0),
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-0000000000e1',
   pg_temp.acct('aaaaaaaa-0000-4000-8000-00000000000a', '4000'), 0, 900.00);

do $$
begin
  begin
    perform post_journal_entry('aaaaaaaa-0000-4000-8000-0000000000e1');
    raise exception 'FAIL (a): an unbalanced entry was posted';
  exception when sqlstate 'P0001' then
    raise notice 'PASS (a): unbalanced entry rejected (%)', sqlerrm;
  end;
end $$;

do $$
begin
  if (select status from journal_entries where id = 'aaaaaaaa-0000-4000-8000-0000000000e1') <> 'draft' then
    raise exception 'FAIL (a): entry changed status after a failed post';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- (b) A posted entry, and its lines, cannot be edited or deleted.
-- ---------------------------------------------------------------------------
insert into journal_entries (id, company_id, entry_no, entry_date, memo, status)
values ('aaaaaaaa-0000-4000-8000-0000000000e2', 'aaaaaaaa-0000-4000-8000-00000000000a',
        'JE-TEST-A2', '2026-06-02', 'Balanced test entry', 'draft');

insert into journal_lines (id, company_id, journal_entry_id, account_id, debit, credit) values
  ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-00000000000a',
   'aaaaaaaa-0000-4000-8000-0000000000e2',
   pg_temp.acct('aaaaaaaa-0000-4000-8000-00000000000a', '1000'), 750.00, 0),
  ('aaaaaaaa-0000-4000-8000-0000000000f2', 'aaaaaaaa-0000-4000-8000-00000000000a',
   'aaaaaaaa-0000-4000-8000-0000000000e2',
   pg_temp.acct('aaaaaaaa-0000-4000-8000-00000000000a', '4000'), 0, 750.00);

select post_journal_entry('aaaaaaaa-0000-4000-8000-0000000000e2');

do $$
begin
  if (select status from journal_entries where id = 'aaaaaaaa-0000-4000-8000-0000000000e2') <> 'posted' then
    raise exception 'FAIL (b): a balanced entry did not post';
  end if;
  raise notice 'PASS (b): balanced entry posted';
end $$;

do $$
begin
  begin
    update journal_entries set memo = 'edited after posting'
     where id = 'aaaaaaaa-0000-4000-8000-0000000000e2';
    raise exception 'FAIL (b): a posted entry was edited';
  exception when sqlstate 'P0001' then
    raise notice 'PASS (b): posted entry edit rejected (%)', sqlerrm;
  end;
end $$;

do $$
begin
  begin
    update journal_lines set debit = 1.00
     where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
    raise exception 'FAIL (b): a posted entry line was edited';
  exception when sqlstate 'P0001' then
    raise notice 'PASS (b): posted line edit rejected (%)', sqlerrm;
  end;
end $$;

do $$
begin
  begin
    delete from journal_entries where id = 'aaaaaaaa-0000-4000-8000-0000000000e2';
    raise exception 'FAIL (b): a posted entry was deleted';
  exception when sqlstate 'P0001' then
    raise notice 'PASS (b): posted entry delete rejected (%)', sqlerrm;
  end;
end $$;

-- A reversal is the allowed correction path.
do $$
declare
  v_reversal uuid;
begin
  v_reversal := reverse_journal_entry('aaaaaaaa-0000-4000-8000-0000000000e2');
  if (select status from journal_entries where id = 'aaaaaaaa-0000-4000-8000-0000000000e2') <> 'reversed' then
    raise exception 'FAIL (b): original entry was not marked reversed';
  end if;
  if exists (
    select 1 from journal_lines
     where journal_entry_id = v_reversal
     group by journal_entry_id
    having sum(debit) <> 750.00 or sum(credit) <> 750.00
  ) then
    raise exception 'FAIL (b): reversal lines are not mirrored';
  end if;
  raise notice 'PASS (b): reversal created and original marked reversed';
end $$;

-- Company B has its own ledger row, so the zero counts in (c) come from RLS
-- and not from an empty table.
insert into journal_entries (company_id, entry_no, entry_date, memo, status)
values ('bbbbbbbb-0000-4000-8000-00000000000b', 'JE-TEST-B1', '2026-06-03',
        'Company B entry', 'draft');

-- ---------------------------------------------------------------------------
-- (c) Row Level Security isolates tenants.
-- The local Postgres user is a superuser and bypasses RLS, so the check runs
-- as a plain role that only has read grants.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'finora_rls_test') then
    create role finora_rls_test nologin;
  end if;
end $$;

grant usage on schema public to finora_rls_test;
grant select on companies, company_members, journal_entries, journal_lines, accounts
  to finora_rls_test;
grant usage on schema auth to finora_rls_test;
grant execute on function auth.uid() to finora_rls_test;

set local role finora_rls_test;
set local request.jwt.claim.sub = 'aaaaaaaa-0000-4000-8000-0000000000a1';

do $$
declare
  v_companies integer;
  v_b_entries integer;
begin
  select count(*) into v_companies from companies;
  if v_companies <> 1 then
    raise exception 'FAIL (c): user A sees % companies, expected 1', v_companies;
  end if;

  select count(*) into v_b_entries
    from journal_entries where company_id = 'bbbbbbbb-0000-4000-8000-00000000000b';
  if v_b_entries <> 0 then
    raise exception 'FAIL (c): user A can read % rows of Company B', v_b_entries;
  end if;

  if (select count(*) from accounts where company_id = 'bbbbbbbb-0000-4000-8000-00000000000b') <> 0 then
    raise exception 'FAIL (c): user A can read Company B accounts';
  end if;

  raise notice 'PASS (c): Company A sees only its own rows';
end $$;

reset role;

-- The same row is visible to user B, which proves it exists.
set local role finora_rls_test;
set local request.jwt.claim.sub = 'bbbbbbbb-0000-4000-8000-0000000000b1';

do $$
begin
  if (select count(*) from journal_entries
       where company_id = 'bbbbbbbb-0000-4000-8000-00000000000b') <> 1 then
    raise exception 'FAIL (c): user B cannot read its own entry';
  end if;
  raise notice 'PASS (c): user B sees its own entry';
end $$;

reset role;

rollback;

\echo 'All Phase 1 database tests passed.'
