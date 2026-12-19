import { Router } from 'express';
import { z } from 'zod';
import type pg from 'pg';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { D, money, moneyNum } from '../lib/money.js';
import { assertOwnedAccounts, createJournalEntry, linesBalance, lockCompany } from '../lib/journal.js';

export const journalRouter = Router();
journalRouter.use(authenticate);

const lineSchema = z.object({
  accountId: z.string().uuid(),
  debit: z.number().finite().min(0).max(9_999_999_999_999).default(0),
  credit: z.number().finite().min(0).max(9_999_999_999_999).default(0),
  description: z.string().trim().max(300).default(''),
});

const baseSchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  memo: z.string().trim().min(3, 'Add a short description').max(500),
  lines: z.array(lineSchema).min(2, 'A journal entry needs at least two lines').max(50),
});

const singleSided = (v: { lines: { debit: number; credit: number }[] }) =>
  v.lines.every((l) => (l.debit > 0) !== (l.credit > 0));

const createSchema = baseSchema
  .extend({ post: z.boolean().default(false) })
  .refine(singleSided, { message: 'Each line must have either a debit or a credit, not both' });

const editSchema = baseSchema.refine(singleSided, {
  message: 'Each line must have either a debit or a credit, not both',
});

function mapDbError(error: unknown): unknown {
  const e = error as { code?: string; message?: string };
  // P0001 comes from the ledger functions. Show the reason, not a stack trace.
  if (e?.code === 'P0001') return badRequest(e.message ?? 'The ledger rejected this entry');
  return error;
}

async function readEntry(id: string, companyId: string) {
  const entry = await pool.query(
    `select e.id, e.entry_no, e.entry_date, e.memo, e.status, e.source, e.is_demo, e.reversal_of,
            e.reversal_entry_id, e.reversal_reason, e.created_at, e.posted_at, e.created_by,
            r.entry_no as reversal_entry_no, o.entry_no as reverses_entry_no
       from journal_entries e
       left join journal_entries r on r.id = e.reversal_entry_id
       left join journal_entries o on o.id = e.reversal_of
      where e.id = $1 and e.company_id = $2`,
    [id, companyId],
  );
  if (entry.rows.length === 0) throw notFound('Journal entry not found');

  const lines = await pool.query(
    `select l.id, l.account_id, l.debit, l.credit, l.description,
            a.code as account_code, a.name as account_name
       from journal_lines l join accounts a on a.id = l.account_id
      where l.journal_entry_id = $1 and l.company_id = $2
      order by a.code asc`,
    [id, companyId],
  );

  return {
    ...entry.rows[0],
    lines: lines.rows.map((l) => ({
      id: l.id,
      accountId: l.account_id,
      accountCode: l.account_code,
      accountName: l.account_name,
      debit: moneyNum(l.debit),
      credit: moneyNum(l.credit),
      description: l.description,
    })),
  };
}

journalRouter.get('/', async (req, res, next) => {
  try {
    const query = z
      .object({
        status: z.enum(['draft', 'posted', 'reversed']).optional(),
        source: z.string().trim().max(30).optional(),
        dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        search: z.string().trim().max(100).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);

    const params: unknown[] = [req.auth!.companyId];
    let where = 'e.company_id = $1';
    if (query.status) {
      params.push(query.status);
      where += ` and e.status = $${params.length}`;
    }
    if (query.source) {
      params.push(query.source);
      where += ` and e.source = $${params.length}`;
    }
    if (query.dateFrom) {
      params.push(query.dateFrom);
      where += ` and e.entry_date >= $${params.length}`;
    }
    if (query.dateTo) {
      params.push(query.dateTo);
      where += ` and e.entry_date <= $${params.length}`;
    }
    if (query.search) {
      params.push(`%${query.search}%`);
      where += ` and (e.entry_no ilike $${params.length} or e.memo ilike $${params.length})`;
    }

    const count = await pool.query(`select count(*)::int as total from journal_entries e where ${where}`, params);
    params.push(query.pageSize, (query.page - 1) * query.pageSize);

    const { rows } = await pool.query(
      `select e.id, e.entry_no, e.entry_date, e.memo, e.status, e.source, e.is_demo, e.created_at,
              e.posted_at, coalesce(sum(l.debit), 0) as amount
         from journal_entries e
         left join journal_lines l on l.journal_entry_id = e.id
        where ${where}
        group by e.id
        order by e.entry_date desc, e.created_at desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );

    res.json({
      data: rows.map((r) => ({
        id: r.id,
        entryNo: r.entry_no,
        date: r.entry_date,
        memo: r.memo,
        status: r.status,
        source: r.source,
        isDemo: r.is_demo,
        amount: moneyNum(r.amount),
        postedAt: r.posted_at,
      })),
      pagination: { page: query.page, pageSize: query.pageSize, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});

journalRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    res.json({ data: await readEntry(id, req.auth!.companyId) });
  } catch (error) {
    next(error);
  }
});

journalRouter.post(
  '/',
  requireRole('company_admin', 'finance_manager', 'accountant'),
  async (req, res, next) => {
    try {
      const body = createSchema.parse(req.body);
      const auth = req.auth!;
      const normalizedLines = body.lines.map((l) => ({
        accountId: l.accountId!,
        debit: money(l.debit),
        credit: money(l.credit),
        description: l.description,
      }));

      if (!body.post && !linesBalance(normalizedLines)) {
        // Drafts may be unbalanced while being prepared; only check the basic shape.
        if (body.lines.every((l) => l.debit === 0 && l.credit === 0)) {
          throw badRequest('Add debit or credit amounts to the lines');
        }
      }

      const result = await withTransaction(async (client) => {
        await lockCompany(client, auth.companyId);
        await assertOwnedAccounts(client, auth.companyId, normalizedLines.map((l) => l.accountId));
        try {
          return await createJournalEntry(client, {
            companyId: auth.companyId,
            date: body.entryDate,
            memo: body.memo,
            lines: normalizedLines,
            source: 'manual',
            userId: auth.userId,
            draft: !body.post,
          });
        } catch (error) {
          throw mapDbError(error);
        }
      });

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: body.post ? 'post' : 'create',
        entity: 'journal_entry',
        entityId: result.id,
        meta: {
          entryNo: result.entryNo,
          amount: body.lines.reduce((s, l) => s.plus(new D(l.debit)), new D(0)).toFixed(2),
        },
      });

      res.status(201).json({ data: result });
    } catch (error) {
      next(error);
    }
  },
);

journalRouter.patch(
  '/:id',
  requireRole('company_admin', 'finance_manager', 'accountant'),
  async (req, res, next) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const body = editSchema.parse(req.body);
      const auth = req.auth!;

      await withTransaction(async (client) => {
        const current = await client.query(
          `select id, entry_no, status from journal_entries
            where id = $1 and company_id = $2 for update`,
          [id, auth.companyId],
        );
        if (current.rowCount === 0) throw notFound('Journal entry not found');
        if (current.rows[0].status !== 'draft') {
          throw conflict('Only draft entries can be edited. Reverse a posted entry instead.');
        }

        await assertOwnedAccounts(client, auth.companyId, body.lines.map((l) => l.accountId));
        await client.query(`delete from journal_lines where journal_entry_id = $1 and company_id = $2`, [
          id,
          auth.companyId,
        ]);
        for (const line of body.lines) {
          await client.query(
            `insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit, description)
             values ($1,$2,$3,$4,$5,$6)`,
            [auth.companyId, id, line.accountId, money(line.debit), money(line.credit), line.description],
          );
        }
        await client.query(
          `update journal_entries set entry_date = $1, memo = $2, updated_at = now()
            where id = $3 and company_id = $4`,
          [body.entryDate, body.memo, id, auth.companyId],
        );

        await writeAudit({
          companyId: auth.companyId,
          userId: auth.userId,
          userEmail: auth.email,
          action: 'update',
          entity: 'journal_entry',
          entityId: id,
          meta: { entryNo: current.rows[0].entry_no },
          client,
        });
      });

      res.json({ data: { id, status: 'draft' } });
    } catch (error) {
      next(error);
    }
  },
);

journalRouter.delete(
  '/:id',
  requireRole('company_admin', 'finance_manager'),
  async (req, res, next) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const auth = req.auth!;

      await withTransaction(async (client) => {
        const current = await client.query(
          `select id, entry_no, status from journal_entries
            where id = $1 and company_id = $2 for update`,
          [id, auth.companyId],
        );
        if (current.rowCount === 0) throw notFound('Journal entry not found');

        const linked = await client.query(
          `select
             exists(select 1 from invoices where journal_entry_id = $1 and company_id = $2) as inv,
             exists(select 1 from expenses where journal_entry_id = $1 and company_id = $2) as exp,
             exists(select 1 from payments where journal_entry_id = $1 and company_id = $2) as pay,
             exists(select 1 from bank_transactions where journal_entry_id = $1 and company_id = $2) as btx`,
          [id, auth.companyId],
        );
        const l = linked.rows[0];
        if (l.inv || l.exp || l.pay || l.btx) {
          throw conflict('This entry is linked to an invoice, expense, or payment and cannot be deleted directly.');
        }

        await client.query(`select set_config('finora.allow_admin_delete', 'on', true)`);
        await client.query(
          `update journal_entries set reversal_entry_id = null where reversal_entry_id = $1 and company_id = $2`,
          [id, auth.companyId],
        );
        await client.query(
          `update journal_entries set reversal_of = null where reversal_of = $1 and company_id = $2`,
          [id, auth.companyId],
        );
        await client.query(`delete from journal_entries where id = $1 and company_id = $2`, [id, auth.companyId]);
        await writeAudit({
          companyId: auth.companyId,
          userId: auth.userId,
          userEmail: auth.email,
          action: 'delete',
          entity: 'journal_entry',
          entityId: id,
          meta: { entryNo: current.rows[0].entry_no, previousStatus: current.rows[0].status },
          client,
        });
      });

      res.json({ data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  },
);

journalRouter.post('/:id/post', requireRole('company_admin', 'finance_manager'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `select id, entry_no, status from journal_entries
          where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (rows.length === 0) throw notFound('Journal entry not found');
      if (rows[0].status !== 'draft') throw conflict('Only draft entries can be posted');

      try {
        // The database function checks balance, line count and open periods.
        await client.query('select post_journal_entry($1)', [id]);
      } catch (error) {
        throw mapDbError(error);
      }

      const amount = await client.query(
        `select coalesce(sum(debit),0) as amount from journal_lines where journal_entry_id = $1`,
        [id],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'post',
        entity: 'journal_entry',
        entityId: id,
        meta: { entryNo: rows[0].entry_no, amount: moneyNum(amount.rows[0].amount) },
        client,
      });

      return { id, status: 'posted' };
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

/**
 * Reversal keeps posted entries immutable. The original is marked reversed and a
 * new posted entry with swapped debit/credit lines neutralises it.
 */
journalRouter.post('/:id/reverse', requireRole('company_admin', 'finance_manager'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z.object({ reason: z.string().trim().min(3, 'Give a reason for the reversal').max(500) }).parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const { rows } = await client.query(
        `select id, entry_no, status from journal_entries
          where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (rows.length === 0) throw notFound('Journal entry not found');
      if (rows[0].status !== 'posted') throw conflict('Only posted entries can be reversed');

      const lines = await client.query(
        `select account_id, debit, credit, description from journal_lines
          where journal_entry_id = $1 and company_id = $2`,
        [id, auth.companyId],
      );

      try {
        const reversal = await createJournalEntry(client, {
          companyId: auth.companyId,
          date: new Date().toISOString().slice(0, 10),
          memo: `Reversal of ${rows[0].entry_no}: ${body.reason}`,
          source: 'reversal',
          sourceId: id,
          userId: auth.userId,
          draft: false,
          lines: lines.rows.map((l) => ({
            accountId: l.account_id,
            debit: l.credit,
            credit: l.debit,
            description: l.description,
          })),
        });

        await client.query(
          `update journal_entries
              set status = 'reversed', reversal_entry_id = $1, reversal_reason = $2, updated_at = now()
            where id = $3 and company_id = $4`,
          [reversal.id, body.reason, id, auth.companyId],
        );

        await writeAudit({
          companyId: auth.companyId,
          userId: auth.userId,
          userEmail: auth.email,
          action: 'reverse',
          entity: 'journal_entry',
          entityId: id,
          meta: { entryNo: rows[0].entry_no, reversalEntryNo: reversal.entryNo, reason: body.reason },
          client,
        });

        return { reversalId: reversal.id, reversalEntryNo: reversal.entryNo };
      } catch (error) {
        throw mapDbError(error);
      }
    });

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

/** Used by other routers to read one entry (invoices link their entry). */
export { readEntry };
