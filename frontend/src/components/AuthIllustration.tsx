'use client';

export function AuthBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#D6E8FF] via-[#EDF5FF] to-[#FFFFFF]">
      {/* Luminous atmospheric light rays matching Reference Images 1 & 2 */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-[540px] w-[540px] rounded-full bg-[#9EC8FF]/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-[#B5D6FF]/40 blur-3xl" />
      <div className="pointer-events-none absolute left-1/3 top-1/4 h-[380px] w-[380px] rounded-full bg-white/70 blur-3xl" />

      {/* Subtle diagonal glass light ribbon */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="glassRayA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#DBEAFE" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="glassRayB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#BFDBFE" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0,0 L420,0 C320,340 180,620 0,780 Z" fill="url(#glassRayA)" />
        <path d="M1440,0 L980,0 C1100,280 1240,560 1440,700 Z" fill="url(#glassRayB)" />
      </svg>

      {/* Bottom flowing royal-blue waves */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-0 h-36 w-full sm:h-48"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="waveA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0044B8" />
            <stop offset="38%" stopColor="#0E6FFF" />
            <stop offset="78%" stopColor="#5CA8FF" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#A9D2FF" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="waveB" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.25" />
            <stop offset="55%" stopColor="#93C5FD" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#005CE6" stopOpacity="0.92" />
          </linearGradient>
        </defs>
        <path
          d="M0,126 C260,210 540,238 840,165 C1095,104 1290,175 1440,136 L1440,240 L0,240 Z"
          fill="url(#waveB)"
        />
        <path
          d="M0,166 C220,115 440,224 760,214 C1070,204 1255,146 1440,182 L1440,240 L0,240 Z"
          fill="url(#waveA)"
          opacity="0.92"
        />
      </svg>

      <div className="relative z-10">{children}</div>
    </div>
  );
}

/** High-gloss FinTech 3D glassmorphism artwork matching Reference Login & Register hero visuals. */
export function AuthIllustration({ mode }: { mode: 'login' | 'register' }) {
  if (mode === 'login') {
    return (
      <svg viewBox="0 0 460 275" className="mx-auto w-full max-w-[430px] drop-shadow-[0_18px_32px_rgba(10,46,122,0.14)]" aria-hidden="true">
        <defs>
          <linearGradient id="barGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#0044B8" />
            <stop offset="55%" stopColor="#0B66FF" />
            <stop offset="100%" stopColor="#60C5FF" />
          </linearGradient>
          <linearGradient id="barSideGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#003087" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="arrowGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0052CC" />
            <stop offset="60%" stopColor="#2785FF" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
          <linearGradient id="glassCardFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#E6F1FF" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="coinBody" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#64748B" />
            <stop offset="35%" stopColor="#E2E8F0" />
            <stop offset="70%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="coinTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Glass pedestal stage */}
        <ellipse cx="228" cy="242" rx="188" ry="18" fill="#B6D4FE" opacity="0.55" />
        <ellipse cx="228" cy="238" rx="164" ry="13" fill="#FFFFFF" opacity="0.78" />

        {/* Ascending 3D beveled chart bars */}
        <g>
          <rect x="46" y="178" width="30" height="52" rx="6" fill="url(#barGrad)" />
          <rect x="70" y="182" width="6" height="48" rx="2" fill="url(#barSideGrad)" opacity="0.4" />
          <rect x="48" y="180" width="26" height="4" rx="2" fill="#BAE6FD" opacity="0.8" />

          <rect x="90" y="152" width="30" height="78" rx="6" fill="url(#barGrad)" />
          <rect x="114" y="156" width="6" height="74" rx="2" fill="url(#barSideGrad)" opacity="0.4" />
          <rect x="92" y="154" width="26" height="4" rx="2" fill="#BAE6FD" opacity="0.8" />

          <rect x="134" y="122" width="30" height="108" rx="6" fill="url(#barGrad)" />
          <rect x="158" y="126" width="6" height="104" rx="2" fill="url(#barSideGrad)" opacity="0.4" />
          <rect x="136" y="124" width="26" height="4" rx="2" fill="#BAE6FD" opacity="0.8" />

          <rect x="178" y="92" width="30" height="138" rx="6" fill="url(#barGrad)" />
          <rect x="202" y="96" width="6" height="134" rx="2" fill="url(#barSideGrad)" opacity="0.4" />
          <rect x="180" y="94" width="26" height="4" rx="2" fill="#E0F2FE" opacity="0.9" />
        </g>

        {/* Sweeping luminous upward arrow */}
        <path
          d="M36 165 Q148 134 252 38"
          fill="none"
          stroke="url(#arrowGrad)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M38 162 Q148 131 248 40"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.45"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <polygon points="262,25 232,34 252,55" fill="#38BDF8" />

        {/* Frosted glass analytics card */}
        <rect
          x="148"
          y="108"
          width="196"
          height="104"
          rx="16"
          fill="url(#glassCardFill)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <rect
          x="148"
          y="108"
          width="196"
          height="104"
          rx="16"
          fill="none"
          stroke="#7CB8FF"
          strokeOpacity="0.6"
          strokeWidth="1"
        />
        {/* Crisp pie chart inside glass card */}
        <circle cx="192" cy="160" r="27" fill="#DCEBFF" />
        <path d="M192 160 L192 133 A27 27 0 0 1 217 171 Z" fill="#0052CC" />
        <path d="M192 160 L217 171 A27 27 0 0 1 169 175 Z" fill="#38BDF8" />
        <circle cx="192" cy="160" r="10" fill="#FFFFFF" opacity="0.92" />
        {/* Data shimmer bars */}
        <rect x="234" y="140" width="88" height="8" rx="4" fill="#60A5FA" />
        <rect x="234" y="157" width="68" height="8" rx="4" fill="#93C5FD" />
        <rect x="234" y="174" width="78" height="8" rx="4" fill="#BFDBFE" />

        {/* Gleaming silver coin stacks */}
        <g transform="translate(296, 174)">
          <ellipse cx="24" cy="48" rx="24" ry="7.5" fill="#475569" />
          <rect x="0" y="37" width="48" height="11" fill="url(#coinBody)" />
          <ellipse cx="24" cy="37" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="26" width="48" height="11" fill="url(#coinBody)" />
          <ellipse cx="24" cy="26" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="15" width="48" height="11" fill="url(#coinBody)" />
          <ellipse cx="24" cy="15" rx="24" ry="7.5" fill="url(#coinTop)" />
        </g>
        <g transform="translate(352, 146)">
          <ellipse cx="24" cy="76" rx="24" ry="7.5" fill="#475569" />
          <rect x="0" y="64" width="48" height="12" fill="url(#coinBody)" />
          <ellipse cx="24" cy="64" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="52" width="48" height="12" fill="url(#coinBody)" />
          <ellipse cx="24" cy="52" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="40" width="48" height="12" fill="url(#coinBody)" />
          <ellipse cx="24" cy="40" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="28" width="48" height="12" fill="url(#coinBody)" />
          <ellipse cx="24" cy="28" rx="24" ry="7.5" fill="url(#coinTop)" />
          <rect x="0" y="16" width="48" height="12" fill="url(#coinBody)" />
          <ellipse cx="24" cy="16" rx="24" ry="7.5" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 430 250" className="mx-auto w-full max-w-[390px] drop-shadow-[0_16px_28px_rgba(10,46,122,0.14)]" aria-hidden="true">
      <defs>
        <linearGradient id="screenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F5F9FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id="rupeeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0044B8" />
        </linearGradient>
      </defs>
      {/* Glass platform */}
      <polygon points="48,194 215,154 385,194 215,232" fill="#FFFFFF" fillOpacity="0.82" stroke="#93C5FD" strokeWidth="1.5" />
      <polygon points="48,194 215,232 215,240 48,202" fill="#BFDBFE" fillOpacity="0.7" />
      <polygon points="215,232 385,194 385,202 215,240" fill="#93C5FD" fillOpacity="0.6" />

      {/* Left stacked coins */}
      <g transform="translate(64, 134)">
        <ellipse cx="20" cy="48" rx="20" ry="6" fill="#64748B" />
        <rect x="0" y="38" width="40" height="10" fill="#94A3B8" />
        <ellipse cx="20" cy="38" rx="20" ry="6" fill="#CBD5E1" />
        <rect x="0" y="28" width="40" height="10" fill="#94A3B8" />
        <ellipse cx="20" cy="28" rx="20" ry="6" fill="#E2E8F0" />
        <rect x="0" y="18" width="40" height="10" fill="#94A3B8" />
        <ellipse cx="20" cy="18" rx="20" ry="6" fill="#FFFFFF" />
      </g>

      {/* Laptop screen & keyboard */}
      <rect x="115" y="72" width="150" height="96" rx="10" fill="#0A1E4A" />
      <rect x="122" y="79" width="136" height="82" rx="6" fill="url(#screenGrad)" />
      <polygon points="115,168 265,168 285,192 95,192" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1" />
      <polygon points="122,174 258,174 268,185 112,185" fill="#CBD5E1" />

      {/* Chart inside laptop */}
      <rect x="142" y="132" width="15" height="22" rx="3" fill="#3B82F6" />
      <rect x="165" y="120" width="15" height="34" rx="3" fill="#2563EB" />
      <rect x="188" y="110" width="15" height="44" rx="3" fill="#1D4ED8" />
      <rect x="211" y="96" width="15" height="58" rx="3" fill="#0052CC" />
      <path d="M138 124 Q180 105 228 88" fill="none" stroke="#0066FF" strokeWidth="3.5" strokeLinecap="round" />
      <polygon points="234,85 222,84 228,94" fill="#0066FF" />

      {/* 3D Enterprise buildings right */}
      <rect x="292" y="98" width="32" height="88" rx="4" fill="#1E40AF" />
      <rect x="330" y="116" width="28" height="70" rx="4" fill="#0066FF" />
      <rect x="298" y="108" width="8" height="8" rx="1.5" fill="#93C5FD" />
      <rect x="310" y="108" width="8" height="8" rx="1.5" fill="#93C5FD" />
      <rect x="298" y="122" width="8" height="8" rx="1.5" fill="#93C5FD" />
      <rect x="310" y="122" width="8" height="8" rx="1.5" fill="#93C5FD" />

      {/* Floating chart card top right */}
      <rect x="275" y="24" width="66" height="46" rx="8" fill="#FFFFFF" fillOpacity="0.92" stroke="#93C5FD" strokeWidth="1.2" />
      <rect x="287" y="48" width="9" height="14" rx="2" fill="#60A5FA" />
      <rect x="301" y="40" width="9" height="22" rx="2" fill="#2563EB" />
      <rect x="315" y="33" width="9" height="29" rx="2" fill="#0052CC" />

      {/* Rupee coin badge */}
      <circle cx="290" cy="176" r="24" fill="url(#rupeeGrad)" stroke="#E0F2FE" strokeWidth="2.5" />
      <text x="290" y="185" textAnchor="middle" fill="#FFFFFF" fontSize="24" fontWeight="800" fontFamily="sans-serif">
        ₹
      </text>
    </svg>
  );
}
