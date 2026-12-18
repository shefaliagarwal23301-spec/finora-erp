import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest } from '../lib/errors.js';

export const onboardingRouter = Router();
onboardingRouter.use(authenticate);

onboardingRouter.get('/', async (req, res, next) => {
  try {
    const companyId = req.auth!.companyId;
    const [company, accounts, years, banks] = await Promise.all([
      pool.query(
        `select id, name, legal_name, business_type, pan, gstin, official_email, mobile,
                address_line1, city, state, pincode, base_currency, date_format, fy_start_month,
                onboarding_status, onboarding_data
           from companies where id = $1`,
        [companyId],
      ),
      pool.query(
        `select id, code, name, type, subtype from accounts where company_id = $1 order by code asc`,
        [companyId],
      ),
      pool.query(
        `select id, label, start_date, end_date, is_current from financial_years
          where company_id = $1 order by start_date desc`,
        [companyId],
      ),
      pool.query(
        `select id, name, type, gl_account_id, opening_balance from bank_accounts where company_id = $1 order by created_at asc`,
        [companyId],
      ),
    ]);
    res.json({
      data: {
        company: company.rows[0],
        accounts: accounts.rows,
        financialYears: years.rows,
        bankAccounts: banks.rows,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Save wizard progress (resumable). Merges into companies.onboarding_data.
onboardingRouter.patch('/', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const { data } = z.object({ data: z.record(z.unknown()) }).parse(req.body);
    const { rows } = await pool.query(
      `update companies
          set onboarding_data = onboarding_data || $2::jsonb,
              onboarding_status = case when onboarding_status = 'completed' then 'completed' else 'in_progress' end
        where id = $1
        returning onboarding_status, onboarding_data`,
      [req.auth!.companyId, JSON.stringify(data)],
    );
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

const openingLineSchema = z.object({
  accountId: z.string().uuid(),
  debit: z.coerce.number().finite().min(0).max(9_999_999_999_999).default(0),
  credit: z.coerce.number().finite().min(0).max(9_999_999_999_999).default(0),
});

const finishSchema = z.object({
  openingBalances: z.array(openingLineSchema).default([]),
  bankAccounts: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(150),
        type: z.enum(['bank', 'cash']).default('bank'),
        openingBalance: z.coerce.number().finite().min(0).max(9_999_999_999_999).default(0),
        glAccountId: z.string().uuid().optional().nullable(),
      }),
    )
    .default([]),
});

const round2 = (n: number) => Math.round(n * 100) / 100;

onboardingRouter.post('/finish', requirePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const body = finishSchema.parse(req.body);
    const auth = req.auth!;

    const lines = body.openingBalances.filter((l) => l.debit > 0 || l.credit > 0);
    for (const line of lines) {
      if (line.debit > 0 && line.credit > 0) {
        throw badRequest('A line must have either a debit or a credit, not both');
      }
    }
    const totalDebit = round2(lines.reduce((s, l) => s + round2(l.debit), 0));
    const totalCredit = round2(lines.reduce((s, l) => s + round2(l.credit), 0));
    if (Math.abs(totalDebit - totalCredit) >= 0.005) {
      throw badRequest('Opening balances must balance: total debit must equal total credit', {
        totalDebit,
        totalCredit,
      });
    }

    const result = await withTransaction(async (client) => {
      // Every account must belong to this company.
      const ids = [...new Set(lines.map((l) => l.accountId))];
      if (ids.length > 0) {
        const owned = await client.query(
          `select count(*)::int as n from accounts where company_id = $1 and id = any($2::uuid[])`,
          [auth.companyId, ids],
        );
        if (owned.rows[0].n !== ids.length) throw badRequest('One or more accounts do not belong to your company');
      }

      let openingEntryId: string | null = null;
      if (totalDebit > 0) {
        const currentFy = await client.query(
          `select start_date from financial_years where company_id = $1 and is_current = true limit 1`,
          [auth.companyId],
        );
        const entryDate = currentFy.rows[0]?.start_date ?? new Date().toISOString().slice(0, 10);

        const nextNo = await client.query(
          `select coalesce(max(substring(entry_no from 4)::int), 0) + 1 as n
             from journal_entries where company_id = $1 and entry_no ~ '^JE-[0-9]+$'`,
          [auth.companyId],
        );
        const entryNo = `JE-${String(nextNo.rows[0].n).padStart(4, '0')}`;

        const entry = await client.query(
          `insert into journal_entries (company_id, entry_no, entry_date, memo, status, source, is_demo, created_by, posted_at)
           values ($1,$2,$3,'Opening balances','posted','opening',false,$4, now())
           returning id`,
          [auth.companyId, entryNo, entryDate, auth.userId],
        );
        openingEntryId = entry.rows[0].id;

        for (const line of lines) {
          await client.query(
            `insert into journal_lines (company_id, journal_entry_id, account_id, debit, credit, description)
             values ($1,$2,$3,$4,$5,'Opening balance')`,
            [auth.companyId, openingEntryId, line.accountId, round2(line.debit), round2(line.credit)],
          );
        }
      }

      for (const bank of body.bankAccounts) {
        await client.query(
          `insert into bank_accounts (company_id, name, type, gl_account_id, opening_balance, is_demo)
           values ($1,$2,$3,$4,$5,false)`,
          [auth.companyId, bank.name, bank.type, bank.glAccountId ?? null, round2(bank.openingBalance)],
        );
      }

      await client.query(`update companies set onboarding_status = 'completed' where id = $1`, [auth.companyId]);
      await client.query(`update company_members set onboarding = 'completed' where company_id = $1 and user_id = $2`, [
        auth.companyId,
        auth.userId,
      ]);

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'onboarding',
        entity: 'company',
        entityId: auth.companyId,
        meta: { openingEntryId, bankAccounts: body.bankAccounts.length, totalDebit, totalCredit },
        client,
      });

      return { openingEntryId, bankAccounts: body.bankAccounts.length };
    });

    res.status(201).json({ data: { ...result, onboardingStatus: 'completed' } });
  } catch (error) {
    next(error);
  }
});
