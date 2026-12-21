import assert from 'node:assert/strict';
import test from 'node:test';
import { CIRCUIT_SETTINGS, circuitSetting } from '../components/lane-racer/atmosphere';
import { SEASON_CALENDAR } from './seasonCalendar';

test('each season circuit has an explicit Chase Cam setting', () => {
  for (const { circuitId } of SEASON_CALENDAR) {
    const setting = CIRCUIT_SETTINGS[circuitId];
    assert.ok(setting, `Missing scenery for ${circuitId}`);
    assert.equal(circuitSetting(circuitId), setting);
    for (const color of [setting.accent, setting.ground, ...Object.values(setting.sky)]) {
      assert.match(color, /^#[0-9a-f]{6}$/i);
    }
    if (setting.night) assert.ok(setting.floodlit);
  }
});

test('a new circuit without artwork still has daylight and a usable backdrop', () => {
  const fallback = circuitSetting('future-round');
  assert.equal(fallback.night, false);
  assert.equal(fallback.landscape, 'hills');
});
