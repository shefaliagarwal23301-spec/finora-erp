import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { notFound } from '../lib/errors.js';
import { businessTypeSchema, GSTIN_REGEX, MOBILE_REGEX, PAN_REGEX, PINCODE_REGEX } from '../lib/validation.js';

export const companyRouter = Router();
companyRouter.use(authenticate);

const COMPANY_SELECT = `id, name, legal_name, business_type, pan, gstin, official_email, mobile,
  address_line1, city, state, pincode, currency, base_currency, date_format, fy_start_month,
  logo_url, is_demo, onboarding_status, created_at`;

companyRouter.get('/', requirePermission('settings', 'view'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(`select ${COMPANY_SELECT} from companies where id = $1`, [
      req.auth!.companyId,
    ]);
    if (rows.length === 0) throw notFound('Company not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  legalName: z.string().trim().min(2).max(200).optional(),
  businessType: businessTypeSchema.optional(),
  pan: z.string().trim().transform((s) => s.toUpperCase()).optional(),
  gstin: z.string().trim().transform((s) => s.toUpperCase()).optional().nullable(),
  officialEmail: z.string().trim().email().optional(),
  mobile: z.string().trim().optional(),
  addressLine1: z.string().trim().min(5).max(300).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  pincode: z.string().trim().optional(),
  baseCurrency: z.string().trim().length(3).optional(),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
  fyStartMonth: z.coerce.number().int().min(1).max(12).optional(),
  logoUrl: z
    .string()
    .trim()
    .max(500_000, 'Logo image is too large (keep under 350 KB)')
    .refine(
      (v) => !v || v.startsWith('data:image/') || v.startsWith('https://') || v.startsWith('http://'),
      'Logo must be an image file or URL',
    )
    .optional()
    .nullable(),
});

const COLUMNS: Record<string, string> = {
  name: 'name',
  legalName: 'legal_name',
  businessType: 'business_type',
  pan: 'pan',
  gstin: 'gstin',
  officialEmail: 'official_email',
  mobile: 'mobile',
  addressLine1: 'address_line1',
  city: 'city',
  state: 'state',
  pincode: 'pincode',
  baseCurrency: 'base_currency',
  dateFormat: 'date_format',
  fyStartMonth: 'fy_start_month',
  logoUrl: 'logo_url',
};

companyRouter.patch('/', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = updateSchema.parse(req.body);
    if (body.pan && !PAN_REGEX.test(body.pan)) throw new z.ZodError([{ code: 'custom', path: ['pan'], message: 'PAN must be 10 characters like AAAAA9999A' }]);
    if (body.gstin && !GSTIN_REGEX.test(body.gstin)) throw new z.ZodError([{ code: 'custom', path: ['gstin'], message: 'GSTIN must be 15 characters' }]);
    if (body.mobile && !MOBILE_REGEX.test(body.mobile)) throw new z.ZodError([{ code: 'custom', path: ['mobile'], message: 'Enter a 10-digit mobile number' }]);
    if (body.pincode && !PINCODE_REGEX.test(body.pincode)) throw new z.ZodError([{ code: 'custom', path: ['pincode'], message: 'Enter a 6-digit pincode' }]);

    const sets: string[] = [];
    const params: unknown[] = [];
    for (const [key, value] of Object.entries(body)) {
      if (value === undefined) continue;
      params.push(value === '' ? null : value);
      sets.push(`${COLUMNS[key]} = $${params.length}`);
    }
    if (sets.length === 0) return res.json({ data: { updated: false } });
    params.push(req.auth!.companyId);
    const { rows } = await pool.query(
      `update companies set ${sets.join(', ')} where id = $${params.length} returning ${COMPANY_SELECT}`,
      params,
    );

    await writeAudit({
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'update',
      entity: 'company',
      entityId: req.auth!.companyId,
      meta: { fields: Object.keys(body) },
    });
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// --- Financial years ---------------------------------------------------------

companyRouter.get('/financial-years', requirePermission('settings', 'view'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select id, label, start_date, end_date, is_current
         from financial_years where company_id = $1 order by start_date desc`,
      [req.auth!.companyId],
    );
    res.json({ data: rows });
  } catch (error) {
    next(error);
  }
});

const fySchema = z.object({
  label: z.string().trim().min(4).max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isCurrent: z.boolean().default(false),
});

companyRouter.post('/financial-years', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = fySchema.parse(req.body);
    if (body.endDate <= body.startDate) throw new z.ZodError([{ code: 'custom', path: ['endDate'], message: 'End date must be after start date' }]);

    const { rows } = await pool.query(
      `insert into financial_years (company_id, label, start_date, end_date, is_current)
       values ($1,$2,$3,$4,$5)
       on conflict (company_id, label) do update
         set start_date = excluded.start_date, end_date = excluded.end_date
       returning id, label, start_date, end_date, is_current`,
      [req.auth!.companyId, body.label, body.startDate, body.endDate, body.isCurrent],
    );
    if (body.isCurrent) {
      await pool.query(`update financial_years set is_current = (id = $1) where company_id = $2`, [
        rows[0].id,
        req.auth!.companyId,
      ]);
    }
    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

companyRouter.patch('/financial-years/:id/current', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const exists = await pool.query(`select 1 from financial_years where id = $1 and company_id = $2`, [
      id,
      req.auth!.companyId,
    ]);
    if (exists.rowCount === 0) throw notFound('Financial year not found');
    await pool.query(`update financial_years set is_current = (id = $1) where company_id = $2`, [
      id,
      req.auth!.companyId,
    ]);
    res.json({ data: { id, current: true } });
  } catch (error) {
    next(error);
  }
});
