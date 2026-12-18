import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { D, money, moneyNum } from '../lib/money.js';
import { accountIdByCode, createJournalEntry, lockCompany } from '../lib/journal.js';
import { sendCsv } from '../lib/export.js';

export const invoicesRouter = Router();
invoicesRouter.use(authenticate);

const GST_RATES = [0, 5, 12, 18, 28] as const;

const lineSchema = z.object({
  description: z.string().trim().min(1, 'Add a line description').max(300),
  quantity: z.coerce.number().finite().min(0).max(1_000_000),
  rate: z.coerce.number().finite().min(0).max(9_999_999_999),
  gstRate: z.coerce.number().refine((v) => (GST_RATES as readonly number[]).includes(v), 'GST rate must be 0, 5, 12, 18 or 28'),
  accountId: z.string().uuid().optional().nullable(),
});

const invoiceSchema = z.object({
  type: z.enum(['sales', 'purchase']),
  contactId: z.string().uuid(),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(1000).default(''),
  lines: z.array(lineSchema).min(1, 'Add at least one line').max(100),
});

interface TaxResult {
  lines: {
    description: string;
    quantity: string;
    rate: string;
    gstRate: string;
    amount: string;
    cgst: string;
    sgst: string;
    igst: string;
    lineTotal: string;
    accountId: string | null;
  }[];
  subtotal: string;
  cgst: string;
  sgst: string;
  igst: string;
  taxAmount: string;
  total: string;
  interstate: boolean;
}

/** Server-side GST maths. Client totals are never trusted. */
function computeInvoice(
  input: z.infer<typeof invoiceSchema>,
  companyState: string | null,
  partyState: string | null,
): TaxResult {
  const interstate =
    Boolean(companyState?.trim()) && Boolean(partyState?.trim()) &&
    companyState!.trim().toLowerCase() !== partyState!.trim().toLowerCase();

  let subtotal = new D(0);
  let cgst = new D(0);
  let sgst = new D(0);
  let igst = new D(0);

  const lines = input.lines.map((line) => {
    const amount = new D(line.quantity).times(new D(line.rate)).toDecimalPlaces(2);
    const tax = amount.times(new D(line.gstRate).div(100)).toDecimalPlaces(2);
    const lineCgst = interstate ? new D(0) : tax.div(2).toDecimalPlaces(2);
    const lineSgst = interstate ? new D(0) : tax.minus(lineCgst).toDecimalPlaces(2);
    const lineIgst = interstate ? tax : new D(0);

    subtotal = subtotal.plus(amount);
    cgst = cgst.plus(lineCgst);
    sgst = sgst.plus(lineSgst);
    igst = igst.plus(lineIgst);

    return {
      description: line.description,
      quantity: money(line.quantity),
      rate: money(line.rate),
      gstRate: money(line.gstRate),
      amount: amount.toFixed(2),
      cgst: lineCgst.toFixed(2),
      sgst: lineSgst.toFixed(2),
      igst: lineIgst.toFixed(2),
      lineTotal: amount.plus(lineCgst).plus(lineSgst).plus(lineIgst).toFixed(2),
      accountId: line.accountId ?? null,
    };
  });

  const taxAmount = cgst.plus(sgst).plus(igst);
  return {
    lines,
    subtotal: subtotal.toFixed(2),
    cgst: cgst.toFixed(2),
    sgst: sgst.toFixed(2),
    igst: igst.toFixed(2),
    taxAmount: taxAmount.toFixed(2),
    total: subtotal.plus(taxAmount).toFixed(2),
    interstate,
  };
}

async function nextInvoiceNo(
  client: import('pg').PoolClient,
  companyId: string,
  type: 'sales' | 'purchase',
  year: string,
): Promise<string> {
  const prefix = type === 'sales' ? 'INV' : 'BILL';
  const { rows } = await client.query(
    `select count(*)::int as n from invoices where company_id = $1 and type = $2 and invoice_no like $3`,
    [companyId, type, `${prefix}-${year}-%`],
  );
  return `${prefix}-${year}-${String(rows[0].n + 1).padStart(4, '0')}`;
}

function displayStatus(row: { status: string; due_date: string | null; total: unknown; amount_paid: unknown }) {
  if (['sent', 'partially_paid'].includes(row.status) && row.due_date && row.due_date < new Date().toISOString().slice(0, 10)) {
    return 'overdue';
  }
  return row.status;
}

function mapInvoice(r: Record<string, unknown>) {
  return {
    id: r.id,
    invoiceNo: r.invoice_no,
    type: r.type,
    status: displayStatus(r as { status: string; due_date: string | null; total: unknown; amount_paid: unknown }),
    storedStatus: r.status,
    contactId: r.contact_id,
    partyName: r.party_name,
    partyState: r.party_state,
    issueDate: r.issue_date,
    dueDate: r.due_date,
    subtotal: moneyNum(String(r.subtotal ?? 0)),
    cgst: moneyNum(String(r.cgst ?? 0)),
    sgst: moneyNum(String(r.sgst ?? 0)),
    igst: moneyNum(String(r.igst ?? 0)),
    taxAmount: moneyNum(String(r.tax_amount ?? 0)),
    total: moneyNum(String(r.total ?? 0)),
    amountPaid: moneyNum(String(r.amount_paid ?? 0)),
    outstanding: moneyNum(new D(String(r.total ?? 0)).minus(new D(String(r.amount_paid ?? 0)))),
    journalEntryId: r.journal_entry_id,
    notes: r.notes,
    createdAt: r.created_at,
  };
}

const INVOICE_SELECT = `i.id, i.invoice_no, i.type, i.status, i.contact_id, c.name as party_name,
  coalesce(i.party_state, c.state) as party_state, i.issue_date, i.due_date, i.subtotal,
  i.cgst, i.sgst, i.igst, i.tax_amount, i.total, i.amount_paid, i.journal_entry_id,
  i.notes, i.created_at`;

invoicesRouter.get('/', async (req, res, next) => {
  try {
    const q = z
      .object({
        type: z.enum(['sales', 'purchase']).optional(),
        status: z.enum(['draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled']).optional(),
        contactId: z.string().uuid().optional(),
        search: z.string().trim().max(100).optional(),
        dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);

    const params: unknown[] = [req.auth!.companyId];
    let where = 'i.company_id = $1';
    if (q.type) {
      params.push(q.type);
      where += ` and i.type = $${params.length}`;
    }
    if (q.status && q.status !== 'overdue') {
      params.push(q.status);
      where += ` and i.status = $${params.length}`;
    }
    if (q.status === 'overdue') {
      where += ` and i.status in ('sent','partially_paid') and i.due_date < current_date`;
    }
    if (q.contactId) {
      params.push(q.contactId);
      where += ` and i.contact_id = $${params.length}`;
    }
    if (q.dateFrom) {
      params.push(q.dateFrom);
      where += ` and i.issue_date >= $${params.length}`;
    }
    if (q.dateTo) {
      params.push(q.dateTo);
      where += ` and i.issue_date <= $${params.length}`;
    }
    if (q.search) {
      params.push(`%${q.search}%`);
      where += ` and (i.invoice_no ilike $${params.length} or c.name ilike $${params.length})`;
    }

    const count = await pool.query(
      `select count(*)::int as total from invoices i left join contacts c on c.id = i.contact_id where ${where}`,
      params,
    );
    params.push(q.pageSize, (q.page - 1) * q.pageSize);

    const { rows } = await pool.query(
      `select ${INVOICE_SELECT}
         from invoices i left join contacts c on c.id = i.contact_id
        where ${where}
        order by i.issue_date desc, i.created_at desc
        limit $${params.length - 1} offset $${params.length}`,
      params,
    );

    res.json({
      data: rows.map(mapInvoice),
      pagination: { page: q.page, pageSize: q.pageSize, total: count.rows[0].total },
    });
  } catch (error) {
    next(error);
  }
});

invoicesRouter.get('/aging', async (req, res, next) => {
  try {
    const q = z.object({ type: z.enum(['sales', 'purchase']).default('sales') }).parse(req.query);
    const { rows } = await pool.query(
      `select c.id, c.name,
              sum(i.total - i.amount_paid) as outstanding,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) <= 30 then i.total - i.amount_paid else 0 end) as b0_30,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 31 and 60 then i.total - i.amount_paid else 0 end) as b31_60,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 61 and 90 then i.total - i.amount_paid else 0 end) as b61_90,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) > 90 then i.total - i.amount_paid else 0 end) as b90_plus
         from invoices i join contacts c on c.id = i.contact_id
        where i.company_id = $1 and i.type = $2
          and i.status not in ('draft','cancelled') and i.total > i.amount_paid
        group by c.id, c.name
        order by outstanding desc`,
      [req.auth!.companyId, q.type],
    );

    const data = rows.map((r) => ({
      partyId: r.id,
      partyName: r.name,
      outstanding: moneyNum(r.outstanding),
      b0_30: moneyNum(r.b0_30),
      b31_60: moneyNum(r.b31_60),
      b61_90: moneyNum(r.b61_90),
      b90_plus: moneyNum(r.b90_plus),
    }));

    const totals = data.reduce(
      (acc, r) => ({
        outstanding: acc.outstanding + r.outstanding,
        b0_30: acc.b0_30 + r.b0_30,
        b31_60: acc.b31_60 + r.b31_60,
        b61_90: acc.b61_90 + r.b61_90,
        b90_plus: acc.b90_plus + r.b90_plus,
      }),
      { outstanding: 0, b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0 },
    );

    res.json({ data, totals, type: q.type });
  } catch (error) {
    next(error);
  }
});

invoicesRouter.get('/aging/export', requirePermission('reports', 'export'), async (req, res, next) => {
  try {
    const q = z.object({ type: z.enum(['sales', 'purchase']).default('sales') }).parse(req.query);
    const { rows } = await pool.query(
      `select c.name, sum(i.total - i.amount_paid) as outstanding,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) <= 30 then i.total - i.amount_paid else 0 end) as b0_30,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 31 and 60 then i.total - i.amount_paid else 0 end) as b31_60,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 61 and 90 then i.total - i.amount_paid else 0 end) as b61_90,
              sum(case when (current_date - coalesce(i.due_date, i.issue_date)) > 90 then i.total - i.amount_paid else 0 end) as b90_plus
         from invoices i join contacts c on c.id = i.contact_id
        where i.company_id = $1 and i.type = $2 and i.status not in ('draft','cancelled') and i.total > i.amount_paid
        group by c.name order by outstanding desc`,
      [req.auth!.companyId, q.type],
    );

    await writeAudit({
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'export',
      entity: q.type === 'sales' ? 'receivables' : 'payables',
      entityId: 'aging',
      meta: { format: 'csv' },
    });

    sendCsv(
      res,
      `${q.type === 'sales' ? 'receivables' : 'payables'}-aging.csv`,
      [
        { header: 'Party', key: 'name' },
        { header: 'Outstanding', key: 'outstanding' },
        { header: '0-30', key: 'b0_30' },
        { header: '31-60', key: 'b31_60' },
        { header: '61-90', key: 'b61_90' },
        { header: '90+', key: 'b90_plus' },
      ],
      rows.map((r) => ({
        name: r.name,
        outstanding: moneyNum(r.outstanding).toFixed(2),
        b0_30: moneyNum(r.b0_30).toFixed(2),
        b31_60: moneyNum(r.b31_60).toFixed(2),
        b61_90: moneyNum(r.b61_90).toFixed(2),
        b90_plus: moneyNum(r.b90_plus).toFixed(2),
      })),
    );
  } catch (error) {
    next(error);
  }
});

invoicesRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const companyId = req.auth!.companyId;
    const head = await pool.query(
      `select ${INVOICE_SELECT} from invoices i left join contacts c on c.id = i.contact_id
        where i.id = $1 and i.company_id = $2`,
      [id, companyId],
    );
    if (head.rowCount === 0) throw notFound('Invoice not found');

    const lines = await pool.query(
      `select id, description, quantity, rate, gst_rate, amount, cgst, sgst, igst, line_total, account_id, sort_order
         from invoice_lines where invoice_id = $1 and company_id = $2 order by sort_order, id`,
      [id, companyId],
    );

    res.json({
      data: {
        ...mapInvoice(head.rows[0]),
        lines: lines.rows.map((l) => ({
          id: l.id,
          description: l.description,
          quantity: moneyNum(l.quantity),
          rate: moneyNum(l.rate),
          gstRate: moneyNum(l.gst_rate),
          amount: moneyNum(l.amount),
          cgst: moneyNum(l.cgst),
          sgst: moneyNum(l.sgst),
          igst: moneyNum(l.igst),
          lineTotal: moneyNum(l.line_total),
          accountId: l.account_id,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

invoicesRouter.get('/:id/print', async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const companyId = req.auth!.companyId;
    const head = await pool.query(
      `select i.*, c.name as party_name, c.gstin as party_gstin, c.state as party_state,
              c.address as party_address, c.email as party_email, c.phone as party_phone
         from invoices i left join contacts c on c.id = i.contact_id
        where i.id = $1 and i.company_id = $2`,
      [id, companyId],
    );
    if (head.rowCount === 0) throw notFound('Invoice not found');
    const company = await pool.query(
      `select name, legal_name, gstin, pan, address_line1, city, state, pincode, official_email, mobile, logo_url
         from companies where id = $1`,
      [companyId],
    );
    const lines = await pool.query(
      `select description, quantity, rate, gst_rate, amount, cgst, sgst, igst, line_total
         from invoice_lines where invoice_id = $1 and company_id = $2 order by sort_order, id`,
      [id, companyId],
    );

    res.json({
      data: {
        invoice: mapInvoice(head.rows[0]),
        party: {
          name: head.rows[0].party_name,
          gstin: head.rows[0].party_gstin,
          state: head.rows[0].party_state,
          address: head.rows[0].party_address,
          email: head.rows[0].party_email,
          phone: head.rows[0].party_phone,
        },
        company: company.rows[0],
        lines: lines.rows.map((l) => ({ ...l, quantity: moneyNum(l.quantity), rate: moneyNum(l.rate), gst_rate: moneyNum(l.gst_rate), amount: moneyNum(l.amount), cgst: moneyNum(l.cgst), sgst: moneyNum(l.sgst), igst: moneyNum(l.igst), line_total: moneyNum(l.line_total) })),
        note: 'GST shown as calculation support only. This is not a filed return.',
      },
    });
  } catch (error) {
    next(error);
  }
});

async function buildInvoice(client: import('pg').PoolClient, companyId: string, body: z.infer<typeof invoiceSchema>) {
  const company = await client.query(`select state from companies where id = $1`, [companyId]);
  if (company.rowCount === 0) throw notFound('Company not found');
  const party = await client.query(`select id, state from contacts where id = $1 and company_id = $2`, [
    body.contactId,
    companyId,
  ]);
  if (party.rowCount === 0) throw badRequest('Select a valid party');

  const tax = computeInvoice(body, company.rows[0].state, party.rows[0].state);
  const year = body.issueDate.slice(0, 4);
  const invoiceNo = await nextInvoiceNo(client, companyId, body.type, year);

  const { rows } = await client.query(
    `insert into invoices
       (company_id, invoice_no, type, contact_id, issue_date, due_date, status, subtotal,
        tax_amount, cgst, sgst, igst, total, notes, party_state, place_of_supply, amount_paid)
     values ($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10,$11,$12,$13,$14,$14,0)
     returning id`,
    [
      companyId,
      invoiceNo,
      body.type,
      body.contactId,
      body.issueDate,
      body.dueDate ?? null,
      tax.subtotal,
      tax.taxAmount,
      tax.cgst,
      tax.sgst,
      tax.igst,
      tax.total,
      body.notes,
      party.rows[0].state,
    ],
  );
  const invoiceId = rows[0].id as string;

  for (const [index, line] of tax.lines.entries()) {
    await client.query(
      `insert into invoice_lines
         (company_id, invoice_id, account_id, description, quantity, rate, amount, gst_rate,
          cgst, sgst, igst, line_total, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        companyId,
        invoiceId,
        line.accountId,
        line.description,
        line.quantity,
        line.rate,
        line.amount,
        line.gstRate,
        line.cgst,
        line.sgst,
        line.igst,
        line.lineTotal,
        index,
      ],
    );
  }

  return { invoiceId, invoiceNo, tax };
}

invoicesRouter.post('/', requirePermission('invoices', 'create'), async (req, res, next) => {
  try {
    const body = invoiceSchema.parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      return buildInvoice(client, auth.companyId, body);
    });

    await writeAudit({
      companyId: auth.companyId,
      userId: auth.userId,
      userEmail: auth.email,
      action: 'create',
      entity: 'invoice',
      entityId: result.invoiceId,
      meta: { invoiceNo: result.invoiceNo, total: result.tax.total, type: body.type },
    });

    res.status(201).json({ data: { id: result.invoiceId, invoiceNo: result.invoiceNo, ...result.tax } });
  } catch (error) {
    next(error);
  }
});

invoicesRouter.patch('/:id', requirePermission('invoices', 'edit'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = invoiceSchema.parse(req.body);
    const auth = req.auth!;

    await withTransaction(async (client) => {
      const current = await client.query(
        `select id, status from invoices where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Invoice not found');
      if (current.rows[0].status !== 'draft') throw conflict('Only draft invoices can be edited');

      const company = await client.query(`select state from companies where id = $1`, [auth.companyId]);
      const party = await client.query(`select state from contacts where id = $1 and company_id = $2`, [
        body.contactId,
        auth.companyId,
      ]);
      if (party.rowCount === 0) throw badRequest('Select a valid party');
      const tax = computeInvoice(body, company.rows[0].state, party.rows[0].state);

      await client.query(`delete from invoice_lines where invoice_id = $1 and company_id = $2`, [id, auth.companyId]);
      await client.query(
        `update invoices set contact_id = $1, issue_date = $2, due_date = $3, subtotal = $4,
           tax_amount = $5, cgst = $6, sgst = $7, igst = $8, total = $9, notes = $10,
           party_state = $11, place_of_supply = $11, updated_at = now()
         where id = $12 and company_id = $13`,
        [
          body.contactId,
          body.issueDate,
          body.dueDate ?? null,
          tax.subtotal,
          tax.taxAmount,
          tax.cgst,
          tax.sgst,
          tax.igst,
          tax.total,
          body.notes,
          party.rows[0].state,
          id,
          auth.companyId,
        ],
      );
      for (const [index, line] of tax.lines.entries()) {
        await client.query(
          `insert into invoice_lines
             (company_id, invoice_id, account_id, description, quantity, rate, amount, gst_rate,
              cgst, sgst, igst, line_total, sort_order)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            auth.companyId,
            id,
            line.accountId,
            line.description,
            line.quantity,
            line.rate,
            line.amount,
            line.gstRate,
            line.cgst,
            line.sgst,
            line.igst,
            line.lineTotal,
            index,
          ],
        );
      }

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'update',
        entity: 'invoice',
        entityId: id,
        meta: { total: tax.total },
        client,
      });
    });

    res.json({ data: { id, updated: true } });
  } catch (error) {
    next(error);
  }
});

invoicesRouter.delete('/:id', requirePermission('invoices', 'delete'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    await withTransaction(async (client) => {
      const current = await client.query(
        `select id, status, invoice_no from invoices where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Invoice not found');
      if (current.rows[0].status !== 'draft') {
        throw conflict('Posted invoices cannot be deleted. Reverse the journal entry instead.');
      }
      await client.query(`delete from invoices where id = $1 and company_id = $2`, [id, auth.companyId]);
      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'delete',
        entity: 'invoice',
        entityId: id,
        meta: { invoiceNo: current.rows[0].invoice_no },
        client,
      });
    });

    res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

/** Post an invoice: create the balanced journal entry and link it. */
invoicesRouter.post('/:id/post', requirePermission('invoices', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const current = await client.query(
        `select * from invoices where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Invoice not found');
      const inv = current.rows[0];
      if (inv.status !== 'draft') throw conflict('This invoice is already posted');

      const lines = await client.query(
        `select account_id, amount from invoice_lines where invoice_id = $1 and company_id = $2 order by sort_order`,
        [id, auth.companyId],
      );

      const ar = await accountIdByCode(client, auth.companyId, '1100');
      const ap = await accountIdByCode(client, auth.companyId, '2000');
      const sales = await accountIdByCode(client, auth.companyId, '4000');
      const purchases = await accountIdByCode(client, auth.companyId, '5000');
      const gstOutput = await accountIdByCode(client, auth.companyId, '2100');
      const gstInput = await accountIdByCode(client, auth.companyId, '1300');

      const entryLines: { accountId: string; debit?: string; credit?: string; description: string }[] = [];

      if (inv.type === 'sales') {
        entryLines.push({ accountId: ar, debit: inv.total, description: `Receivable ${inv.invoice_no}` });
        entryLines.push({ accountId: sales, credit: inv.subtotal, description: `Sales ${inv.invoice_no}` });
        if (new D(inv.tax_amount).gt(0)) {
          entryLines.push({ accountId: gstOutput, credit: inv.tax_amount, description: `GST output ${inv.invoice_no}` });
        }
      } else {
        for (const line of lines.rows) {
          entryLines.push({
            accountId: line.account_id ?? purchases,
            debit: line.amount,
            description: `Purchase ${inv.invoice_no}`,
          });
        }
        if (new D(inv.tax_amount).gt(0)) {
          entryLines.push({ accountId: gstInput, debit: inv.tax_amount, description: `GST input ${inv.invoice_no}` });
        }
        entryLines.push({ accountId: ap, credit: inv.total, description: `Payable ${inv.invoice_no}` });
      }

      const entry = await createJournalEntry(client, {
        companyId: auth.companyId,
        date: inv.issue_date,
        memo: `${inv.type === 'sales' ? 'Sales invoice' : 'Purchase bill'} ${inv.invoice_no}`,
        lines: entryLines,
        source: 'invoice',
        sourceId: id,
        userId: auth.userId,
        draft: false,
      });

      await client.query(
        `update invoices set status = 'sent', journal_entry_id = $1, posted_at = now(), updated_at = now()
          where id = $2 and company_id = $3`,
        [entry.id, id, auth.companyId],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'post',
        entity: 'invoice',
        entityId: id,
        meta: { invoiceNo: inv.invoice_no, entryNo: entry.entryNo, total: inv.total },
        client,
      });

      return { id, status: 'sent', journalEntryId: entry.id, entryNo: entry.entryNo };
    });

    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

/** Record a full or partial payment (receipt for sales, payment for purchase). */
invoicesRouter.post('/:id/payments', requirePermission('invoices', 'manage'), async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = z
      .object({
        amount: z.coerce.number().finite().positive('Enter an amount'),
        paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        method: z.enum(['cash', 'upi', 'neft', 'cheque', 'card', 'other']).default('neft'),
        reference: z.string().trim().max(100).optional(),
        bankAccountId: z.string().uuid(),
        status: z.enum(['pending', 'cleared']).default('cleared'),
      })
      .parse(req.body);
    const auth = req.auth!;

    const result = await withTransaction(async (client) => {
      await lockCompany(client, auth.companyId);
      const current = await client.query(
        `select * from invoices where id = $1 and company_id = $2 for update`,
        [id, auth.companyId],
      );
      if (current.rowCount === 0) throw notFound('Invoice not found');
      const inv = current.rows[0];
      if (inv.status === 'draft') throw conflict('Post the invoice before recording a payment');
      if (inv.status === 'paid') throw conflict('This invoice is already paid');

      const outstanding = new D(inv.total).minus(new D(inv.amount_paid));
      const amount = new D(body.amount).toDecimalPlaces(2);
      if (amount.gt(outstanding)) {
        throw badRequest(`Payment is more than the outstanding amount (${outstanding.toFixed(2)})`);
      }

      const bank = await client.query(
        `select id, gl_account_id from bank_accounts where id = $1 and company_id = $2`,
        [body.bankAccountId, auth.companyId],
      );
      if (bank.rowCount === 0) throw badRequest('Select one of your bank or cash accounts');
      if (!bank.rows[0].gl_account_id) throw badRequest('This bank account is not linked to a ledger account');

      const ar = await accountIdByCode(client, auth.companyId, '1100');
      const ap = await accountIdByCode(client, auth.companyId, '2000');
      const isReceipt = inv.type === 'sales';

      const entry = await createJournalEntry(client, {
        companyId: auth.companyId,
        date: body.paymentDate,
        memo: `${isReceipt ? 'Receipt against' : 'Payment against'} ${inv.invoice_no}`,
        lines: isReceipt
          ? [
              { accountId: bank.rows[0].gl_account_id, debit: amount.toFixed(2), description: 'Receipt' },
              { accountId: ar, credit: amount.toFixed(2), description: inv.invoice_no },
            ]
          : [
              { accountId: ap, debit: amount.toFixed(2), description: inv.invoice_no },
              { accountId: bank.rows[0].gl_account_id, credit: amount.toFixed(2), description: 'Payment' },
            ],
        source: 'payment',
        sourceId: inv.id,
        userId: auth.userId,
        draft: false,
      });

      const paid = new D(inv.amount_paid).plus(amount);
      const newStatus = paid.gte(inv.total) ? 'paid' : 'partially_paid';

      const payment = await client.query(
        `insert into payments
           (company_id, type, invoice_id, bank_account_id, payment_date, amount, method,
            reference, status, journal_entry_id, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         returning id`,
        [
          auth.companyId,
          isReceipt ? 'receipt' : 'payment',
          inv.id,
          body.bankAccountId,
          body.paymentDate,
          amount.toFixed(2),
          body.method,
          body.reference ?? '',
          body.status,
          entry.id,
          auth.userId,
        ],
      );

      await client.query(
        `update invoices set amount_paid = $1, status = $2, updated_at = now() where id = $3 and company_id = $4`,
        [paid.toFixed(2), newStatus, id, auth.companyId],
      );

      await writeAudit({
        companyId: auth.companyId,
        userId: auth.userId,
        userEmail: auth.email,
        action: 'payment',
        entity: 'invoice',
        entityId: id,
        meta: { invoiceNo: inv.invoice_no, amount: amount.toFixed(2), status: newStatus, entryNo: entry.entryNo },
        client,
      });

      return { paymentId: payment.rows[0].id, status: newStatus, amountPaid: paid.toFixed(2), entryNo: entry.entryNo };
    });

    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});
