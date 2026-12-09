import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { FINISH_TIMING, blockOutsideActivation, finishKeyTarget, formatRaceTime, type FinishHeadline } from "@/lib/raceReport";
import { playFlagWhoosh } from "@/lib/raceSounds";

/** The finish keyframes, from the crossing-moment mockup (design A). */
const FINISH_KEYFRAMES = `
@keyframes finish-flag-sweep {
  0% { transform: translateX(-120%) skewX(-8deg); }
  42% { transform: translateX(0) skewX(4deg); }
  58% { transform: translateX(0) skewX(-4deg); }
  100% { transform: translateX(125%) skewX(10deg); }
}
@keyframes finish-fade-in { to { opacity: 1; } }
@keyframes finish-slam {
  0% { opacity: 0; transform: scale(3.2); }
  60% { opacity: 1; transform: scale(.92); }
  80% { transform: scale(1.04); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes finish-shake {
  0%, 100% { transform: translate(0, 0); }
  20% { transform: translate(-5px, 3px); }
  40% { transform: translate(5px, -3px); }
  60% { transform: translate(-3px, 2px); }
  80% { transform: translate(3px, -1px); }
}
@keyframes finish-space-in {
  from { opacity: 0; letter-spacing: .9em; }
  to { opacity: 1; letter-spacing: .38em; }
}
`;

const FONT = "Oxanium, sans-serif";
const GOLD = "#facc15";
const CONFETTI_COLORS = [GOLD, "#ffffff", "#e10600"];
/** Above the flag (z-70) and the finish screen, below TrophySplash (z-80). */
const CONFETTI_Z = 75;
const FLICKER_STEP_MS = 30;
const CLOCK_FADE_MS = 200;
const VERDICT_MS = 500;

/**
 * The chequered flag: a full-screen panel that sweeps in from the left, waves while it covers
 * the whole screen (about 350 to 750 ms in) and sweeps off to the right. `offsetMs` starts it
 * that far into the sweep, so a second instance mounted at `flagCoverMs` carries on the first.
 */
export function FlagSweep({ offsetMs = 0, soundEnabled }: { offsetMs?: number; soundEnabled: boolean }) {
  useEffect(() => {
    // On mount only: the instance that carries on a sweep must not whoosh a second time.
    if (offsetMs === 0 && soundEnabled) playFlagWhoosh();
  }, []);

  // The instance over the race screen holds until the race report takes over and applies its
  // rule: Enter or Space on a focused control (App's mute button) does nothing meanwhile.
  useEffect(() => {
    if (offsetMs !== 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = finishKeyTarget(event.target instanceof Element ? event.target : null, false);
      if (blockOutsideActivation(target, event.key, false)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <style>{FINISH_KEYFRAMES}</style>
      <div
        aria-hidden
        className="fixed z-[70] pointer-events-none"
        data-testid="finish-flag"
        style={{
          top: "-10%",
          bottom: "-10%",
          left: "-15%",
          width: "130%",
          backgroundColor: "#fff",
          backgroundImage: "conic-gradient(#111 25%, transparent 0 50%, #111 0 75%, transparent 0)",
          backgroundSize: "44px 44px",
          boxShadow: "0 0 30px rgba(0,0,0,.5)",
          transform: "translateX(-120%) skewX(-8deg)",
          animation: `finish-flag-sweep ${FINISH_TIMING.flagMs}ms cubic-bezier(.55,.05,.35,1) ${-offsetMs}ms forwards`,
        }}
      />
    </>
  );
}

type FinishMomentProps = {
  headline: FinishHeadline;
  timeMs: number;
  /** Shared with the report's headline, which glides out of this one; none means no glide. */
  layoutId?: string;
  /** How far into the finish (ms from the flag starting) this instance mounts. */
  offsetMs?: number;
  /** Show the end state at once: no animation, no confetti. */
  skipped: boolean;
  reducedMotion: boolean;
};

/**
 * The crossing moment on the dark finish background: the clock appears and freezes, the
 * headline slams in with a shake (and confetti on a win), then the verdict letter-spaces in.
 * Transparent and `absolute inset-0`: the parent supplies the background.
 */
export function FinishMoment({ headline, timeMs, layoutId, offsetMs = 0, skipped, reducedMotion }: FinishMomentProps) {
  const T = FINISH_TIMING;
  const animated = !skipped && !reducedMotion;
  const hasClock = headline.headline !== null;
  const finishTime = formatRaceTime(timeMs);
  const [flicker, setFlicker] = useState<string | null>(null);

  const play = (name: string, durationMs: number, atMs: number, easing = "ease") =>
    animated ? `${name} ${durationMs}ms ${easing} ${atMs - offsetMs}ms both` : "none";
  // Animated elements wait at opacity 0 until their keyframes start.
  const startOpacity = animated ? 0 : 1;

  // The clock's last three digits run for clockFlickerMs, then freeze on the finish time.
  useEffect(() => {
    if (!animated || !hasClock) return;
    const startMs = T.clockAtMs - offsetMs;
    const endMs = startMs + T.clockFlickerMs;
    if (endMs <= 0) return;
    const roll = () => setFlicker(String(Math.floor(Math.random() * 1000)).padStart(3, "0"));
    let interval: number | undefined;
    const begin = window.setTimeout(() => {
      roll();
      interval = window.setInterval(roll, FLICKER_STEP_MS);
    }, Math.max(0, startMs));
    const freeze = window.setTimeout(() => {
      window.clearInterval(interval);
      setFlicker(null);
    }, endMs);
    return () => {
      window.clearTimeout(begin);
      window.clearTimeout(freeze);
      window.clearInterval(interval);
    };
  }, [animated, hasClock, offsetMs]);

  useEffect(() => {
    if (!headline.win || reducedMotion || skipped) return;
    const burst = (x: number, angle: number) =>
      confetti({
        particleCount: 80,
        spread: 70,
        startVelocity: 45,
        angle,
        origin: { x, y: 0.6 },
        colors: CONFETTI_COLORS,
        zIndex: CONFETTI_Z,
      });
    const slam = window.setTimeout(() => {
      burst(0, 60);
      burst(1, 120);
    }, T.slamAtMs - offsetMs);
    return () => window.clearTimeout(slam);
  }, [headline.win, reducedMotion, skipped, offsetMs]);

  const shownTime = animated && flicker ? finishTime.slice(0, -3) + flicker : finishTime;

  return (
    <div
      className="absolute inset-0 overflow-hidden flex flex-col items-center justify-center text-white"
      style={{
        fontFamily: FONT,
        paddingBottom: "calc(var(--stage-h) * 0.08)",
        animation: play("finish-shake", T.shakeMs, T.slamAtMs),
      }}
      data-testid="finish-moment"
    >
      <style>{FINISH_KEYFRAMES}</style>
      {hasClock && (
        <div
          className="text-center font-bold tabular-nums"
          style={{
            marginBottom: "calc(var(--stage-h) * 0.012)",
            opacity: startOpacity,
            animation: play("finish-fade-in", CLOCK_FADE_MS, T.clockAtMs),
          }}
          data-testid="finish-clock"
        >
          <div
            className="font-semibold text-white/45"
            style={{
              fontSize: "clamp(10px, calc(var(--stage-h) * 0.016), 15px)",
              letterSpacing: ".35em",
              marginRight: "-.35em",
              marginBottom: "calc(var(--stage-h) * 0.008)",
            }}
          >
            FINISH TIME
          </div>
          <div
            style={{
              fontSize: "min(calc(var(--stage-w) * 0.09), calc(var(--stage-h) * 0.05))",
              letterSpacing: ".04em",
              lineHeight: 1,
            }}
          >
            {shownTime}
          </div>
        </div>
      )}
      <motion.div
        layoutId={layoutId}
        className="font-extrabold tabular-nums whitespace-nowrap"
        style={{
          fontSize: hasClock
            ? "min(calc(var(--stage-w) * 0.5), calc(var(--stage-h) * 0.26))"
            : "min(calc(var(--stage-w) * 0.18), calc(var(--stage-h) * 0.15))",
          lineHeight: 1,
          color: headline.win ? GOLD : "#ffffff",
          textShadow: headline.win ? "0 0 .33em rgba(250,204,21,.35)" : "0 0 .27em rgba(255,255,255,.15)",
        }}
        data-testid="finish-headline"
      >
        {/* The slam runs on an inner element: a CSS transform on the layoutId element would
            override the transform framer-motion uses to move it into the report header. */}
        <span
          className="block"
          style={{ opacity: startOpacity, animation: play("finish-slam", T.slamMs, T.slamAtMs, "cubic-bezier(.2,.8,.3,1.2)") }}
        >
          {headline.headline ?? finishTime}
        </span>
      </motion.div>
      <div
        className="font-bold whitespace-nowrap"
        style={{
          marginTop: "calc(var(--stage-h) * 0.03)",
          fontSize: "min(calc(var(--stage-w) * 0.048), calc(var(--stage-h) * 0.026))",
          letterSpacing: ".38em",
          marginRight: "-.38em",
          opacity: startOpacity,
          animation: play("finish-space-in", VERDICT_MS, T.verdictAtMs),
        }}
        data-testid="finish-verdict"
      >
        {headline.verdict}
      </div>
    </div>
  );
}
