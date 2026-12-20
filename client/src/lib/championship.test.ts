import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeChampionship, computeRegionalCups, trophyChampionshipPoints } from './championship.ts';
import { SEASON_CALENDAR, roundsInRegion } from './seasonCalendar.ts';
import { trophyId, type Trophy } from './trophies.ts';

function makeTrophy(round: number, circuitId: string, tier: 'bronze' | 'silver' | 'gold'): Trophy {
  return {
    id: trophyId(2026, round, circuitId),
    season: 2026,
    round,
    circuitId,
    name: circuitId.toUpperCase(),
    tier,
    operation: 'Addition',
    at: 1000 + round,
  };
}

test('empty season starts at 0 points and 0 cups', () => {
  const summary = computeChampionship([], 'Alex', 2026);
  assert.equal(summary.racedRounds, 0);
  assert.equal(summary.totalRounds, 23);
  assert.equal(summary.playerPoints, 0);
  assert.equal(summary.cupsWon, 0);
  assert.equal(summary.completedSeason, false);
  assert.equal(summary.standings.length, 10);
});

test('winning gold trophies puts the player P1 and awards a Regional Cup when all region rounds finish', () => {
  const meRounds = roundsInRegion('middle-east');
  const trophies = meRounds.map((r) => makeTrophy(r.round, r.circuitId, 'gold'));
  const cups = computeRegionalCups(trophies, 2026);
  const meCup = cups.find((c) => c.region === 'middle-east')!;
  assert.equal(meCup.completed, true);
  assert.equal(meCup.cupTier, 'gold');
  assert.equal(meCup.points, meRounds.length * trophyChampionshipPoints('gold'));

  const summary = computeChampionship(trophies, 'Mia', 2026);
  assert.equal(summary.cupsWon, 1);
  assert.equal(summary.playerPosition, 1);
  assert.equal(summary.wins, meRounds.length);
  assert.equal(summary.poles, meRounds.length);
});

test('completing all 23 rounds marks the season complete', () => {
  const all = SEASON_CALENDAR.map((r) => makeTrophy(r.round, r.circuitId, 'silver'));
  const summary = computeChampionship(all, '', 2026);
  assert.equal(summary.completedSeason, true);
  assert.equal(summary.cupsWon, 4);
  assert.equal(summary.playerPosition, 1);
  assert.equal(summary.playerPoints, 23 * 25);
});
