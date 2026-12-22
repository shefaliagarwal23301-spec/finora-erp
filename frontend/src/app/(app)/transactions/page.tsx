'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Download, Search } from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface TransactionRow {
  id: string;
  entryNo: string;
  date: string;
  memo: string;
  source: string;
  status: string;
  isDemo: boolean;
  amount: number;
  user: string;
}

const SOURCES = ['', 'manual', 'invoice', 'payment', 'expense', 'opening', 'bank', 'transfer', 'reversal'];

export default function TransactionsPage() {
  const { token, me } = useAuth();
  const router = useRouter();
  const [source, setSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';

  const params = new URLSearchParams({ page: String(page), pageSize: '25' });
  if (source) params.set('source', source);
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);
  if (search.trim()) params.set('search', search.trim());

  const txns = useQuery({
    queryKey: ['transactions', token, source, dateFrom, dateTo, search, page],
    queryFn: () =>
      apiFetch<{ data: TransactionRow[]; pagination: { total: number } }>(`/api/transactions?${params.toString()}`, { token }),
    enabled: !!token,
  });

  async function onExport(format: 'csv' | 'xlsx') {
    setExportErr(null);
    try {
      const q = new URLSearchParams(params);
      q.set('format', format);
      await downloadFile(`/api/transactions/export?${q.toString()}`, token, `transactions.${format}`);
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Export failed');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transactions"
        subtitle="Posted financial activity across journal entries, invoices, payments, expenses and transfers."
        icon={<SidebarFinanceIcon name="transactions" active className="h-6 w-6" />}
        actions={
          <Can module="reports" action="export">
            <button onClick={() => onExport('csv')} className="btn-ghost">
              <Download className="h-4 w-4" /> CSV
            </button>
            <button onClick={() => onExport('xlsx')} className="btn-ghost">
              <Download className="h-4 w-4" /> Excel
            </button>
          </Can>
        }
      />

      {exportErr && <Alert>{exportErr}</Alert>}

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="source">Source</label>
          <select id="source" className="input" value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>{s ? s : 'All sources'}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="from">From</label>
          <input id="from" type="date" className="input" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} />
        </div>
        <div>
          <label className="label" htmlFor="to">To</label>
          <input id="to" type="date" className="input" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} />
        </div>
        <div>
          <label className="label" htmlFor="search">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              id="search"
              className="input !pl-9"
              placeholder="Entry no, memo or user"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
        </div>
      </div>

      {txns.isLoading ? (
        <div className="card overflow-hidden"><TableSkeleton cols={6} /></div>
      ) : txns.isError ? (
        <div className="card"><ErrorState message={txns.error instanceof Error ? txns.error.message : undefined} onRetry={() => txns.refetch()} /></div>
      ) : (txns.data?.data.length ?? 0) === 0 ? (
        <div className="card"><EmptyState title="No posted transactions found" hint="Try widening the filters or post a journal entry." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Entry</th>
                  <th className="px-5 py-2.5">Source</th>
                  <th className="px-5 py-2.5">Description</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5">User</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {txns.data?.data.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => router.push(`/journal/${t.id}`)}
                    className="group cursor-pointer transition hover:bg-blue-50/50"
                  >
                    <td className="px-5 py-3 text-[12px] text-ink-muted whitespace-nowrap">{formatDate(t.date)}</td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/journal/${t.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold text-[#1E3A8A] group-hover:underline"
                      >
                        {t.entryNo}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-[12px] capitalize text-ink-muted">{t.source}</td>
                    <td className="px-5 py-3 text-ink">{t.memo || '—'}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(t.amount, currency)}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{t.user}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill status={t.status} />
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-[#1E3A8A]" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[12px] text-ink-muted">
            <span>{txns.data?.pagination.total ?? 0} transactions</span>
            <div className="flex gap-2">
              <button className="btn-ghost !py-1.5 !text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button className="btn-ghost !py-1.5 !text-xs" disabled={(txns.data?.data.length ?? 0) < 25} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
