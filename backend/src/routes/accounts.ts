import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { conflict, notFound } from '../lib/errors.js';
import { moneyNum } from '../lib/money.js';

export const accountsRouter = Router();
accountsRouter.use(authenticate);

const typeSchema = z.enum(['asset', 'liability', 'equity', 'income', 'expense']);
const subtypeSchema = z.enum(['cash', 'current', 'fixed', 'direct', 'operating', 'other']).nullable().optional();

accountsRouter.get('/', async (req, res, next) => {
  try {
    // Balance is the posted ledger movement on each account (debit - credit).
    const { rows } = await pool.query(
      `select a.id, a.code, a.name, a.type, a.subtype, a.description,
              a.is_system, a.is_active,
              coalesce(sum(l.debit - l.credit) filter (where e.status in ('posted','reversed')), 0) as balance
         from accounts a
         left join journal_lines l on l.account_id = a.id and l.company_id = a.company_id
         left join journal_entries e on e.id = l.journal_entry_id
        where a.company_id = $1
        group by a.id
        order by a.code asc`,
      [req.auth!.companyId],
    );
    res.json({
      data: rows.map((a) => ({
        ...a,
        balance: moneyNum(a.balance),
        isSystem: a.is_system,
        isActive: a.is_active,
      })),
    });
  } catch (error) {
    next(error);
  }
});

const createSchema = z.object({
  code: z.string().trim().min(1).max(20).regex(/^[0-9A-Za-z-]+$/, 'Use letters, digits or dashes'),
  name: z.string().trim().min(2, 'Enter an account name').max(150),
  type: typeSchema,
  subtype: subtypeSchema,
  description: z.string().trim().max(300).optional(),
});

accountsRouter.post('/', requirePermission('accounts', 'create'), async (req, res, next) => {
  try {
    const body = createSchema.parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      const dup = await client.query(`select 1 from accounts where company_id = $1 and code = $2`, [
        auth.companyId,
        body.code,
      ]);
      if (dup.rowCount) throw conflict(`Account code ${body.code} already exists`);

      const normal = body.type === 'asset' || body.type === 'expense' ? 'debit' : 'credit';
      const { rows } = await client.query(
        `insert into accounts (company_id, code, name, type, subtype, normal_balance, description)
         values ($1,$2,$3,$4,$5,$6,$7)
         returning id, code, name, type, subtype, description, is_system, is_active`,
        [auth.companyId, body.code, body.name, body.type, body.subtype ?? null, normal, body.description ?? null],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'create',
        entity: 'account',
        entityId: rows[0].id,
        meta: { code: body.code, name: body.name },
        client,
      });
      return rows[0];
    });

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  subtype: subtypeSchema,
  description: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

accountsRouter.patch('/:id', requirePermission('accounts', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = updateSchema.parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      const current = await client.query(
        `select id, name, is_active, is_system, description from accounts where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Account not found');

      const { rows } = await client.query(
        `update accounts set
           name = coalesce($1, name),
           subtype = coalesce($2, subtype),
           description = $3,
           is_active = coalesce($4, is_active),
           updated_at = now()
         where id = $5 and company_id = $6
         returning id, code, name, type, subtype, description, is_system, is_active`,
        [
          body.name ?? null,
          body.subtype ?? null,
          body.description === undefined ? current.rows[0].description : body.description,
          body.isActive ?? null,
          id,
          auth.companyId,
        ],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'update',
        entity: 'account',
        entityId: id,
        meta: { before: current.rows[0], after: rows[0] },
        client,
      });
      return rows[0];
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

accountsRouter.delete('/:id', requirePermission('accounts', 'delete'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    await withTransaction(async (client) => {
      const current = await client.query(
        `select id, code, name, is_system from accounts where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Account not found');
      if (current.rows[0].is_system) {
        throw conflict('This is a system account. Deactivate it instead of deleting it.');
      }

      const used = await client.query(`select 1 from journal_lines where account_id = $1 limit 1`, [id]);
      if (used.rowCount) {
        throw conflict('This account has posted lines. Deactivate it instead of deleting it.');
      }

      await client.query(`delete from accounts where id = $1 and company_id = $2`, [id, auth.companyId]);

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'delete',
        entity: 'account',
        entityId: id,
        meta: { code: current.rows[0].code, name: current.rows[0].name },
        client,
      });
    });

    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});
