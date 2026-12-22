import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { BarChart3, Home, Map as MapIcon, RotateCcw } from "lucide-react";
import { FlagSweep } from "@/components/finish/FlagSweep";
import { RaceReport, type FinishAction } from "@/components/finish/RaceReport";
import {
  FINISH_TIMING,
  finishHeadline,
  finishStatsLine,
  raceControlMessages,
  type FinishMode,
  type RewardOutcome,
  type SectorColor,
} from "@/lib/raceReport";

const FIXTURES: ReadonlyArray<{ mode: FinishMode; label: string; timeMs: number }> = [
  { mode: "quick-race", label: "Quick Race", timeMs: 53_713 },
  { mode: "daily", label: "Daily GP", timeMs: 58_432 },
  { mode: "race-day", label: "Race Day", timeMs: 192_408 },
  { mode: "qualifying", label: "Qualifying", timeMs: 48_905 },
  { mode: "gp-practice", label: "GP Practice", timeMs: 81_317 },
  { mode: "free-practice", label: "Free Practice", timeMs: 125_062 },
];

const CIRCUIT = "ABU DHABI";
const LAP_COUNTS = [20, 25, 50, 78, 100] as const;
type LapCount = (typeof LAP_COUNTS)[number];
type LocalBestOption = "none" | "new" | "not-new";
type TrophyOption = "none" | "new-gold" | "upgraded-silver" | "unchanged";
type StreakOption = "none" | "started" | "incremented-7" | "reset";
type CalloutOption = "none" | "faster" | "mastered";

type DevLap = { sectorColor: SectorColor; isBonus?: boolean };

/** Random sector colours, mostly purple on a win; about one row in ten is an AERO / OVERTAKE bonus. */
function makeLaps(count: number, win: boolean): DevLap[] {
  const weights: Array<[SectorColor, number]> = win
    ? [["purple", 0.62], ["green", 0.3], ["yellow", 0.08]]
    : [["purple", 0.3], ["green", 0.35], ["yellow", 0.22], ["red", 0.13]];
  return Array.from({ length: count }, () => {
    let roll = Math.random();
    const color = weights.find(([, p]) => (roll -= p) < 0)?.[0] ?? "green";
    return Math.random() < 0.1 ? { sectorColor: color, isBonus: true } : { sectorColor: color };
  });
}

const log = (id: string) => () => console.log(`[dev-finish] ${id}`);
/** Stays on this page (wouter matches the path only), so Link and Enter-to-navigate can be checked. */
const devHref = (id: string) => `/dev/finish?went=${id}`;

/** The per-mode buttons from the Task 4 table, with logging stand-ins for Game's handlers. */
function fixtureActions(mode: FinishMode, openDebrief: () => void): FinishAction[] {
  const raceAgain: FinishAction = {
    id: "race-again", label: "Race Again", tone: "green", icon: RotateCcw, primary: true,
    onSelect: log("race-again"), testId: "button-race-again",
  };
  const leaderboard: FinishAction = {
    id: "leaderboard", label: "Leaderboard", tone: "yellow", href: devHref("leaderboard"), testId: "button-leaderboard",
  };
  const debrief: FinishAction = {
    id: "debrief", label: "Debrief", tone: "dark", icon: BarChart3, testId: "button-debrief",
    onSelect: () => {
      log("debrief")();
      openDebrief();
    },
  };
  const startOver: FinishAction = {
    id: "start-over", label: "Start Over", tone: "dark", icon: RotateCcw, onSelect: log("start-over"), testId: "button-start-over",
  };
  switch (mode) {
    case "daily":
    case "quick-race":
      return [raceAgain, ...(mode === "daily" ? [] : [leaderboard]), debrief, {
        id: "paddock", label: "Back to Paddock", tone: "dark", icon: Home, onSelect: log("back-to-paddock"), testId: "button-main-menu",
      }];
    case "race-day":
      return [raceAgain, leaderboard, debrief, {
        id: "map", label: "Back to Map", tone: "dark", icon: MapIcon, onSelect: log("back-to-map"), testId: "button-back-to-map",
      }];
    case "qualifying":
      return [{
        id: "continue", label: "Continue to Race", tone: "red", pulse: true, primary: true,
        onSelect: log("continue-to-race"), testId: "button-continue",
      }, startOver];
    case "gp-practice":
      return [{
        id: "continue", label: "Continue to Qualifying", tone: "amber", pulse: true, primary: true,
        onSelect: log("continue-to-qualifying"), testId: "button-continue",
      }, startOver];
    case "free-practice":
      return [
        { id: "leaderboard", label: "View Leaderboard", tone: "yellow", primary: true, href: devHref("leaderboard"), testId: "button-leaderboard" },
        { id: "paddock", label: "Back to Paddock", tone: "dark", icon: Home, onSelect: log("back-to-paddock"), testId: "button-main-menu" },
      ];
  }
}

function fixtureRewards(o: {
  trophy: TrophyOption; badges: boolean; streak: StreakOption; pitStop: boolean; callout: CalloutOption;
}): RewardOutcome {
  return {
    trophy:
      o.trophy === "none" ? null
      : o.trophy === "new-gold" ? { status: "new", tier: "gold", name: CIRCUIT }
      : o.trophy === "upgraded-silver" ? { status: "upgraded", tier: "silver", name: CIRCUIT }
      : { status: "unchanged", tier: "bronze", name: CIRCUIT },
    badges: o.badges ? ["first-win", "laps-100"] : [],
    streak:
      o.streak === "none" ? null
      : {
          change: o.streak === "incremented-7" ? "incremented" : o.streak,
          count: o.streak === "incremented-7" ? 7 : 1,
          saved: [],
          pitStopEarned: o.pitStop,
          pitStops: o.pitStop ? 1 : 0,
        },
    callout: o.callout === "faster" ? "You got faster at 8 + 7" : o.callout === "mastered" ? "7 × 8 mastered" : null,
  };
}

/** The one note a real session can show: the leaderboard notice where it posts globally, else the local-tier note. */
function fixtureNote(mode: FinishMode, laps: number): string {
  if (mode === "daily") return "Daily best saved on this device";
  if (mode === "quick-race" || mode === "race-day" || (mode === "free-practice" && laps === 100)) return "Personal best posted";
  return mode === "free-practice"
    ? "Local best · Record 100 laps to post to the global board"
    : "Local best · Finish Race Day to post globally";
}

const CHIP = "h-7 rounded-md px-2 text-[11px] font-bold uppercase tracking-wider web-hover-brighten";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-[10px] font-bold uppercase tracking-widest text-white/45">{label}</span>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Seg<T extends string | number>({
  label, value, options, onChange, testId,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  testId: string;
}) {
  return (
    <Row label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={`${CHIP} ${o.value === value ? "bg-yellow-400 text-black" : "bg-white/10 text-white"}`}
          data-testid={`${testId}-${o.value}`}
        >
          {o.label}
        </button>
      ))}
    </Row>
  );
}

/**
 * DEV-only preview of the race finish (`/dev/finish`): a stand-in race screen with the flag
 * sweeping in, then the finish screen (moment and race report) from fixtures, so nothing has to
 * finish a real race. It reads and writes nothing persistent; sound is off by default.
 */
export default function DevFinish() {
  const [mode, setMode] = useState<FinishMode>("quick-race");
  const [win, setWin] = useState(true);
  const [lapCount, setLapCount] = useState<LapCount>(20);
  const [localBest, setLocalBest] = useState<LocalBestOption>("new");
  const [trophy, setTrophy] = useState<TrophyOption>("none");
  const [badges, setBadges] = useState(false);
  const [streak, setStreak] = useState<StreakOption>("started");
  const [pitStop, setPitStop] = useState(false);
  const [callout, setCallout] = useState<CalloutOption>("faster");
  const [cycles, setCycles] = useState(0);
  const [notesOn, setNotesOn] = useState(true);
  const [holdOn, setHoldOn] = useState(false);
  const [reducedOn, setReducedOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [run, setRun] = useState(0);
  // Per run: the race screen under the flag until it covers, the moment's end, the stand-in prompt.
  const [covered, setCovered] = useState(false);
  const [momentEnded, setMomentEnded] = useState(false);
  const [holdClosed, setHoldClosed] = useState(false);
  // Stand-in for Game's Debrief (showAnalytics): a dialog over the settled report, so it holds too.
  const [debriefOpen, setDebriefOpen] = useState(false);
  const systemReduced = useReducedMotion() ?? false;
  const reduced = reducedOn || systemReduced;

  const fixture = FIXTURES.find((f) => f.mode === mode) ?? FIXTURES[0];
  const mistakes = win ? 0 : 3;
  const headline = finishHeadline({ mode, position: win ? 1 : 1 + mistakes, pole: win });
  const laps = useMemo(() => makeLaps(lapCount, win), [lapCount, win, run]);
  const messages = raceControlMessages({
    mode,
    rewards: fixtureRewards({ trophy, badges, streak, pitStop, callout }),
    localBest:
      localBest === "none" ? null
      : localBest === "new" ? { isNew: true, score: 1121, previousScore: 980 }
      : { isNew: false, score: 812, previousScore: 1121 },
    levelLabel: mode === "gp-practice" ? "F2" : mode === "free-practice" ? "F3" : null,
    cycles,
  });
  const promptOpen = holdOn && !holdClosed;
  const hold = promptOpen || debriefOpen;
  const openDebrief = () => setDebriefOpen(true);

  // As in Game: the race screen stays up with the flag sweeping over it until the flag covers it.
  // A layout effect, so with reduced motion the report replaces the race screen before it paints.
  useLayoutEffect(() => {
    if (reduced) {
      setCovered(true);
      return;
    }
    const timer = window.setTimeout(() => setCovered(true), FINISH_TIMING.flagCoverMs);
    return () => window.clearTimeout(timer);
  }, [run]);

  // Resets the per-run state in the same batch as the new run, so the next RaceReport mounts only
  // after the reset has committed (covered starts false) and its own onMomentEnd is never undone.
  const replay = () => {
    setCovered(false);
    setMomentEnded(false);
    setHoldClosed(false);
    setDebriefOpen(false);
    setRun((n) => n + 1);
  };
  // Every option replays, so the change is seen from the start.
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    replay();
  };

  return (
    <div className="fixed inset-0 bg-white" style={{ fontFamily: "Oxanium, sans-serif" }}>
      {!covered && (
        <>
          <div className="flex h-full items-center justify-center text-sm font-bold uppercase tracking-[0.3em] text-black/40">
            Race screen
          </div>
          {!reduced && <FlagSweep key={run} soundEnabled={soundEnabled} />}
        </>
      )}
      {covered && (
        <RaceReport
          key={run}
          mode={mode}
          circuitName={CIRCUIT}
          timeMs={fixture.timeMs}
          headline={headline}
          statsLine={finishStatsLine({ mode, mistakes, raceLength: lapCount })}
          laps={laps}
          messages={messages}
          actions={fixtureActions(mode, openDebrief)}
          notes={notesOn ? [fixtureNote(mode, lapCount)] : []}
          onLapsClick={
            mode === "quick-race" || mode === "race-day"
              ? () => {
                  log("laps-debrief")();
                  openDebrief();
                }
              : undefined
          }
          hold={hold}
          onMomentEnd={() => {
            console.log("[dev-finish] moment-end");
            setMomentEnded(true);
          }}
          soundEnabled={soundEnabled}
          forceReducedMotion={reducedOn}
        />
      )}

      {/* Stand-in for the name prompt: appears after the moment and holds the report until closed. */}
      {promptOpen && momentEnded && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6" data-testid="dev-hold-dialog">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-zinc-900 p-5 text-white">
            <div className="text-sm font-bold uppercase tracking-[0.2em]">Name prompt (stand-in)</div>
            <input
              type="text"
              placeholder="Type, then press Enter"
              className="h-10 w-full rounded-lg bg-white/10 px-3 text-sm text-white outline-none"
              data-testid="dev-hold-input"
            />
            <button
              type="button"
              onClick={() => setHoldClosed(true)}
              className="h-10 w-full rounded-lg bg-white text-sm font-bold uppercase tracking-wider text-black web-hover-darken"
              data-testid="dev-hold-close"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Stand-in for the Debrief. Its backdrop lets taps through to the report on purpose, so the
          report's own hold handling is what keeps a tap on the background from acting. */}
      {debriefOpen && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-6" data-testid="dev-debrief-dialog">
          <div className="pointer-events-auto w-full max-w-sm space-y-3 rounded-2xl bg-zinc-900 p-5 text-white">
            <div className="text-sm font-bold uppercase tracking-[0.2em]">Debrief (stand-in)</div>
            <button
              type="button"
              onClick={() => setDebriefOpen(false)}
              className="h-10 w-full rounded-lg bg-white text-sm font-bold uppercase tracking-wider text-black web-hover-darken"
              data-testid="dev-debrief-close"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setPanelOpen((open) => !open)}
        className="fixed z-[65] h-8 rounded-md bg-white/15 px-2 text-[11px] font-bold uppercase tracking-wider text-white web-hover-brighten"
        style={{ top: "calc(env(safe-area-inset-top) + 16px)", right: "60px" }}
        data-testid="dev-finish-panel"
      >
        Dev {panelOpen ? "▴" : "▾"}
      </button>
      {panelOpen && (
        <div
          className="fixed inset-x-0 top-0 z-[62] max-h-[75%] space-y-1.5 overflow-y-auto bg-zinc-950/95 px-3 pb-3 text-white"
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 56px)" }}
          data-testid="dev-finish-controls"
        >
          <Seg
            label="Mode"
            value={mode}
            options={FIXTURES.map((f) => ({ value: f.mode, label: f.label }))}
            onChange={change(setMode)}
            testId="dev-mode"
          />
          <Seg
            label="Result"
            value={win ? "win" : "loss"}
            options={
              mode === "qualifying"
                ? [{ value: "win", label: "Pole" }, { value: "loss", label: "Front row" }]
                : [{ value: "win", label: "Win" }, { value: "loss", label: "Loss" }]
            }
            onChange={change((v: string) => setWin(v === "win"))}
            testId="dev-result"
          />
          <Seg
            label="Laps"
            value={lapCount}
            options={LAP_COUNTS.map((n) => ({ value: n, label: String(n) }))}
            onChange={change(setLapCount)}
            testId="dev-laps"
          />
          <Seg
            label="Local best"
            value={localBest}
            options={[{ value: "none", label: "None" }, { value: "new", label: "New" }, { value: "not-new", label: "Not new" }]}
            onChange={change(setLocalBest)}
            testId="dev-best"
          />
          <Seg
            label="Trophy"
            value={trophy}
            options={[
              { value: "none", label: "None" },
              { value: "new-gold", label: "New gold" },
              { value: "upgraded-silver", label: "Upgraded silver" },
              { value: "unchanged", label: "Unchanged" },
            ]}
            onChange={change(setTrophy)}
            testId="dev-trophy"
          />
          <Seg
            label="Badges"
            value={badges ? 2 : 0}
            options={[{ value: 0, label: "0" }, { value: 2, label: "2" }]}
            onChange={change((n: number) => setBadges(n === 2))}
            testId="dev-badges"
          />
          <Seg
            label="Streak"
            value={streak}
            options={[
              { value: "none", label: "None" },
              { value: "started", label: "Started" },
              { value: "incremented-7", label: "Incremented 7" },
              { value: "reset", label: "Reset" },
            ]}
            onChange={change(setStreak)}
            testId="dev-streak"
          />
          <Seg
            label="Pit stop"
            value={pitStop ? "on" : "off"}
            options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]}
            onChange={change((v: string) => setPitStop(v === "on"))}
            testId="dev-pit"
          />
          <Seg
            label="Callout"
            value={callout}
            options={[{ value: "none", label: "None" }, { value: "faster", label: "Faster" }, { value: "mastered", label: "Mastered" }]}
            onChange={change(setCallout)}
            testId="dev-callout"
          />
          <Seg
            label="Cycles"
            value={cycles}
            options={[{ value: 0, label: "0" }, { value: 2, label: "2" }]}
            onChange={change(setCycles)}
            testId="dev-cycles"
          />
          <Seg
            label="Notes"
            value={notesOn ? "on" : "off"}
            options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]}
            onChange={change((v: string) => setNotesOn(v === "on"))}
            testId="dev-notes"
          />
          <Seg
            label="Hold"
            value={holdOn ? "on" : "off"}
            options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]}
            onChange={change((v: string) => setHoldOn(v === "on"))}
            testId="dev-hold"
          />
          {/* No replay: it opens over the report as it stands, as the Debrief does. */}
          <Seg
            label="Debrief open"
            value={debriefOpen ? "on" : "off"}
            options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]}
            onChange={(v: string) => setDebriefOpen(v === "on")}
            testId="dev-debrief"
          />
          <Seg
            label="Reduced motion"
            value={reducedOn ? "on" : "off"}
            options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]}
            onChange={change((v: string) => setReducedOn(v === "on"))}
            testId="dev-reduced"
          />
          <Row label="Run">
            <button type="button" onClick={replay} className={`${CHIP} bg-green-600 text-white`} data-testid="dev-finish-replay">
              Replay
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`${CHIP} ${soundEnabled ? "bg-white text-black" : "bg-white/10 text-white"}`}
              data-testid="dev-finish-sound"
            >
              Sound {soundEnabled ? "on" : "off"}
            </button>
          </Row>
        </div>
      )}
    </div>
  );
}
