import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { notFound } from '../lib/errors.js';
import { D, moneyNum } from '../lib/money.js';
import { sendCsv, sendPdf, sendXlsx } from '../lib/export.js';
import { writeAudit } from '../lib/audit.js';

export const ledgerRouter = Router();
ledgerRouter.use(authenticate);

const querySchema = z.object({
  accountId: z.string().uuid(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

async function buildLedger(companyId: string, accountId: string, from?: string, to?: string) {
  const account = await pool.query(
    `select id, code, name, type from accounts where id = $1 and company_id = $2`,
    [accountId, companyId],
  );
  if (account.rowCount === 0) throw notFound('Account not found');

  const start = from ?? '1900-01-01';
  const end = to ?? '2999-12-31';

  const opening = await pool.query(
    `select coalesce(sum(l.debit - l.credit), 0) as balance
       from journal_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.company_id = $1 and l.account_id = $2
        and e.status in ('posted','reversed') and e.entry_date < $3`,
    [companyId, accountId, start],
  );

  const { rows } = await pool.query(
    `select e.id as entry_id, e.entry_no, e.entry_date, e.memo, e.source,
            l.debit, l.credit, l.description
       from journal_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.company_id = $1 and l.account_id = $2
        and e.status in ('posted','reversed')
        and e.entry_date between $3 and $4
      order by e.entry_date asc, e.created_at asc`,
    [companyId, accountId, start, end],
  );

  let running = new D(opening.rows[0].balance);
  const lines = rows.map((r) => {
    running = running.plus(new D(r.debit)).minus(new D(r.credit));
    return {
      entryId: r.entry_id,
      entryNo: r.entry_no,
      date: r.entry_date,
      memo: r.memo,
      source: r.source,
      description: r.description,
      debit: moneyNum(r.debit),
      credit: moneyNum(r.credit),
      balance: moneyNum(running),
    };
  });

  return {
    account: account.rows[0],
    from: start,
    to: end,
    openingBalance: moneyNum(opening.rows[0].balance),
    closingBalance: moneyNum(running),
    lines,
  };
}

ledgerRouter.get('/', async (req, res, next) => {
  try {
    const q = querySchema.parse(req.query);
    res.json({ data: await buildLedger(req.auth!.companyId, q.accountId, q.from, q.to) });
  } catch (error) {
    next(error);
  }
});

ledgerRouter.get('/export', requirePermission('reports', 'export'), async (req, res, next) => {
  try {
    const q = querySchema.extend({ format: z.enum(['csv', 'xlsx', 'pdf']).default('csv') }).parse(req.query);
    const company = await pool.query(`select name from companies where id = $1`, [req.auth!.companyId]);
    const data = await buildLedger(req.auth!.companyId, q.accountId, q.from, q.to);

    const columns = [
      { header: 'Date', key: 'date' },
      { header: 'Entry', key: 'entryNo' },
      { header: 'Description', key: 'description', width: 34 },
      { header: 'Debit', key: 'debit', align: 'right' as const, width: 14 },
      { header: 'Credit', key: 'credit', align: 'right' as const, width: 14 },
      { header: 'Balance', key: 'balance', align: 'right' as const, width: 16 },
    ];
    const rows = [
      { date: '', entryNo: '', description: 'Opening balance', debit: '', credit: '', balance: data.openingBalance.toFixed(2) },
      ...data.lines.map((l) => ({
        date: l.date,
        entryNo: l.entryNo,
        description: l.description || l.memo,
        debit: l.debit.toFixed(2),
        credit: l.credit.toFixed(2),
        balance: l.balance.toFixed(2),
      })),
      { date: '', entryNo: '', description: 'Closing balance', debit: '', credit: '', balance: data.closingBalance.toFixed(2) },
    ];

    await writeAudit({
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'export',
      entity: 'ledger',
      entityId: q.accountId,
      meta: { format: q.format, from: q.from, to: q.to },
    });

    const name = `ledger-${data.account.code}-${q.from ?? 'all'}-${q.to ?? 'all'}`;
    if (q.format === 'csv') return sendCsv(res, `${name}.csv`, columns, rows);
    if (q.format === 'xlsx') {
      return await sendXlsx(res, `${name}.xlsx`, `Ledger ${data.account.code} ${data.account.name}`, columns, rows, [
        company.rows[0].name,
        `${data.account.code} · ${data.account.name}`,
        `${data.from} to ${data.to}`,
      ]);
    }
    return sendPdf(res, `${name}.pdf`, {
      title: `General Ledger · ${data.account.code} ${data.account.name}`,
      company: company.rows[0].name,
      period: `${data.from} to ${data.to}`,
      columns,
      rows,
      summary: [`Opening balance: ${data.openingBalance.toFixed(2)}`, `Closing balance: ${data.closingBalance.toFixed(2)}`],
      note: 'Figures come from posted journal lines only. GST support only; not a statutory filing.',
    });
  } catch (error) {
    next(error);
  }
});
