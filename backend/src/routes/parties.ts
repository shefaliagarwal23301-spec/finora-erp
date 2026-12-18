import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { conflict, notFound } from '../lib/errors.js';
import { moneyNum } from '../lib/money.js';
import { GSTIN_REGEX, PAN_REGEX } from '../lib/validation.js';

export const partiesRouter = Router();
partiesRouter.use(authenticate);

const baseSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(200),
  kind: z.enum(['customer', 'vendor']),
  gstin: z.string().trim().toUpperCase().optional().or(z.literal('')),
  pan: z.string().trim().toUpperCase().optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  state: z.string().trim().max(100).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
});

function validateCodes(input: { gstin?: string; pan?: string }) {
  if (input.gstin && !GSTIN_REGEX.test(input.gstin)) {
    throw new z.ZodError([{ code: 'custom', path: ['gstin'], message: 'GSTIN must be 15 characters like 22AAAAA0000A1Z5' }]);
  }
  if (input.pan && !PAN_REGEX.test(input.pan)) {
    throw new z.ZodError([{ code: 'custom', path: ['pan'], message: 'PAN must be 10 characters like AAAAA9999A' }]);
  }
}

partiesRouter.get('/', async (req, res, next) => {
  try {
    const q = z
      .object({
        kind: z.enum(['customer', 'vendor']).optional(),
        search: z.string().trim().max(100).optional(),
        includeInactive: z.coerce.boolean().default(false),
      })
      .parse(req.query);

    const params: unknown[] = [req.auth!.companyId];
    let where = 'c.company_id = $1';
    if (q.kind) {
      params.push(q.kind);
      where += ` and c.kind = $${params.length}`;
    }
    if (!q.includeInactive) where += ' and c.is_active = true';
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` and (c.name ilike $${params.length} or c.email ilike $${params.length} or c.gstin ilike $${params.length})`;
    }

    const { rows } = await pool.query(
      `select c.id, c.name, c.kind, c.gstin, c.pan, c.email, c.phone, c.state, c.address,
              c.is_active, c.created_at,
              coalesce((
                select sum(i.total - i.amount_paid) from invoices i
                 where i.contact_id = c.id and i.status not in ('draft','cancelled')
                   and i.total > i.amount_paid
              ), 0) as outstanding
         from contacts c
        where ${where}
        order by c.name asc`,
      params,
    );

    res.json({
      data: rows.map((r) => ({ ...r, isActive: r.is_active, outstanding: moneyNum(r.outstanding) })),
    });
  } catch (error) {
    next(error);
  }
});

partiesRouter.post('/', requirePermission('invoices', 'create'), async (req, res, next) => {
  try {
    const body = baseSchema.parse(req.body);
    validateCodes(body);
    const auth = req.auth!;

    const { rows } = await pool.query(
      `insert into contacts (company_id, name, kind, gstin, pan, email, phone, state, address)
       values ($1,$2,$3,nullif($4,''),nullif($5,''),nullif($6,''),nullif($7,''),nullif($8,''),nullif($9,''))
       returning id, name, kind, gstin, pan, email, phone, state, address, is_active`,
      [auth.companyId, body.name, body.kind, body.gstin ?? '', body.pan ?? '', body.email ?? '', body.phone ?? '', body.state ?? '', body.address ?? ''],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'party',
      entityId: rows[0].id,
      meta: { name: body.name, kind: body.kind },
    });

    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

partiesRouter.patch('/:id', requirePermission('invoices', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = baseSchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body);
    validateCodes(body);
    const auth = req.auth!;

    const current = await pool.query(`select * from contacts where id = $1 and company_id = $2`, [id, auth.companyId]);
    if (current.rowCount === 0) throw notFound('Party not found');
    const before = current.rows[0];

    const { rows } = await pool.query(
      `update contacts set
         name = coalesce($1, name),
         kind = coalesce($2, kind),
         gstin = $3, pan = $4, email = $5, phone = $6, state = $7, address = $8,
         is_active = coalesce($9, is_active), updated_at = now()
       where id = $10 and company_id = $11
       returning id, name, kind, gstin, pan, email, phone, state, address, is_active`,
      [
        body.name ?? null,
        body.kind ?? null,
        body.gstin === undefined ? before.gstin : body.gstin || null,
        body.pan === undefined ? before.pan : body.pan || null,
        body.email === undefined ? before.email : body.email || null,
        body.phone === undefined ? before.phone : body.phone || null,
        body.state === undefined ? before.state : body.state || null,
        body.address === undefined ? before.address : body.address || null,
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
      entity: 'party',
      entityId: id,
      meta: { before, after: rows[0] },
    });

    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

partiesRouter.delete('/:id', requirePermission('invoices', 'delete'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    await withTransaction(async (client) => {
      const current = await client.query(`select id, name from contacts where id = $1 and company_id = $2`, [
        id,
        auth.companyId,
      ]);
      if (current.rowCount === 0) throw notFound('Party not found');

      const used = await client.query(`select 1 from invoices where contact_id = $1 limit 1`, [id]);
      if (used.rowCount) {
        throw conflict('This party has invoices. Deactivate it instead of deleting it.');
      }
      await client.query(`delete from contacts where id = $1 and company_id = $2`, [id, auth.companyId]);
      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'delete',
        entity: 'party',
        entityId: id,
        meta: { name: current.rows[0].name },
        client,
      });
    });

    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});
