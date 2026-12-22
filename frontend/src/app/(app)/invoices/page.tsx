'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  type: 'sales' | 'purchase';
  status: string;
  partyName: string;
  issueDate: string;
  dueDate: string | null;
  total: number;
  amountPaid: number;
  outstanding: number;
}

const STATUSES = ['', 'draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled'];

export default function InvoicesPage() {
  const { token, me } = useAuth();
  const router = useRouter();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const currency = me?.company.currency ?? 'INR';

  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (type) params.set('type', type);
  if (status) params.set('status', status);
  if (search) params.set('search', search);

  const invoices = useQuery({
    queryKey: ['invoices', token, type, status, search, page],
    queryFn: () => apiFetch<{ data: InvoiceRow[]; pagination: { total: number } }>(`/api/invoices?${params.toString()}`, { token }),
    enabled: !!token,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        subtitle="Sales invoices and purchase bills. GST is calculated on the server from each line rate."
        icon={<SidebarFinanceIcon name="invoices" active className="h-6 w-6" />}
        actions={
          <Can module="invoices" action="create">
            <Link href="/invoices/new" className="btn-primary"><Plus className="h-4 w-4" /> New invoice</Link>
          </Can>
        }
      />

      <div className="card flex flex-wrap gap-3 p-4">
        <div>
          <label className="label" htmlFor="type">Type</label>
          <select id="type" className="input !w-40" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="sales">Sales</option>
            <option value="purchase">Purchase</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" className="input !w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace('_', ' ') : 'All statuses'}</option>)}
          </select>
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="label" htmlFor="search">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input id="search" className="input !pl-9" placeholder="Invoice number or party" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
      </div>

      {invoices.isLoading ? (
        <div className="card overflow-hidden"><TableSkeleton cols={6} /></div>
      ) : invoices.isError ? (
        <div className="card"><ErrorState message={invoices.error instanceof Error ? invoices.error.message : undefined} onRetry={() => invoices.refetch()} /></div>
      ) : (invoices.data?.data.length ?? 0) === 0 ? (
        <div className="card"><EmptyState title="No invoices yet" hint="Create a sales invoice or a purchase bill to start." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Invoice</th>
                  <th className="px-5 py-2.5">Type</th>
                  <th className="px-5 py-2.5">Party</th>
                  <th className="px-5 py-2.5">Dates</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5 text-right">Due</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoices.data?.data.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => router.push(`/invoices/${inv.id}`)}
                    className="group cursor-pointer transition hover:bg-blue-50/50"
                  >
                    <td className="px-5 py-3">
                      <Link
                        href={`/invoices/${inv.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold text-[#1E3A8A] group-hover:underline"
                      >
                        {inv.invoiceNo}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-[12px] capitalize text-ink-muted">{inv.type}</td>
                    <td className="px-5 py-3 text-ink">{inv.partyName}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">
                      {formatDate(inv.issueDate)}
                      {inv.dueDate && <span className="block text-[10px]">Due {formatDate(inv.dueDate)}</span>}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(inv.total, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ink-muted">{formatAmount(inv.outstanding, currency)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill status={inv.status} />
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-[#1E3A8A]" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[12px] text-ink-muted">
            <span>{invoices.data?.pagination.total ?? 0} invoices</span>
            <div className="flex gap-2">
              <button className="btn-ghost !py-1.5 !text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button className="btn-ghost !py-1.5 !text-xs" disabled={(invoices.data?.data.length ?? 0) < 20} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
