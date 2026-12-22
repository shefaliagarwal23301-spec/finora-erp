'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Alert, EmptyState, ErrorState, PageHeader, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';
import type { Account } from '@/lib/types';

const REPORTS = [
  { slug: 'trial-balance', label: 'Trial Balance', mode: 'range' },
  { slug: 'profit-loss', label: 'Profit & Loss', mode: 'range' },
  { slug: 'balance-sheet', label: 'Balance Sheet', mode: 'asOf' },
  { slug: 'cash-flow', label: 'Cash Flow Statement', mode: 'range' },
  { slug: 'ar-aging', label: 'Receivables Aging', mode: 'none' },
  { slug: 'ap-aging', label: 'Payables Aging', mode: 'none' },
  { slug: 'general-ledger', label: 'General Ledger Report', mode: 'account' },
  { slug: 'mis', label: 'MIS Summary', mode: 'range' },
] as const;

type ReportSlug = (typeof REPORTS)[number]['slug'];

interface ReportPayload {
  slug: string;
  title: string;
  period: string;
  columns: { header: string; key: string; align?: 'left' | 'right' }[];
  rows: Record<string, string | number>[];
  summary: string[];
}

export default function ReportsPage() {
  const { token } = useAuth();
  const [slug, setSlug] = useState<ReportSlug>('trial-balance');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');
  const [exportErr, setExportErr] = useState<string | null>(null);

  const meta = REPORTS.find((r) => r.slug === slug)!;

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token && meta.mode === 'account',
  });

  const effectiveAccountId = accountId || accounts.data?.data[0]?.id || '';

  const queryParams = new URLSearchParams();
  if (meta.mode === 'range' || meta.mode === 'account') {
    if (from) queryParams.set('from', from);
    if (to) queryParams.set('to', to);
  }
  if (meta.mode === 'asOf' && asOf) queryParams.set('asOf', asOf);
  if (meta.mode === 'account' && effectiveAccountId) queryParams.set('accountId', effectiveAccountId);

  const report = useQuery({
    queryKey: ['report', token, slug, queryParams.toString()],
    queryFn: () => apiFetch<{ data: ReportPayload }>(`/api/reports/${slug}?${queryParams.toString()}`, { token }),
    enabled: !!token && (meta.mode !== 'account' || !!effectiveAccountId),
  });

  async function onExport(format: 'pdf' | 'xlsx' | 'csv') {
    setExportErr(null);
    try {
      const q = new URLSearchParams(queryParams);
      q.set('format', format);
      await downloadFile(`/api/reports/${slug}/export?${q.toString()}`, token, `${slug}.${format}`);
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Export failed');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports Hub"
        subtitle="Real-time financial statements and MIS reports calculated directly from posted ledger lines."
        icon={<SidebarFinanceIcon name="reports" active className="h-6 w-6" />}
        actions={
          <Can module="reports" action="export">
            <button onClick={() => onExport('pdf')} className="btn-ghost">
              <Download className="h-4 w-4" /> PDF
            </button>
            <button onClick={() => onExport('xlsx')} className="btn-ghost">
              <Download className="h-4 w-4" /> Excel
            </button>
            <button onClick={() => onExport('csv')} className="btn-ghost">
              <Download className="h-4 w-4" /> CSV
            </button>
          </Can>
        }
      />

      {exportErr && <Alert>{exportErr}</Alert>}

      <div className="flex flex-wrap gap-2">
        {REPORTS.map((r) => (
          <button
            key={r.slug}
            onClick={() => setSlug(r.slug)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              slug === r.slug ? 'bg-brand text-white' : 'border border-line bg-white text-ink-muted hover:text-ink'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {meta.mode !== 'none' && (
        <div className="card flex flex-wrap gap-3 p-4">
          {(meta.mode === 'range' || meta.mode === 'account') && (
            <>
              <div>
                <label className="label">From</label>
                <input type="date" className="input !w-44" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <label className="label">To</label>
                <input type="date" className="input !w-44" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}
          {meta.mode === 'asOf' && (
            <div>
              <label className="label">As on date</label>
              <input type="date" className="input !w-44" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
            </div>
          )}
          {meta.mode === 'account' && (
            <div className="min-w-[240px] flex-1">
              <label className="label">Account</label>
              <select className="input" value={effectiveAccountId} onChange={(e) => setAccountId(e.target.value)}>
                {(accounts.data?.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <div>
            <p className="text-sm font-semibold text-navy">{report.data?.data.title ?? meta.label}</p>
            <p className="text-[11px] text-ink-muted">{report.data?.data.period ?? ''}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {report.data?.data.summary.map((s) => (
              <span key={s} className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-ink">
                {s}
              </span>
            ))}
          </div>
        </div>

        {report.isLoading ? (
          <TableSkeleton cols={4} />
        ) : report.isError ? (
          <ErrorState message={report.error instanceof Error ? report.error.message : undefined} onRetry={() => report.refetch()} />
        ) : (report.data?.data.rows.length ?? 0) === 0 ? (
          <EmptyState title="No rows for this period" hint="Post entries or widen the date range." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  {report.data?.data.columns.map((c) => (
                    <th key={c.key} className={`px-5 py-2.5 ${c.align === 'right' ? 'text-right' : ''}`}>
                      {c.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {report.data?.data.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60">
                    {report.data?.data.columns.map((c) => (
                      <td key={c.key} className={`px-5 py-3 ${c.align === 'right' ? 'text-right tabular-nums font-medium' : 'text-ink'}`}>
                        {String(row[c.key] ?? '—')}
                      </td>
                    ))}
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
