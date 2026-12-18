-- FINORA demo seed. Idempotent: re-running does nothing extra.
-- Demo user id is fixed so the local dev-login can map to it.
-- In production, replace with a real Supabase auth user (auth.users) and membership row.

insert into companies (id, name, currency, is_demo, onboarding_status)
values ('11111111-1111-4111-8111-111111111111', 'HashMicro Demo Pvt Ltd', 'INR', true, 'completed')
on conflict (id) do update set onboarding_status = 'completed';

insert into company_members (company_id, user_id, email, full_name, role, status, onboarding)
values (
  '11111111-1111-4111-8111-111111111111',
  '00000000-0000-4000-8000-000000000001',
  'demo@finora.app', 'Aarav Mehta', 'company_admin', 'active', 'completed'
) on conflict (company_id, user_id) do nothing;

insert into profiles (user_id, email, full_name)
values ('00000000-0000-4000-8000-000000000001', 'demo@finora.app', 'Aarav Mehta')
on conflict (user_id) do nothing;

insert into financial_years (company_id, label, start_date, end_date, is_current)
values ('11111111-1111-4111-8111-111111111111', 'FY 2026-27', '2026-04-01', '2027-03-31', true)
on conflict (company_id, label) do nothing;

insert into accounts (company_id, code, name, type, subtype, is_demo) values
  ('11111111-1111-4111-8111-111111111111','1000','Cash & Bank','asset','cash',true),
  ('11111111-1111-4111-8111-111111111111','1100','Accounts Receivable','asset','current',true),
  ('11111111-1111-4111-8111-111111111111','1200','Office Equipment','asset','fixed',true),
  ('11111111-1111-4111-8111-111111111111','2000','Accounts Payable','liability','current',true),
  ('11111111-1111-4111-8111-111111111111','2100','GST Payable (calculation support)','liability','current',true),
  ('11111111-1111-4111-8111-111111111111','3000','Owner Equity','equity','other',true),
  ('11111111-1111-4111-8111-111111111111','4000','Consulting Revenue','income','other',true),
  ('11111111-1111-4111-8111-111111111111','4100','Implementation Revenue','income','other',true),
  ('11111111-1111-4111-8111-111111111111','4200','Support Retainers','income','other',true),
  ('11111111-1111-4111-8111-111111111111','5000','Direct Delivery Costs','expense','direct',true),
  ('11111111-1111-4111-8111-111111111111','6000','Salaries & Wages','expense','operating',true),
  ('11111111-1111-4111-8111-111111111111','6100','Rent & Utilities','expense','operating',true),
  ('11111111-1111-4111-8111-111111111111','6200','Software & Subscriptions','expense','operating',true),
  ('11111111-1111-4111-8111-111111111111','6300','Marketing','expense','operating',true)
on conflict (company_id, code) do nothing;

insert into contacts (company_id, name, kind, gstin, is_demo) values
  ('11111111-1111-4111-8111-111111111111','Meridian Retail Ltd','customer','27AABCM1234D1Z5',true),
  ('11111111-1111-4111-8111-111111111111','Skyline Logistics','customer','29AABCS5678E1Z2',true),
  ('11111111-1111-4111-8111-111111111111','Nimbus Cloud Services','vendor','07AABCN9012F1Z9',true)
on conflict do nothing;

-- Open equity: owner contributes 5,000,000 cash.
do $$
declare
  cid uuid := '11111111-1111-4111-8111-111111111111';
  uid uuid := '00000000-0000-4000-8000-000000000001';
  cash uuid; equity uuid; ar uuid; gst uuid;
  rev1 uuid; rev2 uuid; rev3 uuid;
  direct uuid; sal uuid; rent uuid; soft uuid; mkt uuid;
  eid uuid; m integer; d date; r numeric(18,2); opex numeric(18,2);
  seq int := 0;
begin
  if exists (select 1 from journal_entries where company_id = cid) then
    return;
  end if;

  select id into cash from accounts where company_id=cid and code='1000';
  select id into ar from accounts where company_id=cid and code='1100';
  select id into gst from accounts where company_id=cid and code='2100';
  select id into equity from accounts where company_id=cid and code='3000';
  select id into rev1 from accounts where company_id=cid and code='4000';
  select id into rev2 from accounts where company_id=cid and code='4100';
  select id into rev3 from accounts where company_id=cid and code='4200';
  select id into direct from accounts where company_id=cid and code='5000';
  select id into sal from accounts where company_id=cid and code='6000';
  select id into rent from accounts where company_id=cid and code='6100';
  select id into soft from accounts where company_id=cid and code='6200';
  select id into mkt from accounts where company_id=cid and code='6300';

  -- Opening balances
  seq := seq + 1;
  insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
  values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), '2026-04-01', 'Opening balance — owner capital', 'posted', true, uid, now())
  returning id into eid;
  insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
    (cid, eid, cash, 5000000.00, 0),
    (cid, eid, equity, 0, 5000000.00);

  insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
  values (gen_random_uuid(), cid, 'JE-' || lpad((seq+1)::text,4,'0'), '2026-04-01', 'Opening equipment purchase', 'posted', true, uid, now())
  returning id into eid;
  seq := seq + 1;
  insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
    (cid, eid, (select id from accounts where company_id=cid and code='1200'), 750000.00, 0),
    (cid, eid, cash, 0, 750000.00);

  -- 12 months of activity: 2026-01 .. 2026-12
  for m in 1..12 loop
    d := make_date(2026, m, 5);
    r := 3200000 + (m % 4) * 260000 + (m * 47000);

    -- Revenue invoice: Dr AR, Cr revenue split, Cr GST 18% (calculation only)
    seq := seq + 1;
    insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
    values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), d, 'Sales invoice — ' || to_char(d,'Mon YYYY'), 'posted', true, uid, now())
    returning id into eid;
    insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
      (cid, eid, ar, round(r * 1.18, 2), 0),
      (cid, eid, rev1, 0, round(r * 0.55, 2)),
      (cid, eid, rev2, 0, round(r * 0.30, 2)),
      (cid, eid, rev3, 0, round(r * 0.15, 2)),
      (cid, eid, gst, 0, round(r * 0.18, 2));

    -- Customer collection
    seq := seq + 1;
    insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
    values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), d + 3, 'Customer collections — ' || to_char(d,'Mon YYYY'), 'posted', true, uid, now())
    returning id into eid;
    insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
      (cid, eid, cash, round(r * 1.02, 2), 0),
      (cid, eid, ar, 0, round(r * 1.02, 2));

    -- Direct cost
    seq := seq + 1;
    insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
    values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), d + 2, 'Delivery costs — ' || to_char(d,'Mon YYYY'), 'posted', true, uid, now())
    returning id into eid;
    insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
      (cid, eid, direct, round(r * 0.34, 2), 0),
      (cid, eid, cash, 0, round(r * 0.34, 2));

    -- Operating expenses
    opex := 900000 + (m % 3) * 65000;
    seq := seq + 1;
    insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by, posted_at)
    values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), d + 1, 'Operating expenses — ' || to_char(d,'Mon YYYY'), 'posted', true, uid, now())
    returning id into eid;
    insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit) values
      (cid, eid, sal, round(opex * 0.62, 2), 0),
      (cid, eid, rent, round(opex * 0.20, 2), 0),
      (cid, eid, soft, round(opex * 0.10, 2), 0),
      (cid, eid, mkt, round(opex * 0.08, 2), 0),
      (cid, eid, cash, 0, opex);
  end loop;

  -- One draft entry so the UI can show draft state.
  seq := seq + 1;
  insert into journal_entries (id, company_id, entry_no, entry_date, memo, status, is_demo, created_by)
  values (gen_random_uuid(), cid, 'JE-' || lpad(seq::text,4,'0'), '2026-12-12', 'Draft — year-end audit adjustment', 'draft', true, uid);

  insert into audit_logs (company_id, user_id, user_email, action, entity, entity_id, meta) values
    (cid, uid, 'demo@finora.app', 'seed', 'company', cid::text, '{"note":"Demo data generated"}'::jsonb),
    (cid, uid, 'demo@finora.app', 'post', 'journal_entry', 'demo', '{"entry":"JE-0001"}'::jsonb);
end $$;
