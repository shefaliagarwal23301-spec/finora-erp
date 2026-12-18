import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { conflict, notFound } from '../lib/errors.js';
import { supabaseConfigured } from '../config.js';
import { inviteAuthUser } from '../lib/supabase.js';

export const usersRouter = Router();
usersRouter.use(authenticate);

const roleSchema = z.enum(['company_admin', 'finance_manager', 'accountant', 'employee', 'auditor']);
const statusSchema = z.enum(['active', 'suspended']);

usersRouter.get('/', requirePermission('users', 'view'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select id, user_id, email, full_name, role, status, onboarding, created_at
         from company_members where company_id = $1
        order by created_at asc`,
      [req.auth!.companyId],
    );
    res.json({ data: rows });
  } catch (error) {
    next(error);
  }
});

const inviteSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  role: roleSchema.default('employee'),
  fullName: z.string().trim().min(2).max(150).optional(),
});

usersRouter.post('/invite', requirePermission('users', 'manage'), async (req, res, next) => {
  try {
    const body = inviteSchema.parse(req.body);
    const email = body.email.toLowerCase();
    const auth = req.auth!;

    const dup = await pool.query(
      `select 1 from company_members where company_id = $1 and lower(email) = $2 limit 1`,
      [auth.companyId, email],
    );
    if (dup.rowCount) throw conflict('This email is already a member of the company');

    let userId: string = randomUUID();
    if (supabaseConfigured) {
      const invited = await inviteAuthUser(email, 'http://localhost:3000/login');
      if (invited?.id) userId = invited.id;
    }
    // Invites still need a real signup; random ids are placeholders in dev.

    const { rows } = await pool.query(
      `insert into company_members (company_id, user_id, email, full_name, role, status, onboarding)
       values ($1,$2,$3,$4,$5,'invited','pending')
       returning id, user_id, email, full_name, role, status`,
      [auth.companyId, userId, email, body.fullName ?? email.split('@')[0], body.role],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'invite',
      entity: 'user',
      entityId: rows[0].id,
      meta: { email, role: body.role, supabaseInvite: supabaseConfigured || undefined },
    });

    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

async function assertNotLastAdmin(companyId: string, memberId: string, willRemainAdmin: boolean, willRemainActive: boolean) {
  const member = await pool.query(
    `select role, status from company_members where id = $1 and company_id = $2`,
    [memberId, companyId],
  );
  if (member.rowCount === 0) throw notFound('User not found');
  const current = member.rows[0];
  if (current.role !== 'company_admin') return;

  const admins = await pool.query(
    `select count(*)::int as n from company_members
      where company_id = $1 and role = 'company_admin' and status = 'active' and id <> $2`,
    [companyId, memberId],
  );
  const othersActive = admins.rows[0].n as number;
  if (othersActive === 0 && !(willRemainAdmin && willRemainActive)) {
    throw conflict('The company must keep at least one active admin');
  }
}

usersRouter.patch('/:id/role', requirePermission('users', 'manage'), async (req, res, next) => {
  try {
    const { role } = z.object({ role: roleSchema }).parse(req.body);
    const id = z.string().uuid().parse(req.params.id);
    const companyId = req.auth!.companyId;
    if (role !== 'company_admin') await assertNotLastAdmin(companyId, id, false, true);

    const { rows } = await pool.query(
      `update company_members set role = $1 where id = $2 and company_id = $3
       returning id, email, role, status`,
      [role, id, companyId],
    );
    if (rows.length === 0) throw notFound('User not found');

    await writeAudit({
      companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'role_change',
      entity: 'user',
      entityId: id,
      meta: { role },
    });
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

usersRouter.patch('/:id/status', requirePermission('users', 'manage'), async (req, res, next) => {
  try {
    const { status } = z.object({ status: statusSchema }).parse(req.body);
    const id = z.string().uuid().parse(req.params.id);
    const companyId = req.auth!.companyId;
    if (status !== 'active') await assertNotLastAdmin(companyId, id, true, false);

    const { rows } = await pool.query(
      `update company_members set status = $1 where id = $2 and company_id = $3
       returning id, email, role, status`,
      [status, id, companyId],
    );
    if (rows.length === 0) throw notFound('User not found');

    await writeAudit({
      companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'deactivate',
      entity: 'user',
      entityId: id,
      meta: { status },
    });
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

