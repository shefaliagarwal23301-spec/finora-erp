import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { config, supabaseConfigured } from '../config.js';
import { authenticate } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { pool, withTransaction } from '../db.js';
import { HttpError, conflict } from '../lib/errors.js';
import { writeAudit } from '../lib/audit.js';
import { createDefaultAccounts, fyFor } from '../lib/company.js';
import {
  createAuthUser,
  deleteAuthUser,
  sendPasswordReset,
  updatePasswordWithToken,
} from '../lib/supabase.js';
import {
  businessTypeSchema,
  GSTIN_REGEX,
  MOBILE_REGEX,
  PAN_REGEX,
  PINCODE_REGEX,
  passwordSchema,
} from '../lib/validation.js';

export const authRouter = Router();

/** True when a fetch to Supabase failed before any HTTP response (DNS, proxy, timeout). */
function isUnreachable(error: unknown): boolean {
  const e = error as { name?: string; message?: string; cause?: { code?: string } };
  if (e?.name === 'TypeError' || e?.name === 'AbortError') return true;
  const code = e?.cause?.code ?? '';
  if (/ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|UND_ERR/i.test(code)) return true;
  return /fetch failed|network|timeout|ENOTFOUND|ECONNREFUSED/i.test(e?.message ?? '');
}

const authLimiter = rateLimit({ windowMs: 60_000, max: 10, name: 'auth' });

function signDevToken(userId: string, email: string): string {
  return jwt.sign(
    { sub: userId, email, role: 'authenticated', aud: 'authenticated' },
    config.jwtSecret,
    { expiresIn: '12h' },
  );
}

/** Profile, company, role, permissions and current financial year for the session user. */
authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const a = req.auth!;
    const [profile, company, fy] = await Promise.all([
      pool.query(`select mobile, avatar_url from profiles where user_id = $1`, [a.userId]),
      pool.query(
        `select id, name, legal_name, business_type, pan, gstin, official_email, mobile,
                address_line1, city, state, pincode, currency, base_currency, date_format,
                fy_start_month, logo_url, is_demo, onboarding_status
           from companies where id = $1`,
        [a.companyId],
      ),
      pool.query(
        `select id, label, start_date, end_date from financial_years
          where company_id = $1 and is_current = true limit 1`,
        [a.companyId],
      ),
    ]);
    const c = company.rows[0] ?? {};
    const isDemo = Boolean(c.is_demo);
    res.json({
      user: {
        id: a.userId,
        email: a.email,
        fullName: a.fullName,
        mobile: profile.rows[0]?.mobile ?? null,
        avatarUrl: profile.rows[0]?.avatar_url ?? null,
      },
      company: {
        id: a.companyId,
        name: c.name ?? a.companyName,
        legalName: c.legal_name ?? null,
        businessType: c.business_type ?? null,
        pan: c.pan ?? null,
        gstin: c.gstin ?? null,
        officialEmail: c.official_email ?? null,
        mobile: c.mobile ?? null,
        addressLine1: c.address_line1 ?? null,
        city: c.city ?? null,
        state: c.state ?? null,
        pincode: c.pincode ?? null,
        currency: c.currency ?? a.companyCurrency,
        baseCurrency: c.base_currency ?? 'INR',
        dateFormat: c.date_format ?? 'DD/MM/YYYY',
        fyStartMonth: c.fy_start_month ?? 4,
        logoUrl: c.logo_url ?? null,
        isDemo,
        // Demo data is already set up; do not force the demo user through onboarding.
        onboardingStatus: isDemo ? 'completed' : (c.onboarding_status ?? 'pending'),
      },
      role: a.role,
      permissions: a.permissionKeys,
      financialYear: fy.rows[0]
        ? {
            id: fy.rows[0].id,
            label: fy.rows[0].label,
            startDate: fy.rows[0].start_date,
            endDate: fy.rows[0].end_date,
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
});

const registerSchema = z
  .object({
    companyName: z.string().trim().min(2, 'Enter the legal company name').max(200),
    businessType: businessTypeSchema,
    pan: z.string().trim().transform((s) => s.toUpperCase()),
    gstin: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().trim().transform((s) => s.toUpperCase()).optional(),
    ),
    officialEmail: z.string().trim().email('Enter a valid official email'),
    mobile: z.string().trim(),
    addressLine1: z.string().trim().min(5, 'Enter the registered address').max(300),
    city: z.string().trim().min(2, 'Enter the city').max(100),
    state: z.string().trim().min(2, 'Enter the state').max(100),
    pincode: z.string().trim(),
    adminFullName: z.string().trim().min(2, 'Enter your full name').max(150),
    password: passwordSchema,
    confirmPassword: z.string(),
    fyStartMonth: z.coerce.number().int().min(1).max(12).default(4),
  })
  .refine((v) => PAN_REGEX.test(v.pan), { path: ['pan'], message: 'PAN must be 10 characters like AAAAA9999A' })
  .refine((v) => !v.gstin || GSTIN_REGEX.test(v.gstin), {
    path: ['gstin'],
    message: 'GSTIN must be 15 characters like 22AAAAA0000A1Z5',
  })
  .refine((v) => MOBILE_REGEX.test(v.mobile), { path: ['mobile'], message: 'Enter a 10-digit mobile number' })
  .refine((v) => PINCODE_REGEX.test(v.pincode), { path: ['pincode'], message: 'Enter a 6-digit pincode' })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

/**
 * Register a company and its first admin.
 * Supabase Auth stores the password. Here we only create the auth user and the
 * profile/company/membership/financial-year/chart-of-accounts rows.
 */
authRouter.post('/register-company', authLimiter, async (req, res, next) => {
  try {
    if (!supabaseConfigured && !config.devAuth) {
      throw new HttpError(503, 'auth_unavailable', 'Supabase Auth is not configured');
    }
    const body = registerSchema.parse(req.body);
    const email = body.officialEmail.toLowerCase();

    const existing = await pool.query(`select 1 from profiles where lower(email) = $1 limit 1`, [email]);
    if (existing.rowCount) throw conflict('A company already uses this email. Sign in instead.');

    // Create the auth user first (outside the DB transaction). Roll back on failure.
    let userId: string;
    let createdRemoteUser = false;
    if (supabaseConfigured) {
      try {
        const user = await createAuthUser(email, body.password, config.devAuth);
        userId = user.id;
        createdRemoteUser = true;
      } catch (error) {
        // DEV ONLY: if the machine cannot reach Supabase Auth, keep the app usable.
        // No password is stored locally. Real deployments run with DEV_AUTH=false.
        if (!config.devAuth || !isUnreachable(error)) {
          throw new HttpError(400, 'auth_failed', (error as Error).message);
        }
        req.log.warn(
          { err: (error as Error).message },
          'Supabase Auth is unreachable; created a local dev user (DEV_AUTH=true)',
        );
        userId = randomUUID();
      }
    } else {
      userId = randomUUID();
    }

    const fy = fyFor(body.fyStartMonth);
    const companyId = await withTransaction(async (client) => {
      const companyRes = await client.query(
        `insert into companies
           (name, legal_name, business_type, pan, gstin, official_email, mobile,
            address_line1, city, state, pincode, currency, base_currency, date_format,
            fy_start_month, is_demo, onboarding_status, onboarding_data)
         values ($1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'INR','INR','DD/MM/YYYY',$11,false,'pending','{}'::jsonb)
         returning id`,
        [
          body.companyName,
          body.businessType,
          body.pan,
          body.gstin || null,
          email,
          body.mobile,
          body.addressLine1,
          body.city,
          body.state,
          body.pincode,
          body.fyStartMonth,
        ],
      );
      const newCompanyId: string = companyRes.rows[0].id;

      await client.query(
        `insert into profiles (user_id, email, full_name, mobile)
         values ($1,$2,$3,$4)
         on conflict (user_id) do update set full_name = excluded.full_name, mobile = excluded.mobile`,
        [userId, email, body.adminFullName, body.mobile],
      );

      await client.query(
        `insert into company_members (company_id, user_id, email, full_name, role, status, onboarding)
         values ($1,$2,$3,$4,'company_admin','active','pending')`,
        [newCompanyId, userId, email, body.adminFullName],
      );

      await client.query(
        `insert into financial_years (company_id, label, start_date, end_date, is_current)
         values ($1,$2,$3,$4,true)
         on conflict (company_id, label) do nothing`,
        [newCompanyId, fy.label, fy.startDate, fy.endDate],
      );

      await createDefaultAccounts(client, newCompanyId);

      await writeAudit({
        companyId: newCompanyId,
        userId,
        userEmail: email,
        action: 'register',
        entity: 'company',
        entityId: newCompanyId,
        meta: { businessType: body.businessType },
        client,
      });

      return newCompanyId;
    }).catch(async (error) => {
      if (createdRemoteUser) await deleteAuthUser(userId);
      throw error;
    });

    res.status(201).json({
      data: {
        companyId,
        userId,
        verificationRequired: createdRemoteUser && !config.devAuth,
        onboardingStatus: 'pending',
        // Dev only: sign in straight away so onboarding can be tested without email.
        accessToken: config.devAuth ? signDevToken(userId, email) : null,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().trim().email() }).parse(req.body);
    // Always return ok so the response does not reveal which emails exist.
    if (supabaseConfigured) {
      await sendPasswordReset(email).catch(() => undefined);
    }
    res.json({ data: { sent: true } });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({ accessToken: z.string().min(10).optional(), password: passwordSchema })
      .parse(req.body);
    if (supabaseConfigured) {
      if (!body.accessToken) throw new HttpError(400, 'bad_request', 'Missing reset token');
      try {
        await updatePasswordWithToken(body.accessToken, body.password);
      } catch (error) {
        if (!config.devAuth || !isUnreachable(error)) throw error;
        req.log.warn({ err: (error as Error).message }, 'Supabase Auth is unreachable; skipped dev password change');
      }
    }
    // Dev mode: nothing is stored. Supabase Auth owns passwords in real deployments.
    res.json({ data: { updated: true } });
  } catch (error) {
    next(error);
  }
});

const devLoginSchema = z.object({
  email: z.string().email().default('demo@finora.app'),
});

/** DEV ONLY. Lists non-test company accounts for quick local switching. */
authRouter.get('/dev-accounts', async (_req, res, next) => {
  try {
    if (!config.devAuth) throw new HttpError(404, 'not_found', 'Not found');
    const { rows } = await pool.query(
      `select distinct on (c.id) c.id as company_id, c.name as company_name,
              c.is_demo, m.email, m.full_name, m.role
         from companies c
         join company_members m on m.company_id = c.id
        where m.status = 'active'
          and m.email not like '%@example.test'
        order by c.id, m.created_at asc`,
    );
    res.json({
      data: rows.map((r) => ({
        companyId: r.company_id,
        companyName: r.company_name,
        isDemo: Boolean(r.is_demo),
        email: r.email,
        fullName: r.full_name,
        role: r.role,
      })),
    });
  } catch (error) {
    next(error);
  }
});

/** Resolve an email, 10-digit phone number, username, or user ID into the primary account email. */
authRouter.post('/resolve-identifier', authLimiter, async (req, res, next) => {
  try {
    const { identifier } = z.object({ identifier: z.string().trim().min(2, 'Enter email, phone, or username') }).parse(req.body ?? {});
    const clean = identifier.trim();
    if (clean.includes('@')) {
      res.json({ data: { email: clean.toLowerCase() } });
      return;
    }

    const digits = clean.replace(/\D/g, '').slice(-10);
    const { rows } = await pool.query(
      `select m.email
         from company_members m
         left join profiles p on p.user_id = m.user_id
         left join companies c on c.id = m.company_id
        where m.status = 'active'
          and (
            lower(m.full_name) = lower($1)
            or lower(c.name) = lower($1)
            or m.user_id::text = $1
            or ($2 <> '' and length($2) = 10 and right(regexp_replace(coalesce(p.mobile, c.mobile, ''), '\\D', '', 'g'), 10) = $2)
          )
        order by m.created_at asc
        limit 1`,
      [clean, digits],
    );

    if (rows.length === 0) {
      throw new HttpError(404, 'not_found', 'No account found for that email, phone number, or username.');
    }

    res.json({ data: { email: rows[0].email } });
  } catch (error) {
    next(error);
  }
});

/** DEV ONLY. Issues a token for a seeded user so the app runs without a Supabase project. */
authRouter.post('/dev-login', async (req, res, next) => {
  try {
    if (!config.devAuth) throw new HttpError(404, 'not_found', 'Not found');
    const { email } = devLoginSchema.parse(req.body ?? {});

    const { rows } = await pool.query(
      `select user_id, email, full_name from company_members where lower(email) = lower($1) limit 1`,
      [email],
    );
    if (rows.length === 0) {
      const msg =
        email === 'demo@finora.app'
          ? 'Demo user is not seeded. Run supabase/seed.sql.'
          : 'No company account found for this email. Check the email address or register your company.';
      throw new HttpError(401, 'unauthorized', msg);
    }

    res.json({
      accessToken: signDevToken(rows[0].user_id, rows[0].email),
      user: { id: rows[0].user_id, email: rows[0].email, fullName: rows[0].full_name },
    });
  } catch (error) {
    next(error);
  }
});
