-- FINORA — migration 0009
-- Allow authorized admin/finance_manager deletion of journal entries via explicit
-- transaction-scoped setting (`finora.allow_admin_delete = 'on'`), while keeping
-- raw SQL / direct deletes on posted and reversed entries blocked.

create or replace function block_posted_entry_change()
returns trigger
language plpgsql set search_path = public as $$
begin
  if current_setting('finora.allow_admin_delete', true) = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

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

create or replace function block_posted_line_change()
returns trigger
language plpgsql set search_path = public as $$
declare
  v_entry_id uuid := coalesce(old.journal_entry_id, new.journal_entry_id);
  v_status journal_status;
begin
  if current_setting('finora.allow_admin_delete', true) = 'on' and tg_op = 'DELETE' then
    return old;
  end if;

  select status into v_status from journal_entries where id = v_entry_id;
  if v_status in ('posted', 'reversed') then
    raise exception 'Lines of a % entry cannot be changed', v_status using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
