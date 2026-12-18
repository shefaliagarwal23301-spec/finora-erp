'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { FinancialYear } from '@/lib/types';
import { NoAccess } from '@/components/NoAccess';
import { Alert, EmptyState, Spinner } from '@/components/ui';

export default function FinancialYearPage() {
  const { token, canDo, refreshMe } = useAuth();
  const [years, setYears] = useState<FinancialYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ label: '', startDate: '', endDate: '' });

  const canView = canDo('settings', 'view');
  const canEdit = canDo('settings', 'manage');

  async function load() {
    const res = await apiFetch<{ data: FinancialYear[] }>('/api/company/financial-years', { token });
    setYears(res.data);
  }

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    load()
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load financial years'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, canView]);

  if (!canView) return <NoAccess />;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/company/financial-years', {
        method: 'POST',
        token,
        body: { ...form, isCurrent: years.length === 0 },
      });
      setForm({ label: '', startDate: '', endDate: '' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add the financial year');
    } finally {
      setSaving(false);
    }
  }

  async function makeCurrent(id: string) {
    setError(null);
    try {
      await apiFetch(`/api/company/financial-years/${id}/current`, { method: 'PATCH', token });
      await load();
      await refreshMe();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the current year');
    }
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-3 p-6 text-sm text-ink-muted">
            <Spinner /> Loading financial years…
          </div>
        ) : years.length === 0 ? (
          <EmptyState title="No financial years yet" hint="Add the first financial year below." />
        ) : (
          <table className="w-full text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Label</th>
                <th className="px-5 py-3">Start</th>
                <th className="px-5 py-3">End</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {years.map((y) => (
                <tr key={y.id}>
                  <td className="px-5 py-3 font-medium text-ink">{y.label}</td>
                  <td className="px-5 py-3 text-ink-muted">{y.start_date.slice(0, 10)}</td>
                  <td className="px-5 py-3 text-ink-muted">{y.end_date.slice(0, 10)}</td>
                  <td className="px-5 py-3">
                    {y.is_current ? (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Current
                      </span>
                    ) : (
                      <span className="rounded-full border border-line bg-slate-50 px-2 py-0.5 text-[11px] text-ink-muted">Closed</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {canEdit && !y.is_current && (
                      <button className="text-[12px] font-semibold text-brand hover:underline" onClick={() => makeCurrent(y.id)}>
                        Set current
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {canEdit && (
        <form onSubmit={add} className="card grid gap-3 p-5 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <div>
            <label className="label">Label</label>
            <input className="input" placeholder="FY 2026-27" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required />
          </div>
          <div>
            <label className="label">Start date</label>
            <input className="input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </div>
          <div>
            <label className="label">End date</label>
            <input className="input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
          </div>
          <div className="flex items-end">
            <button className="btn-primary w-full" type="submit" disabled={saving}>
              {saving ? <Spinner /> : <Plus className="h-4 w-4" />} Add
            </button>
          </div>
        </form>
      )}

      {error && <Alert>{error}</Alert>}
    </div>
  );
}
