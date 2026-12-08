# Finish Line Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every finish in `Game.tsx` plays a chequered flag sweep over the race screen, then lands on one shared dark "race report" screen (headline, lap strip, race control messages, buttons).

**Architecture:** A pure model (`lib/raceReport.ts`) decides headline, verdict, messages, lap counts, timings and the stray-input rules, and is unit-tested. Two React files draw it: `components/finish/FlagSweep.tsx` (the flag and the moment) and `components/finish/RaceReport.tsx` (the whole finish screen: moment, then report, with skipping). `Game.tsx` keeps rendering the race screen for 550 ms after the final answer, with the flag sweeping in on top. Once the flag covers the screen, it swaps to one finished branch that renders `RaceReport`, which carries on the same flag animation. A DEV-only page `/dev/finish` plays every case from fixtures, so nothing has to finish a real race.

**Tech Stack:** React 19, TypeScript, Tailwind v4, framer-motion, canvas-confetti, wouter, Web Audio (`lib/raceSounds.ts`), Node test runner via `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-08-finish-line-design.md`. Mockups: `docs/superpowers/specs/2026-12-08-finish-line-mockups/crossing-moment.html` (design A) and `results-page.html` (design 3).

Work in `/Users/iliasrafailidis/development/math_racers/.worktrees/release-1.4` on branch `release/1.4`. Use absolute paths: the shell can reset to the main checkout, which is on `feature/v1.4` with someone else's uncommitted work. Never touch that checkout.

## Global Constraints

- No emojis anywhere a player can see them; use text, colour and lucide icons.
- One bundle ships to the web and the iOS app. On desktop, size with `var(--stage-h)` / `var(--stage-w)`. Never use `h-screen`, `vh` or `vw`.
- Hover effects only through the `web-hover-*` classes. Never use a plain Tailwind `hover:`, because it fires in the iPad app.
- `cn()` drops a `leading-*` that comes before a `text-[size]`. Put line height after the size, or in `style`.
- Never write to the production Supabase leaderboard while building or testing (`client/src/lib/supabase.ts` is the production project). Never submit the name prompt in testing.
- Keep `soundEnabled` false in the browser pane and simulators. Check the new sounds once, briefly, on `/dev/finish` only.
- Scores, local bests, leaderboard writes, trophies, badges, streak and mastery logic do not change. The report only shows what the game already records.
- Out of scope: Multiplayer, Lane Racer, the crash/DNF screen, and the Debrief modal's content.
- Commit with explicit pathspecs. Never use `git add -A`, never commit `.claude/settings.local.json`, and never use bare `git stash`. End each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The gate for every task: `npm test && npm run check`. `npm run build` is also required on the tasks that say so.

## Review Focus

1. **A fast double Enter or keypad burst on the final answer.** The first press past 700 ms skips. Further presses within 400 ms of the buttons appearing do nothing, and a held key (auto-repeat) never skips or presses. *Test: `finishInputAction` cases in Task 1.*
2. **Enter in the name prompt.** It submits the name and nothing else. The same keypress must not skip the report or press Race Again. *Test: the `fromTextField` case in Task 1, plus the `hold` check in Task 3's dev page.*
3. **Race Again, Start Over and Continue, then finish again.** The second finish plays the whole moment again, and nothing from the first one shows (no leftover messages, no settled buttons). *Check: Task 4, step 9.*
4. **A 100-lap Free Practice or 78-lap Race Day report on a 375 x 667 phone and at the 900 x 720 desktop floor.** The buttons stay on screen and race control scrolls inside its own box. *Check: Task 3, step 4.*
5. **prefers-reduced-motion.** No sweep, shake or confetti. The report appears already filled, and the race screen still hands off at once. *Test: the `reportSchedule` reduced case in Task 1; check: Task 3, step 4.*

---

### Task 1: The finish model (`lib/raceReport.ts`)

**Files:**
- Create: `client/src/lib/raceReport.ts`
- Create: `client/src/lib/raceReport.test.ts`
- Modify: `client/src/components/RewardStrip.tsx`. Move its type, colours and `streakLine` into the lib. The file keeps only re-exports, so its five importers (TrophySplash, DailyStreakCard, TrophyCabinet, Leaderboard, SeasonMap) stay untouched. That keeps the later merge of `feature/v1.4` clean. Delete the `RewardStrip` component, since Task 4 removes its only use.

**Interfaces:**
- Consumes:
  - `BADGES`, `TrophyTier`, `TrophyUpgrade` from `./trophies`
  - `STREAK_LEVELS`, `streakLevel`, `weekdayName`, `StreakChange`, `StreakLevel` from `./dailyStreak`
  - `factLabel` from `./factMastery` (tests only use `pickCallout`)
- Produces (all exported from `client/src/lib/raceReport.ts`):
  - `type RewardOutcome`, `TIER_COLORS`, `STREAK_LEVEL_COLORS`, `streakLine(streak)`: moved verbatim from `RewardStrip.tsx`; `streakLine` becomes exported.
  - `type FinishMode = 'quick-race' | 'race-day' | 'qualifying' | 'gp-practice' | 'free-practice'`
  - `type SectorColor = 'purple' | 'green' | 'yellow' | 'red'`
  - `SECTOR_HEX: Record<SectorColor, string>` = `{ purple: '#7c3aed', green: '#16a34a', yellow: '#ca8a04', red: '#dc2626' }`
  - `FINISH_TIMING`, as const, in ms from the flag starting:

    | Key | Value |
    |---|---|
    | `flagMs` | 1150 |
    | `flagCoverMs` | 550 |
    | `clockAtMs` | 800 |
    | `clockFlickerMs` | 300 |
    | `slamAtMs` | 1150 |
    | `slamMs` | 420 |
    | `shakeMs` | 280 |
    | `verdictAtMs` | 1600 |
    | `momentEndMs` | 2100 |
    | `skipGuardMs` | 700 |
    | `buttonGuardMs` | 400 |
    | `cellsStartMs` | 200 |
    | `cellStaggerMaxMs` | 60 |
    | `cellFillCapMs` | 1200 |
    | `cellAnimMs` | 180 |
    | `messageStaggerMs` | 300 |
    | `scoreCountMs` | 700 |
    | `raceDayFlashMs` | 600 |

  - `type FinishHeadline = { headline: string | null; verdict: string; win: boolean }`. `headline: null` means the finish time is the headline. `win` drives the gold colour, the warm background and confetti.
  - `finishHeadline(i: { mode: FinishMode; position: number; pole: boolean }): FinishHeadline`
  - `finishModeLabel(mode: FinishMode): string`
  - `finishAccuracy(raceLength: number, mistakes: number): number`: the same formula Game uses, `Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100))`.
  - `finishStatsLine(i: { mode: FinishMode; mistakes: number; raceLength: number }): string`
  - `formatRaceTime(ms: number): string`: Game's `formatTime`, moved (`MM:SS.mmm`).
  - `lapColorCounts(rows: ReadonlyArray<{ sectorColor: SectorColor }>): Array<{ color: SectorColor; count: number }>`
  - `lapGridColumns(count: number): number`
  - `lapCellStaggerMs(count: number): number`
  - `reportSchedule(cellCount: number, messageCount: number, reducedMotion: boolean): { cellsStartMs: number; cellStaggerMs: number; messagesAtMs: number[]; buttonsAtMs: number }`, in ms from the report starting to build.
  - `type RaceControlMessage = { id: string; label: string; value: string; detail?: string; color: string; countTo?: number }`
  - `raceControlMessages(i: { mode: FinishMode; rewards: RewardOutcome | null; localBest: { isNew: boolean; score: number; previousScore: number | null } | null; levelLabel: string | null; cycles: number }): RaceControlMessage[]`
  - `type FinishStage = 'moment' | 'held' | 'building' | 'settled'`
  - `type FinishInput = { kind: 'key'; key: string; repeat: boolean; fromTextField: boolean } | { kind: 'pointer' }`
  - `finishInputAction(input: FinishInput, ctx: { stage: FinishStage; sinceFlagMs: number; sinceButtonsMs: number | null }): 'skip' | 'primary' | 'none'`
  - `buttonsArmed(sinceButtonsMs: number | null): boolean`

- [ ] **Step 1: Write the failing test** `client/src/lib/raceReport.test.ts`:

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BADGES } from './trophies';
import { pickCallout } from './factMastery';
import {
  FINISH_TIMING, STREAK_LEVEL_COLORS, TIER_COLORS, buttonsArmed, finishAccuracy, finishHeadline,
  finishInputAction, finishModeLabel, finishStatsLine, formatRaceTime, lapCellStaggerMs, lapColorCounts,
  lapGridColumns, raceControlMessages, reportSchedule, type RewardOutcome,
} from './raceReport';

test('race headline: P1 is a win, any other place finishes', () => {
  assert.deepEqual(finishHeadline({ mode: 'quick-race', position: 1, pole: false }), { headline: 'P1', verdict: 'RACE WINNER', win: true });
  assert.deepEqual(finishHeadline({ mode: 'race-day', position: 4, pole: false }), { headline: 'P4', verdict: 'FINISHED', win: false });
});

test('qualifying headline: pole or front row', () => {
  assert.deepEqual(finishHeadline({ mode: 'qualifying', position: 0, pole: true }), { headline: 'P1', verdict: 'POLE POSITION', win: true });
  assert.deepEqual(finishHeadline({ mode: 'qualifying', position: 0, pole: false }), { headline: 'P2', verdict: 'FRONT ROW', win: false });
});

test('practice headline is the time', () => {
  for (const mode of ['gp-practice', 'free-practice'] as const) {
    assert.deepEqual(finishHeadline({ mode, position: 0, pole: false }), { headline: null, verdict: 'SESSION COMPLETE', win: false });
  }
});

test('mode labels', () => {
  assert.deepEqual(
    (['quick-race', 'race-day', 'qualifying', 'gp-practice', 'free-practice'] as const).map(finishModeLabel),
    ['QUICK RACE', 'RACE DAY', 'QUALIFYING', 'PRACTICE', 'FREE PRACTICE'],
  );
});

test('stats line: races show accuracy, the rest only mistakes, one mistake is singular', () => {
  assert.equal(finishStatsLine({ mode: 'race-day', mistakes: 0, raceLength: 20 }), '0 MISTAKES · 100% ACCURACY');
  assert.equal(finishStatsLine({ mode: 'quick-race', mistakes: 1, raceLength: 20 }), '1 MISTAKE · 95% ACCURACY');
  assert.equal(finishStatsLine({ mode: 'qualifying', mistakes: 3, raceLength: 20 }), '3 MISTAKES');
  assert.equal(finishStatsLine({ mode: 'free-practice', mistakes: 30, raceLength: 25 }), '30 MISTAKES');
  assert.equal(finishAccuracy(20, 30), 0);
});

test('race time format', () => {
  assert.equal(formatRaceTime(83456), '01:23.456');
  assert.equal(formatRaceTime(5), '00:00.005');
});

test('lap counts keep bonus sectors and drop empty colours, in purple-green-yellow-red order', () => {
  const rows = [{ sectorColor: 'red' }, { sectorColor: 'purple' }, { sectorColor: 'purple', isBonus: true }, { sectorColor: 'green' }] as const;
  assert.deepEqual(lapColorCounts(rows), [{ color: 'purple', count: 2 }, { color: 'green', count: 1 }, { color: 'red', count: 1 }]);
});

test('lap grid: 10 columns up to 50 laps, then 20', () => {
  assert.deepEqual([20, 25, 50, 78, 100].map(lapGridColumns), [10, 10, 10, 20, 20]);
});

test('cell stagger: 60 ms, capped so the fill takes at most 1.2 s', () => {
  assert.equal(lapCellStaggerMs(20), 60);
  assert.equal(lapCellStaggerMs(100), 12);
  assert.equal(lapCellStaggerMs(1), 0);
  for (let n = 2; n <= 120; n++) assert.ok((n - 1) * lapCellStaggerMs(n) <= FINISH_TIMING.cellFillCapMs, `n=${n}`);
});

test('report schedule: messages after the fill, buttons after the messages', () => {
  assert.deepEqual(reportSchedule(20, 3, false), { cellsStartMs: 200, cellStaggerMs: 60, messagesAtMs: [1520, 1820, 2120], buttonsAtMs: 2420 });
  assert.equal(reportSchedule(20, 0, false).buttonsAtMs, 1520);
  assert.deepEqual(reportSchedule(78, 2, true), { cellsStartMs: 0, cellStaggerMs: 0, messagesAtMs: [0, 0], buttonsAtMs: 0 });
});

const streak = (over: Partial<NonNullable<RewardOutcome['streak']>> = {}): NonNullable<RewardOutcome['streak']> =>
  ({ change: 'incremented', count: 7, saved: [], pitStopEarned: true, pitStops: 1, ...over });

test('race control: Race Day order and values', () => {
  const firstWin = BADGES.find((b) => b.id === 'first-win')!;
  const msgs = raceControlMessages({
    mode: 'race-day',
    rewards: {
      trophy: { status: 'upgraded', tier: 'silver', name: 'ABU DHABI' },
      badges: ['first-win'],
      streak: streak(),
      callout: pickCallout({ improved: [{ fact: '8+7', beforeMs: 3000, afterMs: 2000 }], newlyMastered: [] }),
    },
    localBest: { isNew: true, score: 1121, previousScore: null },
    levelLabel: null,
    cycles: 0,
  });
  assert.deepEqual(msgs.map((m) => m.id), ['trophy', 'score', 'badge-first-win', 'streak', 'pit-stop', 'callout']);
  assert.deepEqual(msgs[0], { id: 'trophy', label: 'TROPHY UPGRADED', value: 'SILVER · ABU DHABI', color: TIER_COLORS.silver });
  assert.deepEqual(msgs[1], { id: 'score', label: 'PERSONAL BEST', value: '1,121 PTS', color: '#22c55e', countTo: 1121 });
  assert.equal(msgs[2].label, 'BADGE UNLOCKED');
  assert.equal(msgs[2].value, firstWin.label.toUpperCase());
  assert.equal(msgs[2].color, '#a855f7');
  assert.deepEqual(msgs[3], { id: 'streak', label: 'DAILY STREAK', value: 'Bronze streak · 7 days', color: STREAK_LEVEL_COLORS.bronze });
  assert.deepEqual(msgs[4], { id: 'pit-stop', label: 'PIT STOP EARNED', value: 'You have 1', color: STREAK_LEVEL_COLORS.bronze });
  assert.deepEqual(msgs[5], { id: 'callout', label: 'GETTING FASTER', value: '8 + 7', color: '#19c37d' });
});

test('race control: a new trophy is earned; a mastered fact; a score that is not a best', () => {
  const msgs = raceControlMessages({
    mode: 'race-day',
    rewards: {
      trophy: { status: 'new', tier: 'gold', name: 'MONZA' }, badges: [], streak: null,
      callout: pickCallout({ improved: [], newlyMastered: ['7x8'] }),
    },
    localBest: { isNew: false, score: 980, previousScore: 1121 },
    levelLabel: null,
    cycles: 0,
  });
  assert.equal(msgs[0].label, 'TROPHY EARNED');
  assert.deepEqual(msgs[1], { id: 'score', label: 'SCORE', value: '980 PTS', detail: 'Best 1,121 pts', color: '#d4d4d8', countTo: 980 });
  assert.deepEqual(msgs[2], { id: 'callout', label: 'FACT MASTERED', value: '7 × 8', color: '#19c37d' });
});

test('race control: an unchanged trophy and a same-day streak say nothing', () => {
  const msgs = raceControlMessages({
    mode: 'race-day',
    rewards: { trophy: { status: 'unchanged', tier: 'bronze', name: 'MONZA' }, badges: [], streak: streak({ change: 'same', pitStopEarned: false }), callout: null },
    localBest: { isNew: false, score: 500, previousScore: 900 },
    levelLabel: null,
    cycles: 0,
  });
  assert.deepEqual(msgs.map((m) => m.id), ['score']);
});

test('race control: Free Practice adds level and cycles; GP practice locks the level', () => {
  const fp = raceControlMessages({ mode: 'free-practice', rewards: null, localBest: { isNew: true, score: 300, previousScore: null }, levelLabel: 'F2', cycles: 2 });
  assert.deepEqual(fp.map((m) => [m.id, m.label, m.value]), [['score', 'PERSONAL BEST', '300 PTS'], ['level', 'LEVEL REACHED', 'F2'], ['cycles', 'CYCLES COMPLETED', '2']]);
  const gp = raceControlMessages({ mode: 'gp-practice', rewards: null, localBest: null, levelLabel: 'F3', cycles: 0 });
  assert.deepEqual(gp.map((m) => [m.id, m.label, m.value]), [['level', 'LEVEL LOCKED FOR THE WEEKEND', 'F3']]);
});

test('race control: nothing recorded and nothing earned means no messages; level only in the practice modes', () => {
  assert.deepEqual(raceControlMessages({ mode: 'quick-race', rewards: null, localBest: null, levelLabel: 'F1', cycles: 3 }), []);
});

test('stray input: nothing skips in the first 700 ms or on auto-repeat', () => {
  const key = (k: string, repeat = false) => ({ kind: 'key' as const, key: k, repeat, fromTextField: false });
  const at = (stage: 'moment' | 'held' | 'building' | 'settled', sinceFlagMs: number, sinceButtonsMs: number | null = null) => ({ stage, sinceFlagMs, sinceButtonsMs });
  assert.equal(finishInputAction(key('Enter'), at('moment', 300)), 'none');
  assert.equal(finishInputAction({ kind: 'pointer' }, at('moment', 699)), 'none');
  assert.equal(finishInputAction(key('Enter'), at('moment', 700)), 'skip');
  assert.equal(finishInputAction(key(' '), at('building', 900)), 'skip');
  assert.equal(finishInputAction({ kind: 'pointer' }, at('building', 900)), 'skip');
  assert.equal(finishInputAction(key('Enter', true), at('building', 900)), 'none');
  assert.equal(finishInputAction(key('5'), at('moment', 900)), 'none');
  assert.equal(finishInputAction(key('Enter'), at('held', 3000)), 'none');
  assert.equal(finishInputAction({ kind: 'key', key: 'Enter', repeat: false, fromTextField: true }, at('settled', 5000, 1000)), 'none');
});

test('stray input: Enter presses the primary button only once the buttons have been up 400 ms', () => {
  const enter = { kind: 'key' as const, key: 'Enter', repeat: false, fromTextField: false };
  assert.equal(finishInputAction(enter, { stage: 'settled', sinceFlagMs: 5000, sinceButtonsMs: 200 }), 'none');
  assert.equal(finishInputAction(enter, { stage: 'settled', sinceFlagMs: 5000, sinceButtonsMs: 400 }), 'primary');
  assert.equal(finishInputAction({ ...enter, repeat: true }, { stage: 'settled', sinceFlagMs: 5000, sinceButtonsMs: 900 }), 'none');
  assert.equal(finishInputAction({ ...enter, key: ' ' }, { stage: 'settled', sinceFlagMs: 5000, sinceButtonsMs: 900 }), 'none');
  assert.equal(finishInputAction({ kind: 'pointer' }, { stage: 'settled', sinceFlagMs: 5000, sinceButtonsMs: 900 }), 'none');
  assert.equal(buttonsArmed(null), false);
  assert.equal(buttonsArmed(399), false);
  assert.equal(buttonsArmed(400), true);
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `cd /Users/iliasrafailidis/development/math_racers/.worktrees/release-1.4 && npx tsx --test client/src/lib/raceReport.test.ts`
Expected: FAIL, cannot find module `./raceReport`.

- [ ] **Step 3: Implement `client/src/lib/raceReport.ts`** with the Interfaces above. Values the tests do not show:
  - `finishModeLabel`: quick-race `QUICK RACE`, race-day `RACE DAY`, qualifying `QUALIFYING`, gp-practice `PRACTICE`, free-practice `FREE PRACTICE`.
  - `lapGridColumns(n)`: `n <= 50 ? 10 : 20`.
  - `lapCellStaggerMs(n)`: `n <= 1 ? 0 : Math.min(cellStaggerMaxMs, Math.floor(cellFillCapMs / (n - 1)))`.
  - `reportSchedule`, not reduced:
    - `cellsStartMs` = 200
    - messages start at `200 + (n - 1) * stagger + cellAnimMs` (with no cells, at 200)
    - each later message is 300 ms after the one before
    - buttons come 300 ms after the last message (or at the messages' start when there are none)
    - reduced: every value 0.
  - `raceControlMessages` order:
    1. trophy, only when status is not `unchanged`
    2. score
    3. level, only `gp-practice` / `free-practice` with a label
    4. one badge message per id
    5. streak, when `streakLine` returns a line
    6. pit stop
    7. callout
    8. cycles, only `free-practice` with `cycles > 0`
  - Message colours:
    - level and cycles: `#ffffff`
    - score: `#22c55e` when new, else `#d4d4d8`
    - badge: `#a855f7`
    - callout: `#19c37d`
  - Numbers use `toLocaleString('en-US')`.
  - Leave `detail` and `countTo` off a message that has none (no `undefined` keys): `deepStrictEqual` treats those as different.
  - Callout parsing: `pickCallout` produces exactly `You got faster at <fact>` or `<fact> mastered`. Parse those two forms; drop any other string.
  - `finishInputAction` rules:
    - `none` when the stage is `held` or the input is from a text field.
    - `moment` / `building`: Enter, Space or a pointer → `skip` once `sinceFlagMs >= skipGuardMs`, never on repeat.
    - `settled`: only a non-repeat Enter, with `buttonsArmed(sinceButtonsMs)` → `primary`.

  `RewardStrip.tsx` becomes:

  ```ts
  // The race report (components/finish/RaceReport.tsx) replaced the strip in 1.4.0; these re-exports keep its importers working.
  export { TIER_COLORS, STREAK_LEVEL_COLORS } from "@/lib/raceReport";
  export type { RewardOutcome } from "@/lib/raceReport";
  ```

  In `Game.tsx`, delete the local `formatTime` and import `formatRaceTime as formatTime` from `@/lib/raceReport`. That is the only Game change in this task.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test && npm run check`
Expected: all tests pass (the new file included), and `tsc` exits 0.

- [ ] **Step 5: Commit**

```bash
git add client/src/lib/raceReport.ts client/src/lib/raceReport.test.ts client/src/components/RewardStrip.tsx client/src/pages/Game.tsx
git commit -m "Add the finish model: headlines, race control messages, timings, stray-input rules"
```

---

### Task 2: The flag and the moment, with a dev preview

**Files:**
- Create: `client/src/components/finish/FlagSweep.tsx`
- Modify: `client/src/lib/raceSounds.ts` (two sounds)
- Create: `client/src/pages/DevFinish.tsx` (moment only for now; Task 3 completes it)
- Modify: `client/src/App.tsx` (DEV-only route)

**Interfaces:**
- Consumes: `FINISH_TIMING`, `FinishHeadline`, `formatRaceTime` (Task 1).
- Produces:
  - `FlagSweep({ offsetMs = 0, soundEnabled }: { offsetMs?: number; soundEnabled: boolean })`:
    - A fixed, full-screen chequered panel at `z-[70]`. It plays the mockup's `flagSweep` keyframes (1150 ms, `cubic-bezier(.55,.05,.35,1)`; 0% `translateX(-120%) skewX(-8deg)`, 42% `translateX(0) skewX(4deg)`, 58% `translateX(0) skewX(-4deg)`, 100% `translateX(125%) skewX(10deg)`), starting `offsetMs` into the animation (a negative `animation-delay`), so two instances hand over seamlessly at `flagCoverMs`.
    - Panel: `top:-10%; bottom:-10%; left:-15%; width:130%`, white with `conic-gradient(#111 25%, transparent 0 50%, #111 0 75%, transparent 0)` at 44px, `box-shadow: 0 0 30px rgba(0,0,0,.5)`, `pointer-events: none`.
    - It plays `playFlagWhoosh()` on mount only when `offsetMs === 0 && soundEnabled`.
  - `FinishMoment({ headline, timeMs, offsetMs, skipped, reducedMotion })`:
    - **Clock:** "FINISH TIME" with `formatRaceTime(timeMs)` appears at `clockAtMs`, its last three digits flicker for `clockFlickerMs`, then it freezes. This line is left out when `headline.headline === null`.
    - **Headline:** slams at `slamAtMs` (the mockup's `slam` keyframes: scale 3.2 to .92 to 1.04 to 1, 420 ms). It is gold `#facc15` with a glow when `win`, else white. The practice modes show the large time.
    - **Shake:** 280 ms on the wrapper at the slam.
    - **Confetti:** when `win && !reducedMotion && !skipped`, fired from both sides at the slam in gold `#facc15`, white `#ffffff` and F1 red `#e10600`.
    - **Verdict:** letter-spaces in at `verdictAtMs` (0.9em to 0.38em, opacity 0 to 1, 500 ms).
    - Every delay is `atMs - offsetMs`. With `skipped` or `reducedMotion`, it renders the end state with no animation.
    - The headline element is a `motion` element with `layoutId="finish-headline"`; Task 3 moves it into the report header.
  - In `raceSounds.ts`: `playFlagWhoosh(): void` (a band-passed noise sweep, about 600 ms, quiet) and `playMessageTick(): void` (a short, soft, high blip, about 40 ms). Use `getAudioContext()` and the same try/catch pattern as the existing sounds.
  - `/dev/finish`, registered only in DEV:

    ```tsx
    const DevFinish = import.meta.env.DEV ? lazy(() => import("@/pages/DevFinish")) : null;
    // inside <Switch>, before the NotFound route:
    {DevFinish && <Route path="/dev/finish"><Suspense fallback={null}><DevFinish /></Suspense></Route>}
    ```

- [ ] **Step 1: Build `FlagSweep.tsx`, the two sounds, and a first `DevFinish.tsx`.** The page has a mode select, a win toggle and a Replay button that remounts the moment with a new `key`. It renders `<FlagSweep>` then `<FinishMoment>` on the dark background (spec: `#2a1b09` to `#0a0a0c` radial on a win, `#181a20` to `#0a0a0c` otherwise), with a sound toggle off by default. It reads and writes no localStorage.
- [ ] **Step 2: Gate.** Run `npm test && npm run check`. Expected: pass.
- [ ] **Step 3: Look at it.**
  - Start the worktree's own server in the background on a free port: check `lsof -i :8082` first, then `PORT=8082 NODE_ENV=development npx tsx server/index.ts`.
  - Open `http://localhost:8082/dev/finish` with `preview_start({ url })`.
  - Replay each mode at desktop 1280 x 800 and with the mobile preset.
  - Check:
    - the flag fully covers the screen at about 0.5 s;
    - the clock flickers then freezes;
    - P1 is gold with confetti, P4 is white with none;
    - qualifying shows POLE POSITION / FRONT ROW;
    - practice shows the time as the headline with no clock line.
  - Take one screenshot of a won moment just after the slam.
- [ ] **Step 4: Confirm the production build drops the page.**
  - Run `npm run build && grep -rl "dev/finish" dist/public/assets || echo "not in bundle"`.
  - Expected: `not in bundle`.
- [ ] **Step 5: Commit**

```bash
git add client/src/components/finish/FlagSweep.tsx client/src/lib/raceSounds.ts client/src/pages/DevFinish.tsx client/src/App.tsx
git commit -m "Add the chequered flag sweep and finish moment, with a DEV-only /dev/finish preview"
```

---

### Task 3: The race report (`RaceReport.tsx`)

**Files:**
- Create: `client/src/components/finish/RaceReport.tsx`
- Modify: `client/src/pages/DevFinish.tsx` (full fixtures)

**Interfaces:**
- Consumes:
  - From Task 1: `FINISH_TIMING`, `SECTOR_HEX`, `SectorColor`, `FinishMode`, `FinishHeadline`, `RaceControlMessage`, `finishModeLabel`, `lapColorCounts`, `lapGridColumns`, `reportSchedule`, `finishInputAction`, `buttonsArmed`
  - From Task 2: `FlagSweep`, `FinishMoment`, `playMessageTick`
  - `useLayoutMode` (`@/hooks/use-layout-mode`), `useIpadLandscape` (`@/hooks/use-ipad-landscape`), `useReducedMotion` (framer-motion), `Link` / `useLocation` (wouter)
- Produces:

```ts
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
  hold: boolean;                // name prompt or trophy splash pending: the report waits
  onMomentEnd: () => void;      // called once, when the verdict is in or on a skip
  soundEnabled: boolean;
};
export function RaceReport(props: RaceReportProps): JSX.Element;
```

- [ ] **Step 1: Build `RaceReport.tsx`.**

  **Mount and stages**
  - It mounts when the flag already covers the screen.
  - Record `flagStart = performance.now() - FINISH_TIMING.flagCoverMs` (or `- 0` with reduced motion, where the flag is skipped). `sinceFlagMs` counts from there.
  - Render `<FlagSweep offsetMs={flagCoverMs} soundEnabled={...}/>` (skipped with reduced motion), then the moment.
  - Stage machine:
    - `moment` → at `momentEndMs`, call `onMomentEnd()` once, then go to `held` if `hold`, else `building`.
    - `held` → `building` when `hold` turns false.
    - `building` → `settled` at `reportSchedule(...).buttonsAtMs`.
    - A skip in `moment` or `building` ends the moment (calling `onMomentEnd()` if not yet called) and marks the session skipped. It goes to `held` if `hold`, else straight to `settled`. A skipped report leaves `held` straight to `settled`.
    - With reduced motion: `moment` lasts 0 ms and the report starts settled.
    - Record `buttonsShownAt` when entering `settled`.

  **Input**
  - A window `keydown` listener and an `onPointerDown` on the screen root both go through `finishInputAction`. Pass `fromTextField` when `event.target` is an `input` or `textarea`.
  - `skip` → skip. `primary` → run the primary action: `setLocation(href)` or `onSelect()`.
  - Every button ignores clicks until `buttonsArmed(now - buttonsShownAt)`.
  - Keep refs for stage and times so the listener never reads stale state.

  **Layout**
  - The root is `fixed inset-0 z-40` on the spec's dark radial background.
  - Pad by `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`, and keep the top-right 48 px clear for App's mute button (fixed, z-50).
  - Wide layout (`useLayoutMode() === 'desktop' || useIpadLandscape()`): two columns. Left: header and laps. Right: race control and buttons.
  - Otherwise, stacked: header, laps, race control, buttons.
  - Size type on desktop from `var(--stage-h)`. Follow `results-page.html`.

  **Header**
  - The eyebrow: `${circuitName} · ${finishModeLabel(mode)}`.
  - The headline is the same `layoutId="finish-headline"` element, so it glides from the moment into place.
  - Then the time (beside the headline on a phone; for practice modes the time is the headline), the verdict and `statsLine`.

  **Laps**
  - `YOUR ${laps.length} LAPS`, then one cell per row in `SECTOR_HEX` colours, in `lapGridColumns(laps.length)` columns.
  - Cells fill in at `cellsStartMs + i * cellStaggerMs`, each over `cellAnimMs`.
  - Then the counts from `lapColorCounts` (e.g. `14 PURPLE  5 GREEN  1 YELLOW`, each in its colour).
  - When `onLapsClick` is set, the strip is a button that opens it (`web-hover-*` for hover).

  **Race control**
  - Label `RACE CONTROL`, then one row per message: a 3 px bar in `color` on the left, the small `label`, the `value`, and the `detail` under it when present.
  - Row `i` rises in at `messagesAtMs[i]`, with `playMessageTick()` when `soundEnabled` and the report was not skipped.
  - A message with `countTo` counts its number up from 0 over `scoreCountMs` (ease-out). The text is `${n.toLocaleString('en-US')} PTS`; a skip shows the final value.
  - The list sits in a `min-h-0 overflow-y-auto` box so it scrolls; the buttons never leave the screen.

  **Buttons**
  - They rise in at `buttonsAtMs`.
  - The primary is full-width and tall. The rest are smaller, two to a row on wide layouts.
  - Tones: green `bg-green-600`, yellow `bg-yellow-400 text-black`, red `#dc2626` and amber `#f59e0b` with today's `pulse-red` / `pulse-amber` keyframes (copy the inline `<style>` blocks from Game.tsx), dark `bg-white/10 text-white`.
  - Hover only through `web-hover-*`. Keep each `testId` as `data-testid`.
  - The `notes` show as small `text-white/50` lines under the buttons.
  - `settled` shows everything at its final state at once.

- [ ] **Step 2: Complete `DevFinish.tsx`.** Add these controls:
  - mode (all five)
  - result: win/loss; for qualifying, pole/front row
  - laps: 20 / 25 / 50 / 78 / 100, random colours with a few `isBonus`
  - local best: none / new / not new
  - trophy: none / new gold / upgraded silver / unchanged
  - badges: 0 / 2
  - streak: none / started / incremented 7 / reset, plus pit stop on/off
  - callout: none / faster / mastered
  - cycles: 0 / 2
  - notes: on/off
  - a **Hold** toggle: when on, `hold` stays true and a stand-in dialog appears after `onMomentEnd`, with a text input and a Close button that sets `hold` false

  Build `messages` with `raceControlMessages` and `actions` per the mode table in Task 4 (no-op `onSelect`s that log to the console), plus Replay and a sound toggle (off by default). Nothing is written anywhere.

- [ ] **Step 3: Gate.** Run `npm test && npm run check`. Expected: pass.
- [ ] **Step 4: Check it in the browser pane** (server from Task 2, sound off).
  - **Sizes:** at 1280 x 800, at the 900 x 720 floor (`resize_window` 900 x 720), and with the mobile preset (375 x 812). Also `resize_window` 375 x 667:
    1. Every mode, won and lost.
    2. 20 laps fill in two rows of 10, and 100 laps in five rows of 20.
    3. With every reward on, at 375 x 667 and at 900 x 720 with 100 laps, the buttons are fully on screen and race control scrolls.
  - **Input:**
    4. A click at 0.3 s does nothing. A click at 1 s jumps to the settled report, with all cells, all messages, the final score and the buttons.
    5. Enter and Space skip on desktop. Enter pressed twice fast lands on the settled report without logging the primary action. A fresh Enter 0.5 s later logs it.
    6. Hold on: the stand-in dialog appears after the verdict, never over the flag. Typing and pressing Enter in its input does not skip or press anything. Close starts the report building.
  - **Motion and sound:**
    7. Reduced motion: emulate it from the page with `matchMedia` before the moment mounts. If that cannot be emulated in the pane, flip `useReducedMotion` to `true` temporarily in DevFinish only, and remove it before committing. The report appears filled, with no flag, shake or confetti.
    8. Turn sound on for one replay to hear the whoosh and ticks, then off again.
  - Screenshot a settled Quick Race win on desktop, and on the mobile preset.
- [ ] **Step 5: Commit**

```bash
git add client/src/components/finish/RaceReport.tsx client/src/pages/DevFinish.tsx
git commit -m "Add the race report: lap strip, race control messages, buttons and skipping"
```

---

### Task 4: Wire it into `Game.tsx`

**Files:**
- Modify: `client/src/pages/Game.tsx`

**Interfaces:**
- Consumes: from Task 1, `finishHeadline`, `finishStatsLine`, `raceControlMessages`, `FINISH_TIMING`, `FinishMode`, `RewardOutcome`; `FlagSweep` (Task 2); `RaceReport` and `FinishAction` (Task 3).
- Produces: nothing new for other tasks.

- [ ] **Step 1: Freeze the clock at the final answer.** In the timer effect's `setInterval` callback, return early when `playerCrossedLineRef.current` is true. This fixes Race Day's drift of up to 600 ms.
- [ ] **Step 2: Hand-off timings.**
  - Replace the literal `600` in `setTimeout(() => finishRace(mistakes), 600)` with `FINISH_TIMING.raceDayFlashMs`.
  - In `finishRace`, delete the `confetti(...)` call (RaceReport fires it at the slam). Keep `incrementRacesWon()` and `playSimplyLovely()`.
  - Remove the now-unused `canvas-confetti` import.
- [ ] **Step 3: Drop the finish toast.** In the reward effect, delete the `announceRewards(...)` call and its import. Change the `RewardStrip` import to `import type { RewardOutcome } from "@/lib/raceReport"`. The in-race "All Purple!" toast stays.
- [ ] **Step 4: Cover and moment state.** Add the following (use `useReducedMotion` from framer-motion):

  ```ts
  const [finishCovered, setFinishCovered] = useState(false);   // the flag covers the screen: swap to the finish screen
  const [finishMomentDone, setFinishMomentDone] = useState(false); // headline and verdict shown: prompts may appear
  ```

  Then add an effect on `[gameStatus, reducedMotion]`:
  - leaving `'finished'` resets both to false;
  - entering it sets `finishCovered` after `FINISH_TIMING.flagCoverMs`, or at once with reduced motion;
  - clear the timer on cleanup.
- [ ] **Step 5: The flag over the race screen.**
  - In the racing tree's return (the `GameLayout` at the bottom, which wraps both the desktop and the phone screens), render `{gameStatus === 'finished' && !finishCovered && !reducedMotion && <FlagSweep soundEnabled={state.soundEnabled} />}`.
  - For those 550 ms the racing tree renders with `gameStatus === 'finished'`. Read it for anything that assumes `'racing'` (an overlay or HUD piece keyed on the status) and keep it showing the race as it stood. Input is already ignored there: `handleSubmit` and the keydown handler check the status.
  - Delete that tree's name prompt block (`{/* Name Prompt Overlay */}`). The prompt is only ever set on the final answer, so from now on it only appears on the finish screen.
  - Confirm with `grep -n "setShowNamePrompt(true)"`: exactly three hits, all in the final-answer branch.
- [ ] **Step 6: One finished branch.**
  - Replace the four `if (gameStatus === 'finished' ...)` branches (Free Practice, GP practice, GP qualifying, races), and the `localBestNote` / `localBestFlash` / `localBestRows` / `localBestNoteEl` / `rewardStrip` constants above them, with one `if (gameStatus === 'finished' && finishCovered)` branch.
  - Build the props:
    - **mode:** `isPreSeasonTesting ? 'free-practice' : !isGrandPrix ? 'quick-race' : grandPrixPhase === 'rw_practice' ? 'gp-practice' : grandPrixPhase === 'rw_qualifying' ? 'qualifying' : 'race-day'`.
    - **headline:** `finishHeadline({ mode, position: getRaceResult().position, pole: grandPrixPolePosition })`.
    - **statsLine:** `finishStatsLine({ mode, mistakes: finalMistakes, raceLength })`.
    - **messages:** `raceControlMessages({ mode, rewards: rewardOutcome, localBest: localBestOutcome && { isNew: localBestOutcome.isNew, score: localBestOutcome.entry.score, previousScore: localBestOutcome.previous?.score ?? null }, levelLabel, cycles: pstCycleCount })`. `levelLabel` is today's achieved-level expressions:
      - GP practice: `DRIVERS.find(d => d.difficulty === (grandPrixLockedDifficulty || 'beginner'))?.label || 'Karting'`
      - Free Practice: `DRIVERS.find(d => d.difficulty === (dynamicDifficultyRef.current?.currentDifficulty || dynamicDifficultyDisplay))?.label || 'Karting'`
      - otherwise `null`
    - **notes:** `[leaderboardNotice, localBestOutcome && localTierNote(localBestOutcome.board, localBestOutcome.session)]`, without nulls.
    - **Other props:** `circuitName={gp.name}`, `timeMs={elapsedTime}`, `laps={lapResults}`, `onLapsClick` (Quick Race and Race Day: `() => setShowAnalytics(true)`), `soundEnabled={state.soundEnabled}`, `onMomentEnd={() => setFinishMomentDone(true)}`.
    - **hold:** `showNamePrompt || (showTrophySplash && !!rewardOutcome?.trophy && rewardOutcome.trophy.status !== 'unchanged')`.
  - **actions**, with today's handlers and test ids. The first action listed is `primary`.

    | Mode | Actions |
    |---|---|
    | Quick Race | Race Again (green, `restartRace`, `button-race-again`, RotateCcw) · Leaderboard (yellow, `href: leaderboardHref`, `button-leaderboard`) · Debrief (dark, `setShowAnalytics(true)`, `button-debrief`, BarChart3) · Back to Paddock (dark, `quitToPaddock`, `button-main-menu`, Home) |
    | Race Day | Race Again · Leaderboard · Debrief, as Quick Race · then `mapWeekend` ? Back to Map (dark, `quitToPaddock`, `button-back-to-map`, MapIcon) : Main Menu (dark, `href: '/'`, `button-main-menu`, Home) |
    | Qualifying | Continue to Race (red, `pulse`, today's onClick: `restartToSelectingScreen(); setSelectedTab('rw_race'); setGrandPrixPhase('rw_race'); setIsPracticeMode(false); setRaceMode('bot')`, `button-continue`) · Start Over (dark, `restartRace`, `button-start-over`, RotateCcw) |
    | GP practice | Continue to Qualifying (amber, `pulse`, today's onClick with `'rw_qualifying'`, `button-continue`) · Start Over (as above) |
    | Free Practice | View Leaderboard (yellow, `href: leaderboardHref`, `button-leaderboard`) · Back to Paddock (dark, `quitToPaddock`, `button-main-menu`, Home) |

  - Render `<GameLayout trackName={gp.name} lockViewport hideHeader hideGarageButton wideContent={isDesktop}>` holding:
    - `<RaceReport .../>`;
    - the `TrophySplash` exactly as today, with `finishMomentDone &&` added to its condition;
    - one name prompt, only when `finishMomentDone && showNamePrompt`. Keep the race branch's prompt JSX. Its subtitle reads "global leaderboard" for Free Practice and "{Quick Race | Grand Prix} leaderboard" otherwise. Skip clears all three pending submissions;
    - the Debrief modal JSX unchanged, except its outer wrapper becomes `fixed inset-0 bg-black z-50 ...` so it covers the fixed report.
  - Drop imports that are now unused: `sessionLabel`, the `RewardStrip` component, `announceRewards`, `confetti`.
  - Do not key `RaceReport` on anything that changes while it is shown, so opening and closing the Debrief or the trophy splash never replays it.
- [ ] **Step 7: Gate.** Run `npm test && npm run check && npm run build`. Expected: pass, and no unused-import errors.
- [ ] **Step 8: Real races, never finished** (sound off). This checks that nothing else in the race changed.
  - On the worktree server, at desktop and with the mobile preset, start each of these, answer a few questions, then quit:
    - Quick Race (Pause → Quit Race);
    - Free Practice (BOX → End Session);
    - a Grand Prix weekend from the Map (Pause → Quit Race).
  - The race screens look and behave as before, with no flag and no console errors.
- [ ] **Step 8b (only if the user has said yes): finish sessions that write nothing remote.**
  - GP practice, GP qualifying and 25-lap Free Practice only write localStorage. Quick Race, Race Day and 100-lap Free Practice post to Supabase: never finish those.
  - On the worktree server, finish one GP practice (desktop) and one 25-lap Free Practice (mobile preset) with an in-page answer loop. Confirm:
    - the flag sweeps in over the race screen;
    - the clock stays frozen;
    - the report shows the right mode;
    - the buttons work.
  - Without that yes, skip this step: `/dev/finish` covers the screens, and Step 5 checks the hand-off by reading the code.
- [ ] **Step 9: Replay and reset.**
  - On `/dev/finish`, Replay three times in a row; each replay plays the full moment.
  - In Game, read the reset path: the `finishCovered` / `finishMomentDone` reset effect, `rewardsSettledRef`, and `restartRace` / `restartToSelectingScreen`. Confirm a second finish after Race Again, Start Over or Continue starts from `moment` with empty messages. `RaceReport` remounts because the finished branch unmounts while racing.
- [ ] **Step 10: Commit**

```bash
git add client/src/pages/Game.tsx
git commit -m "Finish every Game mode with the flag sweep and the race report"
```

---

### Task 5: Docs, then iPhone and iPad

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: CLAUDE.md** (verify each claim against the code first, per the verify-docs-against-code skill):
  - Add a "Finish screen" section under Rewards. Cover:
    - the sequence: final answer, then the flag sweeps in over the race screen (Race Day after its 600 ms flash), then the swap to `RaceReport` at `flagCoverMs`, then the moment, then the name prompt (first submission only), then the trophy splash (Race Day, new or upgraded), then the report;
    - skipping and the stray-input guard (`finishInputAction`);
    - that the clock freezes at the final answer (`playerCrossedLineRef`);
    - that Game sends no reward toast any more;
    - `/dev/finish` (DEV only, fixtures, writes nothing) as the way to check it without finishing a real race.
  - Update the Rewards intro: the finish screens now show the result in `RaceReport`, not `RewardStrip`.
  - Update the directory tree: add `components/finish/` and `lib/raceReport.ts`; `RewardStrip.tsx` is now re-exports only.
- [ ] **Step 2: iOS.**
  - Following the ios-simulator-live-reload memory: point cap live reload at the worktree server (`pod install` needs `LANG=en_US.UTF-8`), with dedicated simulators and sound off.
  - Open `/dev/finish` on the iPhone 17 and on the iPad Pro 13, the iPad in portrait and landscape (the app's own orientation lock; the user rotates the iPad if needed).
  - Check:
    - a Quick Race win and a 100-lap Free Practice;
    - the buttons are on screen;
    - the notch and home indicator clear the content;
    - iPad landscape uses the two-column layout.
  - Screenshot each.
  - Afterwards: remove the live-reload server URL from the generated config (`npx cap sync ios` without it), and shut the simulators down.
- [ ] **Step 3: Full gate.** Run `npm test && npm run check && npm run build`. Expected: pass.
- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "Document the finish screen: flag sweep, race report, /dev/finish"
```
