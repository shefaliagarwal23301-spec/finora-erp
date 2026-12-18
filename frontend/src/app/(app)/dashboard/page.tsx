'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calendar,
  FileText,
  FlaskConical,
  HeartPulse,
  Plus,
  Scale,
  ShoppingCart,
  Sparkles,
  Star,
  TrendingUp,
  Wallet,
  Zap,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatCompact, formatDate, formatMoney } from '@/lib/format';
import { DashboardData } from '@/lib/types';
import { ErrorState, Spinner } from '@/components/ui';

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[27px] font-extrabold tracking-tight text-[#081C44]">
            Welcome back, <span className="text-[#0D47E3]">{firstName}!</span>{' '}
            <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[#526583]">
            Here&apos;s what&apos;s happening with{' '}
            <span className="font-semibold text-[#0B1E47]">{data.company.name}</span> today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#DCE8FA] bg-white px-3.5 text-[13px] font-semibold text-[#0B1E47] shadow-xs">
            <Calendar className="h-4 w-4 text-[#0D47E3]" />
            <span>{formatDate(data.asOf)}</span>
            <span className="rounded-md bg-[#EEF4FC] px-1.5 py-0.5 text-[11px] font-bold text-[#0D47E3]">
              {data.fyLabel}
            </span>
          </div>

          {(me?.role !== 'auditor' || canDo('journal', 'create') || canDo('entries', 'create')) && (
            <Link
              href="/journal/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D47E3] to-[#1D74FF] px-4 text-[13px] font-bold text-white shadow-[0_8px_20px_-6px_rgba(13,71,227,0.55)] transition hover:brightness-105"
            >
              <Plus className="h-4 w-4" />
              <span>New Entry</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Revenue */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs transition hover:shadow-md">
          <div className="pointer-events-none absolute -bottom-5 -right-5 h-24 w-24 rounded-full bg-[#E9F2FF]/80" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#0D47E3] shadow-xs">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#526583]">Total Revenue</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.revenue.value)}
              </p>
              <p className="mt-0.5 text-[11.5px] font-semibold text-emerald-600">
                {data.kpis.revenue.changePct === null
                  ? '↑ Active fiscal year'
                  : `${data.kpis.revenue.changePct >= 0 ? '↑' : '↓'} ${Math.abs(data.kpis.revenue.changePct).toFixed(1)}% vs last month`}
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Gross Profit */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs transition hover:shadow-md">
          <div className="pointer-events-none absolute -bottom-5 -right-5 h-24 w-24 rounded-full bg-[#E8F6FF]/80" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2785FF] to-[#38BDF8] text-white shadow-sm">
              <FileText className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#526583]">Gross Profit</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.grossProfit.value)}
              </p>
              <p className="mt-0.5 text-[11.5px] font-semibold text-[#526583]">
                {data.kpis.grossProfit.marginPct.toFixed(1)}% gross margin
              </p>
            </div>
          </div>
        </div>

        {/* Card 3: Operating Expense */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs transition hover:shadow-md">
          <div className="pointer-events-none absolute -bottom-5 -right-5 h-24 w-24 rounded-full bg-[#E9F2FF]/80" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D47E3] to-[#1D74FF] text-white shadow-sm">
              <Wallet className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#526583]">Operating Expense</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.operatingExpenses.value)}
              </p>
              <p className="mt-0.5 text-[11.5px] font-medium text-[#64748B]">
                {data.kpis.operatingExpenses.changePct === null
                  ? 'No prior month'
                  : `${data.kpis.operatingExpenses.changePct >= 0 ? '↑' : '↓'} ${Math.abs(data.kpis.operatingExpenses.changePct).toFixed(1)}% vs prior month`}
              </p>
            </div>
          </div>
        </div>

        {/* Card 4: Cash in Bank & Accounts */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs transition hover:shadow-md">
          <div className="pointer-events-none absolute -bottom-5 -right-5 h-24 w-24 rounded-full bg-[#E9F2FF]/80" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#0D47E3] shadow-xs">
              <Scale className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-[#526583]">Cash in Bank &amp; Accounts</p>
              <p className="mt-0.5 text-[24px] font-extrabold tracking-tight text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.cash.value)}
              </p>
              <p className="mt-0.5 text-[11.5px] font-medium text-[#64748B]">Available balance</p>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Month-over-Month Performance (Left) + Financial Health (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Month-over-Month Performance */}
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 sm:p-6 shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#0D47E3]">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-[15.5px] font-bold text-[#081C44]">Month-over-Month Performance</h2>
                <p className="text-[12px] text-[#64748B]">
                  Posted revenue vs expenses across the last 12 months
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-[12px] font-semibold text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0D47E3]" />
                Revenue
              </span>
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
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#DCE8FA] bg-white p-5 sm:p-6 shadow-xs lg:col-span-4">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0D47E3] to-[#2785FF] text-white shadow-xs">
                  <HeartPulse className="h-[18px] w-[18px]" />
                </div>
                <h2 className="truncate text-[15.5px] font-bold text-[#081C44]">Financial Health</h2>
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

            {/* Navy Gradient Score Card */}
            <div className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#062259] via-[#0B3C94] to-[#135CE0] p-5 text-white shadow-md">
              <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-blue-100">Performance Health Score</p>
                  <p className="mt-1 flex items-baseline gap-1">
                    <span className="text-[36px] font-extrabold leading-none tracking-tight tabular-nums">
                      {metrics.score}
                    </span>
                    <span className="text-[15px] font-semibold text-blue-200">/100</span>
                  </p>
                </div>
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 border-sky-400/70 bg-white/10">
                  <TrendingUp className="h-6 w-6 text-white" />
                </div>
              </div>
              <p className="mt-2.5 text-[11.5px] leading-relaxed text-blue-100">
                {metrics.score >= 80
                  ? 'Your financials are in excellent condition. Keep growing! ✨'
                  : 'Monitor operating expenses and keep collecting receivables steadily.'}
              </p>
            </div>
          </div>

          {/* 3 Health Signals */}
          <div className="mt-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#0D47E3]">
                <FlaskConical className="h-[18px] w-[18px]" />
              </div>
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
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#0D47E3]">
                <Scale className="h-[18px] w-[18px]" />
              </div>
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
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-[18px] w-[18px]" />
              </div>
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
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#0D47E3]">
                <Zap className="h-[18px] w-[18px]" />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-[#081C44]">Recent Ledger Breakdown</h2>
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

          {/* 4 Colorful Rounded Tiles matching Reference */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Link
              href="/journal"
              className="rounded-2xl bg-[#EEF4FF] p-3 text-center transition hover:brightness-95"
            >
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#0D47E3] shadow-2xs">
                <TrendingUp className="h-4 w-4" />
              </div>
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Revenue</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.revenue.value)}
              </p>
            </Link>

            <Link
              href="/journal"
              className="rounded-2xl bg-[#ECFDF5] p-3 text-center transition hover:brightness-95"
            >
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-2xs">
                <ShoppingCart className="h-4 w-4" />
              </div>
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Gross Profit</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.grossProfit.value)}
              </p>
            </Link>

            <Link
              href="/transactions"
              className="rounded-2xl bg-[#F0F7FF] p-3 text-center transition hover:brightness-95"
            >
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#0284C7] shadow-2xs">
                <FileText className="h-4 w-4" />
              </div>
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Expenses</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.operatingExpenses.value)}
              </p>
            </Link>

            <Link
              href="/ledger"
              className="rounded-2xl bg-[#FFFBEB] p-3 text-center transition hover:brightness-95"
            >
              <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-xl bg-white text-amber-500 shadow-2xs">
                <BookOpen className="h-4 w-4" />
              </div>
              <p className="mt-2 text-[11px] font-semibold text-[#526583]">Cash &amp; Bank</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-[#081C44] tabular-nums">
                {formatCompact(data.kpis.cash.value)}
              </p>
            </Link>
          </div>

          {/* Interactive Recent Journal Rows */}
          {data.recentEntries.length > 0 && (
            <div className="mt-3.5 divide-y divide-[#F1F5F9] rounded-xl border border-[#EEF4FC] bg-[#FAFBFD]">
              {data.recentEntries.slice(0, 3).map((entry) => (
                <Link
                  key={entry.id}
                  href={`/journal/${entry.id}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12px] transition hover:bg-[#EFF5FF]"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#0D47E3]">{entry.entryNo}</span>
                    <span className="mx-1.5 text-[#CBD5E1]">·</span>
                    <span className="truncate text-[#475569]">{entry.memo || 'Journal posting'}</span>
                  </div>
                  <span className="shrink-0 font-bold text-[#081C44] tabular-nums">
                    {formatMoney(entry.amount, currency)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Revenue Mix by Account Donut */}
        <div className="min-w-0 rounded-2xl border border-[#DCE8FA] bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
                <Star className="h-[18px] w-[18px] fill-amber-400" />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-[#081C44]">Revenue Mix by Account</h2>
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
        <div className="relative overflow-hidden rounded-2xl border border-[#CFE2FF] bg-gradient-to-br from-[#F0F7FF] via-[#E4F0FF] to-[#D6E8FF] p-5 shadow-xs lg:col-span-3 flex flex-col justify-between">
          <div className="relative z-10">
            <h2 className="text-[17px] font-extrabold leading-snug text-[#081C44]">
              Grow Your Business
              <br />
              with <span className="text-[#0D47E3]">FINORA</span>
            </h2>
            <p className="mt-1.5 text-[12px] font-medium text-[#475569]">
              Trial Balance, P&amp;L, GST Invoices &amp; Balance Sheet ready anytime.
            </p>
          </div>

          <div className="relative z-10 mt-5">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#062259] px-4 py-2 text-[12.5px] font-bold text-white shadow-sm transition hover:bg-[#0D47E3]"
            >
              <span>Explore More</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Rising bars + arrow SVG decorative motif matching bottom-right reference card */}
          <svg
            viewBox="0 0 130 95"
            className="pointer-events-none absolute bottom-1 right-2 h-24 w-32 opacity-90"
            fill="none"
          >
            <defs>
              <linearGradient id="promoBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D74FF" />
                <stop offset="100%" stopColor="#08286B" />
              </linearGradient>
            </defs>
            <rect x="20" y="64" width="14" height="24" rx="4" fill="url(#promoBarGrad)" opacity="0.65" />
            <rect x="40" y="54" width="14" height="34" rx="4" fill="url(#promoBarGrad)" opacity="0.78" />
            <rect x="60" y="42" width="14" height="46" rx="4" fill="url(#promoBarGrad)" opacity="0.9" />
            <rect x="80" y="28" width="14" height="60" rx="4" fill="url(#promoBarGrad)" />
            <path
              d="M16 58 Q56 44 106 12"
              stroke="#0D47E3"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path d="M97 9 L111 9 L109 22" stroke="#0D47E3" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
