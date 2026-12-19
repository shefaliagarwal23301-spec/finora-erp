'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface Line {
  id: string;
  description: string;
  quantity: number;
  rate: number;
  gstRate: number;
  amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

interface Invoice {
  id: string;
  invoiceNo: string;
  type: 'sales' | 'purchase';
  status: string;
  storedStatus: string;
  partyName: string;
  issueDate: string;
  dueDate: string | null;
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  outstanding: number;
  journalEntryId: string | null;
  notes: string;
  lines: Line[];
}

interface BankAccount { id: string; name: string; balance: number }

export default function InvoiceDetailPage() {
  const id = useParams<{ id: string }>()?.id ?? '';
  const { token, me } = useAuth();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('neft');
  const [bankAccountId, setBankAccountId] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const currency = me?.company.currency ?? 'INR';

  const invoice = useQuery({
    queryKey: ['invoice', token, id],
    queryFn: () => apiFetch<{ data: Invoice }>(`/api/invoices/${id}`, { token }),
    enabled: !!token && !!id,
  });

  const banks = useQuery({
    queryKey: ['bank-accounts', token],
    queryFn: () => apiFetch<{ data: BankAccount[] }>('/api/banking/bank-accounts', { token }),
    enabled: !!token,
  });

  async function postInvoice() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/invoices/${id}/post`, { method: 'POST', token, body: {} });
      await queryClient.invalidateQueries({ queryKey: ['invoice', token, id] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not post this invoice');
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/invoices/${id}/payments`, {
        method: 'POST',
        token,
        body: { amount: Number(amount), paymentDate, method, bankAccountId, reference },
      });
      setAmount('');
      await queryClient.invalidateQueries({ queryKey: ['invoice', token, id] });
      await queryClient.invalidateQueries({ queryKey: ['bank-accounts', token] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record this payment');
    } finally {
      setBusy(false);
    }
  }

  const data = invoice.data?.data;
  const canPay = data && ['sent', 'partially_paid', 'overdue'].includes(data.status);

  return (
    <div className="space-y-5">
      <Link href="/invoices" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted hover:text-brand">
        <ArrowLeft className="h-3.5 w-3.5" /> All invoices
      </Link>

      {invoice.isLoading ? (
        <div className="card overflow-hidden"><TableSkeleton cols={5} /></div>
      ) : invoice.isError ? (
        <div className="card"><ErrorState message={invoice.error instanceof Error ? invoice.error.message : undefined} onRetry={() => invoice.refetch()} /></div>
      ) : !data ? null : (
        <>
          <PageHeader
            title={data.invoiceNo}
            subtitle={`${data.type === 'sales' ? 'Sales invoice' : 'Purchase bill'} · ${data.partyName}`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={data.status} />
                <Link href={`/invoices/${id}/print`} className="btn-ghost"><Printer className="h-4 w-4" /> Print view</Link>
                {data.storedStatus === 'draft' && (
                  <Can module="invoices" action="manage">
                    <button className="btn-primary" onClick={postInvoice} disabled={busy}>{busy ? <Spinner /> : null} Post invoice</button>
                  </Can>
                )}
              </div>
            }
          />

          {error && <Alert>{error}</Alert>}

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="card overflow-hidden lg:col-span-2">
              <div className="grid gap-3 border-b border-line px-5 py-4 text-sm sm:grid-cols-3">
                <div><p className="text-[10px] uppercase text-ink-faint">Issue date</p><p className="font-medium">{formatDate(data.issueDate)}</p></div>
                <div><p className="text-[10px] uppercase text-ink-faint">Due date</p><p className="font-medium">{data.dueDate ? formatDate(data.dueDate) : '—'}</p></div>
                <div><p className="text-[10px] uppercase text-ink-faint">Journal entry</p>
                  {data.journalEntryId ? <Link href={`/journal/${data.journalEntryId}`} className="font-semibold text-brand hover:underline">View entry</Link> : <p className="text-ink-muted">Not posted</p>}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="table-head">
                      <th className="px-5 py-2.5">Description</th>
                      <th className="px-4 py-2.5 text-right">Qty</th>
                      <th className="px-4 py-2.5 text-right">Rate</th>
                      <th className="px-4 py-2.5 text-right">GST</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-5 py-3 text-ink">{line.description}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{line.quantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatAmount(line.rate, currency)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{line.gstRate}%</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatAmount(line.amount, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="space-y-1.5 border-t border-line px-5 py-4 text-sm">
                <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span className="tabular-nums">{formatAmount(data.subtotal, currency)}</span></div>
                {data.cgst > 0 && <div className="flex justify-between"><span className="text-ink-muted">CGST</span><span className="tabular-nums">{formatAmount(data.cgst, currency)}</span></div>}
                {data.sgst > 0 && <div className="flex justify-between"><span className="text-ink-muted">SGST</span><span className="tabular-nums">{formatAmount(data.sgst, currency)}</span></div>}
                {data.igst > 0 && <div className="flex justify-between"><span className="text-ink-muted">IGST</span><span className="tabular-nums">{formatAmount(data.igst, currency)}</span></div>}
                <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><span>Total</span><span className="tabular-nums">{formatAmount(data.total, currency)}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Paid</span><span className="tabular-nums">{formatAmount(data.amountPaid, currency)}</span></div>
                <div className="flex justify-between font-semibold text-ink"><span>Outstanding</span><span className="tabular-nums">{formatAmount(data.outstanding, currency)}</span></div>
                <p className="pt-1 text-[11px] text-ink-muted">GST figures are calculation support only, not a filed return.</p>
              </div>
            </div>

            <div className="card p-5">
              <p className="text-sm font-semibold text-ink">Record payment</p>
              {!canPay ? (
                <p className="mt-2 text-[12px] text-ink-muted">
                  {data.storedStatus === 'draft' ? 'Post the invoice first.' : 'This invoice has no outstanding balance.'}
                </p>
              ) : (
                <form onSubmit={recordPayment} className="mt-3 space-y-3">
                  <div><label className="label">Amount</label><input type="number" min="0.01" step="0.01" className="input" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(data.outstanding)} /></div>
                  <div><label className="label">Date</label><input type="date" className="input" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></div>
                  <div>
                    <label className="label">Method</label>
                    <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                      {['cash', 'upi', 'neft', 'cheque', 'card', 'other'].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Bank or cash account</label>
                    <select className="input" required value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)}>
                      <option value="">Select an account</option>
                      {(banks.data?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  </div>
                  <div><label className="label">Reference</label><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} /></div>
                  <button type="submit" className="btn-primary w-full" disabled={busy || !bankAccountId}>{busy ? <Spinner /> : null} Save payment</button>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
