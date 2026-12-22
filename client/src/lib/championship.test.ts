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
  assert.equal(summary.seasonChampion, false);
  assert.equal(summary.playerPosition, null);
  assert.ok(summary.standings.every((row) => row.position === null && !row.wins && !row.poles));
  assert.equal(summary.standings.length, 10);
});

test('each raced round has one complete classification, one win and one pole for every possible tier', () => {
  for (const { round, circuitId } of SEASON_CALENDAR) {
    for (const tier of ['bronze', 'silver', 'gold'] as const) {
      const summary = computeChampionship([makeTrophy(round, circuitId, tier)], 'Mia', 2026);
      const rows = summary.standings;
      assert.deepEqual(rows.map((r) => r.points), [tier === 'gold' ? 26 : 25, 18, 15, 12, 10, 8, 6, 4, 2, 1]);
      assert.deepEqual(rows.map((r) => r.position), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      assert.equal(new Set(rows.map((r) => r.id)).size, 10);
      assert.equal(rows[0].wins, 1);
      assert.equal(rows.reduce((sum, r) => sum + r.wins, 0), 1);
      assert.equal(rows.reduce((sum, r) => sum + r.poles, 0), 1);
      assert.equal(summary.playerPosition, tier === 'bronze' ? 3 : 1);
      assert.equal(summary.playerPoints, { bronze: 15, silver: 25, gold: 26 }[tier]);
      assert.equal(summary.wins, tier === 'bronze' ? 0 : 1);
      assert.equal(summary.poles, tier === 'gold' ? 1 : 0);
      assert.equal(summary.seasonChampion, false);
    }
  }
});

test('the same rounds produce the same standings regardless of race order, duplicates or earlier seasons', () => {
  const rounds = SEASON_CALENDAR.map((r, i) => makeTrophy(r.round, r.circuitId, i % 2 ? 'gold' : 'bronze'));
  const summary = computeChampionship(rounds, 'Sam', 2026);
  const old = { ...rounds[0], season: 2025, tier: 'gold' as const };
  assert.deepEqual(computeChampionship([old, ...rounds.slice().reverse(), rounds[1]], 'Sam', 2026), summary);
  assert.equal(summary.standings.reduce((sum, r) => sum + r.wins, 0), rounds.length);
  assert.equal(summary.regionalCups.reduce((sum, c) => sum + c.points, 0), summary.playerPoints);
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
  assert.equal(summary.seasonChampion, false);
  assert.equal(summary.wins, meRounds.length);
  assert.equal(summary.poles, meRounds.length);
});

test('completing all 23 rounds marks the season complete', () => {
  const all = SEASON_CALENDAR.map((r) => makeTrophy(r.round, r.circuitId, 'silver'));
  const summary = computeChampionship(all, '', 2026);
  assert.equal(summary.completedSeason, true);
  assert.equal(summary.seasonChampion, true);
  assert.equal(summary.cupsWon, 4);
  assert.ok(summary.regionalCups.every((cup) => cup.cupTier === 'silver'));
  assert.equal(summary.playerPosition, 1);
  assert.equal(summary.playerPoints, 23 * 25);
});

test('finishing the season does not make a runner-up champion', () => {
  const all = SEASON_CALENDAR.map((r) => makeTrophy(r.round, r.circuitId, 'bronze'));
  const summary = computeChampionship(all, '', 2026);
  assert.equal(summary.completedSeason, true);
  assert.equal(summary.seasonChampion, false);
  assert.notEqual(summary.playerPosition, 1);
  assert.equal(summary.wins, 0);
  assert.ok(summary.regionalCups.every((cup) => cup.cupTier === 'bronze'));
});

test('a regional cup starts unearned and upgrades with the lowest trophy in that region', () => {
  const rows = roundsInRegion('europe');
  const trophies = rows.map((r) => makeTrophy(r.round, r.circuitId, 'gold'));
  const cupTier = (ts: Trophy[]) => computeRegionalCups(ts, 2026).find((c) => c.region === 'europe')!.cupTier;
  assert.equal(cupTier(trophies.slice(1)), null);
  trophies[0].tier = 'bronze';
  assert.equal(cupTier(trophies), 'bronze');
  trophies[0].tier = 'silver';
  assert.equal(cupTier(trophies), 'silver');
});
