'use client';

interface CompanyLogoProps {
  name: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

function monogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(pvt|ltd|llp|inc|co|and|&)$/i.test(w));
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return 'CO';
}

/** Deterministic executive palette per company name so each tenant gets its own distinct mark. */
function paletteFor(name: string): { from: string; to: string; accent: string } {
  const palettes = [
    { from: '#08162E', to: '#1E3A8A', accent: '#F6D365' },
    { from: '#0B1F3A', to: '#0369A1', accent: '#38BDF8' },
    { from: '#0F172A', to: '#1D4ED8', accent: '#C9A227' },
    { from: '#06283D', to: '#1E40AF', accent: '#34D399' },
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return palettes[hash % palettes.length];
}

export function CompanyLogo({ name, logoUrl, size = 'md' }: CompanyLogoProps) {
  const dims =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-14 w-14 rounded-2xl'
        : 'h-10 w-10 rounded-xl';

  if (logoUrl) {
    return (
      <div
        className={`${dims} shrink-0 overflow-hidden border border-slate-200/90 bg-white p-1 shadow-sm flex items-center justify-center`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={`${name} logo`} className="h-full w-full object-contain" />
      </div>
    );
  }

  const letters = monogram(name || 'Company');
  const pal = paletteFor(name || 'Company');
  const fontSize = size === 'sm' ? '11px' : size === 'lg' ? '16px' : '13px';

  return (
    <div
      className={`${dims} relative shrink-0 overflow-hidden shadow-sm ring-1 ring-slate-900/10 flex items-center justify-center`}
      style={{ background: `linear-gradient(135deg, ${pal.from} 0%, ${pal.to} 100%)` }}
      aria-label={`${name} emblem`}
    >
      {/* Clean geometric architectural SVG accent */}
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full opacity-25" aria-hidden="true">
        <polygon points="32,4 58,19 58,45 32,60 6,45 6,19" fill="none" stroke={pal.accent} strokeWidth="2.5" />
        <path d="M32 4 L32 32 L58 19 M32 32 L6 19" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
      </svg>
      <span
        className="relative font-extrabold tracking-wider text-white"
        style={{ fontSize }}
      >
        {letters}
      </span>
      <span
        className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: pal.accent }}
      />
    </div>
  );
}
