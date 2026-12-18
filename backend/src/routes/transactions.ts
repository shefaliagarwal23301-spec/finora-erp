import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { moneyNum } from '../lib/money.js';
import { sendCsv, sendXlsx } from '../lib/export.js';
import { writeAudit } from '../lib/audit.js';

export const transactionsRouter = Router();
transactionsRouter.use(authenticate);

const filterSchema = z.object({
  source: z.enum(['manual', 'invoice', 'payment', 'expense', 'opening', 'bank', 'transfer', 'reversal']).optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

async function queryTransactions(companyId: string, q: z.infer<typeof filterSchema>) {
  const params: unknown[] = [companyId];
  let where = `e.company_id = $1 and e.status in ('posted','reversed')`;
  if (q.source) {
    params.push(q.source);
    where += ` and e.source = $${params.length}`;
  }
  if (q.dateFrom) {
    params.push(q.dateFrom);
    where += ` and e.entry_date >= $${params.length}`;
  }
  if (q.dateTo) {
    params.push(q.dateTo);
    where += ` and e.entry_date <= $${params.length}`;
  }
  if (q.search) {
    params.push(`%${q.search}%`);
    where += ` and (e.entry_no ilike $${params.length} or e.memo ilike $${params.length} or m.full_name ilike $${params.length})`;
  }

  const from = `
    from journal_entries e
    left join company_members m on m.company_id = e.company_id and m.user_id = e.created_by
    left join journal_lines l on l.journal_entry_id = e.id
    where ${where}
    group by e.id, m.full_name, m.email`;

  const count = await pool.query(
    `select count(*)::int as total from (select e.id ${from}) t`,
    params,
  );

  const pageParams = [...params, q.pageSize, (q.page - 1) * q.pageSize];
  const { rows } = await pool.query(
    `select e.id, e.entry_no, e.entry_date, e.memo, e.source, e.source_id, e.is_demo,
            e.status, e.posted_at, coalesce(sum(l.debit), 0) as amount,
            m.full_name as user_name, m.email as user_email
     ${from}
     order by e.entry_date desc, e.created_at desc
     limit $${pageParams.length - 1} offset $${pageParams.length}`,
    pageParams,
  );

  return {
    rows: rows.map((r) => ({
      id: r.id,
      entryNo: r.entry_no,
      date: r.entry_date,
      memo: r.memo,
      source: r.source,
      sourceId: r.source_id,
      status: r.status,
      isDemo: r.is_demo,
      amount: moneyNum(r.amount),
      user: r.user_name ?? 'System',
      userEmail: r.user_email,
      postedAt: r.posted_at,
    })),
    total: count.rows[0].total as number,
  };
}

transactionsRouter.get('/', async (req, res, next) => {
  try {
    const q = filterSchema.parse(req.query);
    const { rows, total } = await queryTransactions(req.auth!.companyId, q);
    res.json({ data: rows, pagination: { page: q.page, pageSize: q.pageSize, total } });
  } catch (error) {
    next(error);
  }
});

transactionsRouter.get('/export', requirePermission('reports', 'export'), async (req, res, next) => {
  try {
    const q = filterSchema.extend({ format: z.enum(['csv', 'xlsx']).default('csv') }).parse(req.query);
    const { rows } = await queryTransactions(req.auth!.companyId, q);
    const columns = [
      { header: 'Date', key: 'date' },
      { header: 'Entry', key: 'entryNo' },
      { header: 'Source', key: 'source' },
      { header: 'Description', key: 'memo', width: 40 },
      { header: 'Amount', key: 'amount', align: 'right' as const },
      { header: 'User', key: 'user' },
      { header: 'Status', key: 'status' },
    ];
    const exportRows = rows.map((r) => ({
      date: r.date,
      entryNo: r.entryNo,
      source: r.source,
      memo: r.memo,
      amount: r.amount.toFixed(2),
      user: r.user,
      status: r.status,
    }));

    await writeAudit({
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'export',
      entity: 'transactions',
      entityId: 'history',
      meta: { format: q.format, rows: exportRows.length },
    });

    if (q.format === 'xlsx') {
      return await sendXlsx(res, 'transactions.xlsx', 'Transaction history', columns, exportRows, [
        'Transaction history',
        `${q.dateFrom ?? 'start'} to ${q.dateTo ?? 'today'}`,
      ]);
    }
    return sendCsv(res, 'transactions.csv', columns, exportRows);
  } catch (error) {
    next(error);
  }
});
