import { generateQuestion, type Difficulty, type Question } from '@shared/mathEngine';
import { SEASON_CALENDAR } from './seasonCalendar';

/**
 * Daily Grand Prix: a self-running, date-seeded 20-lap challenge that rotates
 * cleanly across all 23 circuits of the 2026 season with zero backend upkeep.
 * Everyone racing on the same calendar date + difficulty faces the exact same
 * track, operation, and 20-question sequence.
 */

export const DAILY_RACE_LENGTH = 20;

const DAILY_OPERATIONS = ['Addition', 'Subtraction', 'Multiplication', 'Division', 'Variables'] as const;

export type DailyOperation = (typeof DAILY_OPERATIONS)[number];

export interface DailyChallenge {
  /** Local calendar date YYYY-MM-DD. */
  date: string;
  round: number;
  circuitId: string;
  name: string;
  circuitName: string;
  country: string;
  operation: DailyOperation;
  laps: number;
  seed: number;
}

export interface DailyCompletion {
  date: string;
  circuitId: string;
  operation: string;
  score: number;
  timeMs: number;
  mistakes: number;
  beatBot: boolean;
  difficulty: Difficulty;
  at: number;
}

export type DailyCompletions = Record<string, DailyCompletion>;

/** FNV-1a 32-bit hash for stable string seeding across runtimes. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 deterministic PRNG returning values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole days since 2026-01-01 for a YYYY-MM-DD date string (falls back to hash if malformed). */
function dayIndex(dateStr: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return hashString(dateStr);
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const epoch = Date.UTC(2026, 0, 1);
  return Math.floor((utc - epoch) / 86_400_000);
}

/**
 * Deterministic Daily Grand Prix for a local calendar day (`YYYY-MM-DD`).
 * Uses coprime strides (7 mod 23 for circuits, 2 mod 5 for operations) so
 * consecutive days never repeat the same circuit or operation back-to-back.
 */
export function dailyChallengeForDate(dateStr: string): DailyChallenge {
  const idx = dayIndex(dateStr);
  const n = SEASON_CALENDAR.length; // 23 (prime)
  const circuitIdx = (((idx * 7) % n) + n) % n;
  const opIdx = (((idx * 2 + Math.floor(idx / n)) % DAILY_OPERATIONS.length) + DAILY_OPERATIONS.length) % DAILY_OPERATIONS.length;
  const row = SEASON_CALENDAR[circuitIdx];
  const operation = DAILY_OPERATIONS[opIdx];
  const seed = hashString(`daily-gp:${dateStr}:${row.circuitId}:${operation}`);
  return {
    date: dateStr,
    round: row.round,
    circuitId: row.circuitId,
    name: row.name,
    circuitName: row.circuitName,
    country: row.country,
    operation,
    laps: DAILY_RACE_LENGTH,
    seed,
  };
}

/** Deterministic 20-question sequence for today's Daily Grand Prix at a given difficulty. */
export function generateDailyQuestions(dateStr: string, difficulty: Difficulty): Question[] {
  const challenge = dailyChallengeForDate(dateStr);
  const rng = mulberry32(hashString(`${challenge.seed}:${difficulty}`));
  const questions: Question[] = [];
  let prev: string | undefined;
  for (let i = 0; i < challenge.laps; i++) {
    const q = generateQuestion(challenge.circuitId, difficulty, false, 0, prev, challenge.operation, rng);
    questions.push(q);
    prev = q.display;
  }
  return questions;
}

const VALID_DIFFICULTIES = new Set<string>(['beginner', 'easy', 'medium', 'hard', 'pro']);

export function sanitizeDailyCompletions(raw: unknown): DailyCompletions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: DailyCompletions = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    if (
      typeof v.circuitId === 'string' &&
      typeof v.operation === 'string' &&
      typeof v.score === 'number' && Number.isFinite(v.score) &&
      typeof v.timeMs === 'number' && Number.isFinite(v.timeMs) &&
      typeof v.mistakes === 'number' && Number.isFinite(v.mistakes) &&
      typeof v.beatBot === 'boolean' &&
      typeof v.difficulty === 'string' && VALID_DIFFICULTIES.has(v.difficulty) &&
      typeof v.at === 'number' && Number.isFinite(v.at)
    ) {
      out[key] = {
        date: key,
        circuitId: v.circuitId,
        operation: v.operation,
        score: v.score,
        timeMs: v.timeMs,
        mistakes: v.mistakes,
        beatBot: v.beatBot,
        difficulty: v.difficulty as Difficulty,
        at: v.at,
      };
    }
  }
  return out;
}

/** Record a completion, keeping the strictly higher score if re-raced on the same day. */
export function mergeDailyCompletion(
  existing: DailyCompletions,
  incoming: DailyCompletion,
): { completions: DailyCompletions; isFirstToday: boolean; isBestToday: boolean } {
  const prev = existing[incoming.date];
  if (!prev) {
    return {
      completions: { ...existing, [incoming.date]: incoming },
      isFirstToday: true,
      isBestToday: true,
    };
  }
  if (incoming.score > prev.score) {
    return {
      completions: { ...existing, [incoming.date]: incoming },
      isFirstToday: false,
      isBestToday: true,
    };
  }
  return { completions: existing, isFirstToday: false, isBestToday: false };
}

export function countDailyCompletions(completions: DailyCompletions): number {
  return Object.keys(completions).length;
}
