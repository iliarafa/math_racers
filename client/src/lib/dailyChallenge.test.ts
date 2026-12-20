import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAILY_RACE_LENGTH,
  countDailyCompletions,
  dailyChallengeForDate,
  generateDailyQuestions,
  mergeDailyCompletion,
  sanitizeDailyCompletions,
} from './dailyChallenge.ts';

test('dailyChallengeForDate is deterministic and never repeats circuits or ops on adjacent days', () => {
  const a = dailyChallengeForDate('2026-12-08');
  const a2 = dailyChallengeForDate('2026-12-08');
  assert.deepEqual(a, a2);
  assert.equal(a.laps, DAILY_RACE_LENGTH);

  const days = Array.from({ length: 23 }, (_, i) => {
    const day = String(i + 1).padStart(2, '0');
    return dailyChallengeForDate(`2026-12-${day}`);
  });
  // Over 23 consecutive days, every single 2026 circuit appears exactly once!
  const circuits = new Set(days.map((d) => d.circuitId));
  assert.equal(circuits.size, 23);

  for (let i = 1; i < days.length; i++) {
    assert.notEqual(days[i].circuitId, days[i - 1].circuitId);
    assert.notEqual(days[i].operation, days[i - 1].operation);
  }
});

test('generateDailyQuestions returns the exact same 20 questions for the same date and difficulty', () => {
  const q1 = generateDailyQuestions('2026-12-08', 'medium');
  const q2 = generateDailyQuestions('2026-12-08', 'medium');
  assert.equal(q1.length, DAILY_RACE_LENGTH);
  assert.deepEqual(q1.map((q) => q.display), q2.map((q) => q.display));
  assert.deepEqual(q1.map((q) => q.answer), q2.map((q) => q.answer));

  const proQs = generateDailyQuestions('2026-12-08', 'pro');
  assert.equal(proQs.length, DAILY_RACE_LENGTH);
  assert.notDeepEqual(proQs.map((q) => q.display), q1.map((q) => q.display));
});

test('mergeDailyCompletion keeps the higher score on replay and sanitizeDailyCompletions drops junk', () => {
  const first = {
    date: '2026-12-08',
    circuitId: 'monza',
    operation: 'Multiplication',
    score: 4200,
    timeMs: 38000,
    mistakes: 1,
    beatBot: true,
    difficulty: 'medium' as const,
    at: 1000,
  };
  const r1 = mergeDailyCompletion({}, first);
  assert.equal(r1.isFirstToday, true);
  assert.equal(r1.isBestToday, true);
  assert.equal(countDailyCompletions(r1.completions), 1);

  const worse = { ...first, score: 3900 };
  const r2 = mergeDailyCompletion(r1.completions, worse);
  assert.equal(r2.isFirstToday, false);
  assert.equal(r2.isBestToday, false);
  assert.equal(r2.completions['2026-12-08'].score, 4200);

  const better = { ...first, score: 5100 };
  const r3 = mergeDailyCompletion(r1.completions, better);
  assert.equal(r3.isBestToday, true);
  assert.equal(r3.completions['2026-12-08'].score, 5100);

  const sanitized = sanitizeDailyCompletions({
    '2026-12-08': better,
    badKey: better,
    '2026-12-09': { score: 'nope' },
  });
  assert.deepEqual(Object.keys(sanitized), ['2026-12-08']);
});
