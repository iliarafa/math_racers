import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quickRaceLaps } from './quickRace.ts';
import {
  circuitPickerIds,
  leaderboardEmptyMessage,
  raceBehindBoard,
  resolveLeaderboardView,
  shouldReplaceBest,
} from './leaderboardRules.ts';

test('leaderboard visits keep the original setup or weekend, independent of board filters', () => {
  for (const path of ['/game', '/game/free-practice', '/game/quick-race', '/game/grand-prix']) {
    const raceOrigin = { path, search: path.endsWith('grand-prix') ? 'round=11' : '' };
    assert.deepEqual(raceBehindBoard('/leaderboard', { raceOrigin }), raceOrigin);
    assert.equal(raceBehindBoard('/hub', { raceOrigin }), undefined);
  }
});

test('direct board links and unrelated routes cannot mount a background race', () => {
  assert.equal(raceBehindBoard('/leaderboard', null), undefined);
  for (const path of ['/hub', '/game/daily', '/game/unknown', '/leaderboard', '//other.example']) {
    assert.equal(raceBehindBoard('/leaderboard', { raceOrigin: { path, search: '' } }), undefined);
  }
});

test('replace only when incoming score is strictly higher', () => {
  assert.equal(shouldReplaceBest(null, 100), true);
  assert.equal(shouldReplaceBest(100, 101), true);
  assert.equal(shouldReplaceBest(100, 100), false);
  assert.equal(shouldReplaceBest(100, 99), false);
});

test('defaults to current circuit, persisted operation, Free Practice', () => {
  const view = resolveLeaderboardView({
    search: '',
    currentCircuitId: 'zandvoort',
    persistedOperation: 'Division',
  });
  assert.deepEqual(view, {
    tab: 'free-practice',
    circuitId: 'zandvoort',
    operation: 'Division',
    laps: 20,
  });
});

test('maps old mode query values', () => {
  assert.equal(
    resolveLeaderboardView({
      search: '?mode=pst',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Addition',
    }).tab,
    'free-practice',
  );
  assert.equal(
    resolveLeaderboardView({
      search: '?mode=lane-racer',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Addition',
    }).tab,
    'free-practice',
  );
  assert.equal(
    resolveLeaderboardView({
      search: '?mode=quick-race&circuit=madrid',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Addition',
    }).tab,
    'quick-race',
  );
  assert.equal(
    resolveLeaderboardView({
      search: '?mode=grand-prix&circuit=hungary&operation=Multiplication',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Addition',
    }).tab,
    'grand-prix',
  );
});

test('Quick Race links keep the original defaults and accept custom boards', () => {
  const defaults = { currentCircuitId: 'spa', persistedOperation: 'Division' };
  assert.equal(resolveLeaderboardView({ ...defaults, search: '?mode=quick-race' }).operation, 'Addition');
  assert.deepEqual(resolveLeaderboardView({ ...defaults, search: '?mode=quick-race&operation=Variables&laps=40' }), {
    tab: 'quick-race', circuitId: 'spa', operation: 'Variables', laps: 40,
  });
  for (const n of [10, 20, 40]) assert.equal(quickRaceLaps(String(n)), n);
  for (const value of [null, '40laps', '100', '0', '']) assert.equal(quickRaceLaps(value), 20);
});

test('unknown operation falls back to persisted, then Addition', () => {
  assert.equal(
    resolveLeaderboardView({
      search: '?operation=Algebra',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Subtraction',
    }).operation,
    'Subtraction',
  );
  assert.equal(
    resolveLeaderboardView({
      search: '?operation=Algebra',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Nope',
    }).operation,
    'Addition',
  );
});

test('circuit=all is kept; missing circuit uses current', () => {
  assert.equal(
    resolveLeaderboardView({
      search: '?circuit=all',
      currentCircuitId: 'zandvoort',
      persistedOperation: 'Addition',
    }).circuitId,
    'all',
  );
});

test('empty copy names the session and circuit', () => {
  assert.equal(
    leaderboardEmptyMessage('free-practice', 'Addition', 'Zandvoort'),
    'No 100-lap Addition times at Zandvoort yet',
  );
  assert.equal(
    leaderboardEmptyMessage('grand-prix', 'Multiplication', 'Monza'),
    'No Race Day Multiplication times at Monza yet',
  );
  assert.equal(
    leaderboardEmptyMessage('free-practice', 'Addition', 'all'),
    'No 100-lap Addition times yet',
  );
  assert.equal(
    leaderboardEmptyMessage('grand-prix', 'Division', 'all'),
    'No Race Day Division times yet',
  );
  assert.equal(
    leaderboardEmptyMessage('quick-race', 'Addition', 'Madring'),
    'No Quick Race Addition times at Madring yet',
  );
});

test('circuit picker puts current first and does not duplicate it', () => {
  assert.deepEqual(
    circuitPickerIds('zandvoort', ['spa', 'zandvoort', 'hungary']),
    ['zandvoort', 'spa', 'hungary'],
  );
});
