'use client';

import Link from 'next/link';
import { CheckCircle2, Lock, ShieldCheck, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';

const POINTS = [
  'Immutable double-entry ledger with automated reversal controls',
  'Granular role-based permissions & complete audit log',
  'Real-time P&L, Balance Sheet, GST invoicing & Cash Flow',
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-[#F3F6FB] lg:grid-cols-[1.08fr_1fr]">
      {/* Left executive showcase */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#061224] via-[#0B1F3A] to-[#1E3A8A] p-12 text-white lg:flex">
        {/* Subtle grid & glow */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div className="pointer-events-none absolute -right-28 -top-28 h-[420px] w-[420px] rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-36 -left-24 h-[400px] w-[400px] rounded-full bg-[#C9A227]/15 blur-3xl" />

        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#0F2557] text-lg font-black text-white ring-1 ring-white/25 shadow-lg">
              F
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-lg font-extrabold tracking-[0.22em]">FINORA</p>
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-blue-200 ring-1 ring-white/15">
                  Enterprise
                </span>
              </div>
              <p className="text-[11px] text-blue-200/80">Global Financial Control Platform</p>
            </div>
          </Link>

          <h1 className="mt-12 max-w-lg text-[40px] font-extrabold leading-[1.08] tracking-tight">
            Financial Control,{' '}
            <span className="bg-gradient-to-r from-[#F6D365] to-[#FDE68A] bg-clip-text text-transparent">
              Engineered for Scale.
            </span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-blue-100/80">
            Trusted double-entry accounting, GST-ready invoicing, budget governance, and real-time executive reporting
            in a single unified ledger.
          </p>

          {/* Glassmorphic mini executive snapshot */}
          <div className="mt-8 max-w-md rounded-2xl border border-white/15 bg-white/[0.06] p-5 backdrop-blur-md shadow-2xl">
            <div className="flex items-center justify-between text-[11px] text-blue-200">
              <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                <TrendingUp className="h-3.5 w-3.5 text-[#F6D365]" /> Live Treasury Snapshot
              </span>
              <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                ● Balanced
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                <p className="text-[10px] text-blue-200/80">Gross Margin</p>
                <p className="mt-1 text-base font-bold text-white">34.2%</p>
              </div>
              <div className="rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                <p className="text-[10px] text-blue-200/80">Health Score</p>
                <p className="mt-1 text-base font-bold text-emerald-300">86/100</p>
              </div>
              <div className="rounded-xl bg-white/[0.06] p-3 ring-1 ring-white/10">
                <p className="text-[10px] text-blue-200/80">Audit Trail</p>
                <p className="mt-1 text-base font-bold text-[#F6D365]">100%</p>
              </div>
            </div>
          </div>

          <ul className="mt-8 space-y-2.5">
            {POINTS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] text-blue-50/90">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F6D365]" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-blue-200/70">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            Role-based access &amp; decimal-exact ledger
          </span>
          <span className="flex items-center gap-1.5">
            <Lock className="h-3 w-3" /> GST calculation support only
          </span>
        </div>
      </section>

      {/* Right clean form surface */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[490px] rounded-2xl border border-slate-200/90 bg-white p-7 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)] sm:p-9">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F2557] to-[#1D4ED8] text-sm font-black text-white">
                F
              </div>
              <p className="text-[15px] font-bold tracking-[0.2em] text-[#0B1F3A]">FINORA</p>
            </Link>
            <Link href="/" className="text-xs font-semibold text-[#1E3A8A] hover:underline">
              Home
            </Link>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#1E3A8A]">
            <Lock className="h-3 w-3" /> Secure Workspace Access
          </div>
          <h2 className="mt-3 text-[26px] font-extrabold tracking-tight text-[#0B1F3A]">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}

          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
