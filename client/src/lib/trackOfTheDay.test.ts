import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TRACK_OF_THE_DAY_EPOCH,
  featuredRound,
  msUntilNextLocalDay,
  trackOfTheDayRound,
} from './trackOfTheDay.ts';
import { SEASON_CALENDAR } from './seasonCalendar.ts';
import { localDayString } from './dailyStreak.ts';

/** `day` moved by `n` days, as a local YYYY-MM-DD string. */
function shift(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDayString(new Date(y, m - 1, d + n, 12));
}

/** The Daily Grand Prix formula on `feature/v1.4` (`dailyChallengeForDate`), restated so the two stay equal. */
function dailyGrandPrixCircuit(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const idx = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86_400_000);
  const n = SEASON_CALENDAR.length;
  return SEASON_CALENDAR[(((idx * 7) % n) + n) % n].circuitId;
}

const circuitOf = (round: number) => SEASON_CALENDAR.find((r) => r.round === round)!.circuitId;

test('the track of the day for known dates', () => {
  assert.equal(trackOfTheDayRound('2026-12-08'), 19);
  assert.equal(trackOfTheDayRound('2026-12-09'), 3);
  assert.equal(trackOfTheDayRound('2026-12-12'), 1);
  assert.equal(trackOfTheDayRound('2026-12-22'), 2);
  assert.equal(trackOfTheDayRound(TRACK_OF_THE_DAY_EPOCH), 1);
});

test('the track holds from midnight to the last second of the day', () => {
  const morning = new Date(2026, 11, 8, 0, 0, 0);
  const night = new Date(2026, 11, 8, 23, 59, 59);
  assert.equal(trackOfTheDayRound(localDayString(morning)), trackOfTheDayRound(localDayString(night)));
});

test('two days in a row never share a track, and any 23 days cover all 23 rounds', () => {
  let day = '2026-11-01';
  for (let i = 0; i < 120; i++) {
    assert.notEqual(trackOfTheDayRound(day), trackOfTheDayRound(shift(day, 1)), `${day} and the next day`);
    const window = new Set(Array.from({ length: SEASON_CALENDAR.length }, (_, k) => trackOfTheDayRound(shift(day, k))));
    assert.equal(window.size, SEASON_CALENDAR.length, `23 days from ${day}`);
    day = shift(day, 1);
  }
});

test('dates before the epoch and daylight-saving days still give a real round', () => {
  for (const day of ['2025-12-31', '2025-06-15', '2026-03-29', '2026-10-25', '2027-03-28']) {
    const round = trackOfTheDayRound(day);
    assert.ok(round >= 1 && round <= SEASON_CALENDAR.length, `${day} -> ${round}`);
  }
  assert.notEqual(trackOfTheDayRound('2026-03-29'), trackOfTheDayRound('2026-03-30'));
});

test('a malformed day falls back to Round 1 instead of throwing', () => {
  assert.equal(trackOfTheDayRound('not-a-day'), 1);
});

test('the track of the day matches the Daily Grand Prix circuit for two years', () => {
  let day = '2026-01-01';
  for (let i = 0; i < 730; i++) {
    assert.equal(circuitOf(trackOfTheDayRound(day)), dailyGrandPrixCircuit(day), day);
    day = shift(day, 1);
  }
});

test('a weekly round wins over the track of the day; off-season uses the track of the day', () => {
  assert.equal(featuredRound('2026-12-08', 7), 7);
  assert.equal(featuredRound('2026-12-08', null), trackOfTheDayRound('2026-12-08'));
});

test('the next local midnight is always ahead', () => {
  assert.equal(msUntilNextLocalDay(new Date(2026, 11, 8, 23, 59, 0)), 60_000);
  assert.equal(msUntilNextLocalDay(new Date(2026, 11, 8, 0, 0, 0)), 24 * 3600_000);
  for (const h of [0, 6, 12, 18, 23]) {
    assert.ok(msUntilNextLocalDay(new Date(2026, 2, 29, h, 30)) > 0);
  }
});
