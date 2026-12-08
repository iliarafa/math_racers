import { CURRENT_ROUND, SEASON_CALENDAR } from './seasonCalendar';
import { daysBetween, localDayString } from './dailyStreak';

/**
 * Track of the day: between seasons (`CURRENT_ROUND === null`) Race Now, Free Practice, Lane
 * Racer and Multiplayer start on a different 2026 circuit each local calendar day.
 *
 * Day N after the epoch races `SEASON_CALENDAR[(N * 7) mod 23]`. Seven and 23 share no factor,
 * so a circuit never comes up two days running and every circuit comes up once in any 23 days.
 * The formula matches `dailyChallengeForDate` on `feature/v1.4` (the Daily Grand Prix), so the
 * two always name the same circuit; a test keeps them equal. Pure, so the tests can load it.
 */

export const TRACK_OF_THE_DAY_EPOCH = '2026-01-01';
const STRIDE = 7;

/** The round raced on `day` (local YYYY-MM-DD). A malformed day gives Round 1. */
export function trackOfTheDayRound(day: string = localDayString()): number {
  const n = SEASON_CALENDAR.length;
  const index = daysBetween(TRACK_OF_THE_DAY_EPOCH, day);
  if (!Number.isFinite(index)) return SEASON_CALENDAR[0].round;
  return SEASON_CALENDAR[(((index * STRIDE) % n) + n) % n].round;
}

/**
 * The round the app features: this week's while a season is running (`CURRENT_ROUND` set),
 * otherwise the track of the day.
 */
export function featuredRound(day: string = localDayString(), currentRound: number | null = CURRENT_ROUND): number {
  return currentRound ?? trackOfTheDayRound(day);
}

/** Milliseconds from `now` until the next local midnight; always above 0. */
export function msUntilNextLocalDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, next.getTime() - now.getTime());
}
