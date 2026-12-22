'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  ChevronRight,
  Plus,
  Sparkles,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatCompact, formatDate, formatMoney } from '@/lib/format';
import { DashboardData } from '@/lib/types';
import { ErrorState, Spinner } from '@/components/ui';
import {
  AnalyticsTerminalIcon,
  CashBankVaultIcon,
  ExpenseRatioDialIcon,
  GrossProfitIcon,
  HealthPulseShieldIcon,
  LedgerPulseBookIcon,
  LiquidityReservoirIcon,
  MarginGemIcon,
  OperatingExpenseIcon,
  RevenueDonutOrbIcon,
  RevenueGrowthIcon,
} from '@/components/FinanceIcons';

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function areaPath(points: { x: number; y: number }[], baselineY: number): string {
  if (points.length === 0) return '';
  const line = smoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`;
}

function formatAxisLabel(val: number): string {
  if (val === 0) return '0';
  if (val >= 100_000) return `${(val / 100_000).toFixed(2).replace(/\.00$/, '')}L`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K`;
  return String(Math.round(val));
}

const DONUT_COLORS = ['#0D47E3', '#2785FF', '#38BDF8', '#60A5FA', '#93C5FD'];

export default function DashboardPage() {
  const { token, me, canDo } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard', { token })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof ApiError ? e.message : 'Could not load dashboard metrics');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [token]);

  const metrics = useMemo(() => {
    if (!data) return null;
    const rev = data.kpis.revenue.value;
    const opex = data.kpis.operatingExpenses.value;
    const gp = data.kpis.grossProfit.value;
    const cash = data.kpis.cash.value;

    const grossMargin = rev > 0 ? Math.max(0, Math.min(100, data.kpis.grossProfit.marginPct)) : 0;
    const opExRatio = rev > 0 ? Math.max(0, Math.min(100, (opex / rev) * 100)) : 0;
    const netProfit = rev - opex;
    const netMargin = rev > 0 ? Math.max(0, Math.min(100, (netProfit / rev) * 100)) : 0;
    const avgMonthlyOpex = opex > 0 ? opex / Math.max(1, data.series.length || 12) : 0;
    const threeMoNeed = avgMonthlyOpex * 3;
    const cashCoverage =
      threeMoNeed > 0 ? Math.max(0, Math.min(100, Math.round((cash / threeMoNeed) * 100))) : cash > 0 ? 100 : 0;

    // Derive an intuitive 0-100 financial health score from live balances
    let score = 62;
    if (rev > 0) {
      score = Math.round(
        Math.min(
          99,
          Math.max(
            45,
            35 + grossMargin * 0.32 + Math.max(0, 100 - opExRatio) * 0.18 + cashCoverage * 0.15,
          ),
        ),
      );
    } else if (cash > 0) {
      score = 78;
    }

    const healthLabel = score >= 85 ? 'Excellent' : score >= 70 ? 'Healthy' : 'Attention';

    return {
      grossMargin,
      opExRatio,
      netMargin,
      cashCoverage,
      netProfit,
      score,
      healthLabel,
    };
  }, [data]);

  const firstName = (me?.user.fullName || 'there').split(/\s+/)[0];

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <div className="flex items-center gap-3 rounded-2xl border border-[#DCE8FA] bg-white px-5 py-3 shadow-sm">
          <Spinner />
          <span className="text-sm font-medium text-[#475569]">Loading live financial overview...</span>
        </div>
      </div>
    );
  }

  if (error || !data || !metrics) {
    return <ErrorState message={error ?? 'Dashboard data unavailable'} />;
  }

  const currency = data.company.currency;

  // Chart geometry
  const W = 520;
  const H = 205;
  const PAD_L = 42;
  const PAD_R = 14;
  const PAD_T = 14;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const series = data.series.length > 0 ? data.series : [{ month: 'Now', label: 'Now', revenue: 0, expenses: 0 }];
  const maxY = Math.max(
    1_000,
    ...series.map((s) => Math.max(s.revenue, s.expenses)),
  );
  const niceMaxY = maxY * 1.15;

  const revPts = series.map((s, idx) => ({
    x: PAD_L + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW),
    y: PAD_T + plotH - (s.revenue / niceMaxY) * plotH,
  }));
  const expPts = series.map((s, idx) => ({
    x: PAD_L + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW),
    y: PAD_T + plotH - (s.expenses / niceMaxY) * plotH,
  }));
  const baseLineY = PAD_T + plotH;

  // Donut segments
  const mix = data.revenueMix.slice(0, 4);
  const donutCircumference = 2 * Math.PI * 38;
  let cumulativePct = 0;

  return (
    <div className="space-y-5">
      {/* Greeting & Actions Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DCE8FA]/80 bg-white/80 px-5 py-4 backdrop-blur-sm shadow-[0_4px_20px_-10px_rgba(13,71,227,0.12)]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[23px] sm:text-[26px] font-extrabold tracking-tight text-[#081C44]">
              Welcome back, <span className="bg-gradient-to-r from-[#0D47E3] to-[#0EA5E9] bg-clip-text text-transparent">{firstName}!</span>
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE2FF] bg-[#EEF5FF] px-2.5 py-0.5 text-[11px] font-bold text-[#0D47E3]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1D74FF] shadow-[0_0_8px_#1D74FF]" />
              Live Ledger Sync
            </span>
          </div>
          <p className="mt-0.5 text-[13px] font-medium text-[#526583]">
            Real-time financial snapshot for{' '}
            <span className="font-bold text-[#0B1E47]">{data.company.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#DCE8FA] bg-[#F8FBFF] px-3.5 text-[13px] font-semibold text-[#0B1E47]">
            <Calendar className="h-4 w-4 text-[#0D47E3]" />
            <span>{formatDate(data.asOf)}</span>
            <span className="rounded-md bg-[#E1EEFF] px-2 py-0.5 text-[11px] font-bold text-[#0D47E3]">
              {data.fyLabel}
            </span>
          </div>

          {(me?.role !== 'auditor' || canDo('journal', 'create') || canDo('entries', 'create')) && (
            <Link
              href="/journal/new"
              className="btn-primary !h-10 !rounded-xl !px-4 !text-[13px]"
            >
              <Plus className="h-4 w-4" />
              <span>New Entry</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Top KPI Cards with Smart 3D Duotone Finance Icons */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Revenue */}
        <div className="finora-card-hover group relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0D47E3] via-[#2785FF] to-[#38BDF8] opacity-75 transition group-hover:opacity-100" />
          <div className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-[#E9F2FF]/80" />
          <div className="relative flex items-center gap-4">
            <RevenueGrowthIcon className="h-[52px] w-[52px] shrink-0 transition duration-200 group-hover:scale-105" />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#526583]">Total Revenue</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.revenue.value)}
              </p>
              <span className="mt-1 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                {data.kpis.revenue.changePct === null
                  ? '↑ Active fiscal year'
                  : `${data.kpis.revenue.changePct >= 0 ? '↑' : '↓'} ${Math.abs(data.kpis.revenue.changePct).toFixed(1)}% vs last month`}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Gross Profit */}
        <div className="finora-card-hover group relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#1D74FF] to-[#38BDF8] opacity-75 transition group-hover:opacity-100" />
          <div className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-[#E8F6FF]/85" />
          <div className="relative flex items-center gap-4">
            <GrossProfitIcon className="h-[52px] w-[52px] shrink-0 drop-shadow-[0_8px_16px_rgba(29,116,255,0.28)] transition duration-200 group-hover:scale-105" />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#526583]">Gross Profit</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.grossProfit.value)}
              </p>
              <span className="mt-1 inline-flex items-center rounded-full bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#0D47E3]">
                {data.kpis.grossProfit.marginPct.toFixed(1)}% gross margin
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Operating Expense */}
        <div className="finora-card-hover group relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#2785FF] opacity-75 transition group-hover:opacity-100" />
          <div className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-[#E9F2FF]/80" />
          <div className="relative flex items-center gap-4">
            <OperatingExpenseIcon className="h-[52px] w-[52px] shrink-0 drop-shadow-[0_8px_16px_rgba(6,28,66,0.22)] transition duration-200 group-hover:scale-105" />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#526583]">Operating Expense</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.operatingExpenses.value)}
              </p>
              <span className="mt-1 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#526583]">
                {data.kpis.operatingExpenses.changePct === null
                  ? 'Controlled overhead'
                  : `${data.kpis.operatingExpenses.changePct >= 0 ? '↑' : '↓'} ${Math.abs(data.kpis.operatingExpenses.changePct).toFixed(1)}% vs prior month`}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Cash in Bank & Accounts */}
        <div className="finora-card-hover group relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0EA5E9] to-[#0D47E3] opacity-75 transition group-hover:opacity-100" />
          <div className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-[#E0F2FE]/80" />
          <div className="relative flex items-center gap-4">
            <CashBankVaultIcon className="h-[52px] w-[52px] shrink-0 transition duration-200 group-hover:scale-105" />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#526583]">Cash in Bank</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.cash.value)}
              </p>
              <span className="mt-1 inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#0284C7]">
                ● Available liquidity
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Month-over-Month Performance (Left) + Financial Health (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Month-over-Month Performance */}
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 sm:p-6 shadow-[0_4px_20px_-10px_rgba(13,71,227,0.10)] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AnalyticsTerminalIcon className="h-10 w-10 shrink-0" />
              <div>
                <h2 className="text-[16px] font-extrabold text-[#081C44]">Month-over-Month Performance</h2>
                <p className="text-[12px] text-[#64748B]">
                  Posted revenue vs expenses across the last 12 months
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-full border border-[#DCE8FA] bg-[#F8FBFF] px-3 py-1.5 text-[12px] font-semibold text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0D47E3] shadow-[0_0_6px_rgba(13,71,227,0.6)]" />
                Revenue
              </span>
              <span className="h-3 w-px bg-[#DCE8FA]" />
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#22B8CF]" />
                Expense
              </span>
            </div>
          </div>

          <div className="mt-5 grid gap-6 md:grid-cols-12 md:items-center">
            {/* Area Curve SVG */}
            <div className="relative md:col-span-7">
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
                <defs>
                  <linearGradient id="finoraRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1D74FF" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#1D74FF" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="finoraExpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22B8CF" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#22B8CF" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines + Y Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = PAD_T + plotH - frac * plotH;
                  return (
                    <g key={frac}>
                      <line
                        x1={PAD_L}
                        x2={W - PAD_R}
                        y1={y}
                        y2={y}
                        stroke="#E7EFFA"
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={PAD_L - 8}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="#64748B"
                        fontWeight="600"
                      >
                        {formatAxisLabel(niceMaxY * frac)}
                      </text>
                    </g>
                  );
                })}

                {/* Revenue & Expense Area + Curves */}
                <path d={areaPath(revPts, baseLineY)} fill="url(#finoraRevGrad)" />
                <path d={areaPath(expPts, baseLineY)} fill="url(#finoraExpGrad)" />
                <path d={smoothPath(revPts)} fill="none" stroke="#0D47E3" strokeWidth="2.4" strokeLinecap="round" />
                <path d={smoothPath(expPts)} fill="none" stroke="#22B8CF" strokeWidth="2.2" strokeLinecap="round" />

                {/* X Labels + Hover Hotspots */}
                {series.map((s, idx) => {
                  const x = revPts[idx].x;
                  return (
                    <g
                      key={s.month}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <text
                        x={x}
                        y={H - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#526583"
                        fontWeight="600"
                      >
                        {s.label}
                      </text>
                      {hoveredIdx === idx && (
                        <>
                          <line x1={x} x2={x} y1={PAD_T} y2={baseLineY} stroke="#CBD5E1" strokeDasharray="3 3" />
                          <circle cx={x} cy={revPts[idx].y} r="4" fill="#0D47E3" stroke="#fff" strokeWidth="2" />
                          <circle cx={x} cy={expPts[idx].y} r="4" fill="#22B8CF" stroke="#fff" strokeWidth="2" />
                        </>
                      )}
                      <rect
                        x={x - plotW / Math.max(2, series.length * 2)}
                        y={PAD_T}
                        width={plotW / Math.max(1, series.length)}
                        height={plotH}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </svg>

              {hoveredIdx !== null && series[hoveredIdx] && (
                <div className="mt-1 flex items-center justify-center gap-4 rounded-xl bg-[#F4F8FF] px-3 py-1.5 text-[11.5px] font-semibold text-[#0B1E47]">
                  <span>{series[hoveredIdx].label}:</span>
                  <span className="text-[#0D47E3]">
                    Rev {formatCompact(series[hoveredIdx].revenue)}
                  </span>
                  <span className="text-[#0891B2]">
                    Exp {formatCompact(series[hoveredIdx].expenses)}
                  </span>
                </div>
              )}
            </div>

            {/* Right Progress Metrics */}
            <div className="space-y-4 md:col-span-5">
              <div>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#334155]">Gross Margin</span>
                  <span className="font-bold text-[#081C44] tabular-nums">{metrics.grossMargin.toFixed(1)}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E8EFFB]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0D47E3] to-[#2785FF]"
                    style={{ width: `${Math.min(100, Math.max(4, metrics.grossMargin))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#334155]">Operating Expense Ratio</span>
                  <span className="font-bold text-[#081C44] tabular-nums">{metrics.opExRatio.toFixed(1)}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E8EFFB]">
                  <div
                    className="h-full rounded-full bg-[#22B8CF]"
                    style={{ width: `${Math.min(100, Math.max(4, metrics.opExRatio))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#334155]">Net Profit Margin</span>
                  <span className="font-bold text-[#081C44] tabular-nums">{metrics.netMargin.toFixed(1)}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E8EFFB]">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, Math.max(4, metrics.netMargin))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-[#334155]">3-Mo Cash Coverage</span>
                  <span className="font-bold text-[#081C44] tabular-nums">{metrics.cashCoverage}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E8EFFB]">
                  <div
                    className="h-full rounded-full bg-[#0D47E3]"
                    style={{ width: `${Math.min(100, Math.max(4, metrics.cashCoverage))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Financial Health Panel */}
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#DCE8FA] bg-white p-5 sm:p-6 shadow-[0_4px_20px_-10px_rgba(13,71,227,0.10)] lg:col-span-4">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <HealthPulseShieldIcon className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(13,71,227,0.28)]" />
                <h2 className="truncate text-[16px] font-extrabold text-[#081C44]">Financial Health</h2>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-bold ${
                  metrics.score >= 80
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {metrics.healthLabel}
              </span>
            </div>

            {/* Navy Gradient Score Card with Live Radial SVG Ring */}
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#041638] via-[#0A3482] to-[#1565EC] p-5 text-white shadow-[0_14px_30px_-12px_rgba(13,71,227,0.65)]">
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-sky-400/15 blur-xl" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-sky-200">
                    Performance Health Score
                  </p>
                  <p className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-[38px] font-extrabold leading-none tracking-tight tabular-nums">
                      {metrics.score}
                    </span>
                    <span className="text-[15px] font-semibold text-blue-200">/100</span>
                  </p>
                </div>

                {/* Live Radial Progress Gauge */}
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
                    <circle cx="32" cy="32" r="25" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" strokeWidth="5.5" />
                    <circle
                      cx="32"
                      cy="32"
                      r="25"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeDasharray={`${(metrics.score / 100) * (2 * Math.PI * 25)} ${2 * Math.PI * 25}`}
                    />
                  </svg>
                  <span className="absolute text-[11px] font-extrabold text-sky-200">
                    {metrics.score}%
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-blue-100/95">
                {metrics.score >= 80
                  ? 'Your financials are in excellent condition. Keep growing! ✨'
                  : 'Monitor operating expenses and keep collecting receivables steadily.'}
              </p>
            </div>
          </div>

          {/* 3 Health Signals with Smart Diagnostic Icons */}
          <div className="mt-4 space-y-3">
            <div className="flex items-start gap-3">
              <ExpenseRatioDialIcon className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-[#081C44]">
                  Expense Ratio {metrics.opExRatio.toFixed(1)}%
                </p>
                <p className="text-[11.5px] text-[#64748B]">
                  {metrics.opExRatio <= 45 ? 'Operating expenses are under control.' : 'Watch overhead growth this quarter.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <LiquidityReservoirIcon className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-[#081C44]">
                  Cash Liquidity {formatCompact(data.kpis.cash.value)}
                </p>
                <p className="text-[11.5px] text-[#64748B]">
                  Covers {metrics.cashCoverage}% of 3-month operating expenses.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MarginGemIcon className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-[#081C44]">
                  Gross Margin {metrics.grossMargin.toFixed(1)}%
                </p>
                <p className="text-[11.5px] text-[#64748B]">
                  {data.kpis.revenue.value > 0
                    ? 'Top revenue stream is performing well.'
                    : 'Post your first sales entry to track margins.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Recent Ledger Breakdown */}
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-[0_4px_20px_-10px_rgba(13,71,227,0.10)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <LedgerPulseBookIcon className="h-9 w-9 shrink-0" />
              <div>
                <h2 className="text-[15px] font-extrabold text-[#081C44]">Recent Ledger Breakdown</h2>
                <p className="text-[11.5px] text-[#64748B]">Latest journal postings</p>
              </div>
            </div>
            <Link
              href="/journal"
              className="inline-flex items-center gap-1 rounded-full bg-[#EEF4FF] px-3 py-1.5 text-[11.5px] font-bold text-[#0D47E3] transition hover:bg-[#DCE9FF]"
            >
              View all →
            </Link>
          </div>

          {/* 4 Smart Duotone Tiles */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Link
              href="/journal"
              className="group rounded-2xl border border-[#DCE8FA] bg-[#F5F9FF] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#93C5FD] hover:bg-[#EBF3FF]"
            >
              <RevenueGrowthIcon className="mx-auto h-9 w-9 transition group-hover:scale-105" />
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Revenue</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.revenue.value)}
              </p>
            </Link>

            <Link
              href="/journal"
              className="group rounded-2xl border border-[#D8EDFF] bg-[#F3FAFF] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#7DD3FC] hover:bg-[#E6F5FF]"
            >
              <GrossProfitIcon className="mx-auto h-9 w-9 transition group-hover:scale-105" />
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Gross Profit</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.grossProfit.value)}
              </p>
            </Link>

            <Link
              href="/transactions"
              className="group rounded-2xl border border-[#DCE8FA] bg-[#F5F8FF] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#93C5FD] hover:bg-[#EAF1FF]"
            >
              <OperatingExpenseIcon className="mx-auto h-9 w-9 transition group-hover:scale-105" />
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Expenses</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.operatingExpenses.value)}
              </p>
            </Link>

            <Link
              href="/ledger"
              className="group rounded-2xl border border-[#CBE7FE] bg-[#F0F9FF] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#7DD3FC] hover:bg-[#E2F4FF]"
            >
              <CashBankVaultIcon className="mx-auto h-9 w-9 transition group-hover:scale-105" />
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Cash &amp; Bank</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.cash.value)}
              </p>
            </Link>
          </div>

          {/* Interactive Recent Journal Rows */}
          {data.recentEntries.length > 0 && (
            <div className="mt-3.5 divide-y divide-[#F1F5F9] rounded-xl border border-[#DCE8FA] bg-[#FAFBFD]">
              {data.recentEntries.slice(0, 3).map((entry) => (
                <Link
                  key={entry.id}
                  href={`/journal/${entry.id}`}
                  className="group flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px] transition hover:bg-[#EFF5FF]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1D74FF]" />
                    <span className="shrink-0 font-bold text-[#0D47E3]">{entry.entryNo}</span>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="truncate text-[#475569]">{entry.memo || 'Journal posting'}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-bold text-[#081C44] tabular-nums">
                      {formatMoney(entry.amount, currency)}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#0D47E3]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Revenue Mix by Account Donut */}
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-[0_4px_20px_-10px_rgba(13,71,227,0.10)] lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <RevenueDonutOrbIcon className="h-9 w-9 shrink-0" />
              <div>
                <h2 className="text-[15px] font-extrabold text-[#081C44]">Revenue Mix by Account</h2>
                <p className="text-[11.5px] text-[#64748B]">Income distribution · 12 months</p>
              </div>
            </div>
            <span className="rounded-lg border border-[#DCE8FA] bg-[#F8FBFF] px-2 py-1 text-[11px] font-bold text-[#0B1E47]">
              {data.fyLabel}
            </span>
          </div>

          {mix.length === 0 ? (
            <div className="mt-6 flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE8FA] bg-[#F8FBFF] px-4 text-center">
              <Sparkles className="h-5 w-5 text-[#2785FF]" />
              <p className="mt-1.5 text-[12px] font-semibold text-[#526583]">
                Post revenue entries to visualize account distribution.
              </p>
            </div>
          ) : (
            <div className="mt-5 flex items-center gap-5">
              <div className="relative h-28 w-28 shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#E9F2FF" strokeWidth="14" />
                  {mix.map((item, idx) => {
                    const segLen = (item.pct / 100) * donutCircumference;
                    const offset = -(cumulativePct / 100) * donutCircumference;
                    cumulativePct += item.pct;
                    return (
                      <circle
                        key={item.name}
                        cx="50"
                        cy="50"
                        r="38"
                        fill="none"
                        stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        strokeWidth="14"
                        strokeDasharray={`${segLen} ${donutCircumference}`}
                        strokeDashoffset={offset}
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Top</span>
                  <span className="text-[13px] font-extrabold text-[#081C44] tabular-nums">
                    {mix[0]?.pct.toFixed(0)}%
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2.5">
                {mix.map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate font-semibold text-[#334155]">{item.name}</span>
                    </div>
                    <span className="shrink-0 font-bold text-[#081C44] tabular-nums">
                      {item.pct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Grow Your Business with FINORA Promo Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#1D74FF]/25 bg-gradient-to-br from-[#061C42] via-[#0B3C94] to-[#1565EC] p-5 text-white shadow-[0_14px_30px_-12px_rgba(13,71,227,0.5)] lg:col-span-3 flex flex-col justify-between">
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#38BDF8]/20 blur-xl" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200">
              FINORA Insights
            </span>
            <h2 className="mt-2.5 text-[17px] font-extrabold leading-snug text-white">
              Grow Your Business
              <br />
              with <span className="text-sky-300">FINORA</span>
            </h2>
            <p className="mt-1.5 text-[12px] font-medium text-blue-100/90">
              Trial Balance, P&amp;L, GST Invoices &amp; Balance Sheet ready anytime.
            </p>
          </div>

          <div className="relative z-10 mt-5">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[12.5px] font-extrabold text-[#061C42] shadow-md transition hover:bg-[#EAF3FF]"
            >
              <span>Explore Reports</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#0D47E3]" />
            </Link>
          </div>

          {/* Rising neon bars + arrow SVG motif */}
          <svg
            viewBox="0 0 130 95"
            className="pointer-events-none absolute bottom-1 right-2 h-24 w-32 opacity-90"
            fill="none"
          >
            <defs>
              <linearGradient id="promoBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7DD3FC" />
                <stop offset="100%" stopColor="#1D74FF" />
              </linearGradient>
            </defs>
            <rect x="20" y="64" width="14" height="24" rx="4" fill="url(#promoBarGrad)" opacity="0.45" />
            <rect x="40" y="54" width="14" height="34" rx="4" fill="url(#promoBarGrad)" opacity="0.6" />
            <rect x="60" y="42" width="14" height="46" rx="4" fill="url(#promoBarGrad)" opacity="0.78" />
            <rect x="80" y="28" width="14" height="60" rx="4" fill="url(#promoBarGrad)" />
            <path
              d="M16 58 Q56 44 106 12"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="M97 9 L111 9 L109 22" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
