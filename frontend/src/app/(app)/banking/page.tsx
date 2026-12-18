'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ClipboardCheck, Landmark, Plus, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatAmount, formatDate } from '@/lib/format';
import { Alert, EmptyState, ErrorState, PageHeader, Spinner, StatusPill, TableSkeleton } from '@/components/ui';
import { Can } from '@/components/Can';

interface BankAccount {
  id: string;
  name: string;
  type: 'bank' | 'cash';
  glCode: string | null;
  glName: string | null;
  openingBalance: number;
  balance: number;
  isActive: boolean;
}

interface BankTxn {
  id: string;
  bank_account_id: string;
  txn_date: string;
  description: string;
  debit: number;
  credit: number;
  reference: string;
  status: string;
}

interface PaymentRow {
  id: string;
  type: string;
  payment_date: string;
  amount: number;
  method: string;
  status: string;
  invoiceNo: string | null;
  bankAccountName: string | null;
}

export default function BankingPage() {
  const { token, me } = useAuth();
  const qc = useQueryClient();
  const currency = me?.company.currency ?? 'INR';

  const [panel, setPanel] = useState<'none' | 'account' | 'txn' | 'transfer' | 'import'>('none');
  const [selectedBank, setSelectedBank] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'bank' | 'cash'>('bank');
  const [accOpening, setAccOpening] = useState('0');

  const [txnBank, setTxnBank] = useState('');
  const [txnDate, setTxnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txnDesc, setTxnDesc] = useState('');
  const [txnKind, setTxnKind] = useState<'credit' | 'debit'>('debit');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnRef, setTxnRef] = useState('');

  const [fromBank, setFromBank] = useState('');
  const [toBank, setToBank] = useState('');
  const [transferAmt, setTransferAmt] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [transferDesc, setTransferDesc] = useState('');

  const [importBank, setImportBank] = useState('');
  const [importCsv, setImportCsv] = useState('date,description,debit,credit,reference\n');

  const banks = useQuery({
    queryKey: ['bank-accounts', token],
    queryFn: () => apiFetch<{ data: BankAccount[] }>('/api/banking/bank-accounts', { token }),
    enabled: !!token,
  });

  const txns = useQuery({
    queryKey: ['bank-transactions', token, selectedBank],
    queryFn: () => {
      const q = new URLSearchParams({ pageSize: '50' });
      if (selectedBank) q.set('bankAccountId', selectedBank);
      return apiFetch<{ data: BankTxn[] }>(`/api/banking/bank-transactions?${q.toString()}`, { token });
    },
    enabled: !!token,
  });

  const payments = useQuery({
    queryKey: ['payments', token],
    queryFn: () => apiFetch<{ data: PaymentRow[] }>('/api/banking/payments?pageSize=20', { token }),
    enabled: !!token,
  });

  const createBank = useMutation({
    mutationFn: () =>
      apiFetch('/api/banking/bank-accounts', {
        token,
        method: 'POST',
        body: { name: accName, type: accType, openingBalance: Number(accOpening) || 0 },
      }),
    onSuccess: () => {
      setPanel('none');
      setAccName('');
      setAccOpening('0');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['bank-accounts'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not create bank account'),
  });

  const createTxn = useMutation({
    mutationFn: () =>
      apiFetch('/api/banking/bank-transactions', {
        token,
        method: 'POST',
        body: {
          bankAccountId: txnBank || banks.data?.data[0]?.id,
          txnDate,
          description: txnDesc,
          debit: txnKind === 'debit' ? Number(txnAmount) : 0,
          credit: txnKind === 'credit' ? Number(txnAmount) : 0,
          reference: txnRef,
        },
      }),
    onSuccess: () => {
      setPanel('none');
      setTxnDesc('');
      setTxnAmount('');
      setTxnRef('');
      setErr(null);
      qc.invalidateQueries({ queryKey: ['bank-transactions'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not save bank transaction'),
  });

  const createTransfer = useMutation({
    mutationFn: () =>
      apiFetch('/api/banking/transfers', {
        token,
        method: 'POST',
        body: {
          fromBankAccountId: fromBank,
          toBankAccountId: toBank,
          amount: Number(transferAmt),
          transferDate,
          description: transferDesc,
        },
      }),
    onSuccess: () => {
      setPanel('none');
      setTransferAmt('');
      setTransferDesc('');
      setErr(null);
      setOkMsg('Transfer posted to the general ledger.');
      qc.invalidateQueries({ queryKey: ['bank-accounts'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Could not post transfer'),
  });

  const runImport = useMutation({
    mutationFn: () =>
      apiFetch<{ data: { imported: number; skipped: number } }>('/api/banking/bank-transactions/import', {
        token,
        method: 'POST',
        body: { bankAccountId: importBank || banks.data?.data[0]?.id, csv: importCsv, preview: false },
      }),
    onSuccess: (res) => {
      setPanel('none');
      setErr(null);
      setOkMsg(`Imported ${res.data.imported} rows (${res.data.skipped} duplicates skipped).`);
      qc.invalidateQueries({ queryKey: ['bank-transactions'] });
    },
    onError: (e) => setErr(e instanceof Error ? e.message : 'Import failed'),
  });

  const bankList = banks.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bank & Cash Accounts"
        subtitle="Balances reflect posted ledger entries. Import statements and transfer funds between accounts."
        actions={
          <>
            <Link href="/banking/reconciliation" className="btn-ghost">
              <ClipboardCheck className="h-4 w-4" /> Reconciliation
            </Link>
            <Can module="banking" action="create">
              <button onClick={() => setPanel(panel === 'transfer' ? 'none' : 'transfer')} className="btn-ghost">
                <ArrowLeftRight className="h-4 w-4" /> Transfer
              </button>
              <button onClick={() => setPanel(panel === 'import' ? 'none' : 'import')} className="btn-ghost">
                <Upload className="h-4 w-4" /> Import CSV
              </button>
              <button onClick={() => setPanel(panel === 'txn' ? 'none' : 'txn')} className="btn-ghost">
                <Plus className="h-4 w-4" /> Statement line
              </button>
              <button onClick={() => setPanel(panel === 'account' ? 'none' : 'account')} className="btn-primary">
                <Plus className="h-4 w-4" /> Add account
              </button>
            </Can>
          </>
        }
      />

      {err && <Alert>{err}</Alert>}
      {okMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{okMsg}</div>
      )}

      {panel === 'account' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createBank.mutate();
          }}
          className="card grid gap-4 p-5 sm:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label className="label">Account name</label>
            <input className="input" placeholder="HDFC Current Account" value={accName} onChange={(e) => setAccName(e.target.value)} required />
          </div>
          <div>
            <label className="label">Type</label>
            <select className="input" value={accType} onChange={(e) => setAccType(e.target.value as 'bank' | 'cash')}>
              <option value="bank">Bank</option>
              <option value="cash">Cash</option>
            </select>
          </div>
          <div>
            <label className="label">Opening balance</label>
            <input type="number" step="0.01" min="0" className="input" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-4">
            <button type="button" onClick={() => setPanel('none')} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={createBank.isPending} className="btn-primary">
              {createBank.isPending && <Spinner />} Create account
            </button>
          </div>
        </form>
      )}

      {panel === 'txn' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTxn.mutate();
          }}
          className="card grid gap-4 p-5 sm:grid-cols-3"
        >
          <div>
            <label className="label">Bank account</label>
            <select className="input" value={txnBank || bankList[0]?.id || ''} onChange={(e) => setTxnBank(e.target.value)}>
              {bankList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} required />
          </div>
          <div>
            <label className="label">Direction</label>
            <select className="input" value={txnKind} onChange={(e) => setTxnKind(e.target.value as 'credit' | 'debit')}>
              <option value="debit">Deposit / Credit in bank (+)</option>
              <option value="credit">Withdrawal / Debit in bank (-)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Description</label>
            <input className="input" value={txnDesc} onChange={(e) => setTxnDesc(e.target.value)} required />
          </div>
          <div>
            <label className="label">Amount</label>
            <input type="number" step="0.01" min="0.01" className="input" value={txnAmount} onChange={(e) => setTxnAmount(e.target.value)} required />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Reference</label>
            <input className="input" value={txnRef} onChange={(e) => setTxnRef(e.target.value)} placeholder="UTR / cheque no" />
          </div>
          <div className="flex items-end justify-end gap-2">
            <button type="button" onClick={() => setPanel('none')} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={createTxn.isPending} className="btn-primary">Save line</button>
          </div>
        </form>
      )}

      {panel === 'transfer' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTransfer.mutate();
          }}
          className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="label">From account</label>
            <select className="input" value={fromBank} onChange={(e) => setFromBank(e.target.value)} required>
              <option value="">Select…</option>
              {bankList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">To account</label>
            <select className="input" value={toBank} onChange={(e) => setToBank(e.target.value)} required>
              <option value="">Select…</option>
              {bankList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Amount</label>
            <input type="number" step="0.01" min="0.01" className="input" value={transferAmt} onChange={(e) => setTransferAmt(e.target.value)} required />
          </div>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required />
          </div>
          <div className="sm:col-span-3">
            <label className="label">Description</label>
            <input className="input" value={transferDesc} onChange={(e) => setTransferDesc(e.target.value)} placeholder="Internal fund transfer" />
          </div>
          <div className="flex items-end justify-end gap-2">
            <button type="button" onClick={() => setPanel('none')} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={createTransfer.isPending} className="btn-primary">Post transfer</button>
          </div>
        </form>
      )}

      {panel === 'import' && (
        <div className="card space-y-3 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Bank account</label>
              <select className="input" value={importBank || bankList[0]?.id || ''} onChange={(e) => setImportBank(e.target.value)}>
                {bankList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="label">CSV (date,description,debit,credit,reference)</label>
            <textarea className="input min-h-[110px] font-mono text-xs" value={importCsv} onChange={(e) => setImportCsv(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setPanel('none')} className="btn-ghost">Cancel</button>
            <button disabled={runImport.isPending} onClick={() => runImport.mutate()} className="btn-primary">Import statement</button>
          </div>
        </div>
      )}

      {banks.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="card h-28 animate-pulse" />)}
        </div>
      ) : banks.isError ? (
        <div className="card"><ErrorState message={banks.error instanceof Error ? banks.error.message : undefined} onRetry={() => banks.refetch()} /></div>
      ) : bankList.length === 0 ? (
        <div className="card"><EmptyState title="No bank or cash accounts" hint="Add a bank or cash account to start tracking balances." /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bankList.map((b) => (
            <button
              key={b.id}
              onClick={() => setSelectedBank(selectedBank === b.id ? '' : b.id)}
              className={`card p-5 text-left transition ${selectedBank === b.id ? 'ring-2 ring-brand' : 'hover:border-brand/40'}`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-navy">
                  <Landmark className="h-4 w-4 text-brand" /> {b.name}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                  {b.type}
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-navy">{formatAmount(b.balance, currency)}</p>
              <p className="mt-1 text-[11px] text-ink-muted">
                GL {b.glCode ?? '—'} {b.glName ?? ''}
              </p>
            </button>
          ))}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <p className="text-sm font-semibold text-ink">
            Bank statement transactions {selectedBank ? '(filtered)' : ''}
          </p>
          {selectedBank && (
            <button onClick={() => setSelectedBank('')} className="text-xs font-semibold text-brand hover:underline">
              Show all
            </button>
          )}
        </div>
        {txns.isLoading ? (
          <TableSkeleton cols={5} />
        ) : (txns.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No statement lines" hint="Add a statement line or import a CSV statement." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Description</th>
                  <th className="px-5 py-2.5">Reference</th>
                  <th className="px-5 py-2.5 text-right">Debit</th>
                  <th className="px-5 py-2.5 text-right">Credit</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {txns.data?.data.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 text-[12px] text-ink-muted whitespace-nowrap">{formatDate(t.txn_date)}</td>
                    <td className="px-5 py-3 text-ink">{t.description}</td>
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{t.reference || '—'}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{t.debit > 0 ? formatAmount(t.debit, currency) : '—'}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{t.credit > 0 ? formatAmount(t.credit, currency) : '—'}</td>
                    <td className="px-5 py-3"><StatusPill status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(payments.data?.data.length ?? 0) > 0 && (
        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <p className="text-sm font-semibold text-ink">Recent payments & receipts</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Type</th>
                  <th className="px-5 py-2.5">Account</th>
                  <th className="px-5 py-2.5">Method</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payments.data?.data.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 text-[12px] text-ink-muted">{formatDate(p.payment_date)}</td>
                    <td className="px-5 py-3 capitalize">{p.type}{p.invoiceNo ? ` · ${p.invoiceNo}` : ''}</td>
                    <td className="px-5 py-3 text-ink-muted">{p.bankAccountName ?? '—'}</td>
                    <td className="px-5 py-3 uppercase text-[11px] text-ink-muted">{p.method}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatAmount(p.amount, currency)}</td>
                    <td className="px-5 py-3"><StatusPill status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
