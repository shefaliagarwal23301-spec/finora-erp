import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import type { Decimal } from 'decimal.js';
import { D, money, moneyNum } from '../lib/money.js';
import { createJournalEntry, lockCompany } from '../lib/journal.js';

export const bankingRouter = Router();
bankingRouter.use(authenticate);

/** Ledger balance of one GL account (posted lines only). */
async function ledgerBalance(companyId: string, glAccountId: string | null, asOf?: string): Promise<Decimal> {
  if (!glAccountId) return new D(0);
  const params: unknown[] = [companyId, glAccountId];
  let dateClause = '';
  if (asOf) {
    params.push(asOf);
    dateClause = ` and e.entry_date <= $${params.length}`;
  }
  const { rows } = await pool.query(
    `select coalesce(sum(l.debit - l.credit), 0) as balance
       from journal_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.company_id = $1 and l.account_id = $2
        and e.status in ('posted','reversed')${dateClause}`,
    params,
  );
  return new D(rows[0].balance);
}

// -------------------------------------------------------------- bank accounts
bankingRouter.get('/bank-accounts', async (req, res, next) => {
  try {
    const companyId = req.auth!.companyId;
    const { rows } = await pool.query(
      `select b.id, b.name, b.type, b.gl_account_id, b.opening_balance, b.is_active, b.created_at,
              a.code as gl_code, a.name as gl_name
         from bank_accounts b left join accounts a on a.id = b.gl_account_id
        where b.company_id = $1 order by b.created_at asc`,
      [companyId],
    );
    const data = [];
    for (const r of rows) {
      const balance = await ledgerBalance(companyId, r.gl_account_id);
      data.push({
        id: r.id,
        name: r.name,
        type: r.type,
        glAccountId: r.gl_account_id,
        glCode: r.gl_code,
        glName: r.gl_name,
        openingBalance: moneyNum(r.opening_balance),
        balance: moneyNum(balance),
        isActive: r.is_active,
      });
    }
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

const bankSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(150),
  type: z.enum(['bank', 'cash']).default('bank'),
  glAccountId: z.string().uuid().optional().nullable(),
  openingBalance: z.coerce.number().finite().min(0).max(9_999_999_999).default(0),
});

bankingRouter.post('/bank-accounts', requirePermission('banking', 'create'), async (req, res, next) => {
  try {
    const body = bankSchema.parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      let glId = body.glAccountId ?? null;

      if (glId) {
        const owned = await client.query(
          `select 1 from accounts where id = $1 and company_id = $2 and type = 'asset'`,
          [glId, auth.companyId],
        );
        if (owned.rowCount === 0) throw badRequest('Pick an asset account from your chart of accounts');
      } else {
        // Create a dedicated ledger account (codes 1020, 1030, ...).
        const codeRow = await client.query(
          `select coalesce(max(code::int), 1010) + 10 as next_code from accounts
            where company_id = $1 and code ~ '^1[0-9]{3}$' and code::int < 1100`,
          [auth.companyId],
        );
        let code = String(codeRow.rows[0].next_code);
        while (true) {
          const clash = await client.query(`select 1 from accounts where company_id = $1 and code = $2`, [auth.companyId, code]);
          if (clash.rowCount === 0) break;
          code = String(Number(code) + 10);
        }
        const gl = await client.query(
          `insert into accounts (company_id, code, name, type, subtype, normal_balance, is_system, is_active)
           values ($1,$2,$3,'asset','current','debit',false,true) returning id`,
          [auth.companyId, code, `${body.name} (${body.type === 'cash' ? 'Cash' : 'Bank'})`],
        );
        glId = gl.rows[0].id;
      }

      const bank = await client.query(
        `insert into bank_accounts (company_id, name, type, gl_account_id, opening_balance)
         values ($1,$2,$3,$4,$5) returning id, name, type, gl_account_id, opening_balance`,
        [auth.companyId, body.name, body.type, glId, money(body.openingBalance)],
      );

      // Post the opening balance so the ledger matches the bank balance.
      if (body.openingBalance > 0) {
        const capital = await client.query(
          `select id from accounts where company_id = $1 and code = '3000' limit 1`,
          [auth.companyId],
        );
        if (capital.rowCount === 0) throw badRequest('The Capital account (3000) is missing');
        const date = new Date().toISOString().slice(0, 10);
        const entry = await createJournalEntry(client, {
          companyId: auth.companyId,
          date,
          memo: `Opening balance for ${body.name}`,
          lines: [
            { accountId: glId!, debit: money(body.openingBalance), description: 'Opening balance' },
            { accountId: capital.rows[0].id, credit: money(body.openingBalance), description: 'Opening capital' },
          ],
          source: 'opening',
          sourceId: bank.rows[0].id,
          userId: auth.userId,
          draft: false,
        });
        await writeAudit({
          companyId: auth.companyId,
          userId: auth.userId,
          userEmail: auth.email,
          action: 'post',
          entity: 'bank_account',
          entityId: bank.rows[0].id,
          meta: { entryNo: entry.entryNo, openingBalance: money(body.openingBalance) },
          client,
        });
      }

      return bank.rows[0];
    });

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

bankingRouter.patch('/bank-accounts/:id', requirePermission('banking', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = bankSchema.partial().omit({ openingBalance: true }).extend({ isActive: z.boolean().optional() }).parse(req.body);
    const auth = req.auth!;
    const { rows } = await pool.query(
      `update bank_accounts set name = coalesce($1, name), type = coalesce($2, type),
         gl_account_id = coalesce($3, gl_account_id), is_active = coalesce($4, is_active), updated_at = now()
       where id = $5 and company_id = $6
       returning id, name, type, gl_account_id, is_active`,
      [body.name ?? null, body.type ?? null, body.glAccountId ?? null, body.isActive ?? null, id, auth.companyId],
    );
    if (rows.length === 0) throw notFound('Bank account not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------- bank transactions
bankingRouter.get('/bank-transactions', async (req, res, next) => {
  try {
    const q = z
      .object({
        bankAccountId: z.string().uuid().optional(),
        status: z.enum(['unreconciled', 'reconciled']).optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(200).default(50),
      })
      .parse(req.query);
    const params: unknown[] = [req.auth!.companyId];
    let where = 't.company_id = $1';
    if (q.bankAccountId) {
      params.push(q.bankAccountId);
      where += ` and t.bank_account_id = $${params.length}`;
    }
    if (q.status) {
      params.push(q.status);
      where += ` and t.status = $${params.length}`;
    }
    if (q.from) {
      params.push(q.from);
      where += ` and t.txn_date >= $${params.length}`;
    }
    if (q.to) {
      params.push(q.to);
      where += ` and t.txn_date <= $${params.length}`;
    }

    const count = await pool.query(`select count(*)::int as total from bank_transactions t where ${where}`, params);
    params.push(q.pageSize, (q.page - 1) * q.pageSize);
    const { rows } = await pool.query(
      `select t.id, t.bank_account_id, t.txn_date, t.description, t.debit, t.credit, t.reference,
              t.status, t.reconciliation_id, t.created_at
         from bank_transactions t where ${where}
        order by t.txn_date desc, t.created_at desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );

    res.json({
      data: rows.map((r) => ({
        ...r,
        debit: moneyNum(r.debit),
        credit: moneyNum(r.credit),
      })),
      pagination: { page: q.page, pageSize: q.pageSize, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});

const txnSchema = z
  .object({
    bankAccountId: z.string().uuid(),
    txnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    description: z.string().trim().min(1).max(300),
    debit: z.coerce.number().finite().min(0).default(0),
    credit: z.coerce.number().finite().min(0).default(0),
    reference: z.string().trim().max(100).default(''),
  })
  .refine((v) => (v.debit > 0) !== (v.credit > 0), 'Enter either a debit or a credit, not both');

async function importHash(value: { date: string; description: string; debit: string; credit: string; reference: string }) {
  return createHash('sha256')
    .update(`${value.date}|${value.description}|${value.debit}|${value.credit}|${value.reference}`)
    .digest('hex');
}

bankingRouter.post('/bank-transactions', requirePermission('banking', 'create'), async (req, res, next) => {
  try {
    const body = txnSchema.parse(req.body);
    const auth = req.auth!;
    const bank = await pool.query(`select 1 from bank_accounts where id = $1 and company_id = $2`, [
      body.bankAccountId,
      auth.companyId,
    ]);
    if (bank.rowCount === 0) throw badRequest('Choose one of your bank accounts');

    const hash = await importHash({
      date: body.txnDate,
      description: body.description,
      debit: money(body.debit),
      credit: money(body.credit),
      reference: body.reference,
    });
    const { rows } = await pool.query(
      `insert into bank_transactions
         (company_id, bank_account_id, txn_date, description, debit, credit, reference, import_hash)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning id, txn_date, description, debit, credit, reference, status`,
      [auth.companyId, body.bankAccountId, body.txnDate, body.description, money(body.debit), money(body.credit), body.reference, hash],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'bank_transaction',
      entityId: rows[0].id,
      meta: { bankAccountId: body.bankAccountId, debit: body.debit, credit: body.credit },
    });
    res.status(201).json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

function parseDate(value: string): string | null {
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const dmy = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return null;
}

bankingRouter.post('/bank-transactions/import', requirePermission('banking', 'create'), async (req, res, next) => {
  try {
    const body = z
      .object({
        bankAccountId: z.string().uuid(),
        csv: z.string().min(5).max(2_000_000),
        preview: z.boolean().default(false),
      })
      .parse(req.body);
    const auth = req.auth!;
    const bank = await pool.query(`select 1 from bank_accounts where id = $1 and company_id = $2`, [
      body.bankAccountId,
      auth.companyId,
    ]);
    if (bank.rowCount === 0) throw badRequest('Choose one of your bank accounts');

    const lines = body.csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const header = lines[0].toLowerCase();
    const hasHeader = /date/.test(header) && /description/.test(header);
    const rows = hasHeader ? lines.slice(1) : lines;
    const startLine = hasHeader ? 2 : 1;

    const valid: { line: number; date: string; description: string; debit: string; credit: string; reference: string }[] = [];
    const errors: { line: number; message: string }[] = [];
    const duplicates: { line: number; message: string }[] = [];
    const seen = new Set<string>();

    rows.forEach((raw, index) => {
      const lineNo = startLine + index;
      // Simple CSV split with quoted-field support for commas.
      const cells = raw.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()) ?? [];
      const [dateCell, description = '', debitCell = '', creditCell = '', reference = ''] = cells;
      const date = parseDate(dateCell ?? '');
      if (!date) return errors.push({ line: lineNo, message: 'Date must be YYYY-MM-DD or DD/MM/YYYY' });
      const debit = Number((debitCell ?? '').replace(/[^0-9.-]/g, '') || 0);
      const credit = Number((creditCell ?? '').replace(/[^0-9.-]/g, '') || 0);
      if (!Number.isFinite(debit) || !Number.isFinite(credit)) {
        return errors.push({ line: lineNo, message: 'Debit and credit must be numbers' });
      }
      if ((debit > 0) === (credit > 0)) {
        return errors.push({ line: lineNo, message: 'Enter either a debit or a credit' });
      }
      const hash = createHash('sha256')
        .update(`${date}|${description}|${money(debit)}|${money(credit)}|${reference}`)
        .digest('hex');
      if (seen.has(hash)) {
        return duplicates.push({ line: lineNo, message: 'Repeated row in this file' });
      }
      seen.add(hash);
      valid.push({ line: lineNo, date, description, debit: money(debit), credit: money(credit), reference });
    });

    // Rows already in the database are duplicates.
    const known = await pool.query(
      `select import_hash from bank_transactions where company_id = $1 and bank_account_id = $2 and import_hash is not null`,
      [auth.companyId, body.bankAccountId],
    );
    const knownSet = new Set(known.rows.map((r) => r.import_hash));
    const fresh: typeof valid = [];
    for (const row of valid) {
      const hash = await importHash({ date: row.date, description: row.description, debit: row.debit, credit: row.credit, reference: row.reference });
      if (knownSet.has(hash)) duplicates.push({ line: row.line, message: 'Already imported' });
      else fresh.push(row);
    }

    if (body.preview) {
      return res.json({ data: { valid: fresh, errors, duplicates, total: rows.length } });
    }
    if (fresh.length === 0) throw badRequest('No new rows to import');

    await withTransaction(async (client) => {
      for (const row of fresh) {
        const hash = await importHash(row);
        await client.query(
          `insert into bank_transactions
             (company_id, bank_account_id, txn_date, description, debit, credit, reference, import_hash)
           values ($1,$2,$3,$4,$5,$6,$7,$8)
           on conflict (company_id, bank_account_id, import_hash) where import_hash is not null do nothing`,
          [auth.companyId, body.bankAccountId, row.date, row.description, row.debit, row.credit, row.reference, hash],
        );
      }
      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'create',
        entity: 'bank_transaction',
        entityId: body.bankAccountId,
        meta: { imported: fresh.length, skipped: duplicates.length, errors: errors.length },
        client,
      });
    });

    res.status(201).json({ data: { imported: fresh.length, skipped: duplicates.length, errors } });
  } catch (error) {
    next(error);
  }
});

/** Transfer between own accounts: one balanced journal entry. */
bankingRouter.post('/transfers', requirePermission('banking', 'create'), async (req, res, next) => {
  try {
    const body = z
      .object({
        fromBankAccountId: z.string().uuid(),
        toBankAccountId: z.string().uuid(),
        amount: z.coerce.number().finite().positive('Enter an amount'),
        transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().trim().max(300).default(''),
      })
      .parse(req.body);
    if (body.fromBankAccountId === body.toBankAccountId) throw badRequest('Pick two different accounts');
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const accounts = await client.query(
        `select id, gl_account_id from bank_accounts where company_id = $1 and id = any($2::uuid[])`,
        [auth.companyId, [body.fromBankAccountId, body.toBankAccountId]],
      );
      if (accounts.rowCount !== 2) throw badRequest('One of the bank accounts was not found');
      const from = accounts.rows.find((r) => r.id === body.fromBankAccountId)!;
      const to = accounts.rows.find((r) => r.id === body.toBankAccountId)!;
      if (!from.gl_account_id || !to.gl_account_id) throw badRequest('Both accounts need a linked ledger account');

      const entry = await createJournalEntry(client, {
        companyId: auth.companyId,
        date: body.transferDate,
        memo: body.description || 'Bank transfer',
        lines: [
          { accountId: to.gl_account_id, debit: money(body.amount), description: 'Transfer in' },
          { accountId: from.gl_account_id, credit: money(body.amount), description: 'Transfer out' },
        ],
        source: 'transfer',
        sourceId: null,
        userId: auth.userId,
        draft: false,
      });

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'post',
        entity: 'bank_transfer',
        entityId: entry.id,
        meta: { amount: money(body.amount), entryNo: entry.entryNo },
        client,
      });
      return { journalEntryId: entry.id, entryNo: entry.entryNo };
    });

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------------------------ reconciliation
bankingRouter.get('/reconciliations', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `select r.id, r.bank_account_id, b.name as bank_account_name, r.statement_date,
              r.status, r.opening_balance, r.closing_balance, r.book_balance, r.difference,
              r.finalized_at, r.created_at
         from reconciliations r join bank_accounts b on b.id = r.bank_account_id
        where r.company_id = $1 order by r.statement_date desc`,
      [req.auth!.companyId],
    );
    res.json({
      data: rows.map((r) => ({
        ...r,
        closingBalance: moneyNum(r.closing_balance),
        bookBalance: moneyNum(r.book_balance),
        difference: moneyNum(r.difference),
      })),
    });
  } catch (error) {
    next(error);
  }
});

bankingRouter.post('/reconciliations', requirePermission('banking', 'create'), async (req, res, next) => {
  try {
    const body = z
      .object({
        bankAccountId: z.string().uuid(),
        statementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        closingBalance: z.coerce.number().finite(),
      })
      .parse(req.body);
    const auth = req.auth!;

    const bank = await pool.query(`select id, gl_account_id from bank_accounts where id = $1 and company_id = $2`, [
      body.bankAccountId,
      auth.companyId,
    ]);
    if (bank.rowCount === 0) throw badRequest('Choose one of your bank accounts');

    const book = await ledgerBalance(auth.companyId, bank.rows[0].gl_account_id, body.statementDate);
    const difference = new D(body.closingBalance).minus(book).toDecimalPlaces(2);

    const { rows } = await pool.query(
      `insert into reconciliations
         (company_id, bank_account_id, statement_date, status, opening_balance, closing_balance, book_balance, difference)
       values ($1,$2,$3,'in_progress',0,$4,$5,$6)
       returning id, statement_date, status, closing_balance, book_balance, difference`,
      [auth.companyId, body.bankAccountId, body.statementDate, money(body.closingBalance), book.toFixed(2), difference.toFixed(2)],
    );

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'reconciliation',
      entityId: rows[0].id,
      meta: { closingBalance: money(body.closingBalance), bookBalance: book.toFixed(2) },
    });

    res.status(201).json({ data: { ...rows[0], closingBalance: moneyNum(rows[0].closing_balance), bookBalance: moneyNum(rows[0].book_balance), difference: moneyNum(rows[0].difference) } });
  } catch (error) {
    next(error);
  }
});

bankingRouter.get('/reconciliations/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const companyId = req.auth!.companyId;
    const rec = await pool.query(
      `select r.*, b.name as bank_account_name, b.gl_account_id
         from reconciliations r join bank_accounts b on b.id = r.bank_account_id
        where r.id = $1 and r.company_id = $2`,
      [id, companyId],
    );
    if (rec.rowCount === 0) throw notFound('Reconciliation not found');
    const r = rec.rows[0];

    const txns = await pool.query(
      `select id, txn_date, description, debit, credit, reference, status
         from bank_transactions
        where reconciliation_id = $1 or (company_id = $2 and bank_account_id = $3 and status = 'unreconciled')
        order by txn_date asc`,
      [id, companyId, r.bank_account_id],
    );

    const ledger = await pool.query(
      `select e.id as entry_id, e.entry_no, e.entry_date, l.debit, l.credit, l.description
         from journal_lines l join journal_entries e on e.id = l.journal_entry_id
        where l.company_id = $1 and l.account_id = $2 and e.status in ('posted','reversed')
          and e.entry_date <= $3
        order by e.entry_date desc`,
      [companyId, r.gl_account_id, r.statement_date],
    );

    res.json({
      data: {
        id: r.id,
        bankAccountId: r.bank_account_id,
        bankAccountName: r.bank_account_name,
        statementDate: r.statement_date,
        status: r.status,
        closingBalance: moneyNum(r.closing_balance),
        bookBalance: moneyNum(r.book_balance),
        difference: moneyNum(r.difference),
        finalizedAt: r.finalized_at,
        transactions: txns.rows.map((t) => ({ ...t, debit: moneyNum(t.debit), credit: moneyNum(t.credit) })),
        ledger: ledger.rows.map((l) => ({ ...l, debit: moneyNum(l.debit), credit: moneyNum(l.credit) })),
      },
    });
  } catch (error) {
    next(error);
  }
});

/** Tick a bank transaction as matched. */
bankingRouter.post('/reconciliations/:id/match', requirePermission('banking', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z.object({ transactionId: z.string().uuid(), matched: z.boolean().default(true) }).parse(req.body);
    const auth = req.auth!;

    const rec = await pool.query(
      `select id, status from reconciliations where id = $1 and company_id = $2`,
      [id, auth.companyId],
    );
    if (rec.rowCount === 0) throw notFound('Reconciliation not found');
    if (rec.rows[0].status === 'completed') throw conflict('This reconciliation is finalized and locked');

    const { rows } = await pool.query(
      `update bank_transactions
          set status = $1, reconciliation_id = $2
        where id = $3 and company_id = $4
        returning id, status`,
      [body.matched ? 'reconciled' : 'unreconciled', body.matched ? id : null, body.transactionId, auth.companyId],
    );
    if (rows.length === 0) throw notFound('Bank transaction not found');
    res.json({ data: rows[0] });
  } catch (error) {
    next(error);
  }
});

bankingRouter.post('/reconciliations/:id/finalize', requirePermission('banking', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      const rec = await client.query(
        `select r.*, b.gl_account_id from reconciliations r join bank_accounts b on b.id = r.bank_account_id
          where r.id = $1 and r.company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (rec.rowCount === 0) throw notFound('Reconciliation not found');
      if (rec.rows[0].status === 'completed') throw conflict('This reconciliation is already finalized');

      const book = await ledgerBalance(auth.companyId, rec.rows[0].gl_account_id, rec.rows[0].statement_date);
      const difference = new D(rec.rows[0].closing_balance).minus(book).toDecimalPlaces(2);
      if (!difference.isZero()) {
        throw badRequest(
          `The difference must be zero before you finalize. Difference is ${difference.toFixed(2)}.`,
        );
      }

      await client.query(
        `update reconciliations set status = 'completed', book_balance = $1, difference = 0,
           finalized_at = now(), finalized_by = $2, updated_at = now()
         where id = $3 and company_id = $4`,
        [book.toFixed(2), auth.userId, id, auth.companyId],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'approve',
        entity: 'reconciliation',
        entityId: id,
        meta: { statementDate: rec.rows[0].statement_date, bookBalance: book.toFixed(2) },
        client,
      });

      return { id, status: 'completed', bookBalance: moneyNum(book) };
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

// ----------------------------------------------------------------- cash flow
bankingRouter.get('/cash-flow', async (req, res, next) => {
  try {
    const auth = req.auth!;
    const q = z
      .object({ months: z.coerce.number().int().min(3).max(12).default(6) })
      .parse(req.query);

    const monthly = await pool.query(
      `select to_char(e.entry_date, 'YYYY-MM') as month,
              sum(l.debit - l.credit) as net
         from journal_lines l
         join journal_entries e on e.id = l.journal_entry_id
         join bank_accounts b on b.gl_account_id = l.account_id
        where l.company_id = $1 and b.company_id = $1 and e.status in ('posted','reversed')
          and e.entry_date >= (date_trunc('month', current_date) - ($2 || ' months')::interval)
        group by 1 order by 1 asc`,
      [auth.companyId, String(q.months - 1)],
    );

    const inflowOutflow = await pool.query(
      `select to_char(e.entry_date, 'YYYY-MM') as month,
              sum(case when l.debit > 0 then l.debit else 0 end) as inflow,
              sum(case when l.credit > 0 then l.credit else 0 end) as outflow
         from journal_lines l
         join journal_entries e on e.id = l.journal_entry_id
         join bank_accounts b on b.gl_account_id = l.account_id
        where l.company_id = $1 and b.company_id = $1 and e.status in ('posted','reversed')
          and e.entry_date >= (date_trunc('month', current_date) - ($2 || ' months')::interval)
        group by 1 order by 1 asc`,
      [auth.companyId, String(q.months - 1)],
    );

    const flow = new Map<string, { month: string; inflow: number; outflow: number; net: number }>();
    for (let i = q.months - 1; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      flow.set(key, { month: key, inflow: 0, outflow: 0, net: 0 });
    }
    for (const r of inflowOutflow.rows) {
      const inflow = moneyNum(r.inflow);
      const outflow = moneyNum(r.outflow);
      flow.set(r.month, { month: r.month, inflow, outflow, net: moneyNum(new D(inflow).minus(outflow)) });
    }

    const upcoming = await pool.query(
      `select
          coalesce(sum(case when i.type = 'sales' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 30), 0) as ar30,
          coalesce(sum(case when i.type = 'sales' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 60), 0) as ar60,
          coalesce(sum(case when i.type = 'sales' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 90), 0) as ar90,
          coalesce(sum(case when i.type = 'purchase' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 30), 0) as ap30,
          coalesce(sum(case when i.type = 'purchase' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 60), 0) as ap60,
          coalesce(sum(case when i.type = 'purchase' then i.total - i.amount_paid else 0 end) filter (where coalesce(i.due_date, i.issue_date) <= current_date + 90), 0) as ap90
         from invoices i
        where i.company_id = $1 and i.status not in ('draft','cancelled') and i.total > i.amount_paid
          and coalesce(i.due_date, i.issue_date) <= current_date + 90`,
      [auth.companyId],
    );

    const banks = await pool.query(
      `select id, gl_account_id from bank_accounts where company_id = $1 and is_active = true`,
      [auth.companyId],
    );
    let cash = new D(0);
    for (const b of banks.rows) cash = cash.plus(await ledgerBalance(auth.companyId, b.gl_account_id));

    const series = [...flow.values()];
    let projected = cash;
    const projection = series.map((row) => {
      projected = projected.plus(row.net);
      return { month: row.month, projected: moneyNum(projected) };
    });

    res.json({
      data: {
        cashBalance: moneyNum(cash),
        series,
        projection,
        upcoming: {
          receivable30: moneyNum(upcoming.rows[0].ar30),
          receivable60: moneyNum(upcoming.rows[0].ar60),
          receivable90: moneyNum(upcoming.rows[0].ar90),
          payable30: moneyNum(upcoming.rows[0].ap30),
          payable60: moneyNum(upcoming.rows[0].ap60),
          payable90: moneyNum(upcoming.rows[0].ap90),
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// ------------------------------------------------------------ payment tracking
bankingRouter.get('/payments', async (req, res, next) => {
  try {
    const q = z
      .object({
        type: z.enum(['receipt', 'payment']).optional(),
        status: z.enum(['pending', 'cleared']).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(50),
      })
      .parse(req.query);
    const params: unknown[] = [req.auth!.companyId];
    let where = 'p.company_id = $1';
    if (q.type) {
      params.push(q.type);
      where += ` and p.type = $${params.length}`;
    }
    if (q.status) {
      params.push(q.status);
      where += ` and p.status = $${params.length}`;
    }
    const count = await pool.query(`select count(*)::int as total from payments p where ${where}`, params);
    params.push(q.pageSize, (q.page - 1) * q.pageSize);
    const { rows } = await pool.query(
      `select p.id, p.type, p.payment_date, p.amount, p.method, p.reference, p.status,
              p.invoice_id, i.invoice_no, p.expense_id, b.name as bank_account_name
         from payments p
         left join invoices i on i.id = p.invoice_id
         left join bank_accounts b on b.id = p.bank_account_id
        where ${where}
        order by p.payment_date desc, p.created_at desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );
    res.json({
      data: rows.map((r) => ({ ...r, amount: moneyNum(r.amount), invoiceNo: r.invoice_no, bankAccountName: r.bank_account_name })),
      pagination: { page: q.page, pageSize: q.pageSize, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});
