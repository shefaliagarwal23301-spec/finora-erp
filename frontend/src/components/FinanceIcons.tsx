'use client';

import { useId } from 'react';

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

/**
 * Smart duotone SVG icons for Finora sidebar & page headers.
 * Designed strictly within FINORA's neon-blue, sky-cyan, deep-navy, and crisp-white palette.
 */
export function SidebarFinanceIcon({
  name,
  active = false,
  className = 'h-[19px] w-[19px]',
}: {
  name: SidebarIconName;
  active?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const gradId = `nav-grad-${name}-${uid}`;
  const cTop = active ? '#FFFFFF' : '#E0F2FE';
  const cBot = active ? '#BAE6FD' : '#38BDF8';

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      shapeRendering="geometricPrecision"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={cTop} />
          <stop offset="100%" stopColor={cBot} />
        </linearGradient>
      </defs>

      {name === 'dashboard' && (
        <>
          <rect x="3" y="3" width="8" height="8" rx="2.2" fill={`url(#${gradId})`} />
          <rect x="13" y="3" width="8" height="5" rx="1.8" fill={`url(#${gradId})`} opacity="0.68" />
          <rect x="13" y="10" width="8" height="11" rx="2.2" fill={`url(#${gradId})`} opacity="0.92" />
          <rect x="3" y="13" width="8" height="8" rx="2.2" fill={`url(#${gradId})`} opacity="0.68" />
          <circle cx="17" cy="14" r="1.4" fill={active ? '#0D47E3' : '#061C42'} />
        </>
      )}

      {name === 'accounting' && (
        <>
          <path d="M12 3L21 7.5L12 12L3 7.5L12 3Z" fill={`url(#${gradId})`} />
          <path
            d="M4.5 12L12 15.8L19.5 12"
            stroke={`url(#${gradId})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 16.5L12 20.3L19.5 16.5"
            stroke={`url(#${gradId})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.72"
          />
        </>
      )}

      {name === 'journal' && (
        <>
          <rect x="4" y="3" width="14" height="18" rx="3" fill={`url(#${gradId})`} opacity="0.34" stroke={`url(#${gradId})`} strokeWidth="1.85" />
          <path d="M8 8.5H14" stroke={`url(#${gradId})`} strokeWidth="1.95" strokeLinecap="round" />
          <path d="M8 12.5H12" stroke={`url(#${gradId})`} strokeWidth="1.95" strokeLinecap="round" opacity="0.9" />
          <circle cx="17.5" cy="16.5" r="4" fill={`url(#${gradId})`} />
          <path d="M16 16.5H19M17.5 15V18" stroke={active ? '#0D47E3' : '#061C42'} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}

      {name === 'accounts' && (
        <>
          <rect x="9" y="3" width="6" height="4.5" rx="1.5" fill={`url(#${gradId})`} />
          <path d="M12 7.5V12M6 12H18M6 12V15M18 12V15" stroke={`url(#${gradId})`} strokeWidth="1.9" strokeLinecap="round" />
          <rect x="3" y="15" width="6" height="5" rx="1.6" fill={`url(#${gradId})`} opacity="0.95" />
          <rect x="15" y="15" width="6" height="5" rx="1.6" fill={`url(#${gradId})`} opacity="0.72" />
        </>
      )}

      {name === 'ledger' && (
        <>
          <path d="M5 4.5C5 3.67 5.67 3 6.5 3H18.5C19.33 3 20 3.67 20 4.5V19.5C20 20.33 19.33 21 18.5 21H6.5C5.67 21 5 20.33 5 19.5V4.5Z" fill={`url(#${gradId})`} opacity="0.34" stroke={`url(#${gradId})`} strokeWidth="1.85" />
          <path d="M8.5 3V21" stroke={`url(#${gradId})`} strokeWidth="1.85" />
          <path d="M12 8.5H16.5M12 12H16.5M12 15.5H14.5" stroke={`url(#${gradId})`} strokeWidth="1.85" strokeLinecap="round" />
        </>
      )}

      {name === 'transactions' && (
        <>
          <rect x="2.5" y="4" width="19" height="16" rx="4" fill={`url(#${gradId})`} opacity="0.32" stroke={`url(#${gradId})`} strokeWidth="1.85" />
          <path d="M7.5 10H16.5L14 7.5" stroke={`url(#${gradId})`} strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16.5 14.5H7.5L10 17" stroke={`url(#${gradId})`} strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {name === 'reports' && (
        <>
          <rect x="3" y="4" width="18" height="16" rx="3.2" fill={`url(#${gradId})`} opacity="0.32" stroke={`url(#${gradId})`} strokeWidth="1.85" />
          <rect x="6.5" y="13" width="2.6" height="4" rx="1" fill={`url(#${gradId})`} opacity="0.78" />
          <rect x="10.7" y="10" width="2.6" height="7" rx="1" fill={`url(#${gradId})`} opacity="0.92" />
          <rect x="14.9" y="7.5" width="2.6" height="9.5" rx="1" fill={`url(#${gradId})`} />
        </>
      )}

      {name === 'invoices' && (
        <>
          <path
            d="M6 3.5H14.5L18.5 7.5V20.5L15.7 18.8L13 20.5L10.3 18.8L7.5 20.5L6 19.5V3.5Z"
            fill={`url(#${gradId})`}
            opacity="0.32"
            stroke={`url(#${gradId})`}
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          <path d="M9.5 9.5H15M9.5 13H13.5" stroke={`url(#${gradId})`} strokeWidth="1.85" strokeLinecap="round" />
          <circle cx="15" cy="15" r="2" fill={`url(#${gradId})`} />
        </>
      )}

      {name === 'audit' && (
        <>
          <path
            d="M12 2.8L19.5 5.8V11.4C19.5 16.1 16.3 19.8 12 21.2C7.7 19.8 4.5 16.1 4.5 11.4V5.8L12 2.8Z"
            fill={`url(#${gradId})`}
            opacity="0.34"
            stroke={`url(#${gradId})`}
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          <path
            d="M9 12.2L11.2 14.4L15.4 9.8"
            stroke={`url(#${gradId})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}

      {name === 'settings' && (
        <>
          <circle cx="12" cy="12" r="7.5" fill={`url(#${gradId})`} opacity="0.34" stroke={`url(#${gradId})`} strokeWidth="1.9" strokeDasharray="3.2 2.2" />
          <circle cx="12" cy="12" r="3.4" fill={`url(#${gradId})`} />
        </>
      )}

      {name === 'help' && (
        <>
          <path
            d="M4.5 12.5C4.5 8.1 7.9 4.5 12 4.5C16.1 4.5 19.5 8.1 19.5 12.5"
            stroke={`url(#${gradId})`}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="3.5" y="12" width="3.5" height="6" rx="1.6" fill={`url(#${gradId})`} />
          <rect x="17" y="12" width="3.5" height="6" rx="1.6" fill={`url(#${gradId})`} />
          <path d="M18.5 18C18.5 19.6 16.6 20.5 13.5 20.5" stroke={`url(#${gradId})`} strokeWidth="1.9" strokeLinecap="round" />
        </>
      )}
    </svg>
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
