'use client';

import { useId } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  GitFork,
  Headphones,
  Layers,
  LayoutDashboard,
  NotebookPen,
  ReceiptText,
  Settings,
  ShieldCheck,
} from 'lucide-react';

type SidebarIconName =
  | 'dashboard'
  | 'accounting'
  | 'journal'
  | 'accounts'
  | 'ledger'
  | 'transactions'
  | 'reports'
  | 'invoices'
  | 'audit'
  | 'settings'
  | 'help';

const SIDEBAR_ICON_MAP = {
  dashboard: LayoutDashboard,
  accounting: Layers,
  journal: NotebookPen,
  accounts: GitFork,
  ledger: BookOpen,
  transactions: ArrowLeftRight,
  reports: BarChart3,
  invoices: ReceiptText,
  audit: ShieldCheck,
  settings: Settings,
  help: Headphones,
} as const;

/**
 * Razor-sharp Lucide-based navigation icons for FINORA sidebar & page headers.
 * Snaps cleanly to the 24x24 pixel grid with zero translucent blur.
 */
export function SidebarFinanceIcon({
  name,
  active = false,
  className = 'h-[18px] w-[18px]',
}: {
  name: SidebarIconName;
  active?: boolean;
  className?: string;
}) {
  const Icon = SIDEBAR_ICON_MAP[name];
  return (
    <Icon
      className={`${className} ${active ? 'text-white' : 'text-[#DCEAFE]'}`}
      strokeWidth={2.1}
      aria-hidden="true"
    />
  );
}

/** Smart 3D-Glass KPI Icon: Total Revenue (Dark Neon Plate + Ascending Curve + ₹ Orb) */
export function RevenueGrowthIcon({ className = 'h-12 w-12' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 56 56" fill="none" className={`${className} drop-shadow-[0_8px_18px_rgba(29,116,255,0.34)]`} aria-hidden="true">
      <defs>
        <linearGradient id={`rev-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#051940" />
          <stop offset="55%" stopColor="#0B3B93" />
          <stop offset="100%" stopColor="#1D74FF" />
        </linearGradient>
        <linearGradient id={`rev-stroke-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="52" height="52" rx="16" fill={`url(#rev-bg-${uid})`} stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" />
      <rect x="12" y="31" width="6" height="11" rx="2.2" fill="#38BDF8" fillOpacity="0.45" />
      <rect x="21" y="25" width="6" height="17" rx="2.2" fill="#60A5FA" fillOpacity="0.72" />
      <rect x="30" y="18" width="6" height="24" rx="2.2" fill={`url(#rev-stroke-${uid})`} />
      <path d="M12 26L22.5 18.5L29.5 21.5L42 11.5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36.5 11.5H42.5V17.5" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="41" cy="36" r="8" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="1.6" />
      <path d="M38.5 33.5H43.5M38.5 35.8H43.5M40.2 33.5C41.8 33.5 42.3 35.8 40.2 36.2L43 39.2" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Smart 3D-Glass KPI Icon: Gross Profit (Faceted Jewel Vault & Margin Shield) */
export function GrossProfitIcon({ className = 'h-12 w-12' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`gp-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D47E3" />
          <stop offset="55%" stopColor="#1D74FF" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`gp-glass-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.78" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="52" height="52" rx="16" fill={`url(#gp-bg-${uid})`} />
      <circle cx="43" cy="13" r="10" fill="#FFFFFF" opacity="0.14" />
      <path
        d="M19 16H37L43 24L28 42L13 24L19 16Z"
        fill={`url(#gp-glass-${uid})`}
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M13.5 24H42.5M19 16L24 24L28 41.5L32 24L37 16" stroke="#0D47E3" strokeOpacity="0.45" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M42 11L43 13.5L45.5 14.5L43 15.5L42 18L41 15.5L38.5 14.5L41 13.5L42 11Z" fill="#FFFFFF" />
    </svg>
  );
}

/** Smart 3D-Glass KPI Icon: Operating Expense (Smart Corporate Card + Live Flow) */
export function OperatingExpenseIcon({ className = 'h-12 w-12' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`opex-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#061C42" />
          <stop offset="55%" stopColor="#0B3C94" />
          <stop offset="100%" stopColor="#1D74FF" />
        </linearGradient>
        <linearGradient id={`opex-card-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.86" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="52" height="52" rx="16" fill={`url(#opex-bg-${uid})`} />
      <rect x="14" y="14" width="28" height="19" rx="5" transform="rotate(-6 14 14)" fill="#38BDF8" opacity="0.4" />
      <rect x="11" y="18" width="34" height="22" rx="5.5" fill={`url(#opex-card-${uid})`} stroke="#FFFFFF" strokeWidth="1.2" />
      <rect x="11" y="23.5" width="34" height="4.5" fill="#0B3C94" opacity="0.85" />
      <rect x="15.5" y="31.5" width="9" height="5" rx="1.6" fill="#38BDF8" />
      <circle cx="38.5" cy="34" r="3" fill="#0D47E3" />
      <circle cx="34.8" cy="34" r="3" fill="#60A5FA" opacity="0.85" />
    </svg>
  );
}

/** Smart 3D-Glass KPI Icon: Cash in Bank & Accounts (Neon Bank Vault + Cyan Glow) */
export function CashBankVaultIcon({ className = 'h-12 w-12' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 56 56" fill="none" className={`${className} drop-shadow-[0_8px_18px_rgba(14,165,233,0.34)]`} aria-hidden="true">
      <defs>
        <linearGradient id={`cash-bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#072255" />
          <stop offset="55%" stopColor="#0D47E3" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id={`cash-fill-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="52" height="52" rx="16" fill={`url(#cash-bg-${uid})`} stroke="#7DD3FC" strokeOpacity="0.45" strokeWidth="1.2" />
      <path d="M28 11L43 18.5H13L28 11Z" fill={`url(#cash-fill-${uid})`} />
      <rect x="13" y="20.5" width="30" height="3" rx="1.5" fill="#7DD3FC" />
      <rect x="16" y="25" width="4.5" height="12" rx="1.5" fill="#FFFFFF" fillOpacity="0.88" />
      <rect x="25.75" y="25" width="4.5" height="12" rx="1.5" fill="#BAE6FD" />
      <rect x="35.5" y="25" width="4.5" height="12" rx="1.5" fill="#7DD3FC" />
      <rect x="12" y="38.5" width="32" height="4.5" rx="2" fill="#FFFFFF" />
      <circle cx="41.5" cy="14.5" r="5.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.6" />
      <path d="M39.5 14.5L40.9 15.9L43.7 13.1" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Smart Header Badge Icon: Analytics Pulse Terminal */
export function AnalyticsTerminalIcon({ className = 'h-10 w-10' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`ana-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D47E3" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="42" height="42" rx="13" fill="#EEF4FF" stroke="#CFE2FF" strokeWidth="1.2" />
      <rect x="10" y="23" width="4.5" height="10" rx="1.8" fill="#93C5FD" />
      <rect x="17" y="18" width="4.5" height="15" rx="1.8" fill="#2785FF" />
      <rect x="24" y="13" width="4.5" height="20" rx="1.8" fill={`url(#ana-${uid})`} />
      <rect x="31" y="16" width="4.5" height="17" rx="1.8" fill="#061C42" opacity="0.85" />
      <path d="M10 17L18 12L25 14L34 8.5" stroke="#0D47E3" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Smart Header Badge Icon: Financial Health Heartbeat Shield */
export function HealthPulseShieldIcon({ className = 'h-10 w-10' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`hlt-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D47E3" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="42" height="42" rx="13" fill={`url(#hlt-${uid})`} />
      <path
        d="M22 8.5L32.5 12.6V20.5C32.5 27.2 28.1 32.5 22 34.5C15.9 32.5 11.5 27.2 11.5 20.5V12.6L22 8.5Z"
        fill="#FFFFFF"
        fillOpacity="0.2"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M15 21.5H18.5L20.5 17L23.5 26L25.5 21.5H29"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Smart Diagnostic Icon: Expense Ratio Speedometer */
export function ExpenseRatioDialIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#EEF4FF" stroke="#D5E5FF" strokeWidth="1.2" />
      <path d="M10.5 25.5A10.5 10.5 0 0 1 29.5 25.5" stroke="#BFDBFE" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M10.5 25.5A10.5 10.5 0 0 1 21 15" stroke="#0D47E3" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M20 25L15.8 18.2" stroke="#061C42" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="20" cy="25" r="2.4" fill="#0D47E3" />
    </svg>
  );
}

/** Smart Diagnostic Icon: Liquidity Shield Reservoir */
export function LiquidityReservoirIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#E0F2FE" stroke="#BAE6FD" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="10.5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
      <path d="M11 21.5C13.5 19.5 16.5 23.5 20 21.5C23.5 19.5 26.5 23.5 29 21.5V24.5C27.5 28 24 30 20 30C16 30 12.5 28 11 24.5V21.5Z" fill="#38BDF8" />
      <path d="M17.5 15.5H22.5M17.5 17.8H22.5M19 15.5C20.5 15.5 21 17.8 19 18.2L21.8 21" stroke="#061C42" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Smart Diagnostic Icon: Margin Precision Badge */
export function MarginGemIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="10" fill="#10B981" />
      <path d="M15.5 20.3L18.5 23.3L25 16.8" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Smart Header Icon: Recent Ledger Activity Pulse */
export function LedgerPulseBookIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#EEF4FF" stroke="#CFE2FF" strokeWidth="1.2" />
      <rect x="10" y="10" width="20" height="20" rx="4.5" fill="#FFFFFF" stroke="#0D47E3" strokeWidth="1.7" />
      <path d="M15.5 10V30" stroke="#93C5FD" strokeWidth="1.6" />
      <path d="M18.5 16H26M18.5 20.5H24.5M18.5 25H22.5" stroke="#0D47E3" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="27.5" cy="26.5" r="4" fill="#1D74FF" stroke="#FFFFFF" strokeWidth="1.4" />
    </svg>
  );
}

/** Smart Header Icon: Revenue Mix Orbit Donut */
export function RevenueDonutOrbIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#EEF4FF" stroke="#CFE2FF" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="9" stroke="#DBEAFE" strokeWidth="4.5" />
      <path d="M20 11A9 9 0 0 1 29 20" stroke="#0D47E3" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M29 20A9 9 0 0 1 14 27.2" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="20" cy="20" r="2.6" fill="#061C42" />
    </svg>
  );
}
