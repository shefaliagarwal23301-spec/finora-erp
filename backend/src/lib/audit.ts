import type pg from 'pg';
import { pool } from '../db.js';

type AuditAction =
  | 'create'
  | 'update'
  | 'post'
  | 'reverse'
  | 'approve'
  | 'delete'
  | 'seed'
  | 'register'
  | 'invite'
  | 'role_change'
  | 'deactivate'
  | 'onboarding'
  | 'payment'
  | 'export';

export async function writeAudit(input: {
  companyId: string;
  userId: string | null;
  userEmail: string | null;
  action: AuditAction;
  entity: string;
  entityId: string;
  meta?: Record<string, unknown>;
  client?: pg.Pool | pg.PoolClient;
}): Promise<void> {
  const db = input.client ?? pool;
  await db.query(
    `insert into audit_logs (company_id, user_id, user_email, action, entity, entity_id, meta)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [input.companyId, input.userId, input.userEmail, input.action, input.entity, input.entityId, input.meta ?? {}],
  );
}
