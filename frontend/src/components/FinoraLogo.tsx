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
      className={`${className} drop-shadow-[0_8px_22px_rgba(56,189,248,0.58)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="35%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0D66F5" />
        </linearGradient>
        <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#1D74FF" />
          <stop offset="100%" stopColor="#0044B8" />
        </linearGradient>
        <linearGradient id={gShine} x1="0%" y1="0%" x2="100%" y2="65%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.16" />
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
  const markSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const boxPad = size === 'sm' ? 'p-2.5 rounded-2xl' : size === 'lg' ? 'p-3.5 rounded-[22px]' : 'p-3 rounded-2xl';
  const wordSize =
    size === 'sm' ? 'text-[21px]' : size === 'lg' ? 'text-[35px]' : 'text-[27px]';

  return (
    <div className={`inline-flex flex-col ${align === 'center' ? 'items-center text-center' : 'items-start text-left'}`}>
      <div className="relative inline-flex items-center justify-center">
        {/* Outer Neon Halo */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-3xl blur-xl ${
            isDarkBg ? 'bg-[#38BDF8]/40' : 'bg-[#1D74FF]/25'
          }`}
        />
        {/* Sleek Glassmorphic Emblem Frame */}
        <span
          className={`relative inline-flex items-center justify-center ${boxPad} ${
            isDarkBg
              ? 'border border-[#38BDF8]/55 bg-gradient-to-br from-[#0B2D74]/95 via-[#071D4E]/95 to-[#1D74FF]/35 shadow-[0_0_26px_-4px_rgba(56,189,248,0.65),inset_0_1px_1px_rgba(255,255,255,0.35)]'
              : 'border border-[#93C5FD]/80 bg-gradient-to-br from-white via-[#EFF6FF] to-[#DBEAFE] shadow-[0_10px_26px_-6px_rgba(13,71,227,0.35),inset_0_1px_1px_rgba(255,255,255,0.9)]'
          }`}
        >
          <FinoraMark className={markSize} />
        </span>
      </div>

      <div className="mt-2.5 flex items-start">
        <span
          className={`font-black tracking-[0.2em] leading-none ${wordSize} ${
            isDarkBg
              ? 'bg-gradient-to-r from-[#FFFFFF] via-[#BAE6FD] to-[#38BDF8] bg-clip-text text-transparent drop-shadow-[0_0_18px_rgba(56,189,248,0.65)]'
              : 'bg-gradient-to-r from-[#061C42] via-[#0D47E3] to-[#0EA5E9] bg-clip-text text-transparent'
          }`}
        >
          FINORA
        </span>
        <span
          className={`ml-1 text-[9.5px] font-extrabold ${
            isDarkBg ? 'text-[#7DD3FC] drop-shadow-[0_0_8px_#38BDF8]' : 'text-[#0D66F5]'
          }`}
        >
          ™
        </span>
      </div>

      {/* Luminous Neon Divider Beam */}
      <div className="mt-2 flex items-center justify-center gap-1.5">
        <span
          className={`h-[2px] w-16 rounded-full ${
            isDarkBg
              ? 'bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent shadow-[0_0_12px_#38BDF8]'
              : 'bg-gradient-to-r from-transparent via-[#1D74FF] to-transparent'
          }`}
        />
      </div>

      {showSubtitle && (
        <p
          className={`mt-1.5 text-[11px] font-semibold tracking-[0.12em] uppercase ${
            isDarkBg ? 'text-sky-200/90' : 'text-[#526583]'
          }`}
        >
          Financial Management ERP
        </p>
      )}
    </div>
  );
}
