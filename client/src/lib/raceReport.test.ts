import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BADGES } from './trophies';
import { pickCallout } from './factMastery';
import {
  FINISH_TIMING, STREAK_LEVEL_COLORS, TIER_COLORS, armedSince, blockOutsideActivation, buttonsArmed, finishAccuracy,
  dnfDebrief, finishHeadline, finishInputAction, finishKeyTarget, finishLayout, finishModeLabel, finishStatsLine, formatRaceTime, heldPress,
  keyOwnedByFocus, lapCellStaggerMs, lapColorCounts, lapGridColumns, raceControlMessages, reportSchedule,
  type RewardOutcome,
} from './raceReport';

test('DNF debrief leads with the unfinished question and keeps retry order, repeated facts and lap gaps', () => {
  const fact = { question: '8 × 7', correctAnswer: 56 };
  const log = [
    { ...fact, lap: 1, yourAnswer: 45 },
    { lap: 3, question: '6 × 6', correctAnswer: 36, yourAnswer: 30 },
    ...[54, 48, 48, 64].map(yourAnswer => ({ ...fact, lap: 5, yourAnswer })),
  ];
  assert.deepEqual(dnfDebrief(log), [
    { ...fact, lap: 5, attempts: [54, 48, 48, 64] },
    { lap: 3, question: '6 × 6', correctAnswer: 36, attempts: [30] },
    { ...fact, lap: 1, attempts: [45] },
  ]);
  assert.equal(log[0].lap, 1);
});

test('race headline: P1 is a win, any other place finishes', () => {
  assert.deepEqual(finishHeadline({ mode: 'quick-race', position: 1, pole: false }), { headline: 'P1', verdict: 'RACE WINNER', win: true });
  assert.deepEqual(finishHeadline({ mode: 'race-day', position: 4, pole: false }), { headline: 'P4', verdict: 'FINISHED', win: false });
});

test('the daily report shows race position, accuracy and its own mode label', () => {
  assert.equal(finishModeLabel('daily'), 'TRACK OF THE DAY');
  assert.equal(finishHeadline({ mode: 'daily', position: 1, pole: false }).win, true);
  assert.equal(finishStatsLine({ mode: 'daily', mistakes: 2, raceLength: 20 }), '2 MISTAKES · 90% ACCURACY');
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

test('race control distinguishes a championship lead from a completed title', () => {
  for (const seasonChampion of [false, true]) {
    const [trophy] = raceControlMessages({
      mode: 'race-day',
      championship: { playerPosition: 1, playerPoints: 500, seasonChampion },
      rewards: { trophy: { status: 'upgraded', tier: 'gold', name: 'MONZA' }, badges: [], streak: null, callout: null },
      localBest: null, levelLabel: null, cycles: 0,
    });
    assert.equal(trophy.detail, seasonChampion ? 'Season champion · 500 pts' : 'Championship P1 · 500 pts');
  }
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

test('Free Practice groups each 25 laps and shows the previous score on improvement', () => {
  assert.deepEqual([25, 50, 100].map(n => lapGridColumns(n, 'free-practice')), [25, 25, 25]);
  assert.equal(lapGridColumns(50, 'race-day'), 10);
  const [score] = raceControlMessages({
    mode: 'free-practice', rewards: null, levelLabel: 'F3', cycles: 0,
    localBest: { isNew: true, score: 1250, previousScore: 1100 },
  });
  assert.equal(score.detail, 'Previous best · 1,100 pts');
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

test('dialog guard: a dialog\'s buttons arm buttonGuardMs after it appears, never while it is not shown', () => {
  assert.equal(armedSince(null, 10_000), false);
  assert.equal(armedSince(1000, 1000), false);
  assert.equal(armedSince(1000, 1000 + FINISH_TIMING.buttonGuardMs - 1), false);
  assert.equal(armedSince(1000, 1000 + FINISH_TIMING.buttonGuardMs), true);
});

test('held press: only an auto-repeated Enter or Space', () => {
  assert.equal(heldPress('Enter', true), true);
  assert.equal(heldPress(' ', true), true);
  assert.equal(heldPress('Enter', false), false);
  assert.equal(heldPress(' ', false), false);
  assert.equal(heldPress('Tab', true), false);
});

test('key ownership: text fields anywhere and controls inside the report keep their keys; an outside control does not', () => {
  assert.equal(keyOwnedByFocus('text-field'), true);
  assert.equal(keyOwnedByFocus('report-control'), true);
  assert.equal(keyOwnedByFocus('outside-control'), false);
  assert.equal(keyOwnedByFocus('other'), false);
});

test('an outside control never takes Enter or Space with no dialog up; a dialog keeps its keys', () => {
  assert.equal(blockOutsideActivation('outside-control', 'Enter', false), true);
  assert.equal(blockOutsideActivation('outside-control', ' ', false), true);
  assert.equal(blockOutsideActivation('outside-control', 'Enter', true), false);
  assert.equal(blockOutsideActivation('outside-control', 'Tab', false), false);
  assert.equal(blockOutsideActivation('report-control', 'Enter', false), false);
  assert.equal(blockOutsideActivation('text-field', 'Enter', false), false);
  assert.equal(blockOutsideActivation('other', 'Enter', false), false);
});

test('finish layout: two columns on desktop and iPad landscape, compact in a landscape phone browser', () => {
  assert.equal(finishLayout({ layoutMode: 'desktop', ipadLandscape: false, landscape: true }), 'wide');
  assert.equal(finishLayout({ layoutMode: 'desktop', ipadLandscape: false, landscape: false }), 'wide');
  assert.equal(finishLayout({ layoutMode: 'ipad', ipadLandscape: true, landscape: true }), 'wide');
  assert.equal(finishLayout({ layoutMode: 'ipad', ipadLandscape: false, landscape: false }), 'phone');
  assert.equal(finishLayout({ layoutMode: 'phone', ipadLandscape: false, landscape: false }), 'phone');
  assert.equal(finishLayout({ layoutMode: 'phone', ipadLandscape: false, landscape: true }), 'compact');
});

test('key target: text fields anywhere, controls inside or outside the report, anything else', () => {
  const el = (tag: string, isContentEditable = false) => ({
    isContentEditable,
    matches: (selector: string) => selector.split(',').map((part) => part.trim()).includes(tag),
  });
  assert.equal(finishKeyTarget(el('input'), false), 'text-field');
  assert.equal(finishKeyTarget(el('textarea'), true), 'text-field');
  assert.equal(finishKeyTarget(el('div', true), false), 'text-field');
  assert.equal(finishKeyTarget(el('button'), true), 'report-control');
  assert.equal(finishKeyTarget(el('a[href]'), true), 'report-control');
  assert.equal(finishKeyTarget(el('button'), false), 'outside-control');
  assert.equal(finishKeyTarget(el('[role="button"]'), false), 'outside-control');
  assert.equal(finishKeyTarget(el('body'), false), 'other');
  assert.equal(finishKeyTarget(null, false), 'other');
});
