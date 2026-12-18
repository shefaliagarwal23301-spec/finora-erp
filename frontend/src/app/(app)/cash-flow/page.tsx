'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download } from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatCompact } from '@/lib/format';
import { Alert, ErrorState, PageHeader, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface CashFlowResponse {
  cashBalance: number;
  series: { month: string; inflow: number; outflow: number; net: number }[];
  projection: { month: string; projected: number }[];
  upcoming: {
    receivable30: number;
    receivable60: number;
    receivable90: number;
    payable30: number;
    payable60: number;
    payable90: number;
  };
}

interface CashFlowStatement {
  title: string;
  period: string;
  rows: Record<string, string>[];
  summary: string[];
}

export default function CashFlowPage() {
  const { token, me } = useAuth();
  const [months, setMonths] = useState(6);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';

  const cf = useQuery({
    queryKey: ['cash-flow', token, months],
    queryFn: () => apiFetch<{ data: CashFlowResponse }>(`/api/banking/cash-flow?months=${months}`, { token }),
    enabled: !!token,
  });

  const statement = useQuery({
    queryKey: ['report-cash-flow', token],
    queryFn: () => apiFetch<{ data: CashFlowStatement }>('/api/reports/cash-flow', { token }),
    enabled: !!token,
  });

  async function onExport(format: 'csv' | 'xlsx' | 'pdf') {
    setExportErr(null);
    try {
      await downloadFile(`/api/reports/cash-flow/export?format=${format}`, token, `cash-flow.${format}`);
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Export failed');
    }
  }

  const data = cf.data?.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cash Flow"
        subtitle="Monthly bank inflows, outflows, upcoming receivables/payables and indirect cash flow statement."
        actions={
          <>
            <select className="input !w-36" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              <option value={3}>3 months</option>
              <option value={6}>6 months</option>
              <option value={12}>12 months</option>
            </select>
            <Can module="reports" action="export">
              <button onClick={() => onExport('pdf')} className="btn-ghost">
                <Download className="h-4 w-4" /> PDF
              </button>
              <button onClick={() => onExport('xlsx')} className="btn-ghost">
                <Download className="h-4 w-4" /> Excel
              </button>
            </Can>
          </>
        }
      />

      {exportErr && <Alert>{exportErr}</Alert>}

      {cf.isLoading ? (
        <div className="card h-72 animate-pulse" />
      ) : cf.isError || !data ? (
        <div className="card"><ErrorState message={cf.error instanceof Error ? cf.error.message : undefined} onRetry={() => cf.refetch()} /></div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Current bank & cash</p>
              <p className="mt-2 text-xl font-bold tabular-nums text-navy">{formatAmount(data.cashBalance, currency)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Receivable (30d)</p>
              <p className="mt-2 text-xl font-bold tabular-nums text-emerald-700">{formatAmount(data.upcoming.receivable30, currency)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Payable (30d)</p>
              <p className="mt-2 text-xl font-bold tabular-nums text-red-600">{formatAmount(data.upcoming.payable30, currency)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Net 90d pipeline</p>
              <p className="mt-2 text-xl font-bold tabular-nums text-brand">
                {formatAmount(data.upcoming.receivable90 - data.upcoming.payable90, currency)}
              </p>
            </div>
          </div>

          <div className="card p-5">
            <p className="mb-4 text-sm font-semibold text-navy">Monthly cash inflows vs outflows</p>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 11, fill: '#64748B' }} width={72} />
                  <Tooltip formatter={(val) => formatAmount(Number(val), currency)} />
                  <Bar dataKey="inflow" name="Inflow" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="outflow" name="Outflow" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <p className="text-sm font-semibold text-ink">
            {statement.data?.data.title ?? 'Cash Flow Statement'} {statement.data?.data.period ? `· ${statement.data.data.period}` : ''}
          </p>
        </div>
        {statement.isLoading ? (
          <TableSkeleton cols={3} />
        ) : statement.isError ? (
          <ErrorState message={statement.error instanceof Error ? statement.error.message : undefined} onRetry={() => statement.refetch()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Section</th>
                  <th className="px-5 py-2.5">Line item</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {statement.data?.data.rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 text-[12px] font-medium text-ink-muted">{r.group}</td>
                    <td className="px-5 py-3 text-ink">{r.line}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(Number(r.amount), currency)}</td>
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
