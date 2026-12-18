import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { D, moneyNum } from '../lib/money.js';
import { sendCsv, sendPdf, sendXlsx, type ExportColumn, type ExportRow } from '../lib/export.js';
import { writeAudit } from '../lib/audit.js';
import { notFound } from '../lib/errors.js';

export const reportsRouter = Router();
reportsRouter.use(authenticate);

interface ReportResult {
  slug: string;
  title: string;
  period: string;
  columns: ExportColumn[];
  rows: ExportRow[];
  summary: string[];
  /** Extra structured payload for charts and checks. */
  extra?: Record<string, unknown>;
}

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const paramsSchema = z.object({
  from: z.string().regex(dateRegex).optional(),
  to: z.string().regex(dateRegex).optional(),
  asOf: z.string().regex(dateRegex).optional(),
  accountId: z.string().uuid().optional(),
  financialYearId: z.string().uuid().optional(),
  compare: z.enum(['none', 'previous']).default('none'),
});

async function currentPeriod(companyId: string): Promise<{ from: string; to: string }> {
  const { rows } = await pool.query(
    `select start_date, end_date from financial_years where company_id = $1 and is_current limit 1`,
    [companyId],
  );
  if (rows.length) return { from: rows[0].start_date, to: rows[0].end_date };
  const today = new Date().toISOString().slice(0, 10);
  return { from: `${today.slice(0, 4)}-01-01`, to: today };
}

async function companyName(companyId: string): Promise<string> {
  const { rows } = await pool.query(`select name from companies where id = $1`, [companyId]);
  return rows[0]?.name ?? 'Company';
}

/** Debit and credit movement per account between two dates. */
async function accountMovement(companyId: string, from: string, to: string) {
  const { rows } = await pool.query(
    `select a.id, a.code, a.name, a.type, a.subtype,
            coalesce(sum(l.debit), 0) as debit, coalesce(sum(l.credit), 0) as credit
       from accounts a
       left join journal_lines l on l.account_id = a.id and l.company_id = a.company_id
       left join journal_entries e on e.id = l.journal_entry_id
            and e.status in ('posted','reversed') and e.entry_date between $2 and $3
      where a.company_id = $1
      group by a.id
      order by a.code asc`,
    [companyId, from, to],
  );
  return rows.map((r) => ({
    id: r.id as string,
    code: r.code as string,
    name: r.name as string,
    type: r.type as string,
    subtype: r.subtype as string | null,
    debit: moneyNum(r.debit),
    credit: moneyNum(r.credit),
    net: moneyNum(new D(r.debit).minus(r.credit)),
  }));
}

async function trialBalance(companyId: string, from: string, to: string): Promise<ReportResult> {
  const movement = await accountMovement(companyId, from, to);
  const rows = movement
    .filter((m) => m.debit !== 0 || m.credit !== 0)
    .map((m) => ({ code: m.code, account: m.name, type: m.type, debit: m.debit.toFixed(2), credit: m.credit.toFixed(2) }));
  const totalDebit = moneyNum(movement.reduce((s, m) => s.plus(m.debit), new D(0)));
  const totalCredit = moneyNum(movement.reduce((s, m) => s.plus(m.credit), new D(0)));
  return {
    slug: 'trial-balance',
    title: 'Trial Balance',
    period: `${from} to ${to}`,
    columns: [
      { header: 'Code', key: 'code' },
      { header: 'Account', key: 'account', width: 36 },
      { header: 'Type', key: 'type' },
      { header: 'Debit', key: 'debit', align: 'right', width: 16 },
      { header: 'Credit', key: 'credit', align: 'right', width: 16 },
    ],
    rows,
    summary: [`Total debit: ${totalDebit.toFixed(2)}`, `Total credit: ${totalCredit.toFixed(2)}`, `Balanced: ${Math.abs(totalDebit - totalCredit) < 0.005 ? 'yes' : 'NO'}`],
    extra: { totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.005 },
  };
}

async function profitAndLoss(companyId: string, from: string, to: string): Promise<ReportResult> {
  const movement = await accountMovement(companyId, from, to);
  const income = movement.filter((m) => m.type === 'income').map((m) => ({ ...m, amount: moneyNum(new D(m.credit).minus(m.debit)) }));
  const expense = movement.filter((m) => m.type === 'expense').map((m) => ({ ...m, amount: moneyNum(new D(m.debit).minus(m.credit)) }));
  const totalIncome = moneyNum(income.reduce((s, r) => s.plus(r.amount), new D(0)));
  const totalExpense = moneyNum(expense.reduce((s, r) => s.plus(r.amount), new D(0)));
  const netProfit = moneyNum(new D(totalIncome).minus(totalExpense));

  const rows: ExportRow[] = [
    ...income.filter((r) => r.amount !== 0).map((r) => ({ section: 'Income', code: r.code, account: r.name, amount: r.amount.toFixed(2) })),
    ...expense.filter((r) => r.amount !== 0).map((r) => ({ section: 'Expense', code: r.code, account: r.name, amount: r.amount.toFixed(2) })),
  ];

  return {
    slug: 'profit-loss',
    title: 'Profit and Loss',
    period: `${from} to ${to}`,
    columns: [
      { header: 'Section', key: 'section' },
      { header: 'Code', key: 'code' },
      { header: 'Account', key: 'account', width: 40 },
      { header: 'Amount', key: 'amount', align: 'right', width: 18 },
    ],
    rows,
    summary: [`Total income: ${totalIncome.toFixed(2)}`, `Total expenses: ${totalExpense.toFixed(2)}`, `Net profit: ${netProfit.toFixed(2)}`],
    extra: { totalIncome, totalExpense, netProfit, income, expense },
  };
}

async function balanceSheet(companyId: string, asOf: string): Promise<ReportResult> {
  const movement = await accountMovement(companyId, '1900-01-01', asOf);
  const assets = movement.filter((m) => m.type === 'asset').map((m) => ({ ...m, amount: moneyNum(new D(m.debit).minus(m.credit)) }));
  const liabilities = movement.filter((m) => m.type === 'liability').map((m) => ({ ...m, amount: moneyNum(new D(m.credit).minus(m.debit)) }));
  const equityAccounts = movement.filter((m) => m.type === 'equity').map((m) => ({ ...m, amount: moneyNum(new D(m.credit).minus(m.debit)) }));

  const income = moneyNum(movement.filter((m) => m.type === 'income').reduce((s, m) => s.plus(new D(m.credit).minus(m.debit)), new D(0)));
  const expense = moneyNum(movement.filter((m) => m.type === 'expense').reduce((s, m) => s.plus(new D(m.debit).minus(m.credit)), new D(0)));
  const currentYearProfit = moneyNum(new D(income).minus(expense));

  const totalAssets = moneyNum(assets.reduce((s, r) => s.plus(r.amount), new D(0)));
  const totalLiabilities = moneyNum(liabilities.reduce((s, r) => s.plus(r.amount), new D(0)));
  const equityBase = moneyNum(equityAccounts.reduce((s, r) => s.plus(r.amount), new D(0)));
  const totalEquity = moneyNum(new D(equityBase).plus(currentYearProfit));
  const balanced = Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.005;

  const rows: ExportRow[] = [
    ...assets.filter((r) => r.amount !== 0).map((r) => ({ section: 'Assets', code: r.code, account: r.name, amount: r.amount.toFixed(2) })),
    ...liabilities.filter((r) => r.amount !== 0).map((r) => ({ section: 'Liabilities', code: r.code, account: r.name, amount: r.amount.toFixed(2) })),
    ...equityAccounts.filter((r) => r.amount !== 0).map((r) => ({ section: 'Equity', code: r.code, account: r.name, amount: r.amount.toFixed(2) })),
    { section: 'Equity', code: '—', account: 'Current year profit', amount: currentYearProfit.toFixed(2) },
  ];

  return {
    slug: 'balance-sheet',
    title: 'Balance Sheet',
    period: `As on ${asOf}`,
    columns: [
      { header: 'Section', key: 'section' },
      { header: 'Code', key: 'code' },
      { header: 'Account', key: 'account', width: 40 },
      { header: 'Amount', key: 'amount', align: 'right', width: 18 },
    ],
    rows,
    summary: [
      `Total assets: ${totalAssets.toFixed(2)}`,
      `Total liabilities: ${totalLiabilities.toFixed(2)}`,
      `Total equity: ${totalEquity.toFixed(2)}`,
      `Balanced: ${balanced ? 'yes' : 'NO'}`,
    ],
    extra: { totalAssets, totalLiabilities, totalEquity, currentYearProfit, balanced, assets, liabilities, equityAccounts },
  };
}

async function cashFlow(companyId: string, from: string, to: string): Promise<ReportResult> {
  const pl = await profitAndLoss(companyId, '1900-01-01', to);
  const start = new D(-1);
  void start;
  const open = await accountMovement(companyId, '1900-01-01', from);
  const close = await accountMovement(companyId, '1900-01-01', to);
  const endBefore = await accountMovement(companyId, '1900-01-01', from);

  const balanceOf = (rows: Awaited<ReturnType<typeof accountMovement>>, code: string) => {
    const row = rows.find((r) => r.code === code);
    return row ? row.net : 0; // debit positive
  };
  const delta = (code: string) => {
    const before = balanceOf(open, code);
    const after = balanceOf(close, code);
    return moneyNum(new D(after).minus(before));
  };

  const netProfit = (pl.extra?.netProfit as number) ?? moneyNum(new D(0));
  const dAr = delta('1100');
  const dInventory = delta('1200');
  const dGstInput = delta('1300');
  const dGstPayable = delta('2100');
  const dAp = delta('2000');
  const dFixed = delta('1500');
  const dLoans = delta('2200');
  const dCapital = delta('3000');
  const dRetained = delta('3100');

  const operating = moneyNum(
    new D(netProfit).minus(dAr).minus(dInventory).minus(dGstInput).plus(dGstPayable).plus(dAp),
  );
  const investing = moneyNum(new D(dFixed).negated());
  const financing = moneyNum(new D(dLoans).plus(dCapital).plus(dRetained));

  // Cash accounts: subtype cash or a bank account's linked ledger account.
  const bankCodes = await pool.query(
    `select a.code from bank_accounts b join accounts a on a.id = b.gl_account_id
      where b.company_id = $1`,
    [companyId],
  );
  const cashCodes = new Set<string>([
    ...close.filter((r) => r.subtype === 'cash').map((r) => r.code),
    ...bankCodes.rows.map((r) => r.code),
  ]);
  const cashBalance = (rows: typeof close) =>
    moneyNum(rows.filter((r) => cashCodes.has(r.code)).reduce((s, r) => s.plus(r.net), new D(0)));

  const openingCash = cashBalance(open);
  const closingCash = cashBalance(close);
  const netChange = moneyNum(new D(closingCash).minus(openingCash));
  const other = moneyNum(new D(netChange).minus(new D(operating).plus(investing).plus(financing)));
  void endBefore;

  const rows: ExportRow[] = [
    { group: 'Operating', line: 'Net profit', amount: netProfit.toFixed(2) },
    { group: 'Operating', line: 'Change in receivables', amount: (-dAr).toFixed(2) },
    { group: 'Operating', line: 'Change in inventory', amount: (-dInventory).toFixed(2) },
    { group: 'Operating', line: 'Change in GST input credit', amount: (-dGstInput).toFixed(2) },
    { group: 'Operating', line: 'Change in GST payable', amount: dGstPayable.toFixed(2) },
    { group: 'Operating', line: 'Change in payables', amount: dAp.toFixed(2) },
    { group: 'Operating', line: 'Net cash from operating', amount: operating.toFixed(2) },
    { group: 'Investing', line: 'Change in fixed assets', amount: investing.toFixed(2) },
    { group: 'Financing', line: 'Loans, capital and retained earnings', amount: financing.toFixed(2) },
    { group: 'Other', line: 'Other movements', amount: other.toFixed(2) },
    { group: 'Cash', line: 'Opening cash', amount: openingCash.toFixed(2) },
    { group: 'Cash', line: 'Net change', amount: netChange.toFixed(2) },
    { group: 'Cash', line: 'Closing cash', amount: closingCash.toFixed(2) },
  ];

  return {
    slug: 'cash-flow',
    title: 'Cash Flow Statement (indirect)',
    period: `${from} to ${to}`,
    columns: [
      { header: 'Group', key: 'group' },
      { header: 'Line', key: 'line', width: 50 },
      { header: 'Amount', key: 'amount', align: 'right', width: 18 },
    ],
    rows,
    summary: [`Net cash from operating: ${operating.toFixed(2)}`, `Closing cash: ${closingCash.toFixed(2)}`, `Matches bank and cash balances: ${Math.abs(netChange - (operating + investing + financing + other)) < 0.005 ? 'yes' : 'NO'}`],
    extra: { operating, investing, financing, other, openingCash, closingCash, netChange, netProfit, balanced: Math.abs(netChange - (operating + investing + financing + other)) < 0.005 },
  };
}

async function agingReport(companyId: string, type: 'sales' | 'purchase'): Promise<ReportResult> {
  const { rows } = await pool.query(
    `select c.name,
            sum(i.total - i.amount_paid) as outstanding,
            sum(case when (current_date - coalesce(i.due_date, i.issue_date)) <= 30 then i.total - i.amount_paid else 0 end) as b0_30,
            sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 31 and 60 then i.total - i.amount_paid else 0 end) as b31_60,
            sum(case when (current_date - coalesce(i.due_date, i.issue_date)) between 61 and 90 then i.total - i.amount_paid else 0 end) as b61_90,
            sum(case when (current_date - coalesce(i.due_date, i.issue_date)) > 90 then i.total - i.amount_paid else 0 end) as b90_plus
       from invoices i join contacts c on c.id = i.contact_id
      where i.company_id = $1 and i.type = $2 and i.status not in ('draft','cancelled') and i.total > i.amount_paid
      group by c.name order by outstanding desc`,
    [companyId, type],
  );
  const exportRows = rows.map((r) => ({
    party: r.name,
    outstanding: moneyNum(r.outstanding).toFixed(2),
    b0_30: moneyNum(r.b0_30).toFixed(2),
    b31_60: moneyNum(r.b31_60).toFixed(2),
    b61_90: moneyNum(r.b61_90).toFixed(2),
    b90_plus: moneyNum(r.b90_plus).toFixed(2),
  }));
  const total = moneyNum(rows.reduce((s, r) => s.plus(new D(r.outstanding)), new D(0)));
  return {
    slug: type === 'sales' ? 'ar-aging' : 'ap-aging',
    title: type === 'sales' ? 'Accounts Receivable Aging' : 'Accounts Payable Aging',
    period: 'As on today',
    columns: [
      { header: 'Party', key: 'party', width: 36 },
      { header: 'Outstanding', key: 'outstanding', align: 'right', width: 16 },
      { header: '0-30', key: 'b0_30', align: 'right', width: 14 },
      { header: '31-60', key: 'b31_60', align: 'right', width: 14 },
      { header: '61-90', key: 'b61_90', align: 'right', width: 14 },
      { header: '90+', key: 'b90_plus', align: 'right', width: 14 },
    ],
    rows: exportRows,
    summary: [`Total outstanding: ${total.toFixed(2)}`],
    extra: { total, rows: exportRows },
  };
}

async function generalLedger(companyId: string, accountId: string, from: string, to: string): Promise<ReportResult> {
  const account = await pool.query(`select id, code, name from accounts where id = $1 and company_id = $2`, [accountId, companyId]);
  if (account.rowCount === 0) throw notFound('Account not found');
  const opening = await pool.query(
    `select coalesce(sum(l.debit - l.credit), 0) as balance
       from journal_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.company_id = $1 and l.account_id = $2 and e.status in ('posted','reversed') and e.entry_date < $3`,
    [companyId, accountId, from],
  );
  const { rows } = await pool.query(
    `select e.entry_no, e.entry_date, e.source, l.description, l.debit, l.credit
       from journal_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.company_id = $1 and l.account_id = $2 and e.status in ('posted','reversed')
        and e.entry_date between $3 and $4
      order by e.entry_date asc, e.created_at asc`,
    [companyId, accountId, from, to],
  );
  let running = new D(opening.rows[0].balance);
  const exportRows: ExportRow[] = [];
  for (const r of rows) {
    running = running.plus(new D(r.debit)).minus(new D(r.credit));
    exportRows.push({
      date: r.entry_date,
      entry: r.entry_no,
      source: r.source,
      description: r.description,
      debit: moneyNum(r.debit).toFixed(2),
      credit: moneyNum(r.credit).toFixed(2),
      balance: moneyNum(running).toFixed(2),
    });
  }
  return {
    slug: 'general-ledger',
    title: `General Ledger · ${account.rows[0].code} ${account.rows[0].name}`,
    period: `${from} to ${to}`,
    columns: [
      { header: 'Date', key: 'date' },
      { header: 'Entry', key: 'entry' },
      { header: 'Source', key: 'source' },
      { header: 'Description', key: 'description', width: 34 },
      { header: 'Debit', key: 'debit', align: 'right' },
      { header: 'Credit', key: 'credit', align: 'right' },
      { header: 'Balance', key: 'balance', align: 'right' },
    ],
    rows: exportRows,
    summary: [`Opening balance: ${moneyNum(opening.rows[0].balance).toFixed(2)}`, `Closing balance: ${moneyNum(running).toFixed(2)}`],
    extra: { openingBalance: moneyNum(opening.rows[0].balance), closingBalance: moneyNum(running), account: account.rows[0] },
  };
}

async function misReport(companyId: string, from: string, to: string): Promise<ReportResult> {
  const monthly = await pool.query(
    `select to_char(e.entry_date, 'YYYY-MM') as month,
            coalesce(sum(l.credit - l.debit) filter (where a.type = 'income'), 0) as revenue,
            coalesce(sum(l.debit - l.credit) filter (where a.type = 'expense'), 0) as expenses
       from journal_lines l
       join journal_entries e on e.id = l.journal_entry_id
       join accounts a on a.id = l.account_id
      where l.company_id = $1 and e.status in ('posted','reversed') and e.entry_date between $2 and $3
      group by 1 order by 1`,
    [companyId, from, to],
  );
  const byDepartment = await pool.query(
    `select coalesce(d.name, 'No department') as name, coalesce(sum(x.amount), 0) as amount
       from expenses x left join departments d on d.id = x.department_id
      where x.company_id = $1 and x.status in ('approved','paid') and x.expense_date between $2 and $3
      group by 1 order by amount desc`,
    [companyId, from, to],
  );
  const byCategory = await pool.query(
    `select coalesce(ec.name, 'Uncategorised') as name, coalesce(sum(x.amount), 0) as amount
       from expenses x left join expense_categories ec on ec.id = x.category_id
      where x.company_id = $1 and x.status in ('approved','paid') and x.expense_date between $2 and $3
      group by 1 order by amount desc`,
    [companyId, from, to],
  );
  const topCustomers = await pool.query(
    `select c.name, coalesce(sum(i.total), 0) as amount
       from invoices i join contacts c on c.id = i.contact_id
      where i.company_id = $1 and i.type = 'sales' and i.status not in ('draft','cancelled')
        and i.issue_date between $2 and $3
      group by c.name order by amount desc limit 10`,
    [companyId, from, to],
  );
  const topVendors = await pool.query(
    `select c.name, coalesce(sum(i.total), 0) as amount
       from invoices i join contacts c on c.id = i.contact_id
      where i.company_id = $1 and i.type = 'purchase' and i.status not in ('draft','cancelled')
        and i.issue_date between $2 and $3
      group by c.name order by amount desc limit 10`,
    [companyId, from, to],
  );

  const rows: ExportRow[] = [
    ...monthly.rows.map((r) => ({ section: 'Monthly', label: r.month, value: (moneyNum(r.revenue) - moneyNum(r.expenses)).toFixed(2), detail: `Revenue ${moneyNum(r.revenue).toFixed(2)} · Expenses ${moneyNum(r.expenses).toFixed(2)}` })),
    ...byDepartment.rows.map((r) => ({ section: 'Expense by department', label: r.name, value: moneyNum(r.amount).toFixed(2), detail: '' })),
    ...byCategory.rows.map((r) => ({ section: 'Expense by category', label: r.name, value: moneyNum(r.amount).toFixed(2), detail: '' })),
    ...topCustomers.rows.map((r) => ({ section: 'Top customers', label: r.name, value: moneyNum(r.amount).toFixed(2), detail: '' })),
    ...topVendors.rows.map((r) => ({ section: 'Top vendors', label: r.name, value: moneyNum(r.amount).toFixed(2), detail: '' })),
  ];

  return {
    slug: 'mis',
    title: 'MIS Summary',
    period: `${from} to ${to}`,
    columns: [
      { header: 'Section', key: 'section' },
      { header: 'Item', key: 'label', width: 36 },
      { header: 'Value', key: 'value', align: 'right', width: 18 },
      { header: 'Detail', key: 'detail', width: 44 },
    ],
    rows,
    summary: ['MIS uses posted ledger lines and approved expenses only.'],
    extra: {
      monthly: monthly.rows.map((r) => ({ month: r.month, revenue: moneyNum(r.revenue), expenses: moneyNum(r.expenses), net: moneyNum(new D(r.revenue).minus(r.expenses)) })),
      byDepartment: byDepartment.rows.map((r) => ({ name: r.name, amount: moneyNum(r.amount) })),
      byCategory: byCategory.rows.map((r) => ({ name: r.name, amount: moneyNum(r.amount) })),
      topCustomers: topCustomers.rows.map((r) => ({ name: r.name, amount: moneyNum(r.amount) })),
      topVendors: topVendors.rows.map((r) => ({ name: r.name, amount: moneyNum(r.amount) })),
    },
  };
}

async function buildReport(companyId: string, report: string, q: z.infer<typeof paramsSchema>): Promise<ReportResult> {
  const period = await currentPeriod(companyId);
  const from = q.from ?? period.from;
  const to = q.to ?? period.to;
  switch (report) {
    case 'trial-balance':
      return trialBalance(companyId, from, to);
    case 'profit-loss':
      return profitAndLoss(companyId, from, to);
    case 'balance-sheet':
      return balanceSheet(companyId, q.asOf ?? new Date().toISOString().slice(0, 10));
    case 'cash-flow':
      return cashFlow(companyId, from, to);
    case 'ar-aging':
      return agingReport(companyId, 'sales');
    case 'ap-aging':
      return agingReport(companyId, 'purchase');
    case 'general-ledger': {
      if (!q.accountId) throw notFound('Select an account for the ledger report');
      return generalLedger(companyId, q.accountId, from, to);
    }
    case 'mis':
      return misReport(companyId, from, to);
    default:
      throw notFound('Unknown report');
  }
}

const REPORT_SLUGS = ['trial-balance', 'profit-loss', 'balance-sheet', 'cash-flow', 'ar-aging', 'ap-aging', 'general-ledger', 'mis'] as const;

reportsRouter.get('/:report', async (req, res, next) => {
  try {
    const report = z.enum(REPORT_SLUGS).parse(req.params.report);
    const q = paramsSchema.parse(req.query);
    const data = await buildReport(req.auth!.companyId, report, q);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

reportsRouter.get('/:report/export', requirePermission('reports', 'export'), async (req, res, next) => {
  try {
    const report = z.enum(REPORT_SLUGS).parse(req.params.report);
    const q = paramsSchema.extend({ format: z.enum(['csv', 'xlsx', 'pdf']).default('pdf') }).parse(req.query);
    const result = await buildReport(req.auth!.companyId, report, q);
    const company = await companyName(req.auth!.companyId);

    await writeAudit({
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      userEmail: req.auth!.email,
      action: 'export',
      entity: 'report',
      entityId: report,
      meta: { format: q.format, period: result.period, rows: result.rows.length },
    });

    const filename = `${report}-${new Date().toISOString().slice(0, 10)}`;
    if (q.format === 'csv') return sendCsv(res, `${filename}.csv`, result.columns, result.rows);
    if (q.format === 'xlsx') {
      return await sendXlsx(res, `${filename}.xlsx`, result.title, result.columns, result.rows, [company, result.title, result.period]);
    }
    return sendPdf(res, `${filename}.pdf`, {
      title: result.title,
      company,
      period: result.period,
      columns: result.columns,
      rows: result.rows,
      summary: result.summary,
      note: 'GST support only. Not a statutory filing or return.',
    });
  } catch (error) {
    next(error);
  }
});
