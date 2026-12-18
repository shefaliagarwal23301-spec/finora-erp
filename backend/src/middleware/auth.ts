import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';
import { fetchSupabaseUser } from '../lib/supabase.js';
import type { Role } from '../types.js';

interface SupabaseClaims {
  sub: string;
  email?: string;
  role?: string;
}

/**
 * Verifies the Supabase access token and loads the user's company membership.
 * company_id always comes from the database membership, never from the request.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'unauthorized', 'Missing access token');

    // 1. Local signature check (dev-login tokens and a known Supabase secret).
    let claims: SupabaseClaims | null = null;
    try {
      claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as SupabaseClaims;
    } catch {
      claims = null;
    }

    // 2. Fallback: ask Supabase Auth, which works for any signing method.
    if (!claims?.sub) {
      const user = await fetchSupabaseUser(token);
      if (!user) throw new HttpError(401, 'unauthorized', 'Invalid or expired access token');
      claims = { sub: user.id, email: user.email };
    }
    if (!claims.sub) throw new HttpError(401, 'unauthorized', 'Token has no subject');

    const { rows } = await pool.query(
      `select m.role, m.full_name, m.email, m.status,
              c.id as company_id, c.name as company_name, c.currency, c.is_demo,
              c.onboarding_status
         from company_members m
         join companies c on c.id = m.company_id
        where m.user_id = $1
        order by m.created_at asc
        limit 1`,
      [claims.sub],
    );
    if (rows.length === 0) {
      throw new HttpError(403, 'no_company', 'Your account is not linked to a company yet');
    }
    const row = rows[0];
    if (row.status && row.status !== 'active' && row.status !== 'invited') {
      throw new HttpError(403, 'forbidden', 'This account is not active');
    }

    const permissions = await pool.query<{ module: string; action: string }>(
      `select module, action from role_permissions where role = $1 and allowed = true`,
      [row.role],
    );

    req.auth = {
      userId: claims.sub,
      email: row.email ?? claims.email ?? '',
      companyId: row.company_id,
      companyName: row.company_name,
      companyCurrency: row.currency,
      companyIsDemo: row.is_demo,
      companyOnboardingStatus: row.onboarding_status ?? 'completed',
      role: row.role as Role,
      fullName: row.full_name,
      permissionKeys: permissions.rows.map((p) => `${p.module}:${p.action}`),
    };
    next();
  } catch (error) {
    next(error);
  }
}
