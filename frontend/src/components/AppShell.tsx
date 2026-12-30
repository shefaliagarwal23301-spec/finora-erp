'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCircle2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { apiFetch } from '@/lib/api';
import { AuditLog } from '@/lib/types';
import { FinoraLogo } from '@/components/FinoraLogo';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';
import {
  SOUND_PREFS_EVENT,
  isNotifSoundsEnabled,
  isUiSoundsEnabled,
  playBubbleClickSound,
  playNotificationSound,
  setNotifSoundsEnabled,
} from '@/lib/soundEffects';

type SidebarNavIconName =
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

interface NavChild {
  label: string;
  href: string;
  iconName: SidebarNavIconName;
  matchPrefixes?: string[];
}

const ACCOUNTING_ITEMS: NavChild[] = [
  { label: 'Journal Entries', href: '/journal', iconName: 'journal', matchPrefixes: ['/journal'] },
  { label: 'Chart of Accounts', href: '/accounts', iconName: 'accounts' },
  { label: 'General Ledger', href: '/ledger', iconName: 'ledger' },
  { label: 'Transactions', href: '/transactions', iconName: 'transactions' },
];

const REPORT_ITEMS: NavChild[] = [
  { label: 'Reports Hub', href: '/reports', iconName: 'reports', matchPrefixes: ['/reports'] },
  { label: 'Invoices', href: '/invoices', iconName: 'invoices', matchPrefixes: ['/invoices'] },
  { label: 'Audit Trail', href: '/audit', iconName: 'audit' },
];

const QUICK_SEARCH_LINKS = [
  { label: 'Dashboard', href: '/dashboard', group: 'Workspace' },
  { label: 'Journal Entries', href: '/journal', group: 'Accounting' },
  { label: 'New Journal Entry', href: '/journal/new', group: 'Accounting' },
  { label: 'Chart of Accounts', href: '/accounts', group: 'Accounting' },
  { label: 'General Ledger', href: '/ledger', group: 'Accounting' },
  { label: 'Transactions', href: '/transactions', group: 'Accounting' },
  { label: 'Reports Hub', href: '/reports', group: 'Reports' },
  { label: 'Invoices', href: '/invoices', group: 'Reports' },
  { label: 'Audit Trail', href: '/audit', group: 'Reports' },
  { label: 'Company Settings', href: '/settings/company', group: 'Settings' },
  { label: 'Sound & Alerts', href: '/settings/sound', group: 'Settings' },
  { label: 'My Profile & Picture', href: '/settings/profile', group: 'Settings' },
  { label: 'Help & Support', href: '/help', group: 'Support' },
];

const ROLE_LABELS: Record<string, string> = {
  company_admin: 'Company Admin',
  finance_manager: 'Finance Manager',
  accountant: 'Accountant',
  employee: 'Employee',
  auditor: 'Auditor',
};

function matchesPath(pathname: string, href: string, prefixes?: string[]): boolean {
  if (pathname === href) return true;
  if (prefixes?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  return pathname.startsWith(`${href}/`);
}

function getInitials(name: string | undefined): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { me, signOut, token, canDo } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountingOpen, setAccountingOpen] = useState(true);
  const [reportsOpen, setReportsOpen] = useState(() =>
    ['/reports', '/invoices', '/audit'].some((p) => pathname.startsWith(p)),
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<AuditLog[]>([]);
  const [notifLoaded, setNotifLoaded] = useState(false);
  const prevNotifTopIdRef = useRef<AuditLog['id'] | null>(null);

  const [uiSoundOn, setUiSoundOn] = useState(true);
  const [notifSoundOn, setNotifSoundOn] = useState(true);

  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncSoundPrefs = () => {
      setUiSoundOn(isUiSoundsEnabled());
      setNotifSoundOn(isNotifSoundsEnabled());
    };
    syncSoundPrefs();
    window.addEventListener(SOUND_PREFS_EVENT, syncSoundPrefs);
    window.addEventListener('storage', syncSoundPrefs);
    return () => {
      window.removeEventListener(SOUND_PREFS_EVENT, syncSoundPrefs);
      window.removeEventListener('storage', syncSoundPrefs);
    };
  }, []);

  useEffect(() => {
    const onInteractiveClick = (e: MouseEvent) => {
      if (!uiSoundOn) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-sound="none"], [data-sound="notification"]')) return;
      const interactive = target.closest(
        'button:not(:disabled), a[href], [role="button"], select, summary, input[type="checkbox"], [data-sound="bubble"]',
      );
      if (interactive) {
        void playBubbleClickSound();
      }
    };
    document.addEventListener('click', onInteractiveClick, true);
    return () => document.removeEventListener('click', onInteractiveClick, true);
  }, [uiSoundOn]);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setProfileOpen(false);
    setNotifOpen(false);
    if (['/reports', '/invoices', '/audit'].some((p) => pathname.startsWith(p))) {
      setReportsOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setLogoutModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (!token || (!canDo('reports', 'read') && !canDo('audit', 'read'))) return;
    apiFetch<{ data: AuditLog[] }>('/api/audit-logs?limit=6', { token })
      .then((res) => {
        const list = res.data ?? [];
        const newestId = list[0]?.id ?? null;
        if (prevNotifTopIdRef.current !== null && newestId !== null && prevNotifTopIdRef.current !== newestId) {
          void playNotificationSound();
        }
        prevNotifTopIdRef.current = newestId;
        setNotifs(list);
        setNotifLoaded(true);
      })
      .catch(() => setNotifLoaded(true));
  }, [token, canDo]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return QUICK_SEARCH_LINKS.slice(0, 7);
    return QUICK_SEARCH_LINKS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  async function handleConfirmLogout() {
    setLogoutModalOpen(false);
    await signOut();
    router.replace('/login');
  }

  const displayName = me?.user.fullName || 'Workspace User';
  const roleLabel = (me?.role && ROLE_LABELS[me.role]) || me?.role || 'Member';
  const notifCount = notifs.length > 0 ? Math.min(notifs.length, 9) : 0;

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-[#030F29] via-[#061C42] to-[#082252] text-white select-none">
      {/* Top FINORA Brand Showcase — Clean, Minimal, Zero Light Bloom */}
      <div className="relative flex flex-col items-center px-5 pt-6 pb-4">
        <Link href="/dashboard" className="transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03]">
          <FinoraLogo variant="dark" size="sm" showSubtitle={false} />
        </Link>
      </div>

      {/* Minimal Dark-Neon Divider */}
      <div className="mx-5 mb-3 h-px bg-gradient-to-r from-transparent via-[#1D4ED8]/75 to-transparent" />

      {/* Navigation Links with Crisp Lucide Icons & Minimal Dark-Neon Active State */}
      <nav className="relative flex-1 overflow-y-auto px-3.5 py-1 space-y-1.5">
        {/* Dashboard */}
        <Link
          href="/dashboard"
          className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
            matchesPath(pathname, '/dashboard')
              ? 'border border-[#2563EB]/80 bg-[#0B2C72] text-white shadow-[0_6px_16px_-6px_rgba(29,78,216,0.7)]'
              : 'text-[#EEF5FF] hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${
              matchesPath(pathname, '/dashboard')
                ? 'bg-[#1D4ED8]/60 border border-[#3B82F6]/60'
                : 'border border-[#1E3A8A]/70 bg-[#092254] group-hover:border-[#2563EB]/80'
            }`}
          >
            <SidebarFinanceIcon name="dashboard" active={matchesPath(pathname, '/dashboard')} className="h-[17px] w-[17px]" />
          </span>
          <span>Dashboard</span>
        </Link>

        {/* Accounting collapsible group */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setAccountingOpen((v) => !v)}
            className="group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold text-[#EEF5FF] antialiased transition-all duration-200 ease-out hover:-translate-y-1 hover:bg-white/[0.08] hover:text-white"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1E3A8A]/70 bg-[#092254] transition-transform duration-200 group-hover:scale-110 group-hover:border-[#2563EB]/80">
                <SidebarFinanceIcon name="accounting" className="h-[17px] w-[17px]" />
              </span>
              <span>Accounting</span>
            </span>
            {accountingOpen ? (
              <ChevronDown className="h-4 w-4 text-[#93C5FD]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#93C5FD]" />
            )}
          </button>
          {accountingOpen && (
            <div className="mt-1 space-y-1 border-l border-[#1E3A8A]/70 ml-6 pl-2.5">
              {ACCOUNTING_ITEMS.map((item) => {
                const active = matchesPath(pathname, item.href, item.matchPrefixes);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
                      active
                        ? 'border border-[#2563EB]/80 bg-[#0B2C72] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(29,78,216,0.65)]'
                        : 'font-medium text-[#E2EEFF] hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <SidebarFinanceIcon
                      name={item.iconName}
                      active={active}
                      className="h-[16px] w-[16px] shrink-0 transition-transform duration-200 group-hover:scale-110"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Reports collapsible group */}
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setReportsOpen((v) => !v)}
            className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
              ['/reports', '/invoices', '/audit'].some((p) => pathname.startsWith(p))
                ? 'bg-white/[0.09] text-white'
                : 'text-[#EEF5FF] hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1E3A8A]/70 bg-[#092254] transition-transform duration-200 group-hover:scale-110 group-hover:border-[#2563EB]/80">
                <SidebarFinanceIcon name="reports" className="h-[17px] w-[17px]" />
              </span>
              <span>Reports</span>
            </span>
            {reportsOpen ? (
              <ChevronDown className="h-4 w-4 text-[#93C5FD]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#93C5FD]" />
            )}
          </button>
          {reportsOpen && (
            <div className="mt-1 space-y-1 border-l border-[#1E3A8A]/70 ml-6 pl-2.5">
              {REPORT_ITEMS.map((item) => {
                const active = matchesPath(pathname, item.href, item.matchPrefixes);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
                      active
                        ? 'border border-[#2563EB]/80 bg-[#0B2C72] font-semibold text-white shadow-[0_6px_14px_-6px_rgba(29,78,216,0.65)]'
                        : 'font-medium text-[#E2EEFF] hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <SidebarFinanceIcon
                      name={item.iconName}
                      active={active}
                      className="h-[16px] w-[16px] shrink-0 transition-transform duration-200 group-hover:scale-110"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Settings */}
        <Link
          href="/settings/company"
          className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
            pathname.startsWith('/settings')
              ? 'border border-[#2563EB]/80 bg-[#0B2C72] text-white shadow-[0_6px_16px_-6px_rgba(29,78,216,0.7)]'
              : 'text-[#EEF5FF] hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${
              pathname.startsWith('/settings')
                ? 'bg-[#1D4ED8]/60 border border-[#3B82F6]/60'
                : 'border border-[#1E3A8A]/70 bg-[#092254] group-hover:border-[#2563EB]/80'
            }`}
          >
            <SidebarFinanceIcon name="settings" active={pathname.startsWith('/settings')} className="h-[17px] w-[17px]" />
          </span>
          <span>Settings</span>
        </Link>

        {/* Help & Support */}
        <Link
          href="/help"
          className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold antialiased transition-all duration-200 ease-out hover:-translate-y-1 ${
            pathname.startsWith('/help')
              ? 'border border-[#2563EB]/80 bg-[#0B2C72] text-white shadow-[0_6px_16px_-6px_rgba(29,78,216,0.7)]'
              : 'text-[#EEF5FF] hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${
              pathname.startsWith('/help')
                ? 'bg-[#1D4ED8]/60 border border-[#3B82F6]/60'
                : 'border border-[#1E3A8A]/70 bg-[#092254] group-hover:border-[#2563EB]/80'
            }`}
          >
            <SidebarFinanceIcon name="help" active={pathname.startsWith('/help')} className="h-[17px] w-[17px]" />
          </span>
          <span>Help &amp; Support</span>
        </Link>
      </nav>

      {/* Bottom ERP Tagline */}
      <div className="relative p-3.5">
        <div className="rounded-2xl border border-[#1E3A8A]/60 bg-[#041434]/80 px-4 py-3 text-center">
          <p className="text-[11.5px] font-bold tracking-wide text-white">
            Financial Management ERP
          </p>
          <p className="mt-1 text-[11px] italic text-[#93C5FD]/80 leading-snug">
            Smarter Finance.
            <br />
            Stronger Business.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-[#EEF3FA] via-[#E5EEF9] to-[#DCE8F8] text-[#0B1E47]">
      {/* Attractive Enterprise FinTech Geometric & Layered Ambient Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden lg:left-[232px]"
      >
        <div className="absolute -right-28 -top-28 h-[420px] w-[420px] rounded-full bg-[#1D74FF]/12 blur-3xl" />
        <div className="absolute -bottom-32 left-10 h-[380px] w-[380px] rounded-full bg-[#38BDF8]/14 blur-3xl" />
        <svg
          viewBox="0 0 1200 800"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          <defs>
            <pattern id="finoraGeoGrid" width="56" height="56" patternUnits="userSpaceOnUse">
              <path d="M 56 0 L 0 0 0 56" fill="none" stroke="#0D47E3" strokeOpacity="0.06" strokeWidth="1" />
            </pattern>
            <linearGradient id="finoraBgWave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0D47E3" stopOpacity="0.07" />
              <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#061C42" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <rect width="1200" height="800" fill="url(#finoraGeoGrid)" />
          <circle cx="1050" cy="130" r="240" fill="none" stroke="#1D74FF" strokeOpacity="0.12" strokeWidth="1.5" />
          <circle cx="1050" cy="130" r="165" fill="none" stroke="#0D47E3" strokeOpacity="0.10" strokeWidth="1.2" strokeDasharray="6 6" />
          <circle cx="150" cy="690" r="210" fill="none" stroke="#0EA5E9" strokeOpacity="0.11" strokeWidth="1.3" />
          <path d="M 0 700 Q 380 560 760 660 T 1200 580 L 1200 800 L 0 800 Z" fill="url(#finoraBgWave)" />
          <path d="M 0 680 L 420 460 L 1200 740" fill="none" stroke="#0D47E3" strokeOpacity="0.08" strokeWidth="1.4" />
          <polygon points="880,620 960,570 1040,620 960,670" fill="#1D74FF" fillOpacity="0.05" stroke="#0D47E3" strokeOpacity="0.12" strokeWidth="1.2" />
        </svg>
      </div>

      {/* Fixed Left Sidebar (Desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] lg:block shadow-xl">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#061C42]/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-[250px] max-w-[80vw] shadow-2xl">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-white/80 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[232px]">
        {/* Top Bar with Search, Notifications, and Profile Picture */}
        <header className="sticky top-0 z-20 border-b border-[#DCE8FA] bg-white/85 backdrop-blur-xl shadow-[0_4px_20px_-14px_rgba(13,71,227,0.18)]">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7">
            <div className="flex flex-1 items-center gap-3">
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE8FA] bg-white text-[#0B1E47] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              {/* Search Bar */}
              <div ref={searchBoxRef} className="relative w-full max-w-[420px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0D47E3]/70" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search ledgers, invoices, reports..."
                  className="h-10 w-full rounded-full border border-[#DCE8FA] bg-[#F3F8FF] pl-10 pr-20 text-[13px] text-[#0B1E47] placeholder:text-[#64748B] outline-none transition focus:border-[#1D74FF] focus:bg-white focus:ring-4 focus:ring-[#1D74FF]/10"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full border border-[#DCE8FA] bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#526583] sm:inline-block">
                  Ctrl + K
                </span>

                {searchOpen && (
                  <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white shadow-xl">
                    <div className="border-b border-[#EEF4FC] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Quick Navigation
                    </div>
                    <div className="max-h-72 overflow-y-auto p-1.5">
                      {filteredLinks.length === 0 ? (
                        <p className="px-3 py-4 text-center text-[13px] text-[#64748B]">
                          No matching sections found.
                        </p>
                      ) : (
                        filteredLinks.map((item) => (
                          <button
                            key={item.href}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              router.push(item.href);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] text-[#0B1E47] transition hover:bg-[#F1F6FE]"
                          >
                            <span className="font-medium">{item.label}</span>
                            <span className="text-[11px] font-medium text-[#64748B]">{item.group}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls: Notification Bell + Settings Gear + User Avatar Dropdown */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Notification Bell with Upward Hover-Lift */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  title="Notifications"
                  data-sound="notification"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) {
                      void playNotificationSound();
                    }
                  }}
                  className="group relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0B1E47] border border-[#DCE8FA] shadow-xs transition-all duration-200 ease-out hover:-translate-y-1 hover:scale-105 hover:border-[#0D47E3] hover:bg-[#F3F8FF] hover:text-[#0D47E3] hover:shadow-[0_10px_20px_-6px_rgba(13,71,227,0.35)] active:translate-y-0"
                >
                  <Bell className="h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-105" />
                  {notifCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white shadow">
                      {notifCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 top-12 z-40 w-80 overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white shadow-xl">
                    <div className="flex items-center justify-between gap-2 border-b border-[#EEF4FC] px-4 py-3">
                      <span className="text-[13px] font-bold text-[#0B1E47]">Recent Activity</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-sound="none"
                          onClick={() => {
                            const next = !notifSoundOn;
                            setNotifSoundsEnabled(next);
                            setNotifSoundOn(next);
                            if (next) void playNotificationSound(true);
                          }}
                          title={notifSoundOn ? 'Mute notification sound' : 'Enable notification sound'}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition ${
                            notifSoundOn
                              ? 'border-[#CFE2FF] bg-[#EEF4FF] text-[#0D47E3]'
                              : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        >
                          {notifSoundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                          {notifSoundOn ? 'ON' : 'OFF'}
                        </button>
                        <Link
                          href="/audit"
                          onClick={() => setNotifOpen(false)}
                          className="text-[11.5px] font-semibold text-[#0D47E3] hover:underline"
                        >
                          Audit Trail
                        </Link>
                      </div>
                    </div>
                    <div className="max-h-72 divide-y divide-[#F1F5F9] overflow-y-auto">
                      {!notifLoaded ? (
                        <p className="px-4 py-6 text-center text-[12.5px] text-[#64748B]">Loading activity...</p>
                      ) : notifs.length === 0 ? (
                        <p className="px-4 py-6 text-center text-[12.5px] text-[#64748B]">No recent workspace alerts.</p>
                      ) : (
                        notifs.map((n) => (
                          <div key={n.id} className="px-4 py-3 text-[12.5px]">
                            <p className="font-semibold text-[#0B1E47]">{n.action}</p>
                            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                              {n.entity} · {new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Settings Gear Icon immediately beside Notifications with Upward Hover-Lift */}
              <Link
                href="/settings/company"
                aria-label="Settings"
                title="Workspace Settings"
                className={`group flex h-10 w-10 items-center justify-center rounded-full border shadow-xs transition-all duration-200 ease-out hover:-translate-y-1 hover:scale-105 hover:border-[#0D47E3] hover:bg-[#F3F8FF] hover:text-[#0D47E3] hover:shadow-[0_10px_20px_-6px_rgba(13,71,227,0.35)] active:translate-y-0 ${
                  pathname.startsWith('/settings')
                    ? 'border-[#0D47E3] bg-[#EEF4FF] text-[#0D47E3]'
                    : 'border-[#DCE8FA] bg-white text-[#0B1E47]'
                }`}
              >
                <Settings className="h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-45" />
              </Link>

              <div className="hidden h-7 w-px bg-[#D8E5F8] sm:block" />

              {/* Profile Corner with Avatar Photo & Subtle Lift */}
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-white hover:shadow-xs"
                >
                  {me?.user.avatarUrl ? (
                    <img
                      src={me.user.avatarUrl}
                      alt={displayName}
                      className="h-10 w-10 rounded-full border-2 border-white object-cover shadow-sm"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#0D47E3] to-[#2785FF] text-[13px] font-bold text-white shadow-sm">
                      {getInitials(displayName)}
                    </div>
                  )}
                  <div className="hidden text-left sm:block">
                    <p className="text-[13px] font-bold leading-tight text-[#0B1E47]">
                      {displayName}
                    </p>
                    <p className="text-[11px] font-medium leading-tight text-[#64748B]">
                      {roleLabel}
                    </p>
                  </div>
                  <ChevronDown className="hidden h-4 w-4 text-[#475569] sm:block" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-14 z-40 w-64 overflow-hidden rounded-2xl border border-[#DCE8FA] bg-white shadow-xl">
                    <div className="border-b border-[#EEF4FC] bg-[#F8FBFF] px-4 py-3">
                      <p className="truncate text-[13px] font-bold text-[#0B1E47]">
                        {me?.company.name || 'Workspace'}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#64748B]">
                        {me?.user.email} · {me?.financialYear?.label || 'Active FY'}
                      </p>
                    </div>
                    <div className="p-1.5 space-y-0.5">
                      <Link
                        href="/settings/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0B1E47] transition hover:bg-[#F1F6FE]"
                      >
                        <Camera className="h-4 w-4 text-[#0D47E3]" />
                        <span>Profile &amp; Picture</span>
                      </Link>
                      <Link
                        href="/settings/company"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0B1E47] transition hover:bg-[#F1F6FE]"
                      >
                        <UserCircle2 className="h-4 w-4 text-[#0D47E3]" />
                        <span>Company Settings</span>
                      </Link>
                      <Link
                        href="/settings/sound"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0B1E47] transition hover:bg-[#F1F6FE]"
                      >
                        <span className="flex items-center gap-2.5">
                          <Volume2 className="h-4 w-4 text-[#0D47E3]" />
                          <span>Sound &amp; Alerts</span>
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            uiSoundOn ? 'bg-[#EEF4FF] text-[#0D47E3]' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {uiSoundOn ? 'ON' : 'OFF'}
                        </span>
                      </Link>
                      <div className="my-1 border-t border-[#EEF4FC]" />
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setLogoutModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-7">
          {children}
        </main>
      </div>

      {/* Log Out Confirmation Modal matching Reference Image 2 */}
      {logoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#061C42]/50 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-[440px] overflow-hidden rounded-[28px] border border-white/80 bg-gradient-to-br from-[#DCEBFF] via-[#EEF5FF] to-[#FFFFFF] shadow-[0_32px_80px_-16px_rgba(6,28,66,0.45)]">
            {/* Soft blue bottom wave matching Image 2 */}
            <svg
              viewBox="0 0 440 90"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-20 w-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="logoutWaveA" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0052CC" />
                  <stop offset="60%" stopColor="#2E8BFF" />
                  <stop offset="100%" stopColor="#8CC2FF" stopOpacity="0.35" />
                </linearGradient>
              </defs>
              <path d="M0,45 C120,85 260,10 440,55 L440,90 L0,90 Z" fill="url(#logoutWaveA)" />
            </svg>

            <div className="relative z-10 flex min-h-[430px] flex-col justify-between p-8 text-center">
              <div className="flex flex-col items-center pt-1">
                <FinoraLogo size="md" />
              </div>

              <div className="my-6 flex flex-col items-center">
                {/* Soft circular icon matching Image 2 */}
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-white/90 shadow-[0_12px_36px_-10px_rgba(13,71,227,0.35)] ring-8 ring-white/50">
                  <span className="absolute -left-5 top-10 h-2 w-2 rounded-full bg-[#38BDF8]/50" />
                  <span className="absolute -right-4 top-8 h-2.5 w-2.5 rounded-full bg-[#0D47E3]/30" />
                  <LogOut className="h-12 w-12 text-[#0D47E3]" strokeWidth={2.2} />
                </div>

                <h2 className="mt-6 text-[24px] font-extrabold leading-tight tracking-tight text-[#081C44]">
                  Are you sure you want to
                  <br />
                  log out?
                </h2>
                <p className="mt-2.5 text-[14px] font-medium text-[#475569]">
                  You will be redirected to the login page.
                </p>

                <div className="mt-7 grid w-full max-w-[330px] grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setLogoutModalOpen(false)}
                    className="h-12 rounded-2xl border border-[#DCE8FA] bg-white text-[14px] font-bold text-[#081C44] shadow-sm transition hover:bg-[#F8FBFF]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmLogout}
                    className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0D47E3] to-[#237FFF] text-[14px] font-bold text-white shadow-[0_10px_24px_-6px_rgba(13,71,227,0.6)] transition hover:brightness-105"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>

              <p className="text-[11.5px] font-medium text-white drop-shadow-xs">
                © 2026 FINORA. All Rights Reserved.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
