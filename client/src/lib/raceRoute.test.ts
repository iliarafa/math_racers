import test from 'node:test';
import assert from 'node:assert/strict';
import { SEASON_CALENDAR } from './seasonCalendar';
import { raceRoute } from './raceRoute';

test('every selectable circuit has a closed route with room for both markers', () => {
  for (const { circuitId } of SEASON_CALENDAR) {
    const route = raceRoute(circuitId);
    assert.ok(route, circuitId);
    const [left, top, w, h] = route.viewBox.split(' ').map(Number);
    const margin = route.unit * 13;
    assert.ok(route.length > 0 && route.unit > 0);
    const start = route.at(0), end = route.at(1);
    assert.ok(Math.hypot(start.x - end.x, start.y - end.y) < 0.01);
    for (let i = 0; i <= 100; i++) {
      const { x, y } = route.at(i / 100);
      assert.ok(x >= left + margin && x <= left + w - margin, circuitId);
      assert.ok(y >= top + margin && y <= top + h - margin, circuitId);
    }
  }
  assert.equal(raceRoute('unknown'), null);
});

test('a long race only reaches the flag on the final lap', () => {
  const route = raceRoute('china')!;
  assert.deepEqual(route.at(-1), route.at(0));
  assert.deepEqual(route.at(1.1), route.at(1));
  assert.notDeepEqual(route.at(20 / 40), route.at(0));
  assert.notDeepEqual(route.at(20 / 100), route.at(40 / 100));
});
