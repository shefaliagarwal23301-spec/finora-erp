'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import type { Account, FinancialYear } from '@/lib/types';

interface VsActualRow {
  id: string;
  period: string;
  departmentName: string;
  categoryName: string;
  budget: number;
  spendingLimit: number | null;
  actual: number;
  variance: number;
  pctUsed: number;
  status: string;
}

interface OptionItem {
  id: string;
  name: string;
}

export default function BudgetsPage() {
  const { token, me } = useAuth();
  const qc = useQueryClient();
  const currency = me?.company.currency ?? 'INR';

  const [showNew, setShowNew] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [financialYearId, setFinancialYearId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [period, setPeriod] = useState<'monthly' | 'quarterly' | 'annual'>('annual');
  const [amount, setAmount] = useState('');
  const [spendingLimit, setSpendingLimit] = useState('');
  const [notes, setNotes] = useState('');

  const [newDeptName, setNewDeptName] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatAccountId, setNewCatAccountId] = useState('');

  const vsActual = useQuery({
    queryKey: ['budgets-vs-actual', token],
    queryFn: () =>
      apiFetch<{ data: VsActualRow[]; from: string; to: string; totals: { budget: number; actual: number; variance: number } }>(
        '/api/budgets/vs-actual',
        { token },
      ),
    enabled: !!token,
  });

  const fys = useQuery({
    queryKey: ['financial-years', token],
    queryFn: () => apiFetch<{ data: FinancialYear[] }>('/api/company/financial-years', { token }),
    enabled: !!token,
  });

  const departments = useQuery({
    queryKey: ['departments', token],
    queryFn: () => apiFetch<{ data: OptionItem[] }>('/api/departments', { token }),
    enabled: !!token,
  });

  const categories = useQuery({
    queryKey: ['expense-categories', token],
    queryFn: () => apiFetch<{ data: OptionItem[] }>('/api/expense-categories', { token }),
    enabled: !!token,
  });

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token && showSetup,
  });

  const saveBudget = useMutation({
    mutationFn: () =>
      apiFetch('/api/budgets', {
        token,
        method: 'POST',
        body: {
          financialYearId: financialYearId || fys.data?.data.find((f) => f.is_current)?.id || fys.data?.data[0]?.id,
          departmentId: departmentId || null,
          categoryId: categoryId || null,
          period,
          amount: Number(amount),
          spendingLimit: spendingLimit ? Number(spendingLimit) : null,
          notes,
        },
      }),
    onSuccess: () => {
      setShowNew(false);
      setAmount('');
      setSpendingLimit('');
      setNotes('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['budgets-vs-actual'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not save budget'),
  });

  const deleteBudget = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/budgets/${id}`, { token, method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets-vs-actual'] }),
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not delete budget'),
  });

  const addDepartment = useMutation({
    mutationFn: () => apiFetch('/api/departments', { token, method: 'POST', body: { name: newDeptName } }),
    onSuccess: () => {
      setNewDeptName('');
      qc.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not create department'),
  });

  const addCategory = useMutation({
    mutationFn: () =>
      apiFetch('/api/expense-categories', { token, method: 'POST', body: { name: newCatName, accountId: newCatAccountId } }),
    onSuccess: () => {
      setNewCatName('');
      qc.invalidateQueries({ queryKey: ['expense-categories'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not create category'),
  });

  const totals = vsActual.data?.totals ?? { budget: 0, actual: 0, variance: 0 };
  const expenseAccounts = (accounts.data?.data ?? []).filter((a) => a.type === 'expense');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets & Spending Limits"
        subtitle="Track department and category budgets against approved and paid expenses."
        actions={
          <Can module="settings" action="manage">
            <button onClick={() => setShowSetup((v) => !v)} className="btn-ghost">
              Departments & categories
            </button>
            <button onClick={() => setShowNew((v) => !v)} className="btn-primary">
              <Plus className="h-4 w-4" /> Set budget
            </button>
          </Can>
        }
      />

      {err && <Alert>{err}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Total budgeted</p>
          <p className="mt-2 text-xl font-bold tabular-nums text-navy">{formatAmount(totals.budget, currency)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Actual spend</p>
          <p className="mt-2 text-xl font-bold tabular-nums text-brand">{formatAmount(totals.actual, currency)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Remaining variance</p>
          <p className={`mt-2 text-xl font-bold tabular-nums ${totals.variance < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
            {formatAmount(totals.variance, currency)}
          </p>
        </div>
      </div>

      {showNew && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBudget.mutate();
          }}
          className="card space-y-4 p-5"
        >
          <p className="text-sm font-semibold text-navy">Create or update budget</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="label" htmlFor="bfy">Financial year</label>
              <select id="bfy" className="input" value={financialYearId || fys.data?.data.find((f) => f.is_current)?.id || ''} onChange={(e) => setFinancialYearId(e.target.value)}>
                {(fys.data?.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="bdept">Department</label>
              <select id="bdept" className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">All departments</option>
                {(departments.data?.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="bcat">Expense category</label>
              <select id="bcat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">All categories</option>
                {(categories.data?.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="bperiod">Period</label>
              <select id="bperiod" className="input" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="bamt">Budget amount</label>
              <input id="bamt" type="number" step="0.01" min="0" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="blimit">Hard spending limit (optional)</label>
              <input id="blimit" type="number" step="0.01" min="0" className="input" value={spendingLimit} onChange={(e) => setSpendingLimit(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="bnotes">Notes</label>
            <input id="bnotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional budget notes" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={saveBudget.isPending} className="btn-primary">
              {saveBudget.isPending && <Spinner />} Save budget
            </button>
          </div>
        </form>
      )}

      {showSetup && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card space-y-3 p-5">
            <p className="text-sm font-semibold text-navy">Add department</p>
            <div className="flex gap-2">
              <input className="input" placeholder="Department name" value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} />
              <button disabled={addDepartment.isPending || newDeptName.trim().length < 2} onClick={() => addDepartment.mutate()} className="btn-primary shrink-0">
                Add
              </button>
            </div>
          </div>
          <div className="card space-y-3 p-5">
            <p className="text-sm font-semibold text-navy">Add expense category</p>
            <div className="flex flex-wrap gap-2">
              <input className="input min-w-[160px] flex-1" placeholder="Category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
              <select className="input min-w-[180px] flex-1" value={newCatAccountId} onChange={(e) => setNewCatAccountId(e.target.value)}>
                <option value="">Link GL expense account…</option>
                {expenseAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                ))}
              </select>
              <button disabled={addCategory.isPending || newCatName.trim().length < 2 || !newCatAccountId} onClick={() => addCategory.mutate()} className="btn-primary shrink-0">
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {vsActual.isLoading ? (
          <TableSkeleton cols={7} />
        ) : vsActual.isError ? (
          <ErrorState message={vsActual.error instanceof Error ? vsActual.error.message : undefined} onRetry={() => vsActual.refetch()} />
        ) : (vsActual.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No budgets configured" hint="Set a budget for a department or expense category to track variance." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Department</th>
                  <th className="px-5 py-2.5">Category</th>
                  <th className="px-5 py-2.5">Period</th>
                  <th className="px-5 py-2.5 text-right">Budget</th>
                  <th className="px-5 py-2.5 text-right">Actual</th>
                  <th className="px-5 py-2.5 text-right">Variance</th>
                  <th className="px-5 py-2.5">Utilization</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {vsActual.data?.data.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-ink">{row.departmentName}</td>
                    <td className="px-5 py-3 text-ink-muted">{row.categoryName}</td>
                    <td className="px-5 py-3 text-[12px] capitalize text-ink-muted">{row.period}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(row.budget, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(row.actual, currency)}</td>
                    <td className={`px-5 py-3 text-right font-semibold tabular-nums ${row.variance < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {formatAmount(row.variance, currency)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <StatusPill status={row.status} />
                        <span className="text-[11px] tabular-nums text-ink-muted">{row.pctUsed.toFixed(0)}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Can module="settings" action="manage">
                        <button onClick={() => deleteBudget.mutate(row.id)} className="btn-ghost !px-2 !py-1.5 !text-xs text-red-600" title="Delete budget">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </Can>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
