'use client';

import { useId } from 'react';

interface FinoraLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  align?: 'center' | 'left';
}

/** Exact FINORA ribbon-F brand mark matching the reference identity. */
export function FinoraMark({ className = 'h-11 w-11' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const g1 = `finora-top-${uid}`;
  const g2 = `finora-stem-${uid}`;
  const gShine = `finora-shine-${uid}`;
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} drop-shadow-[0_6px_16px_rgba(39,133,255,0.45)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="42%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0066FF" />
        </linearGradient>
        <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1D74FF" />
          <stop offset="60%" stopColor="#0052CC" />
          <stop offset="100%" stopColor="#0A2E7A" />
        </linearGradient>
        <linearGradient id={gShine} x1="0%" y1="0%" x2="100%" y2="65%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Upper sweeping F bar */}
      <path
        d="M17 24 C19 14, 26 9, 36 9 L50 9 C54 9, 55 13, 51 17 C48 20, 42 21, 36 21 L28 21 C24 21, 21 23, 20 27 Z"
        fill={`url(#${g1})`}
      />
      <path
        d="M17 24 C19 14, 26 9, 36 9 L50 9 C54 9, 55 13, 51 17 C48 20, 42 21, 36 21 L28 21 C24 21, 21 23, 20 27 Z"
        fill={`url(#${gShine})`}
      />
      {/* Lower stem & crossbar */}
      <path
        d="M14 38 C16 30, 21 27, 29 27 L42 27 C45 27, 46 31, 42 35 C39 37, 34 37, 29 37 L25 37 L21 53 C20 56, 16 58, 13 55 C11 53, 11 49, 12 45 Z"
        fill={`url(#${g2})`}
      />
    </svg>
  );
}

export function FinoraLogo({
  variant = 'light',
  size = 'md',
  showSubtitle = true,
  align = 'center',
}: FinoraLogoProps) {
  const isDarkBg = variant === 'dark';
  const markSize = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';
  const wordSize =
    size === 'sm' ? 'text-[20px]' : size === 'lg' ? 'text-[34px]' : 'text-[26px]';

  return (
    <div className={`inline-flex flex-col ${align === 'center' ? 'items-center text-center' : 'items-start text-left'}`}>
      <div className="relative inline-flex items-center justify-center">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full blur-lg ${
            isDarkBg ? 'bg-[#38BDF8]/30 scale-125' : 'bg-[#2785FF]/20 scale-110'
          }`}
        />
        <FinoraMark className={`relative ${markSize}`} />
      </div>
      <div className="mt-1 flex items-start">
        <span
          className={`font-extrabold tracking-[0.14em] leading-none ${wordSize} ${
            isDarkBg ? 'text-white drop-shadow-[0_2px_10px_rgba(56,189,248,0.35)]' : 'text-[#081C42]'
          }`}
        >
          FINORA
        </span>
        <span className={`ml-0.5 text-[9px] font-bold ${isDarkBg ? 'text-blue-200' : 'text-[#081C42]'}`}>™</span>
      </div>
      {showSubtitle && (
        <>
          <p
            className={`mt-1 text-[11px] font-medium tracking-wide ${
              isDarkBg ? 'text-blue-200/90' : 'text-slate-600'
            }`}
          >
            Financial Management ERP
          </p>
          <span
            className={`mt-2 h-[2px] w-16 rounded-full ${
              isDarkBg ? 'bg-sky-400/70' : 'bg-[#0066FF]/60'
            }`}
          />
        </>
      )}
    </div>
  );
}
