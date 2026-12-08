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
