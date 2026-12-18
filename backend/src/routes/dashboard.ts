import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { pool } from '../db.js';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

const POSTED = "('posted','reversed')";

function money(value: unknown): number {
  return Math.round(Number(value ?? 0) * 100) / 100;
}

function pct(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

dashboardRouter.get('/', async (req, res, next) => {
  try {
    const companyId = req.auth!.companyId;
    const now = new Date();
    const fyStartYear = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
    const fyStart = `${fyStartYear}-04-01`;
    const fyLabel = `FY ${fyStartYear}-${String((fyStartYear + 1) % 100).padStart(2, '0')}`;

    const [kpis, cash, series, mix, monthly, recent] = await Promise.all([
      // Revenue, direct cost and operating expense for the current financial year.
      pool.query(
        `select
           coalesce(sum(case when a.type = 'income' then l.credit - l.debit end), 0) as revenue,
           coalesce(sum(case when a.type = 'expense' and a.subtype = 'direct' then l.debit - l.credit end), 0) as direct_cost,
           coalesce(sum(case when a.type = 'expense' and a.subtype = 'operating' then l.debit - l.credit end), 0) as operating_expense
         from journal_lines l
         join journal_entries e on e.id = l.journal_entry_id
         join accounts a on a.id = l.account_id
         where l.company_id = $1 and e.status in ${POSTED} and e.entry_date >= $2`,
        [companyId, fyStart],
      ),
      // Cash balance is the all-time balance of cash-subtype asset accounts.
      pool.query(
        `select coalesce(sum(l.debit - l.credit), 0) as cash
           from journal_lines l
           join journal_entries e on e.id = l.journal_entry_id
           join accounts a on a.id = l.account_id
          where l.company_id = $1 and e.status in ${POSTED} and a.type = 'asset' and a.subtype = 'cash'`,
        [companyId],
      ),
      // Last 12 months trend.
      pool.query(
        `select to_char(date_trunc('month', e.entry_date), 'YYYY-MM') as month,
                coalesce(sum(case when a.type = 'income' then l.credit - l.debit end), 0) as revenue,
                coalesce(sum(case when a.type = 'expense' then l.debit - l.credit end), 0) as expenses
           from journal_lines l
           join journal_entries e on e.id = l.journal_entry_id
           join accounts a on a.id = l.account_id
          where l.company_id = $1 and e.status in ${POSTED}
            and e.entry_date >= date_trunc('month', current_date) - interval '11 months'
          group by 1 order by 1`,
        [companyId],
      ),
      // Revenue mix by income account (last 12 months).
      pool.query(
        `select a.name, sum(l.credit - l.debit) as amount
           from journal_lines l
           join journal_entries e on e.id = l.journal_entry_id
           join accounts a on a.id = l.account_id
          where l.company_id = $1 and e.status in ${POSTED} and a.type = 'income'
            and e.entry_date >= date_trunc('month', current_date) - interval '11 months'
          group by a.id, a.name
          having sum(l.credit - l.debit) > 0
          order by amount desc limit 6`,
        [companyId],
      ),
      // Month-over-month comparison for revenue and expenses.
      pool.query(
        `select to_char(date_trunc('month', e.entry_date), 'YYYY-MM') as month,
                coalesce(sum(case when a.type = 'income' then l.credit - l.debit end), 0) as revenue,
                coalesce(sum(case when a.type = 'expense' then l.debit - l.credit end), 0) as expenses
           from journal_lines l
           join journal_entries e on e.id = l.journal_entry_id
           join accounts a on a.id = l.account_id
          where l.company_id = $1 and e.status in ${POSTED}
            and e.entry_date >= date_trunc('month', current_date) - interval '1 month'
          group by 1 order by 1`,
        [companyId],
      ),
      pool.query(
        `select e.id, e.entry_no, e.entry_date, e.memo, e.status, e.is_demo,
                coalesce(sum(l.debit), 0) as amount
           from journal_entries e
           left join journal_lines l on l.journal_entry_id = e.id
          where e.company_id = $1
          group by e.id
          order by e.entry_date desc, e.created_at desc
          limit 6`,
        [companyId],
      ),
    ]);

    const k = kpis.rows[0];
    const revenue = money(k.revenue);
    const directCost = money(k.direct_cost);
    const operatingExpense = money(k.operating_expense);
    const grossProfit = money(revenue - directCost);

    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    const cur = monthly.rows.find((r) => r.month === thisMonth);
    const old = monthly.rows.find((r) => r.month === prevMonth);
    const curRevenue = money(cur?.revenue);
    const curExpenses = money(cur?.expenses);

    // Build the 12-point series, filling months with no activity with zero.
    const seriesMap = new Map(series.rows.map((r) => [r.month, r]));
    const points: { month: string; label: string; revenue: number; expenses: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const row = seriesMap.get(key);
      points.push({
        month: key,
        label: d.toLocaleString('en-US', { month: 'short' }),
        revenue: money(row?.revenue),
        expenses: money(row?.expenses),
      });
    }

    const mixTotal = mix.rows.reduce((sum, r) => sum + money(r.amount), 0);
    const revenueMix = mix.rows.map((r) => {
      const value = money(r.amount);
      return { name: r.name, value, pct: mixTotal ? Math.round((value / mixTotal) * 1000) / 10 : 0 };
    });

    res.json({
      company: { name: req.auth!.companyName, currency: req.auth!.companyCurrency, isDemo: req.auth!.companyIsDemo },
      fyLabel,
      asOf: now.toISOString(),
      kpis: {
        revenue: { value: revenue, changePct: pct(curRevenue, money(old?.revenue)) },
        grossProfit: {
          value: grossProfit,
          marginPct: revenue ? Math.round((grossProfit / revenue) * 1000) / 10 : 0,
        },
        operatingExpenses: {
          value: operatingExpense,
          changePct: pct(curExpenses, money(old?.expenses)),
          monthValue: curExpenses,
        },
        cash: { value: money(cash.rows[0].cash) },
      },
      series: points,
      revenueMix,
      revenueMixTotal: mixTotal,
      recentEntries: recent.rows.map((r) => ({
        id: r.id,
        entryNo: r.entry_no,
        date: r.entry_date,
        memo: r.memo,
        status: r.status,
        isDemo: r.is_demo,
        amount: money(r.amount),
      })),
    });
  } catch (error) {
    next(error);
  }
});
