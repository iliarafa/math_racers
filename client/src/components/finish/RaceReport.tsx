import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Variants } from "framer-motion";
import { Link, useLocation } from "wouter";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { FinishMoment, FlagSweep } from "@/components/finish/FlagSweep";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { useIpadLandscape } from "@/hooks/use-ipad-landscape";
import { appliedStageZoom } from "@/lib/layoutMode";
import { playMessageTick } from "@/lib/raceSounds";
import { cn } from "@/lib/utils";
import {
  FINISH_TIMING,
  SECTOR_HEX,
  armedSince,
  blockOutsideActivation,
  finishInputAction,
  finishKeyTarget,
  finishLayout,
  finishModeLabel,
  formatRaceTime,
  lapColorCounts,
  lapGridColumns,
  keyOwnedByFocus,
  reportSchedule,
  type FinishHeadline,
  type FinishInput,
  type FinishKeyTarget,
  type FinishMode,
  type FinishStage,
  type RaceControlMessage,
  type SectorColor,
} from "@/lib/raceReport";

export type FinishAction = {
  id: string;
  label: string;
  tone: 'green' | 'yellow' | 'red' | 'amber' | 'dark';
  icon?: LucideIcon;
  /** Exactly one per screen: the big button, and the one Enter presses. */
  primary?: boolean;
  /** The GP Continue buttons keep today's pulse-red / pulse-amber glow. */
  pulse?: boolean;
  /** Rendered as a wouter <Link>; Enter navigates with setLocation. */
  href?: string;
  onSelect?: () => void;
  testId: string;
};

export type RaceReportProps = {
  mode: FinishMode;
  circuitName: string;          // gp.name, e.g. 'ABU DHABI'
  timeMs: number;
  headline: FinishHeadline;
  statsLine: string;
  laps: ReadonlyArray<{ sectorColor: SectorColor }>;
  messages: RaceControlMessage[];
  actions: FinishAction[];
  notes: string[];              // leaderboard notice and local-tier note, already filtered
  onLapsClick?: () => void;     // opens the Debrief (Quick Race, Race Day)
  /**
   * A dialog is open over the finish screen: the name prompt, the trophy splash or the Debrief.
   * Before the report settles it waits after the moment (`held`) until this turns false. Once
   * the moment is over, while this is true the report ignores keys and taps, its buttons and lap
   * strip included; during the moment no dialog is on screen yet, so a skip still works (and
   * waits in `held`). Turning it on or off once the report is building or settled moves no
   * stage, replays nothing and leaves the buttons' guard where it was.
   */
  hold: boolean;
  onMomentEnd: () => void;      // called once, when the verdict is in or on a skip
  soundEnabled: boolean;
  /** Treat the device as prefers-reduced-motion (the dev preview; the browser pane cannot emulate it). */
  forceReducedMotion?: boolean;
};

const FONT = "Oxanium, sans-serif";
const GOLD = "#facc15";
const EASE_UP = "cubic-bezier(.2,.9,.25,1)";
const UP_MS = 450;
const FADE_MS = 350;
/** The header's time, verdict and stats fade in as the headline glides into place. */
const HEADER_FADE_AT_MS = 150;
const BACKGROUND_FADE_MS = 500;
const MOMENT_EXIT_S = 0.25;
/** Same height-to-width ratio as the moment's headline (line height 1), so the glide never squashes it. */
const HEADLINE_GLIDE = { duration: 0.6, ease: [0.2, 0.8, 0.25, 1] } as const;
/** The moment's headline and the report's share it, so framer-motion glides one into the other. */
const HEADLINE_LAYOUT_ID = "finish-headline";

/** Today's Game.tsx pulse keyframes for the GP Continue buttons, plus the report's own. */
const REPORT_KEYFRAMES = `
@keyframes report-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes report-up { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: none; } }
@keyframes report-cell { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: none; } }
@keyframes pulse-amber { 0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.7); } 50% { box-shadow: 0 0 20px 10px rgba(245, 158, 11, 0.3); } }
@keyframes pulse-red { 0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7); } 50% { box-shadow: 0 0 20px 10px rgba(220, 38, 38, 0.3); } }
`;

/** Lighter shades of the sector colours for the counts' text, readable on the dark background. */
const COUNT_TEXT: Record<SectorColor, string> = { purple: "#a78bfa", green: "#4ade80", yellow: "#facc15", red: "#f87171" };
const COLOR_NAME: Record<SectorColor, string> = { purple: "PURPLE", green: "GREEN", yellow: "YELLOW", red: "RED" };

const TONE_CLASS: Record<FinishAction['tone'], string> = {
  green: "bg-green-600 text-white web-hover-brighten",
  yellow: "bg-yellow-400 text-black web-hover-brighten",
  red: "text-white web-hover-brighten",
  amber: "text-white web-hover-brighten",
  dark: "bg-white/10 text-white web-hover-glass",
};
const TONE_STYLE: Partial<Record<FinishAction['tone'], CSSProperties>> = {
  red: { backgroundColor: "#dc2626" },
  amber: { backgroundColor: "#f59e0b" },
};
const PULSE: Partial<Record<FinishAction['tone'], string>> = {
  red: "pulse-red 2s infinite",
  amber: "pulse-amber 2s infinite",
};

/** `--stage-h` / `--stage-w` follow the desktop stage, and are 100dvh / 100vw everywhere else. */
const h = (k: number) => `calc(var(--stage-h) * ${k})`;
const w = (k: number) => `calc(var(--stage-w) * ${k})`;

/**
 * A phone browser in landscape (about 360 px tall): the two columns keep the wide sizes, with the
 * phone's buttons, so race control keeps some room, and a floor under the verdict.
 */
const COMPACT_SIZE = {
  verdict: `max(10px, ${h(0.022)})`,
  primaryHeight: "50px",
  primaryFont: "16px",
  buttonHeight: "42px",
  buttonFont: "12px",
};

function momentBackground(win: boolean): string {
  return win
    ? "radial-gradient(ellipse at 50% 40%, #2a1b09 0%, #0a0a0c 62%)"
    : "radial-gradient(ellipse at 50% 40%, #181a20 0%, #0a0a0c 62%)";
}

/** The mockup's report gradients: warm behind the header on a win, neutral otherwise. */
function reportBackground(win: boolean, wide: boolean): string {
  if (win) {
    return wide
      ? "radial-gradient(ellipse at 30% 30%, #2a1b09 0%, #0a0a0c 60%)"
      : "radial-gradient(ellipse at 50% 22%, #2a1b09 0%, #0a0a0c 60%)";
  }
  return wide
    ? "radial-gradient(ellipse at 40% 30%, #181a20 0%, #0a0a0c 62%)"
    : "radial-gradient(ellipse at 40% 26%, #181a20 0%, #0a0a0c 62%)";
}

/** What a key went to; a button or link inside the report runs its own click through the armed guard. */
function keyTarget(target: EventTarget | null, reportRoot: Element | null): FinishKeyTarget {
  const element = target instanceof Element ? target : null;
  return finishKeyTarget(element, Boolean(element && reportRoot?.contains(element)));
}

const LANDSCAPE_QUERY = "(orientation: landscape)";

/** Live: the viewport is wider than tall. */
function useLandscapeViewport(): boolean {
  const [landscape, setLandscape] = useState(() => typeof window !== "undefined" && window.matchMedia(LANDSCAPE_QUERY).matches);
  useEffect(() => {
    const mql = window.matchMedia(LANDSCAPE_QUERY);
    const update = () => setLandscape(mql.matches);
    mql.addEventListener("change", update);
    update();
    return () => mql.removeEventListener("change", update);
  }, []);
  return landscape;
}

const MOMENT_EXIT: Variants = {
  exit: (instant: boolean) => ({ opacity: 0, transition: { duration: instant ? 0 : MOMENT_EXIT_S } }),
};

/**
 * The finish screen: the crossing moment (carrying on the flag that swept in over the race
 * screen), then the race report: header, lap strip, race control messages and buttons. It
 * mounts when the flag already covers the screen. Skippable by tap, click, Enter or Space; on
 * desktop Enter then presses the primary button. `hold` keeps it waiting after the moment
 * (name prompt, trophy splash) before the report builds in, and keeps every key and tap away
 * from it while a dialog (the Debrief too) is open over it, once the moment is over.
 */
export function RaceReport(props: RaceReportProps) {
  const {
    mode, circuitName, timeMs, headline, statsLine, laps, messages, actions, notes,
    onLapsClick, hold, onMomentEnd, soundEnabled, forceReducedMotion,
  } = props;
  const T = FINISH_TIMING;
  const systemReducedMotion = useReducedMotion();
  // Decided once per mount: a finish never switches between the animated and the still version.
  const [reduced] = useState(() => Boolean(forceReducedMotion || systemReducedMotion));
  const [, setLocation] = useLocation();
  const layoutMode = useLayoutMode();
  const ipadLandscape = useIpadLandscape();
  const landscape = useLandscapeViewport();
  const layout = finishLayout({ layoutMode, ipadLandscape, landscape });
  // A fresh layoutId space per mount: a new finish never glides from an old finish's headline.
  const layoutGroupId = useId();
  // framer-motion measures the glide in zoomed pixels and moves in unzoomed ones, so under the
  // desktop stage's zoom (a window smaller than 900 x 720) it would start displaced: no glide there,
  // the headline cross-fades in place instead.
  const [glide] = useState(() => appliedStageZoom() === 1);

  const [stage, setStage] = useState<FinishStage>(() => (reduced ? (hold ? 'held' : 'settled') : 'moment'));
  const [skipped, setSkipped] = useState(false);
  const schedule = useMemo(
    () => reportSchedule(laps.length, messages.length, reduced),
    [laps.length, messages.length, reduced],
  );

  // Read by the window listener and the timers, so they never see stale state.
  const stageRef = useRef(stage);
  const skippedRef = useRef(false);
  const momentEndedRef = useRef(false);
  const flagStartRef = useRef<number | null>(null);
  if (flagStartRef.current === null) flagStartRef.current = performance.now() - (reduced ? 0 : T.flagCoverMs);
  const buildStartRef = useRef(0);
  const buttonsShownAtRef = useRef<number | null>(null);
  const holdRef = useRef(hold);
  holdRef.current = hold;
  const rootRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const onMomentEndRef = useRef(onMomentEnd);
  onMomentEndRef.current = onMomentEnd;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  const goTo = (next: FinishStage) => {
    const now = performance.now();
    if (next === 'building') buildStartRef.current = now;
    if (next === 'settled') buttonsShownAtRef.current = now;
    stageRef.current = next;
    setStage(next);
  };

  const endMoment = () => {
    if (momentEndedRef.current) return;
    momentEndedRef.current = true;
    onMomentEndRef.current();
  };

  const skip = () => {
    const current = stageRef.current;
    if (current !== 'moment' && current !== 'building') return;
    skippedRef.current = true;
    setSkipped(true);
    endMoment();
    goTo(holdRef.current ? 'held' : 'settled');
  };

  const runPrimary = () => {
    const primary = actionsRef.current.find((a) => a.primary) ?? actionsRef.current[0];
    if (!primary) return;
    if (primary.href) setLocation(primary.href);
    else primary.onSelect?.();
  };

  // A dialog open over the report (hold) disarms its buttons too, without touching their guard's clock.
  const armed = () => !holdRef.current && armedSince(buttonsShownAtRef.current, performance.now());

  const handleInput = (input: FinishInput) => {
    const now = performance.now();
    const shownAt = buttonsShownAtRef.current;
    const action = finishInputAction(input, {
      // While a dialog is open over the report the input model sees 'held', whatever the stage:
      // nothing acts. The stage itself is left alone, so a Debrief opened over a settled report
      // changes nothing. During the moment no dialog is on screen yet (the prompt and splash wait
      // for onMomentEnd), so a pending one does not block the skip; skip() then waits in 'held'.
      stage: holdRef.current && momentEndedRef.current ? 'held' : stageRef.current,
      sinceFlagMs: now - (flagStartRef.current ?? now),
      sinceButtonsMs: shownAt === null ? null : now - shownAt,
    });
    if (action === 'skip') skip();
    else if (action === 'primary') runPrimary();
    return action;
  };
  const handleInputRef = useRef(handleInput);
  handleInputRef.current = handleInput;

  // Reduced motion: the moment lasts 0 ms, and the report starts settled (or held).
  useEffect(() => {
    if (!reduced) return;
    if (stageRef.current === 'settled') buttonsShownAtRef.current = performance.now();
    endMoment();
  }, []);

  // moment -> held or building, once the verdict is in.
  useEffect(() => {
    if (stage !== 'moment') return;
    const wait = (flagStartRef.current ?? 0) + T.momentEndMs - performance.now();
    const timer = window.setTimeout(() => {
      endMoment();
      goTo(holdRef.current ? 'held' : 'building');
    }, Math.max(0, wait));
    return () => window.clearTimeout(timer);
  }, [stage]);

  // held -> building when the name prompt or trophy splash closes; a skipped report settles at once.
  useEffect(() => {
    if (stage === 'held' && !hold) goTo(skippedRef.current || reduced ? 'settled' : 'building');
  }, [stage, hold]);

  // building: a tick per race control message, then settled when the buttons rise in.
  useEffect(() => {
    if (stage !== 'building') return;
    const { messagesAtMs, buttonsAtMs } = scheduleRef.current;
    const timers = messagesAtMs.map((at) =>
      window.setTimeout(() => {
        if (soundRef.current && !skippedRef.current) playMessageTick();
      }, at),
    );
    timers.push(window.setTimeout(() => goTo('settled'), buttonsAtMs));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [stage]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = keyTarget(event.target, rootRef.current);
      const action = handleInputRef.current({
        kind: 'key',
        key: event.key,
        repeat: event.repeat,
        fromTextField: keyOwnedByFocus(target),
      });
      // As in handleInput: a dialog is on screen only once the moment is over.
      const dialogOpen = holdRef.current && momentEndedRef.current;
      // Space would scroll, Enter would press whatever is focused. A focused control outside the
      // report (App's mute button) never takes them while no dialog is up, even when the guards
      // make the key do nothing here.
      if (action !== 'none' || blockOutsideActivation(target, event.key, dialogOpen)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showMoment = stage === 'moment' || stage === 'held';
  const animated = !skipped && !reduced;

  return (
    <LayoutGroup id={layoutGroupId}>
      {/* Outside the report's stacking context, so the flag stays above the mute button (z-50) as
          the race screen's flag did. */}
      {stage === 'moment' && animated && <FlagSweep offsetMs={T.flagCoverMs} soundEnabled={soundEnabled} />}
      <div
        ref={rootRef}
        className="fixed inset-0 z-40 overflow-hidden text-white select-none"
        style={{ fontFamily: FONT, background: momentBackground(headline.win), touchAction: "manipulation" }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          // A skip can open the name prompt in this same press. Cancelling the press keeps its
          // mousedown from moving focus off the prompt's autofocused input; the click still fires.
          if (handleInputRef.current({ kind: 'pointer' }) === 'skip') event.preventDefault();
        }}
        data-testid="race-report"
        data-stage={stage}
        data-skipped={skipped ? "true" : "false"}
      >
        <style>{REPORT_KEYFRAMES}</style>
        <AnimatePresence custom={!animated}>
          {showMoment && (
            <motion.div key="moment" className="absolute inset-0" variants={MOMENT_EXIT} exit="exit">
              <FinishMoment
                headline={headline}
                timeMs={timeMs}
                layoutId={glide ? HEADLINE_LAYOUT_ID : undefined}
                offsetMs={T.flagCoverMs}
                skipped={skipped}
                reducedMotion={reduced}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {!showMoment && (
          // Keyed by layout: an iPad turned mid-report remounts it, fast-forwarded to where it was.
          <ReportBody
            key={layout}
            wide={layout !== 'phone'}
            compact={layout === 'compact'}
            glide={glide}
            mode={mode}
            circuitName={circuitName}
            timeMs={timeMs}
            headline={headline}
            statsLine={statsLine}
            laps={laps}
            messages={messages}
            actions={actions}
            notes={notes}
            onLapsClick={onLapsClick}
            animated={animated}
            settled={stage === 'settled'}
            schedule={schedule}
            buildStart={buildStartRef.current}
            armed={armed}
          />
        )}
      </div>
    </LayoutGroup>
  );
}

type ReportBodyProps = {
  /** Two columns: desktop, iPad landscape, and a phone browser in landscape (`compact`). */
  wide: boolean;
  /** A phone browser in landscape: the two columns with tighter padding and smaller buttons. */
  compact: boolean;
  /** The headline glides from the moment's; without it, it fades in where it ends. */
  glide: boolean;
  mode: FinishMode;
  circuitName: string;
  timeMs: number;
  headline: FinishHeadline;
  statsLine: string;
  laps: ReadonlyArray<{ sectorColor: SectorColor }>;
  messages: RaceControlMessage[];
  actions: FinishAction[];
  notes: string[];
  onLapsClick?: () => void;
  /** False once skipped, or with reduced motion: everything renders at its final state. */
  animated: boolean;
  settled: boolean;
  schedule: ReturnType<typeof reportSchedule>;
  /** performance.now() when the report started building. */
  buildStart: number;
  armed: () => boolean;
};

/** The report itself. Every delay counts from `buildStart`, so a remount picks up where it was. */
function ReportBody({
  wide, compact, glide, mode, circuitName, timeMs, headline, statsLine, laps, messages, actions, notes,
  onLapsClick, animated, settled, schedule, buildStart, armed,
}: ReportBodyProps) {
  const T = FINISH_TIMING;
  const [elapsedAtMount] = useState(() => Math.max(0, performance.now() - buildStart));
  const play = (name: string, durationMs: number, atMs: number, easing = "ease") =>
    animated ? `${name} ${durationMs}ms ${easing} ${atMs - elapsedAtMount}ms both` : "none";

  const finishTime = formatRaceTime(timeMs);
  const practice = headline.headline === null;
  const headlineText = headline.headline ?? finishTime;
  const longHeadline = headlineText.length > 2;

  const baseSize = wide
    ? {
        eyebrow: `clamp(10px, ${h(0.017)}, 15px)`,
        headline: practice
          ? `min(${h(0.12)}, ${w(0.075)})`
          : `min(${h(0.2)}, ${w(longHeadline ? 0.12 : 0.16)})`,
        time: h(0.05),
        verdict: h(0.022),
        stats: `clamp(11px, ${h(0.016)}, 15px)`,
        label: `clamp(10px, ${h(0.015)}, 14px)`,
        counts: `clamp(11px, ${h(0.016)}, 15px)`,
        msgLabel: `clamp(9px, ${h(0.0135)}, 12px)`,
        msgValue: `clamp(14px, ${h(0.021)}, 19px)`,
        msgDetail: `clamp(11px, ${h(0.016)}, 14px)`,
        msgPad: `clamp(9px, ${h(0.014)}, 14px)`,
        msgGap: `clamp(6px, ${h(0.009)}, 9px)`,
        primaryHeight: `clamp(56px, ${h(0.09)}, 84px)`,
        primaryFont: `clamp(15px, ${h(0.026)}, 22px)`,
        buttonHeight: `clamp(44px, ${h(0.068)}, 62px)`,
        buttonFont: `clamp(12px, ${h(0.018)}, 16px)`,
        note: `clamp(11px, ${h(0.016)}, 14px)`,
        gap: `clamp(8px, ${h(0.012)}, 12px)`,
      }
    : {
        eyebrow: `clamp(10px, ${w(0.028)}, 13px)`,
        headline: practice
          ? `min(${w(0.14)}, ${h(0.07)})`
          : `min(${w(longHeadline ? 0.2 : 0.26)}, ${h(0.115)})`,
        time: `min(${w(0.068)}, ${h(0.038)})`,
        verdict: `min(${w(0.034)}, ${h(0.02)})`,
        stats: `clamp(10px, ${w(0.028)}, 12px)`,
        label: "11px",
        counts: "12px",
        msgLabel: "10px",
        msgValue: "14px",
        msgDetail: "12px",
        msgPad: "10px",
        msgGap: "7px",
        primaryHeight: `clamp(50px, ${h(0.075)}, 64px)`,
        primaryFont: "16px",
        buttonHeight: `clamp(42px, ${h(0.062)}, 52px)`,
        buttonFont: "12px",
        note: "11px",
        gap: "8px",
      };
  const size = compact ? { ...baseSize, ...COMPACT_SIZE } : baseSize;

  const labelStyle: CSSProperties = {
    fontSize: size.label,
    letterSpacing: ".3em",
    color: "rgba(255,255,255,.5)",
    fontWeight: 700,
    marginBottom: wide ? h(0.011) : "8px",
  };

  // ---------- header ----------
  const headlineEl = (
    <motion.div
      layoutId={glide ? HEADLINE_LAYOUT_ID : undefined}
      transition={animated ? HEADLINE_GLIDE : { duration: 0 }}
      className={cn("shrink-0 font-extrabold tabular-nums whitespace-nowrap", practice && "self-start")}
      style={{
        fontSize: size.headline,
        lineHeight: 1,
        color: headline.win ? GOLD : "#ffffff",
        textShadow: headline.win ? "0 0 .33em rgba(250,204,21,.35)" : "0 0 .27em rgba(255,255,255,.15)",
      }}
      data-testid="report-headline"
    >
      <span className="block" style={{ animation: glide ? undefined : play("report-fade", FADE_MS, 0) }}>{headlineText}</span>
    </motion.div>
  );
  const headerFade = play("report-fade", FADE_MS, HEADER_FADE_AT_MS);
  const verdictEl = (
    <div
      className="font-bold whitespace-nowrap"
      style={{ fontSize: size.verdict, letterSpacing: ".32em", marginTop: wide ? h(0.008) : "4px", animation: headerFade }}
      data-testid="report-verdict"
    >
      {headline.verdict}
    </div>
  );
  const statsEl = (
    <div
      className="font-semibold"
      style={{
        fontSize: size.stats,
        letterSpacing: ".1em",
        color: "rgba(255,255,255,.55)",
        marginTop: wide ? h(0.008) : "4px",
        animation: headerFade,
      }}
      data-testid="report-stats"
    >
      {statsLine}
    </div>
  );
  const header = (
    <div className="flex shrink-0 flex-col items-start">
      <div
        className="font-semibold"
        style={{
          fontSize: size.eyebrow,
          letterSpacing: ".32em",
          color: "rgba(255,255,255,.5)",
          // Clear of the app's mute button (fixed top-right) on a phone.
          paddingRight: wide ? 0 : "48px",
          marginBottom: wide ? h(0.012) : "6px",
          animation: headerFade,
        }}
        data-testid="report-eyebrow"
      >
        {circuitName} · {finishModeLabel(mode)}
      </div>
      {practice ? (
        <>
          {headlineEl}
          {verdictEl}
          {statsEl}
        </>
      ) : (
        <div className="flex max-w-full items-center" style={{ gap: wide ? w(0.018) : "14px" }}>
          {headlineEl}
          <div className="flex min-w-0 flex-col">
            <div
              className="font-bold tabular-nums whitespace-nowrap"
              style={{ fontSize: size.time, lineHeight: 1.1, animation: headerFade }}
              data-testid="report-time"
            >
              {finishTime}
            </div>
            {verdictEl}
            {statsEl}
          </div>
        </div>
      )}
    </div>
  );

  // ---------- laps ----------
  const cols = lapGridColumns(laps.length);
  const dense = cols > 10;
  const cellRadius = dense ? 3 : 5;
  const cellGap = dense ? (wide ? "4px" : "3px") : wide ? `clamp(4px, ${h(0.008)}, 7px)` : "5px";
  const cellAspect = dense ? "1 / 1" : wide ? "3 / 2" : "6 / 5";
  const cellsEndMs = schedule.cellsStartMs + Math.max(0, laps.length - 1) * schedule.cellStaggerMs + T.cellAnimMs;
  const counts = lapColorCounts(laps);
  const lapsInner = (
    <>
      <span className="flex items-center justify-between" style={labelStyle}>
        <span>YOUR {laps.length} LAPS</span>
        {onLapsClick && <ChevronRight className="shrink-0" style={{ width: "1.4em", height: "1.4em" }} aria-hidden />}
      </span>
      <span className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: cellGap }}>
        {laps.map((lap, i) => (
          <span
            key={i}
            className="block overflow-hidden"
            style={{ aspectRatio: cellAspect, borderRadius: cellRadius, background: "rgba(255,255,255,.07)" }}
          >
            <span
              className="block h-full w-full"
              style={{
                background: SECTOR_HEX[lap.sectorColor],
                borderRadius: cellRadius,
                animation: play("report-cell", T.cellAnimMs, schedule.cellsStartMs + i * schedule.cellStaggerMs, "ease-out"),
              }}
              data-sector={lap.sectorColor}
            />
          </span>
        ))}
      </span>
      <span
        className="flex flex-wrap font-bold"
        style={{
          fontSize: size.counts,
          letterSpacing: ".14em",
          columnGap: "14px",
          rowGap: "4px",
          marginTop: wide ? h(0.012) : "9px",
          animation: play("report-fade", 300, cellsEndMs),
        }}
        data-testid="report-counts"
      >
        {counts.map((c) => (
          <span key={c.color} style={{ color: COUNT_TEXT[c.color] }}>
            {c.count} {COLOR_NAME[c.color]}
          </span>
        ))}
      </span>
    </>
  );
  const lapsMargin = wide ? h(0.06) : `clamp(12px, ${h(0.03)}, 28px)`;
  const lapsSection = laps.length === 0 ? null : onLapsClick ? (
    <button
      type="button"
      onClick={() => {
        if (armed()) onLapsClick();
      }}
      className="-mx-2 block shrink-0 rounded-lg px-2 py-2 text-left text-white web-hover-glass"
      style={{ marginTop: `calc(${lapsMargin} - 8px)`, width: "calc(100% + 16px)" }}
      data-testid="report-laps"
    >
      {lapsInner}
    </button>
  ) : (
    <div className="block shrink-0" style={{ marginTop: lapsMargin }} data-testid="report-laps">
      {lapsInner}
    </div>
  );

  // ---------- race control ----------
  const raceControl = messages.length > 0 ? (
    <div className="flex min-h-0 flex-1 flex-col" style={{ marginTop: wide ? 0 : `clamp(12px, ${h(0.025)}, 22px)` }}>
      <div className="shrink-0" style={{ ...labelStyle, animation: play("report-fade", 300, schedule.messagesAtMs[0]) }}>
        RACE CONTROL
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        style={{
          paddingBottom: "16px",
          // Rows that scroll out of the box fade at its bottom edge instead of being cut off.
          maskImage: "linear-gradient(to bottom, #000 calc(100% - 16px), transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, #000 calc(100% - 16px), transparent)",
        }}
        data-testid="race-control"
      >
        {messages.map((m, i) => (
          <div
            key={m.id}
            className="grid overflow-hidden"
            style={{
              gridTemplateColumns: "3px minmax(0, 1fr)",
              columnGap: "12px",
              background: "#141416",
              borderRadius: "8px",
              marginBottom: size.msgGap,
              animation: play("report-up", UP_MS, schedule.messagesAtMs[i], EASE_UP),
            }}
            data-testid={`rc-${m.id}`}
          >
            <span style={{ background: m.color }} />
            <span className="block min-w-0" style={{ padding: `${size.msgPad} ${size.msgPad} ${size.msgPad} 0` }}>
              <span
                className="block font-bold"
                style={{ fontSize: size.msgLabel, letterSpacing: ".24em", color: "rgba(255,255,255,.45)", marginBottom: "2px" }}
              >
                {m.label}
              </span>
              <span className="block font-bold tabular-nums" style={{ fontSize: size.msgValue, letterSpacing: ".06em" }}>
                {m.countTo !== undefined ? (
                  <CountUp to={m.countTo} atMs={schedule.messagesAtMs[i]} buildStart={buildStart} animated={animated} />
                ) : (
                  m.value
                )}
              </span>
              {m.detail && (
                <span className="block" style={{ fontSize: size.msgDetail, color: "rgba(255,255,255,.55)", marginTop: "2px" }}>
                  {m.detail}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  ) : (
    <div className="flex-1" />
  );

  // ---------- buttons ----------
  const primary = actions.find((a) => a.primary) ?? actions[0];
  const others = actions.filter((a) => a !== primary);
  const otherCols = wide ? 2 : Math.min(3, others.length);
  const buttons = (
    // In the layout from the start (hidden and inert until settled), so race control keeps its height.
    <div
      className="shrink-0"
      style={{
        marginTop: wide ? h(0.02) : "12px",
        visibility: settled ? "visible" : "hidden",
        animation: play("report-up", UP_MS, schedule.buttonsAtMs, EASE_UP),
      }}
      inert={!settled}
      data-testid="report-buttons"
    >
      {primary && (
        <ActionButton action={primary} height={size.primaryHeight} fontSize={size.primaryFont} letterSpacing=".14em" armed={armed} />
      )}
      {others.length > 0 && (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${otherCols}, minmax(0, 1fr))`, gap: size.gap, marginTop: size.gap }}>
          {others.map((action, i) => (
            <ActionButton
              key={action.id}
              action={action}
              height={size.buttonHeight}
              fontSize={size.buttonFont}
              letterSpacing={wide ? ".12em" : ".08em"}
              armed={armed}
              // Two to a row on wide layouts; an odd last one takes the whole row.
              span={wide && i === others.length - 1 && others.length % 2 === 1}
            />
          ))}
        </div>
      )}
      {notes.map((note, i) => (
        <p
          key={i}
          className="text-center text-white/50"
          style={{ fontSize: size.note, lineHeight: 1.35, marginTop: i === 0 ? size.gap : "2px" }}
          data-testid="report-note"
        >
          {note}
        </p>
      ))}
    </div>
  );

  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: reportBackground(headline.win, wide), animation: play("report-fade", BACKGROUND_FADE_MS, 0) }}
      />
      {wide ? (
        <div
          className="absolute inset-0 flex justify-center"
          style={
            compact
              ? {
                  // 32 px at the top keeps race control's first row below App's mute button
                  // (fixed top-right, 14 + 36 px); the sides clear a landscape notch.
                  paddingTop: "calc(env(safe-area-inset-top) + 32px)",
                  paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)",
                  paddingLeft: "calc(env(safe-area-inset-left) + 24px)",
                  paddingRight: "calc(env(safe-area-inset-right) + 24px)",
                }
              : {
                  paddingTop: `calc(env(safe-area-inset-top) + ${h(0.07)})`,
                  paddingBottom: `calc(env(safe-area-inset-bottom) + ${h(0.06)})`,
                  paddingLeft: w(0.045),
                  paddingRight: w(0.045),
                }
          }
        >
          <div
            className="grid h-full w-full"
            style={{
              gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)",
              gridTemplateRows: "minmax(0, 1fr)",
              columnGap: w(0.04),
              maxWidth: h(1.9),
            }}
          >
            <div className="flex min-h-0 min-w-0 flex-col">
              {header}
              {lapsSection}
            </div>
            <div className="flex min-h-0 min-w-0 flex-col">
              {raceControl}
              {buttons}
            </div>
          </div>
        </div>
      ) : (
        <div
          className="absolute inset-0 flex flex-col"
          style={{
            paddingTop: "calc(env(safe-area-inset-top) + 18px)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + 14px)",
            paddingLeft: "20px",
            paddingRight: "20px",
          }}
        >
          {header}
          {lapsSection}
          {raceControl}
          {buttons}
        </div>
      )}
    </>
  );
}

function ActionButton({
  action, height, fontSize, letterSpacing, armed, span = false,
}: {
  action: FinishAction;
  height: string;
  fontSize: string;
  letterSpacing: string;
  armed: () => boolean;
  span?: boolean;
}) {
  const Icon = action.icon;
  const className = cn(
    "flex w-full items-center justify-center gap-2 rounded-xl px-2 text-center font-bold uppercase",
    TONE_CLASS[action.tone],
  );
  const style: CSSProperties = {
    ...TONE_STYLE[action.tone],
    height,
    fontSize,
    letterSpacing,
    lineHeight: 1.15,
    gridColumn: span ? "span 2" : undefined,
    animation: action.pulse ? PULSE[action.tone] : undefined,
  };
  // Taps that land within buttonGuardMs of the buttons appearing (a skip, a burst) do nothing.
  const onClick = (event: MouseEvent) => {
    if (!armed()) {
      event.preventDefault();
      return;
    }
    if (!action.href) action.onSelect?.();
  };
  const content = (
    <>
      {Icon && <Icon className="shrink-0" style={{ width: "1.2em", height: "1.2em" }} aria-hidden />}
      <span>{action.label}</span>
    </>
  );
  return action.href ? (
    <Link href={action.href} onClick={onClick} className={className} style={style} data-testid={action.testId}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className} style={style} data-testid={action.testId}>
      {content}
    </button>
  );
}

/** The score counting up from 0 over scoreCountMs (ease-out), from when its message rises in. */
function CountUp({ to, atMs, buildStart, animated }: { to: number; atMs: number; buildStart: number; animated: boolean }) {
  const progress = () =>
    Math.min(1, Math.max(0, (performance.now() - buildStart - atMs) / FINISH_TIMING.scoreCountMs));
  const [k, setK] = useState(() => (animated ? progress() : 1));

  useEffect(() => {
    if (!animated) return;
    let frame = 0;
    const tick = () => {
      const p = progress();
      setK(p);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    const wait = buildStart + atMs - performance.now();
    const begin = window.setTimeout(() => {
      frame = requestAnimationFrame(tick);
    }, Math.max(0, wait));
    // requestAnimationFrame stops in a hidden tab; the final value still lands.
    const end = window.setTimeout(() => setK(1), Math.max(0, wait + FINISH_TIMING.scoreCountMs));
    return () => {
      window.clearTimeout(begin);
      window.clearTimeout(end);
      cancelAnimationFrame(frame);
    };
  }, [animated, atMs, buildStart]);

  const n = animated ? Math.round(to * (1 - Math.pow(1 - k, 3))) : to;
  return <>{n.toLocaleString("en-US")} PTS</>;
}
