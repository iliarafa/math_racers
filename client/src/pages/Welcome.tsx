import { Link } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { useGameState } from "@/lib/gameLogic";
import { CURRENT_ROUND, CURRENT_SEASON } from "@/lib/seasonCalendar";
import heroImage from "@assets/hero_tight_post.png";
import logoWhiteImage from "@assets/logo-white.svg";

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  return audioContext;
};

const playClickSound = () => {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.frequency.value = 600;
    oscillator.type = 'sine';
    gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.08);
  } catch {
    /* ignore audio context errors */
  }
};

export default function Welcome() {
  const { state } = useGameState();
  const reducedMotion = useReducedMotion();

  return (
    <Link href="/hub" className="contents">
      <div
        className="fixed inset-0 flex flex-col items-center justify-center bg-[#070709] text-white overflow-hidden cursor-pointer select-none"
        style={{ fontFamily: 'Oxanium, sans-serif' }}
        onClick={() => { if (state.soundEnabled) playClickSound(); }}
      >
        {/* Subtle broadcast cockpit glow + telemetry grid */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 45% at 50% 28%, rgba(225,6,0,0.22) 0%, rgba(225,6,0,0.04) 48%, rgba(7,7,9,1) 82%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        {/* Five-light starting gantry motif anchored high above the cockpit */}
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-10 flex items-center gap-3"
          style={{ top: 'clamp(3%, calc(20% - 54px), 10%)' }}
          aria-hidden="true"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0.25, scale: 0.85 }}
              animate={reducedMotion ? { opacity: 1, scale: 1 } : { opacity: [0.3, 1, 0.3], scale: [0.9, 1.05, 0.9] }}
              transition={reducedMotion ? { duration: 0 } : {
                duration: 2.2,
                delay: i * 0.18,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="w-2.5 h-2.5 rounded-full bg-[#e10600]"
              style={{ boxShadow: '0 0 12px rgba(225,6,0,0.85)' }}
            />
          ))}
        </div>

        <div className="relative z-10 flex flex-col items-center px-6 w-full max-w-[560px]">
          <motion.img
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            src={logoWhiteImage}
            alt="Math Racer"
            className="w-[70%] max-w-[360px] md:max-w-[440px] object-contain"
            style={{ maxHeight: 'calc(var(--stage-h) * 0.15)', marginBottom: 'min(12px, calc(var(--stage-h) * 0.016))' }}
            data-testid="img-logo"
          />

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.26em] text-white/75"
            style={{ marginBottom: 'min(28px, calc(var(--stage-h) * 0.038))' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#e10600]" />
            {CURRENT_SEASON} {CURRENT_ROUND === null ? 'Complete Season' : 'Season'}
          </motion.div>

          {/* Hero F1 car floating cleanly over the dark paddock glow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="w-[88%] max-w-[380px] md:max-w-[460px]"
          >
            <img
              src={heroImage}
              alt="Math Racers"
              className="w-full h-auto object-contain block drop-shadow-[0_24px_38px_rgba(0,0,0,0.9)]"
              style={{ maxHeight: 'calc(var(--stage-h) * 0.35)' }}
              data-testid="img-hero"
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.45 }}
            className="flex flex-col items-center gap-2"
            style={{ marginTop: 'min(36px, calc(var(--stage-h) * 0.05))' }}
          >
            <span
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.25em] text-white motion-safe:animate-pulse"
              data-testid="button-start"
            >
              Tap to enter paddock
            </span>
          </motion.div>
        </div>
      </div>
    </Link>
  );
}
