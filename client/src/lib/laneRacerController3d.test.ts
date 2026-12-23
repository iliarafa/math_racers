import assert from 'node:assert/strict';
import test from 'node:test';
import { LaneRacerController3D } from './laneRacerController3d';

function race() {
  return new LaneRacerController3D({
    onCorrect() {}, onWrong() {}, onMiss: () => assert.fail('missed the answer row'), onFinished() {},
  }, 58);
}

test('pausing mid-switch freezes Chase Cam and ignores steering until resume', () => {
  const car = race();
  car.spawnTokens(7, [4, 9]);
  car.moveLeft();
  car.tick(0.04);
  const { carX, worldScrollZ } = car.renderState;
  const rowZ = car.renderState.tokens[0].z;
  assert.ok(carX < 0 && carX > -2.4);

  car.pause();
  car.moveRight();
  for (let i = 0; i < 300; i++) car.tick(1 / 60);
  assert.equal(car.renderState.carX, carX);
  assert.equal(car.renderState.worldScrollZ, worldScrollZ);
  assert.equal(car.renderState.tokens[0].z, rowZ);
  assert.equal(car.needsTokens(), false);

  car.resume();
  car.tick(1 / 60);
  assert.ok(car.renderState.carX < carX && car.renderState.carX > -2.4);
  assert.ok(car.renderState.tokens[0].z > rowZ);
});

// Drive through the shuffled row with normal controls and a fixed frame time.
function answer(car: LaneRacerController3D, correct = true) {
  car.spawnTokens(7, [4, 9]);
  const lane = car.renderState.tokens.find(token => token.isCorrect === correct)!.lane;
  const moves = lane - car.renderState.carLane;
  for (let i = 0; i < Math.abs(moves); i++) {
    if (moves < 0) car.moveLeft();
    else car.moveRight();
  }
  let frames = 0;
  while (!car.needsTokens() && frames < 300) {
    car.tick(1 / 60);
    frames++;
  }
  assert.ok(car.needsTokens());
  return frames;
}

test('Chase Cam keeps earned speed through all three Adaptive promotions', () => {
  const car = race();
  let lastFrames = Infinity;
  for (const next of ['easy', 'medium', 'hard'] as const) {
    for (let i = 0; i < 3; i++) {
      const before = car.renderState.speedKmh;
      const frames = answer(car);
      assert.ok(frames < lastFrames, 'the next row must actually arrive sooner');
      assert.ok(car.renderState.speedKmh > before);
      lastFrames = frames;
    }
    const earned = car.renderState.speedKmh;
    car.setPaceDifficulty(next);
    car.setPaceDifficulty(next); // React sync after the spawn boundary
    assert.equal(car.renderState.speedKmh, earned);
  }
  assert.ok(answer(car, false) < lastFrames);
  const slowed = car.renderState.speedKmh;
  assert.ok(slowed > 120);
  const slowFrames = answer(car);
  assert.ok(answer(car) < slowFrames);
});

test('reapplying the current pace cannot wipe a streak; speed still has a cap and floor', () => {
  const car = race();
  for (let i = 0; i < 25; i++) answer(car);
  assert.equal(car.renderState.speedKmh, 340);
  car.setPaceDifficulty('beginner');
  assert.equal(car.renderState.speedKmh, 340);
  answer(car, false);
  assert.ok(car.renderState.speedKmh < 340);
  answer(car, false);
  assert.equal(car.renderState.speedKmh, 120);
});
