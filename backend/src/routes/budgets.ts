import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { conflict, notFound } from '../lib/errors.js';
import { moneyNum } from '../lib/money.js';

export const budgetsRouter = Router();
budgetsRouter.use(authenticate);

const nameSchema = z.object({ name: z.string().trim().min(2, 'Enter a name').max(120) });

// ---------------------------------------------------------------- departments
budgetsRouter.get('/departments', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select id, name, is_active, is_demo, created_at from departments
        where company_id = $1 order by name asc`,
      [req.auth!.companyId],
    );
    res.json({ data: rows });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.post('/departments', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = nameSchema.parse(req.body);
    const auth = req.auth!;
    const { rows } = await pool.query(
      `insert into departments (company_id, name) values ($1,$2) returning id, name, is_active`,
      [auth.companyId, body.name],
    );
    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'department',
      entityId: rows[0].id,
      meta: { name: body.name },
    });
    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.patch('/departments/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = nameSchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body);
    const auth = req.auth!;
    const { rows } = await pool.query(
      `update departments set name = coalesce($1, name), is_active = coalesce($2, is_active)
        where id = $3 and company_id = $4 returning id, name, is_active`,
      [body.name ?? null, body.isActive ?? null, id, auth.companyId],
    );
    if (rows.length === 0) throw notFound('Department not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.delete('/departments/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;
    const used = await pool.query(`select 1 from expenses where department_id = $1 limit 1`, [id]);
    if (used.rowCount) {
      await pool.query(`update departments set is_active = false where id = $1 and company_id = $2`, [id, auth.companyId]);
      return res.json({ data: { deactivated: true } });
    }
    const { rowCount } = await pool.query(`delete from departments where id = $1 and company_id = $2`, [id, auth.companyId]);
    if (!rowCount) throw notFound('Department not found');
    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

// --------------------------------------------------------- expense categories
const categorySchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(120),
  accountId: z.string().uuid(),
});

budgetsRouter.get('/expense-categories', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select ec.id, ec.name, ec.account_id, ec.is_active, ec.is_demo, a.code as account_code, a.name as account_name
         from expense_categories ec left join accounts a on a.id = ec.account_id
        where ec.company_id = $1 order by ec.name asc`,
      [req.auth!.companyId],
    );
    res.json({ data: rows });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.post('/expense-categories', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = categorySchema.parse(req.body);
    const auth = req.auth!;
    const account = await pool.query(
      `select 1 from accounts where id = $1 and company_id = $2 and type = 'expense'`,
      [body.accountId, auth.companyId],
    );
    if (account.rowCount === 0) throw conflict('Pick an expense account from your chart of accounts');

    const { rows } = await pool.query(
      `insert into expense_categories (company_id, name, account_id) values ($1,$2,$3)
       returning id, name, account_id, is_active`,
      [auth.companyId, body.name, body.accountId],
    );
    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'expense_category',
      entityId: rows[0].id,
      meta: { name: body.name, accountId: body.accountId },
    });
    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.patch('/expense-categories/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = categorySchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body);
    const auth = req.auth!;
    const { rows } = await pool.query(
      `update expense_categories set
         name = coalesce($1, name), account_id = coalesce($2, account_id), is_active = coalesce($3, is_active)
       where id = $4 and company_id = $5 returning id, name, account_id, is_active`,
      [body.name ?? null, body.accountId ?? null, body.isActive ?? null, id, auth.companyId],
    );
    if (rows.length === 0) throw notFound('Category not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.delete('/expense-categories/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;
    const used = await pool.query(`select 1 from expenses where category_id = $1 limit 1`, [id]);
    if (used.rowCount) {
      await pool.query(`update expense_categories set is_active = false where id = $1 and company_id = $2`, [id, auth.companyId]);
      return res.json({ data: { deactivated: true } });
    }
    const { rowCount } = await pool.query(`delete from expense_categories where id = $1 and company_id = $2`, [id, auth.companyId]);
    if (!rowCount) throw notFound('Category not found');
    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

// -------------------------------------------------------------------- budgets
const budgetSchema = z.object({
  financialYearId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  period: z.enum(['monthly', 'quarterly', 'annual']).default('annual'),
  amount: z.coerce.number().finite().min(0),
  spendingLimit: z.coerce.number().finite().min(0).optional().nullable(),
  notes: z.string().trim().max(500).default(''),
});

budgetsRouter.get('/budgets', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select b.id, b.financial_year_id, b.department_id, b.category_id, b.period, b.amount,
              b.spending_limit, b.notes, d.name as department_name, ec.name as category_name,
              f.label as financial_year
         from budgets b
         left join departments d on d.id = b.department_id
         left join expense_categories ec on ec.id = b.category_id
         left join financial_years f on f.id = b.financial_year_id
        where b.company_id = $1
        order by f.start_date desc, d.name asc, ec.name asc`,
      [req.auth!.companyId],
    );
    res.json({
      data: rows.map((r) => ({
        id: r.id,
        financialYearId: r.financial_year_id,
        financialYear: r.financial_year,
        departmentId: r.department_id,
        departmentName: r.department_name,
        categoryId: r.category_id,
        categoryName: r.category_name,
        period: r.period,
        amount: moneyNum(r.amount),
        spendingLimit: r.spending_limit === null ? null : moneyNum(r.spending_limit),
        notes: r.notes,
      })),
    });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.post('/budgets', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = budgetSchema.parse(req.body);
    const auth = req.auth!;

    const fy = await pool.query(`select 1 from financial_years where id = $1 and company_id = $2`, [
      body.financialYearId,
      auth.companyId,
    ]);
    if (fy.rowCount === 0) throw conflict('Choose a financial year of your company');

    const { rows } = await pool.query(
      `insert into budgets
         (company_id, financial_year_id, department_id, category_id, period, amount, spending_limit, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (company_id, financial_year_id, department_id, category_id, period)
       do update set amount = excluded.amount, spending_limit = excluded.spending_limit,
                     notes = excluded.notes, updated_at = now()
       returning id, amount, spending_limit, period`,
      [
        auth.companyId,
        body.financialYearId,
        body.departmentId ?? null,
        body.categoryId ?? null,
        body.period,
        body.amount.toFixed(2),
        body.spendingLimit === null || body.spendingLimit === undefined ? null : body.spendingLimit.toFixed(2),
        body.notes,
      ],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'budget',
      entityId: rows[0].id,
      meta: { amount: body.amount, period: body.period },
    });
    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.patch('/budgets/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = budgetSchema.partial().parse(req.body);
    const auth = req.auth!;

    // Editing is only allowed while the financial year is open.
    const closed = await pool.query(
      `select f.is_closed from budgets b join financial_years f on f.id = b.financial_year_id
        where b.id = $1 and b.company_id = $2`,
      [id, auth.companyId],
    );
    if (closed.rowCount === 0) throw notFound('Budget not found');
    if (closed.rows[0].is_closed) throw conflict('This financial year is closed. The budget cannot change.');

    const { rows } = await pool.query(
      `update budgets set
         department_id = coalesce($1, department_id),
         category_id = coalesce($2, category_id),
         period = coalesce($3, period),
         amount = coalesce($4, amount),
         spending_limit = coalesce($5, spending_limit),
         notes = coalesce($6, notes),
         updated_at = now()
       where id = $7 and company_id = $8 returning id, amount, spending_limit, period`,
      [
        body.departmentId ?? null,
        body.categoryId ?? null,
        body.period ?? null,
        body.amount === undefined ? null : body.amount.toFixed(2),
        body.spendingLimit === undefined ? null : body.spendingLimit === null ? null : body.spendingLimit.toFixed(2),
        body.notes ?? null,
        id,
        auth.companyId,
      ],
    );
    if (rows.length === 0) throw notFound('Budget not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

budgetsRouter.delete('/budgets/:id', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;
    const { rowCount } = await pool.query(`delete from budgets where id = $1 and company_id = $2`, [id, auth.companyId]);
    if (!rowCount) throw notFound('Budget not found');
    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

/** Budget vs actual, measured from approved and paid expenses. */
budgetsRouter.get('/budgets/vs-actual', async (req, res, next) => {
  try {
    const q = z
      .object({
        financialYearId: z.string().uuid().optional(),
        departmentId: z.string().uuid().optional(),
        categoryId: z.string().uuid().optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(req.query);
    const companyId = req.auth!.companyId;

    let fyStart = q.from;
    let fyEnd = q.to;
    if (q.financialYearId) {
      const fy = await pool.query(
        `select start_date, end_date from financial_years where id = $1 and company_id = $2`,
        [q.financialYearId, companyId],
      );
      if (fy.rowCount === 0) throw notFound('Financial year not found');
      fyStart = fyStart ?? fy.rows[0].start_date;
      fyEnd = fyEnd ?? fy.rows[0].end_date;
    }
    if (!fyStart || !fyEnd) {
      const current = await pool.query(
        `select start_date, end_date from financial_years where company_id = $1 and is_current limit 1`,
        [companyId],
      );
      if (current.rowCount) {
        fyStart = fyStart ?? current.rows[0].start_date;
        fyEnd = fyEnd ?? current.rows[0].end_date;
      }
    }
    fyStart = fyStart ?? '1900-01-01';
    fyEnd = fyEnd ?? '2999-12-31';

    const params: unknown[] = [companyId];
    let where = 'b.company_id = $1';
    if (q.financialYearId) {
      params.push(q.financialYearId);
      where += ` and b.financial_year_id = $${params.length}`;
    }
    if (q.departmentId) {
      params.push(q.departmentId);
      where += ` and b.department_id = $${params.length}`;
    }
    if (q.categoryId) {
      params.push(q.categoryId);
      where += ` and b.category_id = $${params.length}`;
    }

    params.push(fyStart, fyEnd);
    const { rows } = await pool.query(
      `select b.id, b.period, b.amount, b.spending_limit,
              d.id as department_id, d.name as department_name,
              ec.id as category_id, ec.name as category_name,
              coalesce((
                select sum(x.amount) from expenses x
                 where x.company_id = b.company_id
                   and (b.category_id is null or x.category_id = b.category_id)
                   and (b.department_id is null or x.department_id = b.department_id)
                   and x.status in ('approved','paid')
                   and x.expense_date between $${params.length - 1} and $${params.length}
              ), 0) as actual
         from budgets b
         left join departments d on d.id = b.department_id
         left join expense_categories ec on ec.id = b.category_id
        where ${where}
        order by d.name asc, ec.name asc`,
      params,
    );

    const data = rows.map((r) => {
      const budget = moneyNum(r.amount);
      const actual = moneyNum(r.actual);
      const variance = moneyNum(budget - actual);
      const pctUsed = budget > 0 ? Math.round((actual / budget) * 10000) / 100 : 0;
      return {
        id: r.id,
        period: r.period,
        departmentId: r.department_id,
        departmentName: r.department_name ?? 'All departments',
        categoryId: r.category_id,
        categoryName: r.category_name ?? 'All categories',
        budget,
        spendingLimit: r.spending_limit === null ? null : moneyNum(r.spending_limit),
        actual,
        variance,
        pctUsed,
        status: pctUsed > 100 ? 'over' : pctUsed >= 80 ? 'warning' : 'ok',
      };
    });

    res.json({
      data,
      from: fyStart,
      to: fyEnd,
      totals: {
        budget: data.reduce((s, r) => s + r.budget, 0),
        actual: data.reduce((s, r) => s + r.actual, 0),
        variance: data.reduce((s, r) => s + r.variance, 0),
      },
    });
  } catch (error) {
    next(error);
  }
});
