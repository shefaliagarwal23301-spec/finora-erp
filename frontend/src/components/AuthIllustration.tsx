'use client';

import { useId } from 'react';

export function AuthBackdrop({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <div className={`relative min-h-screen overflow-x-hidden bg-gradient-to-br from-[#030E29] via-[#061C48] to-[#0A2D6E] text-white ${className}`.trim()}>
      {/* Subtle architectural fintech grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.28) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Luminous neon-blue atmospheric glows */}
      <div className="pointer-events-none absolute -left-36 -top-36 h-[540px] w-[540px] rounded-full bg-[#1D74FF]/28 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 top-1/4 h-[520px] w-[520px] rounded-full bg-[#38BDF8]/22 blur-[130px]" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-[420px] w-[420px] rounded-full bg-[#0D66F5]/25 blur-[120px]" />

      {/* Diagonal neon light beam */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`beamA-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#1D74FF" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#041230" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`beamB-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#041230" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0,0 L460,0 C340,340 190,620 0,800 Z" fill={`url(#beamA-${uid})`} />
        <path d="M1440,0 L940,0 C1080,280 1240,560 1440,720 Z" fill={`url(#beamB-${uid})`} />
      </svg>

      {/* Bottom flowing neon-blue waves */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-0 h-32 w-full sm:h-44"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`waveA-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0D66F5" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#1D74FF" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id={`waveB-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#1D74FF" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <path
          d="M0,126 C260,210 540,238 840,165 C1095,104 1290,175 1440,136 L1440,240 L0,240 Z"
          fill={`url(#waveB-${uid})`}
        />
        <path
          d="M0,166 C220,115 440,224 760,214 C1070,204 1255,146 1440,182 L1440,240 L0,240 Z"
          fill={`url(#waveA-${uid})`}
        />
        <path
          d="M0,166 C220,115 440,224 760,214 C1070,204 1255,146 1440,182"
          fill="none"
          stroke="#7DD3FC"
          strokeOpacity="0.65"
          strokeWidth="2"
        />
      </svg>

      <div className="relative z-10">{children}</div>
    </div>
  );
}

/** Luminous Neon-Blue 3D Glass FinTech Showcase Artwork */
export function AuthIllustration({ mode }: { mode: 'login' | 'register' }) {
  const uid = useId().replace(/:/g, '');

  if (mode === 'login') {
    return (
      <svg
        viewBox="0 0 470 285"
        className="mx-auto w-full max-w-[445px] drop-shadow-[0_24px_45px_rgba(29,116,255,0.35)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`barNeon-${uid}`} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#082E7A" />
            <stop offset="55%" stopColor="#1D74FF" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
          <linearGradient id={`arrowNeon-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1D74FF" />
            <stop offset="50%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient id={`glassDark-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0B2A6B" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#061942" stopOpacity="0.86" />
          </linearGradient>
          <linearGradient id={`coinNeonBody-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0A358A" />
            <stop offset="40%" stopColor="#38BDF8" />
            <stop offset="75%" stopColor="#1D74FF" />
            <stop offset="100%" stopColor="#082561" />
          </linearGradient>
          <linearGradient id={`coinNeonTop-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <radialGradient id={`stageGlow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
            <stop offset="70%" stopColor="#1D74FF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#041230" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Glowing Cyber Pedestal Stage */}
        <ellipse cx="235" cy="245" rx="205" ry="26" fill={`url(#stageGlow-${uid})`} />
        <ellipse
          cx="235"
          cy="243"
          rx="172"
          ry="15"
          fill="#061C48"
          fillOpacity="0.7"
          stroke="#38BDF8"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />

        {/* Ascending Neon Glass Bars */}
        <g>
          <rect x="48" y="182" width="30" height="52" rx="7" fill={`url(#barNeon-${uid})`} stroke="#7DD3FC" strokeOpacity="0.45" />
          <rect x="51" y="184" width="24" height="4" rx="2" fill="#E0F2FE" opacity="0.9" />

          <rect x="92" y="155" width="30" height="79" rx="7" fill={`url(#barNeon-${uid})`} stroke="#7DD3FC" strokeOpacity="0.5" />
          <rect x="95" y="157" width="24" height="4" rx="2" fill="#E0F2FE" opacity="0.9" />

          <rect x="136" y="122" width="30" height="112" rx="7" fill={`url(#barNeon-${uid})`} stroke="#7DD3FC" strokeOpacity="0.55" />
          <rect x="139" y="124" width="24" height="4" rx="2" fill="#E0F2FE" opacity="0.9" />

          <rect x="180" y="92" width="30" height="142" rx="7" fill={`url(#barNeon-${uid})`} stroke="#BAE6FD" strokeOpacity="0.7" />
          <rect x="183" y="94" width="24" height="4.5" rx="2" fill="#FFFFFF" opacity="0.95" />
        </g>

        {/* Electric Glowing Upward Growth Curve */}
        <path
          d="M36 168 Q148 134 256 34"
          fill="none"
          stroke="#38BDF8"
          strokeOpacity="0.35"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M36 168 Q148 134 256 34"
          fill="none"
          stroke={`url(#arrowNeon-${uid})`}
          strokeWidth="8"
          strokeLinecap="round"
        />
        <polygon points="270,20 237,30 258,52" fill="#7DD3FC" />

        {/* Frosted Dark-Glass Analytics Card */}
        <rect
          x="148"
          y="108"
          width="210"
          height="108"
          rx="18"
          fill={`url(#glassDark-${uid})`}
          stroke="#38BDF8"
          strokeOpacity="0.65"
          strokeWidth="1.6"
        />
        <rect x="150" y="110" width="206" height="1.5" rx="1" fill="#BAE6FD" opacity="0.55" />

        {/* Neon Donut Chart Inside Card */}
        <circle cx="195" cy="162" r="28" fill="#0B2E74" stroke="#1D74FF" strokeOpacity="0.4" strokeWidth="1" />
        <path d="M195 162 L195 134 A28 28 0 0 1 221 174 Z" fill="#1D74FF" />
        <path d="M195 162 L221 174 A28 28 0 0 1 171 177 Z" fill="#38BDF8" />
        <path d="M195 162 L171 177 A28 28 0 0 1 195 134 Z" fill="#E0F2FE" fillOpacity="0.9" />
        <circle cx="195" cy="162" r="12" fill="#071D4E" />
        <circle cx="195" cy="162" r="5" fill="#38BDF8" />

        {/* Live Telemetry Shimmer Lines */}
        <rect x="238" y="135" width="54" height="7" rx="3.5" fill="#BAE6FD" />
        <rect x="238" y="150" width="96" height="9" rx="4.5" fill="#38BDF8" />
        <rect x="238" y="167" width="78" height="8" rx="4" fill="#1D74FF" />
        <rect x="238" y="183" width="64" height="7" rx="3.5" fill="#60A5FA" fillOpacity="0.7" />

        {/* Floating Neon Audit Verified Badge (Top Left) */}
        <g transform="translate(52, 62)">
          <rect width="58" height="42" rx="12" fill="#08245E" stroke="#38BDF8" strokeOpacity="0.7" strokeWidth="1.4" />
          <path d="M29 9L39 13V20C39 26 34.7 30.5 29 32.5C23.3 30.5 19 26 19 20V13L29 9Z" fill="#1D74FF" fillOpacity="0.4" stroke="#7DD3FC" strokeWidth="1.5" />
          <path d="M25.5 20.8L28 23.3L33 17.8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Floating Neon Rupee Medallion Badge (Top Right) */}
        <g transform="translate(328, 48)">
          <circle cx="24" cy="24" r="24" fill="#08245E" stroke="#38BDF8" strokeOpacity="0.8" strokeWidth="1.8" />
          <circle cx="24" cy="24" r="18" fill="#0D66F5" fillOpacity="0.35" />
          <text x="24" y="32" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="800" fontFamily="sans-serif">
            ₹
          </text>
        </g>

        {/* Luminous Neon-Blue Crystal Coin Stacks */}
        <g transform="translate(310, 178)">
          <ellipse cx="22" cy="46" rx="22" ry="7" fill="#041538" />
          <rect x="0" y="35" width="44" height="11" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="35" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="24" width="44" height="11" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="24" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="13" width="44" height="11" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="13" rx="22" ry="7" fill="#FFFFFF" />
        </g>
        <g transform="translate(364, 150)">
          <ellipse cx="22" cy="74" rx="22" ry="7" fill="#041538" />
          <rect x="0" y="62" width="44" height="12" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="62" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="50" width="44" height="12" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="50" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="38" width="44" height="12" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="38" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="26" width="44" height="12" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="26" rx="22" ry="7" fill={`url(#coinNeonTop-${uid})`} />
          <rect x="0" y="14" width="44" height="12" fill={`url(#coinNeonBody-${uid})`} />
          <ellipse cx="22" cy="14" rx="22" ry="7" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 430 250"
      className="mx-auto w-full max-w-[400px] drop-shadow-[0_20px_38px_rgba(29,116,255,0.34)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`regScreen-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#08245E" />
          <stop offset="100%" stopColor="#0F3C96" />
        </linearGradient>
        <linearGradient id={`regRupee-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="50%" stopColor="#1D74FF" />
          <stop offset="100%" stopColor="#082E7A" />
        </linearGradient>
      </defs>

      {/* Neon isometric platform */}
      <polygon
        points="48,194 215,154 385,194 215,232"
        fill="#08245E"
        fillOpacity="0.88"
        stroke="#38BDF8"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <polygon points="48,194 215,232 215,240 48,202" fill="#1D74FF" fillOpacity="0.6" />
      <polygon points="215,232 385,194 385,202 215,240" fill="#0EA5E9" fillOpacity="0.45" />

      {/* Left glowing coin stack */}
      <g transform="translate(64, 134)">
        <ellipse cx="20" cy="48" rx="20" ry="6" fill="#041538" />
        <rect x="0" y="38" width="40" height="10" fill="#1D74FF" />
        <ellipse cx="20" cy="38" rx="20" ry="6" fill="#38BDF8" />
        <rect x="0" y="28" width="40" height="10" fill="#1D74FF" />
        <ellipse cx="20" cy="28" rx="20" ry="6" fill="#7DD3FC" />
        <rect x="0" y="18" width="40" height="10" fill="#1D74FF" />
        <ellipse cx="20" cy="18" rx="20" ry="6" fill="#FFFFFF" />
      </g>

      {/* Laptop screen & glowing base */}
      <rect x="115" y="72" width="150" height="96" rx="11" fill="#041230" stroke="#38BDF8" strokeOpacity="0.7" strokeWidth="1.5" />
      <rect x="122" y="79" width="136" height="82" rx="7" fill={`url(#regScreen-${uid})`} />
      <polygon points="115,168 265,168 285,192 95,192" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="1" />
      <polygon points="122,174 258,174 268,185 112,185" fill="#0B245C" />

      {/* Chart inside laptop */}
      <rect x="142" y="132" width="15" height="22" rx="3" fill="#38BDF8" fillOpacity="0.55" />
      <rect x="165" y="120" width="15" height="34" rx="3" fill="#38BDF8" fillOpacity="0.75" />
      <rect x="188" y="110" width="15" height="44" rx="3" fill="#60A5FA" />
      <rect x="211" y="96" width="15" height="58" rx="3" fill="#BAE6FD" />
      <path d="M138 124 Q180 105 228 88" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <polygon points="234,85 222,84 228,94" fill="#7DD3FC" />

      {/* Enterprise towers right */}
      <rect x="292" y="98" width="32" height="88" rx="5" fill="#0B3B93" stroke="#38BDF8" strokeOpacity="0.55" />
      <rect x="330" y="116" width="28" height="70" rx="5" fill="#1D74FF" stroke="#7DD3FC" strokeOpacity="0.55" />
      <rect x="298" y="108" width="8" height="8" rx="1.5" fill="#BAE6FD" />
      <rect x="310" y="108" width="8" height="8" rx="1.5" fill="#7DD3FC" />
      <rect x="298" y="122" width="8" height="8" rx="1.5" fill="#7DD3FC" />
      <rect x="310" y="122" width="8" height="8" rx="1.5" fill="#BAE6FD" />

      {/* Floating neon analytics card top right */}
      <rect x="275" y="24" width="68" height="48" rx="10" fill="#08245E" fillOpacity="0.95" stroke="#38BDF8" strokeWidth="1.4" />
      <rect x="287" y="48" width="9" height="14" rx="2" fill="#38BDF8" />
      <rect x="301" y="40" width="9" height="22" rx="2" fill="#60A5FA" />
      <rect x="315" y="33" width="9" height="29" rx="2" fill="#E0F2FE" />

      {/* Neon Rupee coin badge */}
      <circle cx="290" cy="176" r="24" fill={`url(#regRupee-${uid})`} stroke="#E0F2FE" strokeWidth="2.4" />
      <text x="290" y="185" textAnchor="middle" fill="#FFFFFF" fontSize="24" fontWeight="800" fontFamily="sans-serif">
        ₹
      </text>
    </svg>
  );
}
