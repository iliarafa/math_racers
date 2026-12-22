import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateQuestion, getExpectedTime, updateDynamicDifficulty, initDynamicDifficulty } from '../../../shared/mathEngine.ts';
import { mulberry32 } from './dailyChallenge.ts';

test('Pro mode generates crisp adult mental arithmetic with clean positive integer answers', () => {
  const ops = ['Addition', 'Subtraction', 'Multiplication', 'Division', 'Variables'] as const;
  const rng = mulberry32(42);
  for (const op of ops) {
    let sawAdult = false;
    for (let i = 0; i < 40; i++) {
      const q = generateQuestion('spa', 'pro', false, 0, undefined, op, rng);
      assert.equal(Number.isInteger(q.answer), true, `${op} answer is integer: ${q.display} = ${q.answer}`);
      assert.ok(q.answer > 0, `${op} answer is positive: ${q.display} = ${q.answer}`);
      assert.ok(q.botTime > 0);
      if (op === 'Addition' && q.answer >= 90) sawAdult = true;
      if (op === 'Subtraction' && (q.num1 ?? 0) >= 70) sawAdult = true;
      if (op === 'Multiplication' && q.answer >= 100) sawAdult = true;
      if (op === 'Division' && (q.num1 ?? 0) >= 80) sawAdult = true;
      if (op === 'Variables' && /\dx\s*[+−]|\d\(x\s*\+/.test(q.display)) sawAdult = true;
      // Keep Pro fast & flow-state (not 3-digit × 2-digit or 500-minus-300 pencil math)
      assert.ok(q.answer <= 300, `${op} stays in snappy mental-math range: ${q.display} = ${q.answer}`);
    }
    assert.equal(sawAdult, true, `${op} produces adult-grade mental math`);
  }
});

test('Pro Variables equations actually solve to their reported integer answer', () => {
  const rng = mulberry32(1337);
  for (let i = 0; i < 50; i++) {
    const q = generateQuestion('silverstone', 'pro', false, 0, undefined, 'Variables', rng);
    const x = q.answer;
    const addMatch = /^(\d+)x \+ (\d+) = (\d+)$/.exec(q.display);
    const subMatch = /^(\d+)x − (\d+) = (\d+)$/.exec(q.display);
    const parenMatch = /^(\d+)\(x \+ (\d+)\) = (\d+)$/.exec(q.display);
    if (addMatch) {
      assert.equal(Number(addMatch[1]) * x + Number(addMatch[2]), Number(addMatch[3]), q.display);
    } else if (subMatch) {
      assert.equal(Number(subMatch[1]) * x - Number(subMatch[2]), Number(subMatch[3]), q.display);
    } else if (parenMatch) {
      assert.equal(Number(parenMatch[1]) * (x + Number(parenMatch[2])), Number(parenMatch[3]), q.display);
    } else {
      assert.fail(`Unexpected Pro variable display: ${q.display}`);
    }
  }
});

test('Kid F1 (hard) stays kid-sized even with wet + overtake boost, and Adaptive never promotes to Pro', () => {
  const rng = mulberry32(99);
  for (let i = 0; i < 40; i++) {
    const q = generateQuestion('spa', 'hard', true, 0.5, undefined, 'Addition', rng);
    assert.ok((q.num1 ?? 0) <= 50 && (q.num2 ?? 0) <= 50, `hard boosted stayed <=50: ${q.display}`);
  }
  let state = initDynamicDifficulty('hard');
  for (let i = 0; i < 10; i++) {
    state = updateDynamicDifficulty(state, true, 500, 'Addition', false, 'hard');
  }
  assert.equal(state.currentDifficulty, 'hard');
  assert.ok(getExpectedTime('pro', 'Variables') > getExpectedTime('pro', 'Addition'));
});
