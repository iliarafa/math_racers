import assert from 'node:assert/strict';
import test from 'node:test';
import { answerRow, chaseFrame, START_CAMERA } from './laneRacerCamera';
import { overheadTrackSize } from './laneRacerHud';

const cruising = { carX: 0, speedKmh: 120, flashAlpha: 0, flashColor: null };

test('overhead view fits a short landscape road, including the full car after a correct answer', () => {
  for (const [w, h] of [[568, 127], [568, 244], [844, 314], [932, 354], [390, 654], [1280, 540]]) {
    const { width, height } = overheadTrackSize(w, h);
    assert.equal(height, h);
    assert.ok(width <= w && width > 0);
    const halfCar = Math.round(width * 0.6 / 3 * 0.4);
    assert.ok(height * 0.82 + halfCar * 1.14 < h);
  }
});

test('chase eases to the same speed and lane framing across refresh rates', () => {
  const drive = (fps: number) => {
    let frame = START_CAMERA;
    for (let i = 0; i < fps; ++i) {
      frame = chaseFrame(frame, { ...cruising, carX: 2.4, speedKmh: 340 }, 2, 1 / fps, false);
    }
    return frame;
  };
  const a = drive(30);
  const b = drive(120);
  assert.ok(Math.abs(a.fov - b.fov) < 1e-8);
  assert.ok(Math.abs(a.x - b.x) < 1e-8);
  assert.ok(a.x > 0 && a.x < 1);
  assert.ok(a.fov > 53.9 && a.fov <= 54);
  assert.deepEqual(chaseFrame(START_CAMERA, cruising, 2, 1 / 60, false), START_CAMERA);
});

test('a sudden double switch cannot leave the car behind in portrait', () => {
  const aspect = 393 / 659;
  for (const reduced of [false, true]) {
    const frame = chaseFrame({ ...START_CAMERA, x: -2.4 }, { ...cruising, carX: 2.4 }, aspect, 1 / 60, reduced);
    const halfView = 5.75 * aspect * Math.tan(frame.fov * Math.PI / 360);
    assert.ok(Math.abs(frame.x - 2.4) + 1.1 < halfView);
  }
});

test('acceleration and braking give opposite impulses, disabled with reduced motion', () => {
  const hit = { ...cruising, flashColor: 'green' as const, flashAlpha: 1 };
  assert.ok(chaseFrame(START_CAMERA, hit, 2, 1 / 60, false).z > START_CAMERA.z);
  assert.ok(chaseFrame(START_CAMERA, { ...hit, flashColor: 'red' }, 2, 1 / 60, false).z < START_CAMERA.z);
  assert.deepEqual(chaseFrame(START_CAMERA, { ...hit, speedKmh: 340, carX: -2.4 }, 2, 1 / 60, true), START_CAMERA);
});

test('all three answer faces fit without overlap from spawn to collision', () => {
  for (const [width, height] of [[320, 500], [393, 659], [568, 244], [844, 314], [932, 354], [900, 1758], [1280, 627]]) {
    for (const px of [8, 20, 60, 100, 250]) {
      for (const x of [-2.4, 0, 2.4]) {
        const { board, center, gap } = answerRow(width, height, px, x);
        assert.ok(board >= 70);
        assert.ok(gap > board);
        assert.ok(Math.abs(center) + gap + board / 2 < width / 2);
      }
    }
  }
});
