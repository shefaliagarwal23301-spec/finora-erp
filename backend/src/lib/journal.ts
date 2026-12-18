// Shared journal posting helpers. Every posting path (manual entries, invoices,
// payments, expenses, banking) uses these so numbering, balance checks and the
// database functions stay consistent.
import type pg from 'pg';
import { D, money } from './money.js';
import { badRequest } from './errors.js';

export interface EntryLine {
  accountId: string;
  debit?: string | number;
  credit?: string | number;
  description?: string;
}

export interface CreateEntryInput {
  companyId: string;
  date: string;
  memo: string;
  lines: EntryLine[];
  source?: 'manual' | 'invoice' | 'payment' | 'expense' | 'opening' | 'bank' | 'transfer' | 'reversal';
  sourceId?: string | null;
  userId?: string | null;
  isDemo?: boolean;
  /** Create as draft (default true). Pass false to post immediately. */
  draft?: boolean;
}

/** Next JE-<year>-<sequence> number for the company. Call inside a transaction. */
export async function nextEntryNo(client: pg.PoolClient, companyId: string, date: string): Promise<string> {
  const year = date.slice(0, 4);
  const { rows } = await client.query(
    `select coalesce(max(split_part(entry_no, '-', 3)::int), 0) + 1 as n
       from journal_entries
      where company_id = $1
        and entry_no ~ ('^JE-' || $2 || '-[0-9]+$')`,
    [companyId, year],
  );
  return `JE-${year}-${String(rows[0].n).padStart(4, '0')}`;
}

/** Lock the company row so entry numbers cannot collide. */
export async function lockCompany(client: pg.PoolClient, companyId: string): Promise<void> {
  await client.query('select id from companies where id = $1 for update', [companyId]);
}

/** True when the entry lines balance (and are non-zero). */
export function linesBalance(lines: EntryLine[]): boolean {
  const debit = lines.reduce((s, l) => s.plus(new D(l.debit ?? 0)), new D(0));
  const credit = lines.reduce((s, l) => s.plus(new D(l.credit ?? 0)), new D(0));
  return debit.gt(0) && debit.eq(credit);
}

/**
 * Insert an entry with its lines. Posts it when draft === false.
 * The database trigger also rejects unbalanced posted entries, so the rule
 * holds even if a caller forgets to check.
 */
export async function createJournalEntry(
  client: pg.PoolClient,
  input: CreateEntryInput,
): Promise<{ id: string; entryNo: string; status: 'draft' | 'posted' }> {
  const lines = input.lines.filter((l) => new D(l.debit ?? 0).gt(0) || new D(l.credit ?? 0).gt(0));
  if (lines.length < 2) throw badRequest('A journal entry needs at least two lines');
  if (!input.draft && !linesBalance(lines)) {
    throw badRequest('Total debit must equal total credit');
  }

  const entryNo = await nextEntryNo(client, input.companyId, input.date);
  const { rows } = await client.query(
    `insert into journal_entries
       (company_id, entry_no, entry_date, memo, status, source, source_id, is_demo, created_by)
     values ($1,$2,$3,$4,'draft',$5,$6,$7,$8)
     returning id`,
    [
      input.companyId,
      entryNo,
      input.date,
      input.memo,
      input.source ?? 'manual',
      input.sourceId ?? null,
      input.isDemo ?? false,
      input.userId ?? null,
    ],
  );
  const id = rows[0].id as string;

  for (const line of lines) {
    await client.query(
      `insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit, description)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        input.companyId,
        id,
        line.accountId,
        money(line.debit ?? 0),
        money(line.credit ?? 0),
        line.description ?? '',
      ],
    );
  }

  if (input.draft === false) {
    await client.query('select post_journal_entry($1)', [id]);
    return { id, entryNo, status: 'posted' };
  }
  return { id, entryNo, status: 'draft' };
}

/** Find one account by its code (the default template uses stable codes). */
export async function accountIdByCode(
  client: pg.PoolClient,
  companyId: string,
  code: string,
): Promise<string> {
  const { rows } = await client.query(
    `select id from accounts where company_id = $1 and code = $2 limit 1`,
    [companyId, code],
  );
  if (rows.length === 0) throw badRequest(`Account ${code} is missing from the chart of accounts`);
  return rows[0].id as string;
}

/** Every account id must belong to the company. */
export async function assertOwnedAccounts(
  client: pg.PoolClient,
  companyId: string,
  accountIds: string[],
): Promise<void> {
  const ids = [...new Set(accountIds)];
  if (ids.length === 0) return;
  const { rows } = await client.query(
    `select count(*)::int as n from accounts where company_id = $1 and id = any($2::uuid[])`,
    [companyId, ids],
  );
  if (rows[0].n !== ids.length) throw badRequest('One or more accounts do not belong to your company');
}
