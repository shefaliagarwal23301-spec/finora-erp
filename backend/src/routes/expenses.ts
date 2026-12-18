import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { D, money, moneyNum } from '../lib/money.js';
import { accountIdByCode, createJournalEntry, lockCompany } from '../lib/journal.js';

export const expensesRouter = Router();
expensesRouter.use(authenticate);

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];

const expenseSchema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoryId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
  amount: z.coerce.number().finite().positive('Enter an amount').max(9_999_999_999),
  description: z.string().trim().min(3, 'Add a description').max(500),
  justification: z.string().trim().max(1000).optional().nullable(),
});

const EXPENSE_SELECT = `e.id, e.expense_date, e.amount, e.status, e.description, e.justification,
  e.category_id, e.department_id, e.contact_id, e.claim_id, e.receipt_path, e.journal_entry_id,
  e.submitted_at, e.approved_at, e.rejection_reason, e.paid_at, e.created_by, e.created_at,
  ec.name as category_name, d.name as department_name, c.name as vendor_name,
  m.full_name as created_by_name`;

async function readExpense(id: string, companyId: string) {
  const { rows } = await pool.query(
    `select ${EXPENSE_SELECT}
       from expenses e
       left join expense_categories ec on ec.id = e.category_id
       left join departments d on d.id = e.department_id
       left join contacts c on c.id = e.contact_id
       left join company_members m on m.company_id = e.company_id and m.user_id = e.created_by
      where e.id = $1 and e.company_id = $2`,
    [id, companyId],
  );
  if (rows.length === 0) throw notFound('Expense not found');
  const r = rows[0];
  return {
    ...r,
    amount: moneyNum(r.amount),
    categoryName: r.category_name,
    departmentName: r.department_name,
    vendorName: r.vendor_name,
    createdByName: r.created_by_name,
    receiptPath: r.receipt_path,
    journalEntryId: r.journal_entry_id,
    justification: r.justification,
    rejectionReason: r.rejection_reason,
    submittedAt: r.submitted_at,
    approvedAt: r.approved_at,
    paidAt: r.paid_at,
  };
}

/** Sum of live expenses in a category for the current financial year. */
async function categorySpend(companyId: string, categoryId: string, departmentId: string | null, excludeId?: string) {
  const { rows } = await pool.query(
    `select coalesce(sum(amount), 0) as spent from expenses
      where company_id = $1 and category_id = $2
        and status in ('submitted','approved','paid')
        and ($3::uuid is null or department_id = $3)
        and ($4::uuid is null or id <> $4)`,
    [companyId, categoryId, departmentId, excludeId ?? null],
  );
  return new D(rows[0].spent);
}

/** The tightest spending limit set for this category (any department). */
async function spendingLimit(companyId: string, categoryId: string, departmentId: string | null) {
  const { rows } = await pool.query(
    `select min(spending_limit) as limit from budgets
      where company_id = $1 and category_id = $2 and spending_limit is not null
        and ($3::uuid is null or department_id = $3 or department_id is null)`,
    [companyId, categoryId, departmentId],
  );
  return rows[0].limit === null || rows[0].limit === undefined ? null : new D(rows[0].limit);
}

expensesRouter.get('/', async (req, res, next) => {
  try {
    const q = z
      .object({
        status: z.enum(['draft', 'submitted', 'approved', 'rejected', 'paid']).optional(),
        mine: z.coerce.boolean().default(false),
        departmentId: z.string().uuid().optional(),
        categoryId: z.string().uuid().optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        search: z.string().trim().max(100).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(25),
      })
      .parse(req.query);
    const auth = req.auth!;

    const params: unknown[] = [auth.companyId];
    let where = 'e.company_id = $1';
    // Employees only see their own expenses.
    if (auth.role === 'employee' || q.mine) {
      params.push(auth.userId);
      where += ` and e.created_by = $${params.length}`;
    }
    if (q.status) {
      params.push(q.status);
      where += ` and e.status = $${params.length}`;
    }
    if (q.departmentId) {
      params.push(q.departmentId);
      where += ` and e.department_id = $${params.length}`;
    }
    if (q.categoryId) {
      params.push(q.categoryId);
      where += ` and e.category_id = $${params.length}`;
    }
    if (q.from) {
      params.push(q.from);
      where += ` and e.expense_date >= $${params.length}`;
    }
    if (q.to) {
      params.push(q.to);
      where += ` and e.expense_date <= $${params.length}`;
    }
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` and (e.description ilike $${params.length} or ec.name ilike $${params.length})`;
    }

    const count = await pool.query(
      `select count(*)::int as total from expenses e
         left join expense_categories ec on ec.id = e.category_id where ${where}`,
      params,
    );
    params.push(q.pageSize, (q.page - 1) * q.pageSize);

    const { rows } = await pool.query(
      `select e.id, e.expense_date, e.amount, e.status, e.description, e.justification,
              e.category_id, e.department_id, e.receipt_path, e.claim_id,
              ec.name as category_name, d.name as department_name,
              c.name as vendor_name, m.full_name as created_by_name
         from expenses e
         left join expense_categories ec on ec.id = e.category_id
         left join departments d on d.id = e.department_id
         left join contacts c on c.id = e.contact_id
         left join company_members m on m.company_id = e.company_id and m.user_id = e.created_by
        where ${where}
        order by e.expense_date desc, e.created_at desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );

    res.json({
      data: rows.map((r) => ({ ...r, amount: moneyNum(r.amount), categoryName: r.category_name, departmentName: r.department_name, vendorName: r.vendor_name, createdByName: r.created_by_name, receiptPath: r.receipt_path })),
      pagination: { page: q.page, pageSize: q.pageSize, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});

/** Spending-limit precheck used by the UI before submission. */
expensesRouter.get('/limits', async (req, res, next) => {
  try {
    const q = z
      .object({ categoryId: z.string().uuid(), departmentId: z.string().uuid().optional(), amount: z.coerce.number().min(0).default(0) })
      .parse(req.query);
    const auth = req.auth!;
    const spent = await categorySpend(auth.companyId, q.categoryId, q.departmentId ?? null);
    const limit = await spendingLimit(auth.companyId, q.categoryId, q.departmentId ?? null);
    const projected = spent.plus(new D(q.amount));
    res.json({
      data: {
        spent: moneyNum(spent),
        limit: limit === null ? null : moneyNum(limit),
        exceeded: limit !== null && projected.gt(limit),
        requiresJustification: limit !== null && projected.gt(limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

expensesRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    res.json({ data: await readExpense(id, req.auth!.companyId) });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post('/', requirePermission('expenses', 'create'), async (req, res, next) => {
  try {
    const body = expenseSchema.parse(req.body);
    const auth = req.auth!;

    const category = await pool.query(
      `select id, account_id from expense_categories where id = $1 and company_id = $2`,
      [body.categoryId, auth.companyId],
    );
    if (category.rowCount === 0) throw badRequest('Choose one of your expense categories');

    const { rows } = await pool.query(
      `insert into expenses
         (company_id, category_id, department_id, contact_id, expense_date, amount, description,
          status, justification, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,'draft',$8,$9)
       returning id`,
      [
        auth.companyId,
        body.categoryId,
        body.departmentId ?? null,
        body.contactId ?? null,
        body.expenseDate,
        money(body.amount),
        body.description,
        body.justification ?? null,
        auth.userId,
      ],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'expense',
      entityId: rows[0].id,
      meta: { amount: money(body.amount), description: body.description },
    });

    res.status(201).json({ data: await readExpense(rows[0].id, auth.companyId) });
  } catch (error) {
    next(error);
  }
});

expensesRouter.patch('/:id', requirePermission('expenses', 'create'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = expenseSchema.partial().parse(req.body);
    const auth = req.auth!;

    const current = await readExpense(id, auth.companyId);
    if (auth.role === 'employee' && current.created_by !== auth.userId) throw forbidden('You can only edit your own expenses');
    if (!['draft', 'rejected'].includes(current.status)) throw conflict('Only draft or rejected expenses can be edited');
    if (current.claim_id) throw conflict('Remove the expense from its claim before editing');

    await pool.query(
      `update expenses set
         expense_date = coalesce($1, expense_date),
         category_id = coalesce($2, category_id),
         department_id = coalesce($3, department_id),
         contact_id = coalesce($4, contact_id),
         amount = coalesce($5, amount),
         description = coalesce($6, description),
         justification = $7,
         updated_at = now()
       where id = $8 and company_id = $9`,
      [
        body.expenseDate ?? null,
        body.categoryId ?? null,
        body.departmentId ?? null,
        body.contactId ?? null,
        body.amount === undefined ? null : money(body.amount),
        body.description ?? null,
        body.justification ?? current.justification ?? null,
        id,
        auth.companyId,
      ],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'update',
      entity: 'expense',
      entityId: id,
      meta: { before: { amount: current.amount, status: current.status }, after: body },
    });

    res.json({ data: await readExpense(id, auth.companyId) });
  } catch (error) {
    next(error);
  }
});

expensesRouter.delete('/:id', requirePermission('expenses', 'delete'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;
    const current = await readExpense(id, auth.companyId);
    if (current.status !== 'draft') throw conflict('Only draft expenses can be deleted');
    await pool.query(`delete from expenses where id = $1 and company_id = $2`, [id, auth.companyId]);
    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'delete',
      entity: 'expense',
      entityId: id,
      meta: { amount: current.amount },
    });
    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post('/:id/submit', requirePermission('expenses', 'create'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z.object({ justification: z.string().trim().max(1000).optional() }).parse(req.body ?? {});
    const auth = req.auth!;

    const current = await readExpense(id, auth.companyId);
    if (auth.role === 'employee' && current.created_by !== auth.userId) throw forbidden('You can only submit your own expenses');
    if (!['draft', 'rejected'].includes(current.status)) throw conflict('This expense is not a draft');

    const spent = await categorySpend(auth.companyId, current.category_id, current.department_id, id);
    const limit = await spendingLimit(auth.companyId, current.category_id, current.department_id);
    const justification = body.justification ?? current.justification ?? '';
    if (limit !== null && spent.plus(new D(current.amount)).gt(limit) && justification.trim().length < 10) {
      throw badRequest(
        `This expense exceeds the category spending limit of ${limit.toFixed(2)}. Add a justification of at least 10 characters.`,
      );
    }

    await pool.query(
      `update expenses set status = 'submitted', submitted_by = $1, submitted_at = now(),
         justification = coalesce(nullif($2,''), justification), updated_at = now()
       where id = $3 and company_id = $4`,
      [auth.userId, justification, id, auth.companyId],
    );

    if (current.claim_id) {
      await pool.query(
        `update expense_claims set total_amount = (
            select coalesce(sum(amount),0) from expenses where claim_id = $1 and company_id = $2
          ), updated_at = now() where id = $1 and company_id = $2`,
        [current.claim_id, auth.companyId],
      );
    }

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'update',
      entity: 'expense',
      entityId: id,
      meta: { status: 'submitted', overLimit: limit !== null && spent.plus(new D(current.amount)).gt(limit) },
    });

    res.json({ data: await readExpense(id, auth.companyId) });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post('/:id/approve', requirePermission('expenses', 'approve'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const { rows } = await client.query(
        `select * from expenses where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (rows.length === 0) throw notFound('Expense not found');
      const expense = rows[0];
      if (expense.status !== 'submitted') throw conflict('Only submitted expenses can be approved');
      if (expense.created_by === auth.userId) throw forbidden('You cannot approve your own expense');

      const category = await client.query(
        `select account_id from expense_categories where id = $1 and company_id = $2`,
        [expense.category_id, auth.companyId],
      );
      if (!category.rows[0]?.account_id) throw conflict('Link an expense account to this category first');
      const ap = await accountIdByCode(client, auth.companyId, '2000');

      const entry = await createJournalEntry(client, {
        companyId: auth.companyId,
        date: expense.expense_date,
        memo: `Expense ${expense.description.slice(0, 80)}`,
        lines: [
          { accountId: category.rows[0].account_id, debit: money(expense.amount), description: expense.description },
          { accountId: ap, credit: money(expense.amount), description: 'Accounts payable' },
        ],
        source: 'expense',
        sourceId: id,
        userId: auth.userId,
        draft: false,
      });

      await client.query(
        `update expenses set status = 'approved', approved_by = $1, approved_at = now(),
           journal_entry_id = $2, updated_at = now()
         where id = $3 and company_id = $4`,
        [auth.userId, entry.id, id, auth.companyId],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'approve',
        entity: 'expense',
        entityId: id,
        meta: { amount: money(expense.amount), entryNo: entry.entryNo },
        client,
      });

      return { id, status: 'approved', journalEntryId: entry.id, entryNo: entry.entryNo };
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post('/:id/reject', requirePermission('expenses', 'approve'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z.object({ comment: z.string().trim().min(3, 'Give a reason').max(500) }).parse(req.body);
    const auth = req.auth!;

    const current = await readExpense(id, auth.companyId);
    if (current.status !== 'submitted') throw conflict('Only submitted expenses can be rejected');
    if (current.created_by === auth.userId) throw forbidden('You cannot reject your own expense');

    await pool.query(
      `update expenses set status = 'rejected', rejection_reason = $1, approved_by = $2,
         approved_at = now(), updated_at = now()
       where id = $3 and company_id = $4`,
      [body.comment, auth.userId, id, auth.companyId],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'approve',
      entity: 'expense',
      entityId: id,
      meta: { status: 'rejected', comment: body.comment },
    });

    res.json({ data: await readExpense(id, auth.companyId) });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post('/:id/pay', requirePermission('expenses', 'approve'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z
      .object({
        bankAccountId: z.string().uuid(),
        paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        method: z.enum(['cash', 'upi', 'neft', 'cheque', 'card', 'other']).default('neft'),
      })
      .parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const { rows } = await client.query(
        `select * from expenses where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (rows.length === 0) throw notFound('Expense not found');
      const expense = rows[0];
      if (expense.status !== 'approved') throw conflict('Only approved expenses can be paid');

      const bank = await client.query(
        `select id, gl_account_id from bank_accounts where id = $1 and company_id = $2`,
        [body.bankAccountId, auth.companyId],
      );
      if (bank.rowCount === 0) throw badRequest('Select one of your bank or cash accounts');
      if (!bank.rows[0].gl_account_id) throw badRequest('This bank account is not linked to a ledger account');
      const ap = await accountIdByCode(client, auth.companyId, '2000');
      const date = body.paymentDate ?? new Date().toISOString().slice(0, 10);

      const entry = await createJournalEntry(client, {
        companyId: auth.companyId,
        date,
        memo: `Payment for expense ${expense.description.slice(0, 70)}`,
        lines: [
          { accountId: ap, debit: money(expense.amount), description: 'Accounts payable' },
          { accountId: bank.rows[0].gl_account_id, credit: money(expense.amount), description: 'Bank payment' },
        ],
        source: 'payment',
        sourceId: id,
        userId: auth.userId,
        draft: false,
      });

      const payment = await client.query(
        `insert into payments
           (company_id, type, expense_id, bank_account_id, payment_date, amount, method, status, journal_entry_id, created_by)
         values ($1,'payment',$2,$3,$4,$5,$6,'cleared',$7,$8) returning id`,
        [auth.companyId, id, body.bankAccountId, date, money(expense.amount), body.method, entry.id, auth.userId],
      );

      await client.query(
        `update expenses set status = 'paid', paid_at = now(), payment_id = $1, updated_at = now()
          where id = $2 and company_id = $3`,
        [payment.rows[0].id, id, auth.companyId],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'payment',
        entity: 'expense',
        entityId: id,
        meta: { amount: money(expense.amount), entryNo: entry.entryNo },
        client,
      });

      return { id, status: 'paid', journalEntryId: entry.id, entryNo: entry.entryNo };
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------------------------ receipt uploads
expensesRouter.post('/:id/receipt', requirePermission('expenses', 'create'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z
      .object({
        fileName: z.string().trim().min(1).max(200),
        contentType: z.enum(ALLOWED_TYPES as [string, ...string[]]),
        dataBase64: z.string().min(10),
      })
      .parse(req.body);
    const auth = req.auth!;

    const current = await readExpense(id, auth.companyId);
    if (auth.role === 'employee' && current.created_by !== auth.userId) throw forbidden('You can only change your own expenses');

    const buffer = Buffer.from(body.dataBase64, 'base64');
    if (buffer.length > MAX_RECEIPT_BYTES) throw badRequest('Receipt must be 5 MB or smaller');

    await mkdir(UPLOAD_DIR, { recursive: true });
    const key = `${auth.companyId}/${id}-${randomUUID()}-${body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const filePath = path.join(UPLOAD_DIR, key.replace(/\//g, '_'));
    await writeFile(filePath, buffer);

    await pool.query(`update expenses set receipt_path = $1, updated_at = now() where id = $2 and company_id = $3`, [
      filePath,
      id,
      auth.companyId,
    ]);

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'update',
      entity: 'expense',
      entityId: id,
      meta: { receipt: body.fileName, bytes: buffer.length },
    });

    res.status(201).json({ data: { uploaded: true, receiptPath: filePath } });
  } catch (error) {
    next(error);
  }
});

expensesRouter.get('/:id/receipt', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const current = await readExpense(id, req.auth!.companyId);
    if (!current.receipt_path) throw notFound('No receipt was uploaded');
    if (!existsSync(current.receipt_path)) throw notFound('Receipt file is missing');
    const data = await readFile(current.receipt_path);
    res.setHeader('Content-Type', current.receipt_path.endsWith('.pdf') ? 'application/pdf' : 'image/png');
    res.send(data);
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------------------------- expense claims
const claimsRouter = Router();
claimsRouter.use(authenticate);

claimsRouter.get('/', async (req, res, next) => {
  try {
    const auth = req.auth!;
    const q = z.object({ mine: z.coerce.boolean().default(false) }).parse(req.query);
    const showMine = auth.role === 'employee' || q.mine;
    const { rows } = await pool.query(
      `select c.id, c.title, c.status, c.total_amount, c.submitted_at, c.created_at,
              m.full_name as claimant_name,
              (select count(*)::int from expenses e where e.claim_id = c.id) as expense_count
         from expense_claims c
         left join company_members m on m.company_id = c.company_id and m.user_id = c.user_id
        where c.company_id = $1 ${showMine ? 'and c.user_id = $2' : ''}
        order by c.created_at desc`,
      showMine ? [auth.companyId, auth.userId] : [auth.companyId],
    );
    res.json({ data: rows.map((r) => ({ ...r, totalAmount: moneyNum(r.total_amount), claimantName: r.claimant_name, expenseCount: r.expense_count })) });
  } catch (error) {
    next(error);
  }
});

claimsRouter.post('/', async (req, res, next) => {
  try {
    const body = z
      .object({ title: z.string().trim().min(3, 'Add a claim title').max(200), expenseIds: z.array(z.string().uuid()).min(1, 'Add at least one expense') })
      .parse(req.body);
    const auth = req.auth!;

    const expenses = await pool.query(
      `select id, amount from expenses
        where company_id = $1 and created_by = $2 and status in ('draft','rejected')
          and id = any($3::uuid[]) and claim_id is null`,
      [auth.companyId, auth.userId, body.expenseIds],
    );
    if (expenses.rowCount !== body.expenseIds.length) {
      throw badRequest('Some expenses are not yours, are already in a claim, or are not drafts');
    }

    const total = expenses.rows.reduce((s, r) => s.plus(new D(r.amount)), new D(0));
    const { rows } = await pool.query(
      `insert into expense_claims (company_id, user_id, claimant_name, title, total_amount)
       values ($1,$2,$3,$4,$5) returning id, title, status, total_amount`,
      [auth.companyId, auth.userId, auth.fullName, body.title, total.toFixed(2)],
    );
    await pool.query(
      `update expenses set claim_id = $1 where company_id = $2 and id = any($3::uuid[])`,
      [rows[0].id, auth.companyId, body.expenseIds],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'expense_claim',
      entityId: rows[0].id,
      meta: { title: body.title, total: total.toFixed(2), expenses: body.expenseIds.length },
    });

    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

claimsRouter.post('/:id/submit', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;
    const { rows } = await pool.query(
      `select id, status from expense_claims where id = $1 and company_id = $2 and user_id = $3`,
      [id, auth.companyId, auth.userId],
    );
    if (rows.length === 0) throw notFound('Claim not found');
    if (rows[0].status !== 'draft') throw conflict('This claim is not a draft');

    await pool.query(`update expenses set status = 'submitted', submitted_by = $1, submitted_at = now()
       where claim_id = $2 and company_id = $3 and status = 'draft'`, [auth.userId, id, auth.companyId]);
    await pool.query(`update expense_claims set status = 'submitted', submitted_at = now(), updated_at = now()
       where id = $1 and company_id = $2`, [id, auth.companyId]);

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'update',
      entity: 'expense_claim',
      entityId: id,
      meta: { status: 'submitted' },
    });

    res.json({ data: { id, status: 'submitted' } });
  } catch (error) {
    next(error);
  }
});

export { claimsRouter };
