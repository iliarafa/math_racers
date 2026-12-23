import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Variants } from "framer-motion";
import { Link, useLocation } from "wouter";
import { Trophy, X, type LucideIcon } from "lucide-react";
import { FinishMoment, FlagSweep } from "@/components/finish/FlagSweep";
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
  finishModeLabel,
  finishStatsLine,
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

import "./RaceReport.css";

export type FinishAction = {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Exactly one per screen: the big button, and the one Enter presses. */
  primary?: boolean;
  /** Only direct restarts go to lights. Other retries return to setup. */
  startsRace?: boolean;
  /** Rendered as a wouter <Link>; Enter navigates with setLocation. */
  href?: string;
  state?: unknown;
  onSelect?: () => void;
  testId: string;
};

export type RaceReportProps = {
  mode: FinishMode;
  circuitName: string;          // gp.name, e.g. 'ABU DHABI'
  timeMs: number;
  headline: FinishHeadline;
  mistakes: number;
  raceLength: number;
  operation: string;
  flagSrc: string;
  laps: ReadonlyArray<{ sectorColor: SectorColor }>;
  messages: RaceControlMessage[];
  actions: FinishAction[];
  notes: string[];              // leaderboard notice and local-tier note, already filtered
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
const MOMENT_EXIT_S = 0.25;
/** Same height-to-width ratio as the moment's headline (line height 1), so the glide never squashes it. */
const HEADLINE_GLIDE = { duration: 0.6, ease: [0.2, 0.8, 0.25, 1] } as const;
/** The moment's headline and the report's share it, so framer-motion glides one into the other. */
const HEADLINE_LAYOUT_ID = "finish-headline";

function momentBackground(win: boolean): string {
  return win
    ? "radial-gradient(ellipse at 50% 40%, #2a1b09 0%, #0a0a0c 62%)"
    : "radial-gradient(ellipse at 50% 40%, #181a20 0%, #0a0a0c 62%)";
}

/** What a key went to; a button or link inside the report runs its own click through the armed guard. */
function keyTarget(target: EventTarget | null, reportRoot: Element | null): FinishKeyTarget {
  const element = target instanceof Element ? target : null;
  return finishKeyTarget(element, Boolean(element && reportRoot?.contains(element)));
}

const MOMENT_EXIT: Variants = {
  exit: (instant: boolean) => ({ opacity: 0, transition: { duration: instant ? 0 : MOMENT_EXIT_S } }),
};

/**
 * The finish screen: the crossing moment (carrying on the flag that swept in over the race
 * screen), then the race report: result, actions and optional details. It
 * mounts when the flag already covers the screen. Skippable by tap, click, Enter or Space; on
 * desktop Enter then presses the primary button. `hold` keeps it waiting after the moment
 * (name prompt, trophy splash) before the report builds in, and keeps every key and tap away
 * from it while a dialog (the Debrief too) is open over it, once the moment is over.
 */
export function RaceReport(props: RaceReportProps) {
  const {
    mode, headline, timeMs, actions, hold, onMomentEnd, soundEnabled, forceReducedMotion,
  } = props;
  const T = FINISH_TIMING;
  const systemReducedMotion = useReducedMotion();
  // Decided once per mount: a finish never switches between the animated and the still version.
  const [reduced] = useState(() => Boolean(forceReducedMotion || systemReducedMotion));
  const [, setLocation] = useLocation();
  // A fresh layoutId space per mount: a new finish never glides from an old finish's headline.
  const layoutGroupId = useId();
  // framer-motion measures the glide in zoomed pixels and moves in unzoomed ones, so under the
  // desktop stage's zoom (a window smaller than 900 x 720) it would start displaced: no glide there,
  // the headline cross-fades in place instead.
  const [glide] = useState(() => appliedStageZoom() === 1);

  const [stage, setStage] = useState<FinishStage>(() => (reduced ? (hold ? 'held' : 'settled') : 'moment'));
  const [skipped, setSkipped] = useState(false);
  const schedule = useMemo(() => reportSchedule(0, 1, reduced), [reduced]);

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
    if (primary.href) setLocation(primary.href, { state: primary.state });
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

  // The result appears, then the buttons rise in.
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
        style={{ fontFamily: FONT, background: showMoment ? momentBackground(headline.win) : "var(--color-school-navy)", touchAction: "manipulation" }}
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
        <AnimatePresence custom={!animated}>
          {showMoment && (
            <motion.div key="moment" className="absolute inset-0" variants={MOMENT_EXIT} exit="exit">
              <FinishMoment
                headline={headline}
                timeMs={timeMs}
                layoutId={glide && mode !== "free-practice" ? HEADLINE_LAYOUT_ID : undefined}
                offsetMs={T.flagCoverMs}
                skipped={skipped}
                reducedMotion={reduced}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {!showMoment && (
          <ReportBody {...props} glide={glide}
            animated={animated}
            settled={stage === 'settled'}
            buildStart={buildStartRef.current}
            armed={armed}
          />
        )}
      </div>
    </LayoutGroup>
  );
}

type ReportBodyProps = Omit<RaceReportProps, "soundEnabled" | "forceReducedMotion" | "onMomentEnd" | "hold"> & {
  glide: boolean;
  animated: boolean;
  settled: boolean;
  buildStart: number;
  armed: () => boolean;
};

function ReportBody({
  glide, mode, circuitName, timeMs, headline, mistakes, raceLength, operation, flagSrc, laps, messages,
  actions, notes, animated, settled, buildStart, armed,
}: ReportBodyProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const primary = actions.find(a => a.primary) ?? actions[0];
  const secondary = actions.filter(a => a !== primary);
  const inDetails = (a: FinishAction) => a.id === "debrief" || a.id === "leaderboard";
  const score = mode === "free-practice" ? messages.find(m => m.id === "score") : undefined;
  const level = mode === "gp-practice" ? messages.find(m => m.id === "level") : undefined;
  const time = formatRaceTime(timeMs);
  const highlight = mode === "qualifying" ? headline.verdict
    : score?.label === "PERSONAL BEST" ? "New personal best"
    : level ? level.value + " locked" : null;
  const mistakeText = mistakes + (mistakes === 1 ? " mistake" : " mistakes");
  const timeIsHeadline = !score && !headline.headline;
  const badges = messages.filter(m => m.id.startsWith("badge-"));
  const updates = messages.filter(m => m !== score && m !== level && !badges.includes(m));
  if (badges.length) {
    updates.push({
      ...badges[0],
      label: badges.length === 1 ? "Badge unlocked" : "Badges unlocked",
      value: badges.map(m => m.value).join(" · "),
    });
  }

  return (
    <div className="sector-report">
      <div className="report-layout">
        <header className="report-track" data-testid="report-eyebrow">
          <img src={flagSrc} alt="" />{circuitName} · {finishModeLabel(mode)}
        </header>
        {score ? (
          <h1 className="report-score" data-testid="report-headline">
            {score.countTo !== undefined
              ? <CountUp to={score.countTo} atMs={0} buildStart={buildStart} animated={animated} />
              : score.value}
          </h1>
        ) : (
          <motion.h1 layoutId={glide && mode !== "free-practice" ? HEADLINE_LAYOUT_ID : undefined}
            transition={animated ? HEADLINE_GLIDE : { duration: 0 }}
            className={headline.headline ? "report-position" : "report-clock"}
            data-testid="report-headline">
            {headline.headline ?? time}
          </motion.h1>
        )}
        <p className="report-summary" data-testid="report-stats"
          style={{ animation: animated ? "report-fade 350ms ease 150ms both" : "none" }}>
          {highlight && <strong>{highlight} · </strong>}
          {!timeIsHeadline && <span data-testid="report-time">{time}</span>}
          {!highlight && !timeIsHeadline && " · "}
          {(timeIsHeadline || !highlight) && mistakeText}
        </p>
        <div inert={!settled} data-testid="report-buttons" className="report-actions"
          style={{ visibility: settled ? "visible" : "hidden", animation: animated && settled ? "report-up 350ms ease-out both" : "none" }}>
          {primary && <ActionButton action={primary} armed={armed} />}
          <div className="report-links">
            <button type="button" className="report-disclosure" aria-haspopup="dialog"
              onClick={() => { if (armed()) dialog.current?.showModal(); }}>Details</button>
            {secondary.filter(a => !inDetails(a)).map(a => <ActionButton key={a.id} action={a} armed={armed} />)}
          </div>
        </div>
      </div>
      <dialog ref={dialog} className="report-dialog" aria-labelledby={title} onKeyDown={e => e.stopPropagation()}>
        <header>
          <h2 id={title}>{operation} · {raceLength} laps</h2>
          <button type="button" aria-label="Close details" className="size-11 grid place-items-center" onClick={() => dialog.current?.close()}>
            <X size={22} />
          </button>
        </header>
        <div className="report-details">
          <div className="report-label">{finishStatsLine({ mode, mistakes, raceLength })}</div>
          {laps.length > 0 && (
            <div data-testid="report-laps">
              <div className="report-grid" aria-hidden="true"
                style={{ gridTemplateColumns: 'repeat(' + lapGridColumns(laps.length, mode) + ', 1fr)' }}>
                {laps.map((lap, i) => (
                  <span key={i} data-sector={lap.sectorColor} style={{ background: SECTOR_HEX[lap.sectorColor] }} />
                ))}
              </div>
              <div className="report-counts" data-testid="report-counts">
                {lapColorCounts(laps).map(({ color, count }) => (
                  <span key={color} style={{ color: SECTOR_HEX[color] }}>{count} {color}</span>
                ))}
              </div>
            </div>
          )}
          <div className="report-links">
            {secondary.filter(inDetails).map(a => (
              <ActionButton key={a.id} action={a} armed={armed} beforeSelect={() => dialog.current?.close()} />
            ))}
          </div>
          {score?.detail && <p>{score.detail}</p>}
          {notes.map(note => <p key={note} data-testid="report-note">{note}</p>)}
          {updates.map(m => (
            <div key={m.id} className="report-update" data-testid={"rc-" + m.id}>
              <div className="report-label"><i style={{ background: m.color }} />{m.label}</div>
              <strong>{m.value}</strong>
              {m.detail && <p>{m.detail}</p>}
            </div>
          ))}
        </div>
      </dialog>
    </div>
  );
}

export function ActionButton({ action, armed, beforeSelect }: { action: FinishAction; armed: () => boolean; beforeSelect?: () => void }) {
  const Icon = action.icon ?? (action.id === 'leaderboard' ? Trophy : undefined);
  const className = cn(
    "report-action",
    action.primary ? "text-school-ink web-hover-darken" : "text-white/85 web-hover-brighten",
    action.primary && (action.startsRace ? "bg-race-go" : "bg-race-action"),
  );
  // Taps that land within buttonGuardMs of the buttons appearing (a skip, a burst) do nothing.
  const onClick = (event: MouseEvent) => {
    if (!armed()) {
      event.preventDefault();
      return;
    }
    beforeSelect?.();
    if (!action.href) action.onSelect?.();
  };
  const content = (
    <>
      {Icon && <Icon className="shrink-0" style={{ width: "1.2em", height: "1.2em" }} aria-hidden />}
      <span>{action.label}</span>
    </>
  );
  return action.href ? (
    <Link href={action.href} state={action.state} onClick={onClick} className={className} data-testid={action.testId}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className} data-testid={action.testId}>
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
  return <>{n.toLocaleString("en-US")} <span className="report-unit">PTS</span></>;
}
