'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Download, Plus } from 'lucide-react';
import { apiFetch, downloadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface AgingRow {
  partyId: string;
  partyName: string;
  outstanding: number;
  b0_30: number;
  b31_60: number;
  b61_90: number;
  b90_plus: number;
}

interface AgingTotals {
  outstanding: number;
  b0_30: number;
  b31_60: number;
  b61_90: number;
  b90_plus: number;
}

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  status: string;
  partyName: string;
  issueDate: string;
  dueDate: string | null;
  total: number;
  amountPaid: number;
  outstanding: number;
}

export function AgingInvoicesView({ type }: { type: 'sales' | 'purchase' }) {
  const { token, me } = useAuth();
  const router = useRouter();
  const [exportErr, setExportErr] = useState<string | null>(null);
  const currency = me?.company.currency ?? 'INR';
  const isSales = type === 'sales';

  const aging = useQuery({
    queryKey: ['aging', type, token],
    queryFn: () => apiFetch<{ data: AgingRow[]; totals: AgingTotals }>(`/api/invoices/aging?type=${type}`, { token }),
    enabled: !!token,
  });

  const invoices = useQuery({
    queryKey: ['invoices-open', type, token],
    queryFn: () => apiFetch<{ data: InvoiceRow[] }>(`/api/invoices?type=${type}&pageSize=50`, { token }),
    enabled: !!token,
  });

  async function onExport() {
    setExportErr(null);
    try {
      await downloadFile(
        `/api/invoices/aging/export?type=${type}`,
        token,
        `${isSales ? 'receivables' : 'payables'}-aging.csv`,
      );
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Could not export aging report');
    }
  }

  const totals = aging.data?.totals ?? { outstanding: 0, b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0 };
  const openInvoices = (invoices.data?.data ?? []).filter((i) => i.outstanding > 0 || i.status === 'draft');

  return (
    <div className="space-y-6">
      <PageHeader
        title={isSales ? 'Accounts Receivable' : 'Accounts Payable'}
        subtitle={
          isSales
            ? 'Customer balances, aging buckets and open sales invoices.'
            : 'Vendor balances, aging buckets and open purchase bills.'
        }
        actions={
          <>
            <Can module="reports" action="export">
              <button onClick={onExport} className="btn-ghost">
                <Download className="h-4 w-4" /> Export CSV
              </button>
            </Can>
            <Can module="invoices" action="create">
              <Link href="/invoices/new" className="btn-primary">
                <Plus className="h-4 w-4" /> {isSales ? 'New sales invoice' : 'New purchase bill'}
              </Link>
            </Can>
          </>
        }
      />

      {exportErr && <Alert>{exportErr}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total outstanding', value: totals.outstanding, highlight: true },
          { label: '0–30 days', value: totals.b0_30 },
          { label: '31–60 days', value: totals.b31_60 },
          { label: '61–90 days', value: totals.b61_90 },
          { label: '90+ days', value: totals.b90_plus },
        ].map((card) => (
          <div key={card.label} className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{card.label}</p>
            <p className={`mt-2 text-lg font-bold tabular-nums ${card.highlight ? 'text-brand' : 'text-navy'}`}>
              {formatAmount(card.value, currency)}
            </p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <p className="text-sm font-semibold text-ink">Aging by {isSales ? 'customer' : 'vendor'}</p>
        </div>
        {aging.isLoading ? (
          <TableSkeleton cols={6} />
        ) : aging.isError ? (
          <ErrorState message={aging.error instanceof Error ? aging.error.message : undefined} onRetry={() => aging.refetch()} />
        ) : (aging.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            title={`No outstanding ${isSales ? 'receivables' : 'payables'}`}
            hint={`Posted ${isSales ? 'sales invoices' : 'purchase bills'} with a balance due appear here.`}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">{isSales ? 'Customer' : 'Vendor'}</th>
                  <th className="px-5 py-2.5 text-right">Outstanding</th>
                  <th className="px-5 py-2.5 text-right">0–30d</th>
                  <th className="px-5 py-2.5 text-right">31–60d</th>
                  <th className="px-5 py-2.5 text-right">61–90d</th>
                  <th className="px-5 py-2.5 text-right">90+d</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {aging.data?.data.map((r) => (
                  <tr key={r.partyId} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-ink">{r.partyName}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(r.outstanding, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ink-muted">{formatAmount(r.b0_30, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ink-muted">{formatAmount(r.b31_60, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-ink-muted">{formatAmount(r.b61_90, currency)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-red-600">{formatAmount(r.b90_plus, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <p className="text-sm font-semibold text-ink">{isSales ? 'Sales invoices' : 'Purchase bills'}</p>
          <Link href="/invoices" className="text-[12px] font-semibold text-brand hover:underline">
            All invoices
          </Link>
        </div>
        {invoices.isLoading ? (
          <TableSkeleton cols={6} />
        ) : invoices.isError ? (
          <ErrorState message={invoices.error instanceof Error ? invoices.error.message : undefined} onRetry={() => invoices.refetch()} />
        ) : openInvoices.length === 0 ? (
          <EmptyState title="Nothing open" hint="All documents are settled or none created yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Number</th>
                  <th className="px-5 py-2.5">{isSales ? 'Customer' : 'Vendor'}</th>
                  <th className="px-5 py-2.5">Issue date</th>
                  <th className="px-5 py-2.5">Due date</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5 text-right">Due</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {openInvoices.map((inv) => (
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
                    <td className="px-5 py-3 text-ink">{inv.partyName}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{formatDate(inv.issueDate)}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{formatDate(inv.dueDate)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatAmount(inv.total, currency)}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(inv.outstanding, currency)}</td>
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
        )}
      </div>
    </div>
  );
}
