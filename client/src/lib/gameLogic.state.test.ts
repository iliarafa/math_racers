import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyBadge,
  applyDailyStreak,
  applyFactResults,
  applyMilestones,
  applyRewardsSeen,
  applyWeekendTrophy,
  createDifficultyPrefs,
  getSessionLapTimes,
  loadDifficultyMode,
  loadFreePracticeCircuitId,
  loadGameState,
  loadLockedDifficulty,
  loadSetupOperation,
  mutateGameState,
  recordSessionLapTime,
  resetGameState,
  saveDifficultyPrefs,
  saveFreePracticeCircuitId,
  saveSetupOperation,
  subscribeGameState,
  switchDriverProfile,
} from './gameLogic.ts';
import { getActiveProfileId, profileKey } from './driverProfiles.ts';
import { EMPTY_STREAK } from './dailyStreak.ts';
import { trophyId, type Trophy } from './trophies.ts';

type Store = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  clear: () => void;
};

function memoryStorage(): Store {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    clear: () => { data.clear(); },
  };
}

function withStorage(store: Store, run: (session: Store) => void) {
  const globalObj = globalThis as { localStorage?: Store; sessionStorage?: Store };
  const previous = globalObj.localStorage;
  const previousSession = globalObj.sessionStorage;
  globalObj.localStorage = store;
  globalObj.sessionStorage = memoryStorage();
  try {
    run(globalObj.sessionStorage);
  } finally {
    if (previous === undefined) delete globalObj.localStorage;
    else globalObj.localStorage = previous;
    if (previousSession === undefined) delete globalObj.sessionStorage;
    else globalObj.sessionStorage = previousSession;
  }
}

test('a mutation is applied to the saved state, not to a stale copy', () => {
  withStorage(memoryStorage(), () => {
    // What a long-lived hook instance (MenuMusic in App.tsx) holds after mount.
    const stale = loadGameState();

    // Game.tsx finishes a race and records a win.
    mutateGameState((s) => ({ ...s, racesWon: s.racesWon + 1 }));

    // The mute button is tapped. Its updater must be handed what Game.tsx saved,
    // not the copy MenuMusic mounted with.
    const returned = mutateGameState((s) => {
      assert.notEqual(s, stale);
      assert.equal(s.racesWon, 1, 'the updater sees the win saved after mount');
      return { ...s, soundEnabled: !s.soundEnabled };
    });

    const saved = loadGameState();
    assert.equal(saved.racesWon, 1, 'the win must survive the sound toggle');
    assert.equal(saved.soundEnabled, false);
    assert.deepEqual(returned, saved, 'mutateGameState returns exactly what it saved');
  });
});

test('switching drivers keeps the current sound setting without sharing progress or Team Radio', () => {
  const store = memoryStorage();
  withStorage(store, () => {
    const junior = mutateGameState((s) => ({ ...s, racesWon: 2 }));
    store.setItem('f1-math-racer-state:pro', JSON.stringify({ playerId: 'pro1', soundEnabled: false, racesWon: 7 }));

    const heard: boolean[] = [];
    const unsubscribe = subscribeGameState((s) => heard.push(s.soundEnabled));
    try {
      const pro = switchDriverProfile('pro');
      assert.equal(pro.playerId, 'pro1');
      assert.equal(pro.racesWon, 7);
      assert.equal(pro.teamRadioEnabled, false);
      assert.equal(loadGameState().soundEnabled, true);

      mutateGameState((s) => ({ ...s, soundEnabled: false }));
      switchDriverProfile('junior');
      assert.deepEqual(loadGameState(), { ...junior, soundEnabled: false });
      assert.deepEqual(heard, [true, false, false], 'no temporary change in playback during either switch');
    } finally {
      unsubscribe();
    }
  });
});

test('the next mutation starts from the saved blob, not from a memory copy', () => {
  const store = memoryStorage();
  withStorage(store, () => {
    mutateGameState((s) => ({ ...s, racesWon: 1 }));
    // Something else rewrites the blob (another tab, a restore): the next change builds on it.
    store.setItem('f1-math-racer-state', JSON.stringify({ ...loadGameState(), racesWon: 5 }));
    mutateGameState((s) => {
      assert.equal(s.racesWon, 5);
      return { ...s, totalLaps: s.totalLaps + 1 };
    });
    assert.equal(loadGameState().racesWon, 5);
    assert.equal(loadGameState().totalLaps, 1);
  });
});

test('a reset broadcasts a fresh identity without unmuting the device', () => {
  withStorage(memoryStorage(), () => {
    const before = mutateGameState((s) => ({ ...s, racesWon: 3, soundEnabled: false }));
    const seen: typeof before[] = [];
    const unsubscribe = subscribeGameState((s) => seen.push(s));
    resetGameState();
    unsubscribe();
    const fresh = loadGameState();
    assert.deepEqual(seen, [fresh]);
    assert.equal(fresh.racesWon, 0);
    assert.equal(fresh.soundEnabled, false);
    assert.ok(fresh.playerId);
    assert.notEqual(fresh.playerId, before.playerId);
  });
});

test('switches and resets isolate career stats, setup choices and session laps', () => {
  const store = memoryStorage();
  withStorage(store, (session) => {
    const lane = createDifficultyPrefs('laneRacerDifficultyMode', 'laneRacerLockedDifficulty');
    const junior = mutateGameState((s) => ({
      ...s, playerName: 'Junior', trophies: [bakuTrophy()], totalLaps: 5, soundEnabled: false,
    }));
    store.setItem('difficultyMode', 'locked');
    store.setItem('lockedDifficulty', 'medium');
    lane.save('locked', 'easy');
    saveSetupOperation('Division');
    saveFreePracticeCircuitId('monaco');
    store.setItem('lastSelectedTeam', 'junior-team');
    store.setItem('unrelated', 'keep');
    session.setItem('f1-session-lap-times', '[22]');

    const pro = switchDriverProfile('pro');
    assert.ok(pro.playerId);
    assert.notEqual(pro.playerId, junior.playerId);
    assert.deepEqual(pro.trophies, []);
    assert.equal(pro.totalLaps, 0);
    assert.equal(pro.soundEnabled, false);
    assert.deepEqual(getSessionLapTimes(), []);
    assert.deepEqual([loadDifficultyMode(), loadLockedDifficulty()], ['locked', 'pro']);
    assert.deepEqual([lane.loadMode(), lane.loadLocked()], ['locked', 'pro']);
    assert.equal(loadSetupOperation(), 'Addition');
    assert.equal(loadFreePracticeCircuitId('spa'), 'spa');
    assert.equal(store.getItem(profileKey('lastSelectedTeam')), null);

    mutateGameState((s) => ({ ...s, totalLaps: 12, teamRadioEnabled: true }));
    recordSessionLapTime(20);
    recordSessionLapTime(10);
    saveDifficultyPrefs('adaptive', 'hard');
    lane.save('locked', 'beginner');
    saveSetupOperation('Multiplication');
    store.setItem(profileKey('lastSelectedTeam'), 'pro-team');

    assert.deepEqual(switchDriverProfile('junior'), junior);
    assert.deepEqual(getSessionLapTimes(), [22]);
    assert.deepEqual([loadDifficultyMode(), loadLockedDifficulty()], ['locked', 'medium']);
    assert.deepEqual([lane.loadMode(), lane.loadLocked()], ['locked', 'easy']);
    assert.equal(loadSetupOperation(), 'Division');
    assert.equal(loadFreePracticeCircuitId('spa'), 'monaco');

    assert.equal(switchDriverProfile('pro').totalLaps, 12);
    assert.deepEqual(getSessionLapTimes(), [10, 20]);
    assert.deepEqual([loadDifficultyMode(), loadLockedDifficulty()], ['adaptive', 'hard']);
    assert.deepEqual([lane.loadMode(), lane.loadLocked()], ['locked', 'beginner']);
    resetGameState();
    assert.equal(getActiveProfileId(), 'pro');
    assert.equal(loadGameState().teamRadioEnabled, false);
    assert.equal(loadGameState().totalLaps, 0);
    assert.deepEqual([loadDifficultyMode(), loadLockedDifficulty()], ['locked', 'pro']);
    assert.deepEqual([lane.loadMode(), lane.loadLocked()], ['locked', 'pro']);
    assert.equal(loadSetupOperation(), 'Addition');
    assert.deepEqual(getSessionLapTimes(), []);
    assert.equal(store.getItem(profileKey('lastSelectedTeam')), null);
    assert.equal(store.getItem('lastSelectedTeam'), 'junior-team');
    assert.equal(store.getItem('unrelated'), 'keep');
    assert.deepEqual(switchDriverProfile('junior'), junior);
    assert.deepEqual(getSessionLapTimes(), [22]);
    assert.equal(loadLockedDifficulty(), 'medium');
  });
});

test('another tab changing the launch preference cannot redirect an in-flight save', () => {
  const store = memoryStorage();
  withStorage(store, () => {
    assert.equal(getActiveProfileId(), 'junior');
    store.setItem('f1-math-racer-active-profile', 'pro');
    mutateGameState((s) => ({ ...s, racesWon: 1 }));
    assert.equal(loadGameState().racesWon, 1);
    assert.equal(store.getItem('f1-math-racer-state:pro'), null);
  });
});

test('consecutive mutations in one handler compose', () => {
  withStorage(memoryStorage(), () => {
    mutateGameState((s) => ({ ...s, coins: s.coins + 10 }));
    mutateGameState((s) => ({ ...s, totalLaps: s.totalLaps + 1 }));
    const saved = loadGameState();
    assert.equal(saved.coins, 10);
    assert.equal(saved.totalLaps, 1);
  });
});

test('loadGameState returns defaults when nothing is saved', () => {
  withStorage(memoryStorage(), () => {
    const fresh = loadGameState();
    assert.equal(fresh.soundEnabled, true);
    assert.equal(fresh.racesWon, 0);
    assert.deepEqual(fresh.localBests, {});
    assert.deepEqual(fresh.earnedBadges, []);
  });
});

test('the team radio stays on unless the player switches it off', () => {
  const store = memoryStorage();
  withStorage(store, () => {
    // A save from before the switch existed has no key for it.
    store.setItem('f1-math-racer-state', JSON.stringify({ racesWon: 2 }));
    assert.equal(loadGameState().teamRadioEnabled, true);

    mutateGameState((s) => ({ ...s, teamRadioEnabled: false }));
    assert.equal(loadGameState().teamRadioEnabled, false, 'switching it off survives a reload');
    assert.equal(loadGameState().racesWon, 2);
  });
});

test('every hook instance is told about a saved state', () => {
  withStorage(memoryStorage(), () => {
    const seen: number[] = [];
    const unsubscribe = subscribeGameState((s) => { seen.push(s.racesWon); });
    mutateGameState((s) => ({ ...s, racesWon: 1 }));
    mutateGameState((s) => ({ ...s, racesWon: 2 }));
    unsubscribe();
    mutateGameState((s) => ({ ...s, racesWon: 3 }));
    assert.deepEqual(seen, [1, 2], 'notified on each save until unsubscribed');
  });
});

test('reward fields default when missing and drop junk on load', () => {
  const store = memoryStorage();
  withStorage(store, () => {
    store.setItem('f1-math-racer-state', JSON.stringify({
      trophies: [{ id: 'bad' }, 'x'],
      dailyStreak: { count: 'three' },
      factStats: { '7x8': { seen: 'many' } },
      unseenRewards: ['gp:2026:15:baku', 42, null],
    }));
    const loaded = loadGameState();
    assert.deepEqual(loaded.trophies, []);
    assert.deepEqual(loaded.dailyStreak, EMPTY_STREAK);
    assert.deepEqual(loaded.factStats, {});
    assert.deepEqual(loaded.unseenRewards, ['gp:2026:15:baku']);
  });
});

function bakuTrophy(extra: Partial<Trophy> = {}): Trophy {
  return { id: trophyId(2026, 15, 'baku'), season: 2026, round: 15, circuitId: 'baku', name: 'BAKU', tier: 'bronze', operation: 'Addition', at: 10, ...extra };
}

test('a weekend trophy is added, upgraded but never downgraded, and flagged as unseen', () => {
  withStorage(memoryStorage(), () => {
    const first = applyWeekendTrophy(loadGameState(), bakuTrophy());
    assert.equal(first.status, 'new');
    assert.deepEqual(first.state.trophies, [bakuTrophy()]);
    assert.deepEqual(first.state.unseenRewards, [bakuTrophy().id]);

    const second = applyWeekendTrophy(first.state, bakuTrophy({ tier: 'gold', at: 20 }));
    assert.equal(second.status, 'upgraded');
    assert.equal(second.state.trophies.length, 1);
    assert.equal(second.state.trophies[0].tier, 'gold');
    assert.equal(second.state.trophies[0].at, 10);
    assert.deepEqual(second.state.unseenRewards, [bakuTrophy().id], 'not listed twice');

    const third = applyWeekendTrophy(second.state, bakuTrophy({ tier: 'silver', at: 30 }));
    assert.equal(third.status, 'unchanged');
    assert.equal(third.state.trophies[0].tier, 'gold');
  });
});

test('the daily streak counts once per day', () => {
  withStorage(memoryStorage(), () => {
    const first = applyDailyStreak(loadGameState(), '2026-09-18');
    assert.equal(first.change, 'started');
    assert.equal(first.state.dailyStreak.count, 1);
    const again = applyDailyStreak(first.state, '2026-09-18');
    assert.equal(again.change, 'same');
    assert.equal(again.state.dailyStreak.count, 1);
    const next = applyDailyStreak(again.state, '2026-09-19');
    assert.equal(next.change, 'incremented');
    assert.equal(next.state.dailyStreak.count, 2);
  });
});

test('fact results are folded into factStats', () => {
  withStorage(memoryStorage(), () => {
    const result = applyFactResults(loadGameState(), [{ fact: '7x8', responseTime: 3000, result: 'correct' }], 5);
    assert.equal(result.state.factStats['7x8'].seen, 1);
    assert.equal(result.state.factStats['7x8'].lastAt, 5);
    assert.deepEqual(result.improved, []);
  });
});

test('a newly earned badge is flagged as unseen; an old one is not', () => {
  withStorage(memoryStorage(), () => {
    const first = applyBadge(loadGameState(), 'first-win');
    assert.equal(first.newlyEarned, true);
    assert.deepEqual(first.state.earnedBadges, ['first-win']);
    assert.deepEqual(first.state.unseenRewards, ['first-win']);
    const again = applyBadge(first.state, 'first-win');
    assert.equal(again.newlyEarned, false);
    assert.deepEqual(again.state.unseenRewards, ['first-win']);
  });
});

test('a streak built outside Game.tsx still earns its badge when the day is counted', () => {
  withStorage(memoryStorage(), () => {
    // Six days of flashcards and Lane Racer, then a seventh: no Game.tsx race involved.
    const before = { ...loadGameState(), dailyStreak: { count: 6, lastDay: '2026-09-17', best: 6, recentDays: ['2026-09-12', '2026-09-13', '2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17'], pitStops: 0 } };
    const settled = applyMilestones(applyDailyStreak(before, '2026-09-18').state);
    assert.deepEqual(settled.badges, ['streak-7']);
    assert.deepEqual(settled.state.earnedBadges, ['streak-7']);
    assert.deepEqual(settled.state.unseenRewards, ['streak-7']);
    assert.deepEqual(applyMilestones(settled.state).badges, [], 'awarded once');
  });
});

test('a day covered by a pit stop can carry the streak to 14: badge, level and a new pit stop', () => {
  withStorage(memoryStorage(), () => {
    // 13 days up to Thursday 17 September, Friday missed, Saturday raced.
    const before = {
      ...loadGameState(),
      earnedBadges: ['streak-7'],
      dailyStreak: { count: 13, lastDay: '2026-09-17', best: 13, recentDays: ['2026-09-11', '2026-09-12', '2026-09-13', '2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17'], pitStops: 1 },
    };
    const counted = applyDailyStreak(before, '2026-09-19');
    assert.equal(counted.change, 'incremented');
    assert.deepEqual(counted.saved, ['2026-09-18']);
    assert.equal(counted.pitStopEarned, true);
    assert.equal(counted.state.dailyStreak.count, 14);
    assert.equal(counted.state.dailyStreak.pitStops, 1, 'one spent on Friday, one earned on day 14');
    assert.deepEqual(applyMilestones(counted.state).badges, ['streak-14']);
  });
});

test('milestones are read from the saved state and come back in registry order', () => {
  withStorage(memoryStorage(), () => {
    const state = { ...loadGameState(), totalLaps: 100, racesWon: 1 };
    assert.deepEqual(applyMilestones(state).badges, ['first-win', 'laps-100']);
    assert.deepEqual(applyMilestones(state, { allPurpleRaceDay: true }).badges, ['first-win', 'laps-100', 'gp-all-purple']);
  });
});

test('marking rewards seen clears the unseen list and nothing else', () => {
  withStorage(memoryStorage(), () => {
    const withRewards = applyBadge(applyWeekendTrophy(loadGameState(), bakuTrophy()).state, 'first-win').state;
    const seen = applyRewardsSeen(withRewards);
    assert.deepEqual(seen.unseenRewards, []);
    assert.equal(seen.trophies.length, 1);
    assert.deepEqual(seen.earnedBadges, ['first-win']);
  });
});

test('progress survives a storage that refuses writes', () => {
  const readOnly: Store = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError'); } };
  const originalError = console.error;
  const logged: unknown[] = [];
  console.error = (...args: unknown[]) => { logged.push(args[0]); };
  try {
    withStorage(readOnly, () => {
      mutateGameState((s) => ({ ...s, racesWon: 1 }));
      mutateGameState((s) => ({ ...s, totalLaps: 5 }));
      const current = loadGameState();
      assert.equal(current.racesWon, 1, 'an earlier mutation is not lost when the disk cannot be written');
      assert.equal(current.totalLaps, 5);
    });
  } finally {
    console.error = originalError;
  }
  assert.equal(logged.length, 2, 'each refused write is reported once');
});
