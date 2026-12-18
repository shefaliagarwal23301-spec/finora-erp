import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { pool } from '../db.js';

export const auditRouter = Router();
auditRouter.use(authenticate);

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  entity: z.string().trim().max(50).optional(),
  action: z.string().trim().max(50).optional(),
  user: z.string().trim().max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

auditRouter.get('/', async (req, res, next) => {
  try {
    const q = querySchema.parse(req.query);
    const params: unknown[] = [req.auth!.companyId];
    let where = 'company_id = $1';
    if (q.entity) {
      params.push(q.entity);
      where += ` and entity = $${params.length}`;
    }
    if (q.action) {
      params.push(q.action);
      where += ` and action = $${params.length}`;
    }
    if (q.user) {
      params.push(`%${q.user}%`);
      where += ` and user_email ilike $${params.length}`;
    }
    if (q.from) {
      params.push(q.from);
      where += ` and created_at >= $${params.length}::date`;
    }
    if (q.to) {
      params.push(q.to);
      where += ` and created_at < ($${params.length}::date + interval '1 day')`;
    }

    const count = await pool.query(`select count(*)::int as total from audit_logs where ${where}`, params);
    params.push(q.limit, (q.page - 1) * q.limit);
    const { rows } = await pool.query(
      `select id, action, entity, entity_id, user_email, meta, created_at
         from audit_logs where ${where}
        order by created_at desc, id desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );

    res.json({
      data: rows,
      pagination: { page: q.page, pageSize: q.limit, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});

/** Entity and action lists for the filter bar. */
auditRouter.get('/filters', requirePermission('audit', 'view'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select distinct entity from audit_logs where company_id = $1 order by entity asc`,
      [req.auth!.companyId],
    );
    const actions = await pool.query(
      `select distinct action from audit_logs where company_id = $1 order by action asc`,
      [req.auth!.companyId],
    );
    res.json({ data: { entities: rows.map((r) => r.entity), actions: actions.rows.map((r) => r.action) } });
  } catch (error) {
    next(error);
  }
});
