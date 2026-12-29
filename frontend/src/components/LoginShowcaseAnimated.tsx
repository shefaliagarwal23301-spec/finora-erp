'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { Landmark, Lock, RotateCcw, ShieldCheck, TrendingUp, Volume2, VolumeX } from 'lucide-react';
import { FinoraLogo } from '@/components/FinoraLogo';
import { SidebarFinanceIcon } from '@/components/FinanceIcons';
import { playFinoraIntroSounds, playSingleCoinClink } from '@/lib/soundEffects';

const FEATURE_BADGES = [
  { label: 'Double-Entry Ledger', icon: 'journal' as const },
  { label: 'GST Tax Invoicing', icon: 'invoices' as const },
  { label: 'Live Financial Reports', icon: 'reports' as const },
];

const BARS = [
  { x: 52, y: 178, w: 28, h: 54, delay: 0.44 },
  { x: 92, y: 150, w: 28, h: 82, delay: 0.54 },
  { x: 132, y: 120, w: 28, h: 112, delay: 0.64 },
  { x: 172, y: 90, w: 28, h: 142, delay: 0.74 },
];

/**
 * Renders a layered metallic coin stack (silver or champagne-gold) whose discs
 * slide in smoothly from the given horizontal offset and stack from bottom to top.
 */
function CoinStack({
  x,
  baseY,
  count,
  fromSide,
  bodyGradId,
  topGradId,
  baseShadow,
  topCapColor,
  baseDelay,
  reduceMotion,
}: {
  x: number;
  baseY: number;
  count: number;
  fromSide: 'left' | 'right';
  bodyGradId: string;
  topGradId: string;
  baseShadow: string;
  topCapColor: string;
  baseDelay: number;
  reduceMotion: boolean;
}) {
  const slideOffset = fromSide === 'left' ? -38 : 38;
  const stepH = 11;

  return (
    <g transform={`translate(${x}, ${baseY})`}>
      <ellipse cx="21" cy="6" rx="22" ry="6.5" fill={baseShadow} opacity="0.65" />
      {Array.from({ length: count }).map((_, idx) => {
        const y = -idx * stepH;
        const isTop = idx === count - 1;
        return (
          <motion.g
            key={idx}
            initial={reduceMotion ? false : { opacity: 0, x: slideOffset, y: -12 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{
              duration: 0.52,
              delay: reduceMotion ? 0 : baseDelay + idx * 0.08,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <ellipse cx="21" cy={y + 4} rx="21" ry="6.5" fill={baseShadow} opacity="0.35" />
            <rect x="0" y={y - stepH + 4} width="42" height={stepH} fill={`url(#${bodyGradId})`} />
            <ellipse
              cx="21"
              cy={y - stepH + 4}
              rx="21"
              ry="6.5"
              fill={isTop ? topCapColor : `url(#${topGradId})`}
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="0.7"
            />
          </motion.g>
        );
      })}
    </g>
  );
}

/**
 * Animated 3D left-side FinTech visual experience for the FINORA login split-screen.
 * Respects prefers-reduced-motion and plays entrance sequences cleanly once on load.
 */
export function LoginShowcaseAnimated() {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = Boolean(useReducedMotion());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [awaitingAudio, setAwaitingAudio] = useState(false);
  const [animCycle, setAnimCycle] = useState(0);
  const unlockedRef = useRef(false);

  useEffect(() => {
    const muted = typeof window !== 'undefined' && window.localStorage.getItem('finora_sound_muted') === '1';
    if (muted) {
      setSoundEnabled(false);
      return;
    }
    if (prefersReduced) return;

    let cancelled = false;
    let cleanups: (() => void) | null = null;

    playFinoraIntroSounds(false).then((played) => {
      if (cancelled) return;
      if (played) {
        unlockedRef.current = true;
        setAwaitingAudio(false);
        return;
      }
      setAwaitingAudio(true);
      // Chrome blocks audio until first click/tap: replay 3D stage + full coin sound on first interaction
      const onFirstGesture = () => {
        if (unlockedRef.current || cancelled) return;
        unlockedRef.current = true;
        setAwaitingAudio(false);
        setAnimCycle((c) => c + 1);
        playFinoraIntroSounds(false);
      };
      window.addEventListener('pointerdown', onFirstGesture, { once: true });
      window.addEventListener('keydown', onFirstGesture, { once: true });
      cleanups = () => {
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
      };
    });

    return () => {
      cancelled = true;
      cleanups?.();
    };
  }, [prefersReduced]);

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    window.localStorage.setItem('finora_sound_muted', next ? '0' : '1');
    if (next && !prefersReduced) {
      unlockedRef.current = true;
      setAwaitingAudio(false);
      setAnimCycle((c) => c + 1);
      playFinoraIntroSounds(false);
    }
  }

  function handleReplayWithSound() {
    if (prefersReduced) return;
    if (!soundEnabled) {
      setSoundEnabled(true);
      window.localStorage.setItem('finora_sound_muted', '0');
    }
    unlockedRef.current = true;
    setAwaitingAudio(false);
    setAnimCycle((c) => c + 1);
    playFinoraIntroSounds(false);
  }

  // 60fps mouse-driven 3D parallax (zero React state re-renders)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 110, damping: 20, mass: 0.8 });
  const springY = useSpring(mouseY, { stiffness: 110, damping: 20, mass: 0.8 });

  const rotateY = useTransform(springX, [-0.5, 0.5], prefersReduced ? [0, 0] : [-6, 6]);
  const rotateX = useTransform(springY, [-0.5, 0.5], prefersReduced ? [0, 0] : [5, -5]);
  const bgShiftX = useTransform(springX, [-0.5, 0.5], prefersReduced ? [0, 0] : [-6, 6]);
  const bgShiftY = useTransform(springY, [-0.5, 0.5], prefersReduced ? [0, 0] : [-5, 5]);
  const fgShiftX = useTransform(springX, [-0.5, 0.5], prefersReduced ? [0, 0] : [10, -10]);
  const fgShiftY = useTransform(springY, [-0.5, 0.5], prefersReduced ? [0, 0] : [8, -8]);

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handleMouseLeave() {
    mouseX.set(0);
    mouseY.set(0);
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="hidden flex-col items-center text-center lg:flex select-none"
      style={{ perspective: '1000px' }}
    >
      {/* 1. FINORA Logo: subtle glowing 3D entrance */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: -14, scale: 0.9, rotateX: 16 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
        transition={{ duration: 0.65, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        <Link href="/" className="inline-block transition hover:scale-[1.03]">
          <FinoraLogo variant="dark" size="sm" />
        </Link>
      </motion.div>

      {/* 2. "Smarter Finance. Stronger Business." masked text reveal */}
      <h1 className="mt-3 text-[27px] xl:text-[30px] font-extrabold leading-[1.15] tracking-tight text-white">
        <span className="inline-block overflow-hidden align-bottom">
          <motion.span
            className="inline-block"
            initial={prefersReduced ? false : { y: '105%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{ duration: 0.58, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            Smarter Finance.
          </motion.span>
        </span>{' '}
        <span className="inline-block overflow-hidden align-bottom">
          <motion.span
            className="inline-block bg-gradient-to-r from-[#E0F2FE] via-[#38BDF8] to-[#60A5FA] bg-clip-text text-transparent drop-shadow-[0_4px_18px_rgba(56,189,248,0.28)]"
            initial={prefersReduced ? false : { y: '105%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{ duration: 0.62, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            Stronger Business.
          </motion.span>
        </span>
      </h1>

      {/* 3–7. Layered 3D Mouse-Responsive Financial Stage */}
      <motion.div
        key={animCycle}
        className="relative mt-2.5 w-full max-w-[390px] xl:max-w-[420px]"
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
      >
        {/* Background ambient neon glow aura */}
        <motion.div
          aria-hidden="true"
          style={{ x: bgShiftX, y: bgShiftY }}
          initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="pointer-events-none absolute inset-x-10 top-6 bottom-4 rounded-full bg-gradient-to-r from-[#1D74FF]/25 via-[#38BDF8]/20 to-[#0D47E3]/25 blur-2xl"
        />

        {/* Core 3D SVG Financial Scene */}
        <svg
          viewBox="0 0 470 265"
          className="relative z-10 mx-auto w-full overflow-visible drop-shadow-[0_22px_40px_rgba(13,71,227,0.34)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`bar3d-${uid}`} x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#082E7A" />
              <stop offset="55%" stopColor="#1D74FF" />
              <stop offset="100%" stopColor="#7DD3FC" />
            </linearGradient>
            <linearGradient id={`arrowTrail-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1D74FF" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
            <linearGradient id={`glassCard-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0D317A" stopOpacity="0.93" />
              <stop offset="100%" stopColor="#05173F" stopOpacity="0.9" />
            </linearGradient>
            {/* Refined Silver Coin Gradients */}
            <linearGradient id={`silverBody-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="35%" stopColor="#E2E8F0" />
              <stop offset="70%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`silverTop-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            {/* Refined Champagne-Gold Coin Gradients */}
            <linearGradient id={`goldBody-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#92400E" />
              <stop offset="35%" stopColor="#FDE68A" />
              <stop offset="72%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
            <linearGradient id={`goldTop-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <radialGradient id={`stageGlow3d-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
              <stop offset="70%" stopColor="#1D74FF" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#041230" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Pedestal Stage */}
          <motion.g
            initial={prefersReduced ? false : { opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '235px 232px' }}
          >
            <ellipse cx="235" cy="233" rx="205" ry="23" fill={`url(#stageGlow3d-${uid})`} />
            <ellipse
              cx="235"
              cy="231"
              rx="176"
              ry="14"
              fill="#061C48"
              fillOpacity="0.72"
              stroke="#38BDF8"
              strokeOpacity="0.55"
              strokeWidth="1.4"
            />
          </motion.g>

          {/* 6a. Progressive Ascending 3D Glass Chart Bars */}
          {BARS.map((bar) => (
            <motion.g
              key={bar.x}
              initial={prefersReduced ? false : { opacity: 0, scaleY: 0 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={{ duration: 0.55, delay: bar.delay, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: `${bar.x + bar.w / 2}px ${bar.y + bar.h}px` }}
            >
              <rect
                x={bar.x}
                y={bar.y}
                width={bar.w}
                height={bar.h}
                rx="6.5"
                fill={`url(#bar3d-${uid})`}
                stroke="#7DD3FC"
                strokeOpacity="0.55"
              />
              <rect x={bar.x + 3} y={bar.y + 2} width={bar.w - 6} height="4" rx="2" fill="#E0F2FE" opacity="0.92" />
            </motion.g>
          ))}

          {/* 5. Silver Coin Stack (Left) & Gold Coin Stack (Right) */}
          <CoinStack
            x={16}
            baseY={216}
            count={3}
            fromSide="left"
            bodyGradId={`silverBody-${uid}`}
            topGradId={`silverTop-${uid}`}
            baseShadow="#041538"
            topCapColor="#F8FAFC"
            baseDelay={0.62}
            reduceMotion={prefersReduced}
          />
          <CoinStack
            x={365}
            baseY={216}
            count={4}
            fromSide="right"
            bodyGradId={`goldBody-${uid}`}
            topGradId={`goldTop-${uid}`}
            baseShadow="#041538"
            topCapColor="#FEF08A"
            baseDelay={0.68}
            reduceMotion={prefersReduced}
          />
          <CoinStack
            x={412}
            baseY={218}
            count={3}
            fromSide="right"
            bodyGradId={`silverBody-${uid}`}
            topGradId={`silverTop-${uid}`}
            baseShadow="#041538"
            topCapColor="#FFFFFF"
            baseDelay={0.78}
            reduceMotion={prefersReduced}
          />

          {/* 6b. Frosted Glass Analytics Dashboard Card Assembling with Depth */}
          <motion.g
            initial={prefersReduced ? false : { opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '250px 155px' }}
          >
            <rect
              x="146"
              y="102"
              width="208"
              height="108"
              rx="17"
              fill={`url(#glassCard-${uid})`}
              stroke="#38BDF8"
              strokeOpacity="0.68"
              strokeWidth="1.5"
            />
            <rect x="148" y="104" width="204" height="1.5" rx="1" fill="#BAE6FD" opacity="0.55" />

            {/* Donut Chart */}
            <circle cx="192" cy="156" r="27" fill="#0B2E74" stroke="#1D74FF" strokeOpacity="0.45" strokeWidth="1" />
            <motion.path
              d="M192 156 L192 129 A27 27 0 0 1 217 167 Z"
              fill="#1D74FF"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.78 }}
              style={{ transformOrigin: '192px 156px' }}
            />
            <motion.path
              d="M192 156 L217 167 A27 27 0 0 1 169 170 Z"
              fill="#38BDF8"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.88 }}
              style={{ transformOrigin: '192px 156px' }}
            />
            <motion.path
              d="M192 156 L169 170 A27 27 0 0 1 192 129 Z"
              fill="#E0F2FE"
              fillOpacity="0.92"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.96 }}
              style={{ transformOrigin: '192px 156px' }}
            />
            <circle cx="192" cy="156" r="11.5" fill="#071D4E" />
            <circle cx="192" cy="156" r="4.5" fill="#38BDF8" />

            {/* Progressive Telemetry Shimmer Bars */}
            {[
              { y: 130, w: 54, fill: '#BAE6FD', op: 1, delay: 0.72 },
              { y: 145, w: 96, fill: '#38BDF8', op: 1, delay: 0.8 },
              { y: 162, w: 78, fill: '#1D74FF', op: 1, delay: 0.88 },
              { y: 178, w: 64, fill: '#60A5FA', op: 0.75, delay: 0.96 },
            ].map((row, idx) => (
              <motion.rect
                key={idx}
                x="234"
                y={row.y}
                width={row.w}
                height="8"
                rx="4"
                fill={row.fill}
                fillOpacity={row.op}
                initial={prefersReduced ? false : { scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.45, delay: row.delay, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: '234px center' }}
              />
            ))}
          </motion.g>

          {/* 3. Self-Drawing Financial Growth Arrow with Glowing Trail */}
          <motion.path
            d="M36 164 Q146 130 256 30"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.32"
            strokeWidth="15"
            strokeLinecap="round"
            initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.95, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.path
            d="M36 164 Q146 130 256 30"
            fill="none"
            stroke={`url(#arrowTrail-${uid})`}
            strokeWidth="6.5"
            strokeLinecap="round"
            initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.95, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.polygon
            points="270,17 238,26 258,48"
            fill="#BAE6FD"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 280, damping: 18, delay: 1.38 }}
            style={{ transformOrigin: '256px 30px' }}
          />
        </svg>

        {/* 4 & 7. Foreground 3D Parallax Layer: Floating Security Icons + Dropping Rupee Medallion */}
        <motion.div
          style={{ x: fgShiftX, y: fgShiftY }}
          className="pointer-events-none absolute inset-0 z-20"
        >
          {/* Floating Audit Security Badge (Top-Left) */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-3 top-4 sm:left-5"
          >
            <motion.div
              animate={prefersReduced ? undefined : { y: [0, -5, 0] }}
              transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
              className="flex items-center gap-1.5 rounded-xl border border-sky-300/45 bg-[#072154]/90 px-2.5 py-1.5 text-[10px] font-bold text-sky-100 shadow-[0_10px_24px_-6px_rgba(56,189,248,0.45)] backdrop-blur-md"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>RLS Secured</span>
            </motion.div>
          </motion.div>

          {/* Floating Treasury / Finance Badge (Mid-Left) */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, x: -16, scale: 0.88 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 1.05, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-1 bottom-12 sm:left-2"
          >
            <motion.div
              animate={prefersReduced ? undefined : { y: [0, 4, 0] }}
              transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-400/45 bg-[#08245E]/90 text-[#7DD3FC] shadow-[0_8px_20px_-4px_rgba(29,116,255,0.5)] backdrop-blur-md"
            >
              <Landmark className="h-4 w-4" />
            </motion.div>
          </motion.div>

          {/* Floating Encrypted Lock Icon (Top-Center-Right) */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: -12, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 1.12, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-20 top-1"
          >
            <motion.div
              animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-400/40 bg-[#0A2D6E]/90 text-sky-200 shadow-md backdrop-blur-md"
            >
              <Lock className="h-3.5 w-3.5" />
            </motion.div>
          </motion.div>

          {/* 4. Rupee Symbol (₹) Dropping Gently from Above with Subtle 3D Bounce */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: -46, scale: 0.82, rotateY: -28 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateY: 0 }}
            transition={{
              type: 'spring',
              stiffness: 210,
              damping: 15,
              mass: 0.9,
              delay: 0.72,
            }}
            className="absolute right-5 top-5"
            style={{ transformStyle: 'preserve-3d' }}
          >
            <motion.div
              animate={prefersReduced ? undefined : { y: [0, -5, 0] }}
              transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}
              className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#BAE6FD]/80 bg-gradient-to-br from-[#38BDF8] via-[#1D74FF] to-[#061C42] shadow-[0_0_28px_-2px_rgba(56,189,248,0.75)]"
            >
              <span className="text-[22px] font-black leading-none text-white drop-shadow-[0_2px_6px_rgba(4,18,48,0.5)]">
                ₹
              </span>
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white/70 bg-[#061C42] text-[#7DD3FC]">
                <TrendingUp className="h-2.5 w-2.5" />
              </span>
            </motion.div>
          </motion.div>
        </motion.div>
      </motion.div>

      {/* 8. Bottom Feature Badges Revealing Sequentially */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {FEATURE_BADGES.map((badge, idx) => (
          <motion.span
            key={`${animCycle}-${badge.label}`}
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.45,
              delay: prefersReduced ? 0 : 1.08 + idx * 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-white shadow-[0_6px_18px_-8px_rgba(56,189,248,0.4)] backdrop-blur-md"
          >
            <SidebarFinanceIcon name={badge.icon} active className="h-3.5 w-3.5" />
            {badge.label}
          </motion.span>
        ))}
      </div>

      {/* Subtle Sound & Replay Controls */}
      {!prefersReduced && (
        <div className="mt-2.5 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleToggleSound}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3A8A]/80 bg-[#071D4E]/80 px-2.5 py-1 text-[10.5px] font-semibold text-sky-200 transition hover:-translate-y-0.5 hover:border-[#38BDF8]/60 hover:text-white"
            title={soundEnabled ? 'Mute coin & animation sounds' : 'Enable coin & animation sounds'}
          >
            {soundEnabled ? <Volume2 className="h-3 w-3 text-[#38BDF8]" /> : <VolumeX className="h-3 w-3 text-slate-400" />}
            <span>{soundEnabled ? 'Sound On' : 'Sound Muted'}</span>
          </button>
          <button
            type="button"
            onClick={handleReplayWithSound}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10.5px] font-semibold transition hover:-translate-y-0.5 hover:text-white ${
              awaitingAudio
                ? 'border-[#38BDF8]/80 bg-[#0D47E3]/70 text-white shadow-[0_0_16px_-4px_rgba(56,189,248,0.75)]'
                : 'border-[#1E3A8A]/80 bg-[#071D4E]/80 text-sky-200 hover:border-[#38BDF8]/60'
            }`}
            title="Replay 3D animation with coin & chime sound effects"
          >
            <RotateCcw className="h-3 w-3 text-[#38BDF8]" />
            <span>{awaitingAudio ? 'Play Coin Sound & Intro' : 'Replay Intro'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
