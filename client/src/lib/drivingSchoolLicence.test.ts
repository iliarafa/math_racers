import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIVING_SCHOOL_STAGES, loadHighestClearedStage, saveHighestClearedStage } from './drivingSchool.ts';
import {
  getLicenceStatus, hasSuperlicence, initSuperlicenceCelebration, loadReactionBestMs,
  markSuperlicenceCelebrated, REACTION_LICENCE_MS, saveLaneRacerWin, saveReactionTimeMs,
  shouldCelebrateSuperlicence,
} from './drivingSchoolLicence.ts';
import { resetGameState, switchDriverProfile } from './gameLogic.ts';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    clear: () => { data.clear(); },
  };
}

function withStorage(run: (store: ReturnType<typeof memoryStorage>) => void) {
  const store = memoryStorage();
  const globalObj = globalThis as { localStorage?: ReturnType<typeof memoryStorage> };
  const previous = globalObj.localStorage;
  globalObj.localStorage = store;

  try {
    run(store);
  } finally {
    if (previous === undefined) delete globalObj.localStorage;
    else globalObj.localStorage = previous;
  }
}

test('the Superlicence needs every licence step done', () => {
  withStorage((store) => {
    assert.equal(hasSuperlicence(), false);
    assert.equal(getLicenceStatus().complete, false);

    store.setItem('drivingSchoolHighestCleared', String(DRIVING_SCHOOL_STAGES.length));
    assert.equal(getLicenceStatus().flashcards, true);
    assert.equal(hasSuperlicence(), false);

    store.setItem('reactionBestMs', String(REACTION_LICENCE_MS - 1));
    assert.equal(getLicenceStatus().reaction, true);
    assert.equal(hasSuperlicence(), false);

    store.setItem('laneRacerP1Win', '1');
    assert.equal(hasSuperlicence(), true);
  });
});

test('a legacy graduate keeps Junior progress and a new Pro graduation celebrates once', () => {
  withStorage((store) => {
    store.setItem('drivingSchoolHighestCleared', '10');
    store.setItem('reactionBestMs', '200');
    store.setItem('laneRacerP1Win', '1');
    initSuperlicenceCelebration();
    assert.equal(shouldCelebrateSuperlicence(), false);
    switchDriverProfile('pro');
    assert.deepEqual(getLicenceStatus(), { flashcards: false, reaction: false, laneRacer: false, complete: false });
    assert.equal(loadReactionBestMs(), null);
    saveHighestClearedStage(4);
    saveHighestClearedStage(1);
    assert.equal(loadHighestClearedStage(), 4);
    assert.equal(saveReactionTimeMs(350), 350);
    assert.equal(saveReactionTimeMs(370), 350);
    saveLaneRacerWin();
    assert.equal(hasSuperlicence(), false);
    saveHighestClearedStage(10);
    initSuperlicenceCelebration(); // relaunched before seeing the splash
    assert.equal(shouldCelebrateSuperlicence(), true);
    markSuperlicenceCelebrated();
    assert.equal(shouldCelebrateSuperlicence(), false);
    switchDriverProfile('junior');
    assert.equal(loadReactionBestMs(), 200);
    assert.equal(hasSuperlicence(), true);
    resetGameState();
    assert.deepEqual(getLicenceStatus(), { flashcards: false, reaction: false, laneRacer: false, complete: false });
    saveHighestClearedStage(10);
    saveLaneRacerWin();
    saveReactionTimeMs(300);
    initSuperlicenceCelebration();
    assert.equal(shouldCelebrateSuperlicence(), true);
    switchDriverProfile('pro');
    assert.equal(hasSuperlicence(), true);
    assert.equal(shouldCelebrateSuperlicence(), false);
    assert.equal(loadReactionBestMs(), 350);
  });
});
