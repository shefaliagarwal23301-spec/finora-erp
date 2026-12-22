'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import type { Account } from '@/lib/types';
import { EmptyState, ErrorState, PageHeader, Spinner, TableSkeleton } from '@/components/ui';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface LedgerLine {
  entryId: string;
  entryNo: string;
  date: string;
  memo: string;
  source: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

interface LedgerData {
  account: { id: string; code: string; name: string };
  from: string;
  to: string;
  openingBalance: number;
  closingBalance: number;
  lines: LedgerLine[];
}

export default function LedgerPage() {
  const { token, me } = useAuth();
  const [accountId, setAccountId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';

  const accounts = useQuery({
    queryKey: ['accounts', token],
    queryFn: () => apiFetch<{ data: Account[] }>('/api/accounts', { token }),
    enabled: !!token,
  });

  const params = new URLSearchParams({ accountId });
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  const ledger = useQuery({
    queryKey: ['ledger', token, accountId, from, to],
    queryFn: () => apiFetch<{ data: LedgerData }>(`/api/ledger?${params.toString()}`, { token }),
    enabled: !!token && !!accountId,
  });

  async function exportAs(format: 'csv' | 'xlsx' | 'pdf') {
    setExporting(format);
    setError(null);
    try {
      await downloadFile(`/api/ledger/export?${params.toString()}&format=${format}`, token, `ledger.${format}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not export');
    } finally {
      setExporting(null);
    }
  }

  const data = ledger.data?.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="General Ledger"
        icon={<SidebarFinanceIcon name="ledger" active className="h-6 w-6" />}
        subtitle="Posted lines for one account, with a running balance. Exports follow the ledger exactly."
      />

      <div className="card grid gap-3 p-4 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="account">Account</label>
          <select id="account" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Select an account</option>
            {(accounts.data?.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.code} · {a.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="from">From</label>
          <input id="from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="to">To</label>
          <input id="to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!accountId ? (
        <div className="card"><EmptyState title="Pick an account" hint="Choose an account above to see its ledger." /></div>
      ) : ledger.isLoading ? (
        <div className="card overflow-hidden"><TableSkeleton cols={6} /></div>
      ) : ledger.isError ? (
        <div className="card"><ErrorState message={ledger.error instanceof Error ? ledger.error.message : undefined} onRetry={() => ledger.refetch()} /></div>
      ) : !data ? null : (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">{data.account.code} · {data.account.name}</p>
              <p className="text-[11px] text-ink-muted">{data.from} to {data.to}</p>
            </div>
            <div className="flex gap-2">
              {(['csv', 'xlsx', 'pdf'] as const).map((format) => (
                <button key={format} className="btn-ghost !py-1.5 !text-xs uppercase" onClick={() => exportAs(format)} disabled={exporting !== null}>
                  {exporting === format ? <Spinner /> : <Download className="h-3.5 w-3.5" />}
                  {format}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Entry</th>
                  <th className="px-5 py-2.5">Description</th>
                  <th className="px-5 py-2.5 text-right">Debit</th>
                  <th className="px-5 py-2.5 text-right">Credit</th>
                  <th className="px-5 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr className="bg-slate-50/60">
                  <td className="px-5 py-2.5 text-[12px] text-ink-muted" colSpan={5}>Opening balance</td>
                  <td className="px-5 py-2.5 text-right text-[12px] font-semibold tabular-nums">{formatAmount(data.openingBalance, currency)}</td>
                </tr>
                {data.lines.map((line) => (
                  <tr key={`${line.entryId}-${line.entryNo}-${line.debit}-${line.credit}`} className="hover:bg-slate-50/60">
                    <td className="px-5 py-2.5 text-[12px] text-ink-muted">{formatDate(line.date)}</td>
                    <td className="px-5 py-2.5">
                      <a href={`/journal/${line.entryId}`} className="text-[12px] font-semibold text-brand hover:underline">{line.entryNo}</a>
                      <p className="text-[10px] uppercase text-ink-faint">{line.source}</p>
                    </td>
                    <td className="px-5 py-2.5 text-ink">{line.description || line.memo}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{line.debit ? formatAmount(line.debit, currency) : '—'}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{line.credit ? formatAmount(line.credit, currency) : '—'}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{formatAmount(line.balance, currency)}</td>
                  </tr>
                ))}
                {data.lines.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-ink-muted">No posted lines in this period.</td></tr>
                )}
                <tr className="bg-slate-50/60">
                  <td className="px-5 py-2.5 text-[12px] font-semibold text-ink" colSpan={5}>Closing balance</td>
                  <td className="px-5 py-2.5 text-right text-[12px] font-bold tabular-nums">{formatAmount(data.closingBalance, currency)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
