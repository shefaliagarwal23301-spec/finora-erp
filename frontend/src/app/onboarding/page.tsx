'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, Landmark, Plus, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Account } from '@/lib/types';
import { Alert, Spinner } from '@/components/ui';

const STEPS = ['Company details', 'Financial year', 'Currency', 'Chart of accounts', 'Opening balances', 'Bank accounts'];
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const MOBILE = /^[6-9][0-9]{9}$/;
const PINCODE = /^[0-9]{6}$/;
const GSTIN = /^[0-9]{2}[A-Z0-9]{13}$/;

interface CompanyForm {
  name: string;
  legalName: string;
  pan: string;
  gstin: string;
  officialEmail: string;
  mobile: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
}

interface BankRow {
  name: string;
  type: 'bank' | 'cash';
  openingBalance: string;
}

function fyForMonth(startMonth: number): { label: string; startDate: string; endDate: string } {
  const now = new Date();
  const m = now.getMonth() + 1;
  const startYear = m >= startMonth ? now.getFullYear() : now.getFullYear() - 1;
  const start = new Date(startYear, startMonth - 1, 1);
  const end = new Date(startYear + 1, startMonth - 1, 0);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    label: `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
    startDate: iso(start),
    endDate: iso(end),
  };
}

export default function OnboardingPage() {
  const { ready, me, token, refreshMe } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [company, setCompany] = useState<CompanyForm>({
    name: '',
    legalName: '',
    pan: '',
    gstin: '',
    officialEmail: '',
    mobile: '',
    addressLine1: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [fyStartMonth, setFyStartMonth] = useState(4);
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
  const [opening, setOpening] = useState<Record<string, { debit: string; credit: string }>>({});
  const [banks, setBanks] = useState<BankRow[]>([{ name: '', type: 'bank', openingBalance: '0' }]);

  // Guard and initial load.
  useEffect(() => {
    if (!ready) return;
    if (!me) {
      router.replace('/login');
      return;
    }
    if (me.company.onboardingStatus === 'completed') {
      router.replace('/dashboard');
      return;
    }
    (async () => {
      try {
        const res = await apiFetch<{
          data: {
            company: Record<string, unknown>;
            accounts: Account[];
            financialYears: unknown[];
          };
        }>('/api/onboarding', { token });
        const c = res.data.company as Record<string, string | number | null>;
        setCompany({
          name: (c.name as string) ?? '',
          legalName: (c.legal_name as string) ?? '',
          pan: (c.pan as string) ?? '',
          gstin: (c.gstin as string) ?? '',
          officialEmail: (c.official_email as string) ?? '',
          mobile: (c.mobile as string) ?? '',
          addressLine1: (c.address_line1 as string) ?? '',
          city: (c.city as string) ?? '',
          state: (c.state as string) ?? '',
          pincode: (c.pincode as string) ?? '',
        });
        setFyStartMonth((c.fy_start_month as number) ?? 4);
        setBaseCurrency((c.base_currency as string) ?? 'INR');
        setDateFormat((c.date_format as string) ?? 'DD/MM/YYYY');
        setAccounts(res.data.accounts);
        const progress = (c.onboarding_data as { step?: number } | null)?.step;
        if (progress && progress >= 1 && progress <= 6) setStep(progress);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load onboarding');
      } finally {
        setLoading(false);
      }
    })();
  }, [ready, me, token, router]);

  const totalDebit = useMemo(
    () => Object.values(opening).reduce((s, v) => s + (Number(v.debit) || 0), 0),
    [opening],
  );
  const totalCredit = useMemo(
    () => Object.values(opening).reduce((s, v) => s + (Number(v.credit) || 0), 0),
    [opening],
  );
  const balanced = Math.abs(totalDebit - totalCredit) < 0.005;

  async function saveProgress(nextStep: number) {
    try {
      await apiFetch('/api/onboarding', { method: 'PATCH', token, body: { data: { step: nextStep } } });
    } catch {
      // Progress is best-effort.
    }
  }

  async function saveCompany() {
    await apiFetch('/api/company', {
      method: 'PATCH',
      token,
      body: {
        name: company.name,
        legalName: company.legalName || company.name,
        pan: company.pan,
        gstin: company.gstin.trim() ? company.gstin.trim().toUpperCase() : '',
        officialEmail: company.officialEmail,
        mobile: company.mobile,
        addressLine1: company.addressLine1,
        city: company.city,
        state: company.state,
        pincode: company.pincode,
        baseCurrency,
        dateFormat,
        fyStartMonth,
      },
    });
  }

  function validateStep(): string | null {
    if (step === 1) {
      if (company.name.trim().length < 2) return 'Enter the legal company name.';
      if (!PAN.test(company.pan.toUpperCase())) return 'PAN must be 10 characters like AAAAA9999A.';
      if (company.gstin.trim() && !GSTIN.test(company.gstin.trim().toUpperCase())) return 'GSTIN must be 15 characters starting with 2 digits.';
      if (!MOBILE.test(company.mobile)) return 'Enter a 10-digit mobile number.';
      if (company.addressLine1.trim().length < 5) return 'Enter the registered address.';
      if (company.city.trim().length < 2) return 'Enter the city.';
      if (company.state.trim().length < 2) return 'Enter the state.';
      if (!PINCODE.test(company.pincode)) return 'Enter a 6-digit pincode.';
    }
    if (step === 5 && !balanced) {
      return 'Opening balances must balance: total debit must equal total credit.';
    }
    return null;
  }

  async function next() {
    setError(null);
    const problem = validateStep();
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      if (step === 1 || step === 3) await saveCompany();
      if (step === 2) {
        const fy = fyForMonth(fyStartMonth);
        await apiFetch('/api/company/financial-years', {
          method: 'POST',
          token,
          body: { label: fy.label, startDate: fy.startDate, endDate: fy.endDate, isCurrent: true },
        });
        await apiFetch('/api/company', { method: 'PATCH', token, body: { fyStartMonth } });
      }
      const nextStep = Math.min(6, step + 1);
      await saveProgress(nextStep);
      setStep(nextStep);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save this step');
    } finally {
      setSaving(false);
    }
  }

  function back() {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  }

  async function finish() {
    setError(null);
    if (!balanced) {
      setError('Opening balances must balance before you finish.');
      return;
    }
    setSaving(true);
    try {
      const openingBalances = Object.entries(opening)
        .map(([accountId, v]) => ({ accountId, debit: Number(v.debit) || 0, credit: Number(v.credit) || 0 }))
        .filter((l) => l.debit > 0 || l.credit > 0);

      await apiFetch('/api/onboarding/finish', {
        method: 'POST',
        token,
        body: {
          openingBalances,
          bankAccounts: banks
            .filter((b) => b.name.trim().length >= 2)
            .map((b) => ({ name: b.name.trim(), type: b.type, openingBalance: Number(b.openingBalance) || 0 })),
        },
      });
      await refreshMe();
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not finish onboarding');
    } finally {
      setSaving(false);
    }
  }

  function setOpeningValue(accountId: string, field: 'debit' | 'credit', value: string) {
    setOpening((prev) => ({
      ...prev,
      [accountId]: {
        debit: field === 'debit' ? value : prev[accountId]?.debit ?? '',
        credit: field === 'credit' ? value : prev[accountId]?.credit ?? '',
      },
    }));
  }

  if (!ready || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-muted">
        <span className="mr-3 h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        Loading your workspace…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy text-sm font-black text-white">F</div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em] text-navy">FINORA</p>
              <p className="text-[10px] text-ink-faint">Company setup</p>
            </div>
          </div>
          <p className="text-[12px] text-ink-muted">{me?.company.name || 'New company'}</p>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-6 px-5 py-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-1">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const active = n === step;
            const done = n < step;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] ${
                  active ? 'bg-brand text-white' : done ? 'text-ink' : 'text-ink-muted'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    active ? 'bg-white/20' : done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-ink-faint'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : n}
                </span>
                {label}
              </div>
            );
          })}
        </aside>

        <main className="card p-6">
          <h1 className="text-[20px] font-bold tracking-tight text-navy">{STEPS[step - 1]}</h1>
          <p className="mt-1 text-sm text-ink-muted">Step {step} of 6</p>

          <div className="mt-6 space-y-4">
            {step === 1 && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Legal company name</label>
                    <input className="input" value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Display name</label>
                    <input className="input" value={company.legalName} onChange={(e) => setCompany({ ...company, legalName: e.target.value })} placeholder="Optional" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">PAN</label>
                    <input className="input uppercase" value={company.pan} onChange={(e) => setCompany({ ...company, pan: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">GSTIN (optional)</label>
                    <input className="input uppercase" value={company.gstin} onChange={(e) => setCompany({ ...company, gstin: e.target.value })} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Official email</label>
                    <input className="input" value={company.officialEmail} onChange={(e) => setCompany({ ...company, officialEmail: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Mobile</label>
                    <input className="input" value={company.mobile} onChange={(e) => setCompany({ ...company, mobile: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label">Registered address</label>
                  <input className="input" value={company.addressLine1} onChange={(e) => setCompany({ ...company, addressLine1: e.target.value })} />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label">City</label>
                    <input className="input" value={company.city} onChange={(e) => setCompany({ ...company, city: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">State</label>
                    <input className="input" value={company.state} onChange={(e) => setCompany({ ...company, state: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Pincode</label>
                    <input className="input" value={company.pincode} onChange={(e) => setCompany({ ...company, pincode: e.target.value })} />
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <label className="label">Financial year starts in</label>
                  <select className="input" value={fyStartMonth} onChange={(e) => setFyStartMonth(Number(e.target.value))}>
                    {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map(
                      (m, i) => (
                        <option key={m} value={i + 1}>
                          {m}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div className="rounded-xl bg-canvas p-4 text-sm text-ink-muted">
                  Current year: <span className="font-semibold text-ink">{fyForMonth(fyStartMonth).label}</span> (
                  {fyForMonth(fyStartMonth).startDate} to {fyForMonth(fyStartMonth).endDate})
                </div>
              </>
            )}

            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Base currency</label>
                  <select className="input" value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)}>
                    <option value="INR">INR — Indian Rupee</option>
                    <option value="USD">USD — US Dollar</option>
                    <option value="EUR">EUR — Euro</option>
                    <option value="GBP">GBP — Pound Sterling</option>
                  </select>
                  <p className="mt-1 text-[11px] text-ink-faint">INR is the default for Indian businesses.</p>
                </div>
                <div>
                  <label className="label">Date format</label>
                  <select className="input" value={dateFormat} onChange={(e) => setDateFormat(e.target.value)}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
              </div>
            )}

            {step === 4 && (
              <div>
                <p className="mb-3 text-sm text-ink-muted">
                  We loaded a standard chart of accounts. You can edit it later in Chart of Accounts.
                </p>
                <div className="max-h-80 overflow-y-auto rounded-xl border border-line">
                  <table className="w-full text-sm">
                    <thead className="table-head">
                      <tr>
                        <th className="px-4 py-2">Code</th>
                        <th className="px-4 py-2">Account</th>
                        <th className="px-4 py-2">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {accounts.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2 font-mono text-[12px] text-ink-muted">{a.code}</td>
                          <td className="px-4 py-2 text-ink">{a.name}</td>
                          <td className="px-4 py-2 capitalize text-ink-muted">{a.type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {step === 5 && (
              <div>
                <p className="mb-3 text-sm text-ink-muted">Enter opening debit or credit per account. Debits must equal credits.</p>
                <div className="max-h-[380px] overflow-y-auto rounded-xl border border-line">
                  <table className="w-full text-sm">
                    <thead className="table-head">
                      <tr>
                        <th className="px-3 py-2">Account</th>
                        <th className="px-3 py-2 text-right">Debit</th>
                        <th className="px-3 py-2 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {accounts.map((a) => (
                        <tr key={a.id}>
                          <td className="px-3 py-1.5">
                            <span className="font-mono text-[11px] text-ink-muted">{a.code}</span> {a.name}
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              className="input py-1.5 text-right"
                              inputMode="decimal"
                              placeholder="0.00"
                              value={opening[a.id]?.debit ?? ''}
                              onChange={(e) => setOpeningValue(a.id, 'debit', e.target.value)}
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              className="input py-1.5 text-right"
                              inputMode="decimal"
                              placeholder="0.00"
                              value={opening[a.id]?.credit ?? ''}
                              onChange={(e) => setOpeningValue(a.id, 'credit', e.target.value)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-4 py-3 text-sm">
                  <span className="text-ink-muted">
                    Debit <span className="font-semibold text-ink">{totalDebit.toFixed(2)}</span> · Credit{' '}
                    <span className="font-semibold text-ink">{totalCredit.toFixed(2)}</span>
                  </span>
                  <span className={balanced ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                    {balanced ? 'Balanced' : `Difference ${(totalDebit - totalCredit).toFixed(2)}`}
                  </span>
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-3">
                <p className="text-sm text-ink-muted">Add your bank or cash accounts. You can add more later.</p>
                {banks.map((b, i) => (
                  <div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_140px_150px_40px]">
                    <input
                      className="input"
                      placeholder="Bank account name"
                      value={b.name}
                      onChange={(e) => setBanks((prev) => prev.map((row, j) => (j === i ? { ...row, name: e.target.value } : row)))}
                    />
                    <select
                      className="input"
                      value={b.type}
                      onChange={(e) => setBanks((prev) => prev.map((row, j) => (j === i ? { ...row, type: e.target.value as 'bank' | 'cash' } : row)))}
                    >
                      <option value="bank">Bank</option>
                      <option value="cash">Cash</option>
                    </select>
                    <input
                      className="input text-right"
                      inputMode="decimal"
                      placeholder="Opening balance"
                      value={b.openingBalance}
                      onChange={(e) => setBanks((prev) => prev.map((row, j) => (j === i ? { ...row, openingBalance: e.target.value } : row)))}
                    />
                    <button
                      className="btn-ghost !px-2"
                      onClick={() => setBanks((prev) => prev.filter((_, j) => j !== i))}
                      disabled={banks.length === 1}
                      aria-label="Remove account"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button className="btn-ghost" onClick={() => setBanks((prev) => [...prev, { name: '', type: 'bank', openingBalance: '0' }])}>
                  <Plus className="h-4 w-4" /> Add account
                </button>
              </div>
            )}
          </div>

          {error && <div className="mt-5"><Alert>{error}</Alert></div>}

          <div className="mt-7 flex items-center justify-between gap-3">
            <button className="btn-ghost" onClick={back} disabled={step === 1 || saving}>
              <ChevronLeft className="h-4 w-4" /> Back
            </button>
            {step < 6 ? (
              <button className="btn-primary" onClick={next} disabled={saving}>
                {saving ? <Spinner /> : <ChevronRight className="h-4 w-4" />} Save and continue
              </button>
            ) : (
              <button className="btn-primary" onClick={finish} disabled={saving || !balanced}>
                {saving ? <Spinner /> : <Landmark className="h-4 w-4" />} Finish setup
              </button>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
