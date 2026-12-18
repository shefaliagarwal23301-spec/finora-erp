import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { MOBILE_REGEX } from '../lib/validation.js';

export const profileRouter = Router();
profileRouter.use(authenticate);

profileRouter.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select user_id, email, full_name, mobile, avatar_url, created_at, updated_at from profiles where user_id = $1`,
      [req.auth!.userId],
    );
    const profile = rows[0] ?? {
      user_id: req.auth!.userId,
      email: req.auth!.email,
      full_name: req.auth!.fullName,
      mobile: null,
      avatar_url: null,
    };
    res.json({
      data: {
        id: profile.user_id,
        email: profile.email,
        fullName: profile.full_name,
        mobile: profile.mobile,
        avatarUrl: profile.avatar_url ?? null,
      },
    });
  } catch (error) {
    next(error);
  }
});

profileRouter.patch('/', async (req, res, next) => {
  try {
    const body = z
      .object({
        fullName: z.string().trim().min(2).max(150).optional(),
        mobile: z.string().trim().optional(),
        avatarUrl: z
          .string()
          .trim()
          .max(500_000, 'Profile image is too large (keep under 350 KB)')
          .refine(
            (v) => !v || v.startsWith('data:image/') || v.startsWith('https://') || v.startsWith('http://'),
            'Profile picture must be an image file or URL',
          )
          .optional()
          .nullable(),
      })
      .parse(req.body);
    if (body.mobile && !MOBILE_REGEX.test(body.mobile)) {
      throw new z.ZodError([{ code: 'custom', path: ['mobile'], message: 'Enter a 10-digit mobile number' }]);
    }

    const { rows } = await pool.query(
      `insert into profiles (user_id, email, full_name, mobile, avatar_url, updated_at)
       values ($1,$2,$3,$4,$5, now())
       on conflict (user_id) do update
         set full_name = coalesce(excluded.full_name, profiles.full_name),
             mobile = coalesce(excluded.mobile, profiles.mobile),
             avatar_url = case when $6::boolean then excluded.avatar_url else profiles.avatar_url end,
             updated_at = now()
       returning user_id, email, full_name, mobile, avatar_url`,
      [
        req.auth!.userId,
        req.auth!.email,
        body.fullName ?? req.auth!.fullName,
        body.mobile === undefined ? null : body.mobile || null,
        body.avatarUrl ?? null,
        body.avatarUrl !== undefined,
      ],
    );

    if (body.fullName) {
      await pool.query(`update company_members set full_name = $1 where user_id = $2`, [
        body.fullName,
        req.auth!.userId,
      ]);
    }

    res.json({
      data: {
        id: rows[0].user_id,
        email: rows[0].email,
        fullName: rows[0].full_name,
        mobile: rows[0].mobile,
        avatarUrl: rows[0].avatar_url ?? null,
      },
    });
  } catch (error) {
    next(error);
  }
});
