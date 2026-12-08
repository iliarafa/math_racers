import { useState } from "react";
import { LayoutGroup, useReducedMotion } from "framer-motion";
import { FinishMoment, FlagSweep } from "@/components/finish/FlagSweep";
import { finishHeadline, type FinishMode } from "@/lib/raceReport";

const FIXTURES: ReadonlyArray<{ mode: FinishMode; label: string; timeMs: number }> = [
  { mode: "quick-race", label: "Quick Race", timeMs: 53_713 },
  { mode: "race-day", label: "Race Day", timeMs: 192_408 },
  { mode: "qualifying", label: "Qualifying", timeMs: 48_905 },
  { mode: "gp-practice", label: "GP Practice", timeMs: 81_317 },
  { mode: "free-practice", label: "Free Practice", timeMs: 125_062 },
];

const BUTTON = "h-9 rounded-lg px-3 text-xs font-bold uppercase tracking-wider web-hover-brighten";

/**
 * DEV-only preview of the race finish (`/dev/finish`): replays the flag and the crossing moment
 * from fixtures, so nothing has to finish a real race. It reads and writes nothing persistent.
 */
export default function DevFinish() {
  const [mode, setMode] = useState<FinishMode>("quick-race");
  const [win, setWin] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [run, setRun] = useState(0);
  const reducedMotion = useReducedMotion() ?? false;

  const fixture = FIXTURES.find((f) => f.mode === mode) ?? FIXTURES[0];
  const headline = finishHeadline({ mode, position: win ? 1 : 4, pole: win });

  const replay = () => {
    setSkipped(false);
    setRun((n) => n + 1);
  };

  return (
    <div
      className="fixed inset-0 text-white"
      style={{
        fontFamily: "Oxanium, sans-serif",
        background: headline.win
          ? "radial-gradient(ellipse at 50% 40%, #2a1b09 0%, #0a0a0c 62%)"
          : "radial-gradient(ellipse at 50% 40%, #181a20 0%, #0a0a0c 62%)",
      }}
    >
      {/* One layout group per run: a replay must not morph the new headline from the old one. */}
      <LayoutGroup key={run} id={`finish-run-${run}`}>
        {!reducedMotion && <FlagSweep soundEnabled={soundEnabled} />}
        <FinishMoment
          headline={headline}
          timeMs={fixture.timeMs}
          offsetMs={0}
          skipped={skipped}
          reducedMotion={reducedMotion}
        />
      </LayoutGroup>

      <div
        className="fixed inset-x-0 bottom-0 z-[60] flex flex-wrap items-center justify-center gap-2 px-3 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
      >
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as FinishMode);
            replay();
          }}
          className="h-9 rounded-lg bg-white/10 px-2 text-xs font-bold uppercase tracking-wider text-white"
          data-testid="dev-finish-mode"
        >
          {FIXTURES.map((f) => (
            <option key={f.mode} value={f.mode} className="text-black">
              {f.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setWin((w) => !w);
            replay();
          }}
          className={`${BUTTON} ${win ? "bg-yellow-400 text-black" : "bg-white/10 text-white"}`}
          data-testid="dev-finish-win"
        >
          {win ? "Won" : "Lost"}
        </button>
        <button type="button" onClick={replay} className={`${BUTTON} bg-green-600 text-white`} data-testid="dev-finish-replay">
          Replay
        </button>
        <button
          type="button"
          onClick={() => setSkipped(true)}
          className={`${BUTTON} bg-white/10 text-white`}
          data-testid="dev-finish-skip"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          className={`${BUTTON} ${soundEnabled ? "bg-white text-black" : "bg-white/10 text-white"}`}
          data-testid="dev-finish-sound"
        >
          Sound {soundEnabled ? "on" : "off"}
        </button>
      </div>
    </div>
  );
}
