import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIVER_PROFILES, PROFILE_LIST, parseProfileId } from './driverProfiles.ts';

test('junior profile keeps the legacy storage key so existing saves migrate with zero loss', () => {
  assert.equal(DRIVER_PROFILES.junior.stateStorageKey, 'f1-math-racer-state');
  assert.equal(DRIVER_PROFILES.junior.isAdult, false);
  assert.equal(DRIVER_PROFILES.junior.defaultDifficultyMode, 'adaptive');
});

test('pro profile uses an isolated storage key and defaults to adult pro settings', () => {
  assert.notEqual(DRIVER_PROFILES.pro.stateStorageKey, DRIVER_PROFILES.junior.stateStorageKey);
  assert.equal(DRIVER_PROFILES.pro.isAdult, true);
  assert.equal(DRIVER_PROFILES.pro.defaultDifficultyMode, 'locked');
  assert.equal(DRIVER_PROFILES.pro.defaultLockedDifficulty, 'pro');
  assert.equal(DRIVER_PROFILES.pro.defaultTeamRadio, false);
});

test('parseProfileId accepts pro and safely falls back to junior', () => {
  assert.equal(parseProfileId('pro'), 'pro');
  assert.equal(parseProfileId('junior'), 'junior');
  assert.equal(parseProfileId(null), 'junior');
  assert.equal(parseProfileId('unknown'), 'junior');
  assert.equal(PROFILE_LIST.length, 2);
});
