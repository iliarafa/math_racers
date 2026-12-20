import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateGPScore, calculateLaneRacerScore, calculatePSTScore } from './gameLogic.ts';

const TIME_MS = 100_000;
const LAPS = 100;
const MISTAKES = 0;

test('Adult Pro scores higher than F1 for the same pace (4.0x vs 3.0x multiplier)', () => {
  const f1 = calculatePSTScore(TIME_MS, MISTAKES, 'hard', LAPS);
  const pro = calculatePSTScore(TIME_MS, MISTAKES, 'pro', LAPS);
  assert.equal(f1, 3000);
  assert.equal(pro, 4000);
});

test('GP Pro scores higher than F1 without pole', () => {
  const f1 = calculateGPScore(TIME_MS, MISTAKES, 'hard', 72, false);
  const pro = calculateGPScore(TIME_MS, MISTAKES, 'pro', 72, false);
  assert.ok(pro > f1);
  assert.equal(pro, Math.round((f1 / 3) * 4));
});

test('pole still multiplies GP score by 1.25', () => {
  const base = calculateGPScore(TIME_MS, MISTAKES, 'hard', 72, false);
  const pole = calculateGPScore(TIME_MS, MISTAKES, 'hard', 72, true);
  assert.equal(pole, Math.min(Math.round(base * 1.25), 100000));
});

test('Lane Racer Pro rewards adult math above F1', () => {
  assert.equal(calculateLaneRacerScore(TIME_MS, LAPS, LAPS, 'hard'), 3000);
  assert.equal(calculateLaneRacerScore(TIME_MS, LAPS, LAPS, 'pro'), 4000);
});
