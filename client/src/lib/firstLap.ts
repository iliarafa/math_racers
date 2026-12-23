import type { Sector } from "./raceHud";

// Practice the race controls without a time limit or a scored session.
export const FIRST_LAP_TARGET = 3;
const questions = [
  [7, 5], [8, 6], [9, 7], [6, 5], [8, 5],
  [4, 5], [7, 8], [6, 6], [9, 5], [9, 9],
].map(([a, b]) => ({ display: `${a} + ${b}`, answer: a + b }));

export interface DemoLap {
  index: number;
  player: Sector[];
  bot: Sector[];
  attempts: number;
}

export function startFirstLap(previous?: DemoLap): DemoLap {
  // On a loss the missed sum is still current. A replay always starts on a fresh one.
  const index = previous ? (previous.index + Number(previous.attempts > 0)) % questions.length : 0;
  return { index, player: [], bot: [], attempts: 0 };
}

export function firstLapQuestion(lap: DemoLap) {
  return questions[lap.index];
}

export function firstLapFinished(lap: DemoLap) {
  return lap.player.length === FIRST_LAP_TARGET || lap.bot.length === FIRST_LAP_TARGET;
}

export function answerFirstLap(lap: DemoLap, input: string): DemoLap {
  if (firstLapFinished(lap) || !/^\d+$/.test(input)) return lap;
  // Keep the same sum for a retry, as in Quick Race. A miss advances the demo bot.
  if (Number(input) !== firstLapQuestion(lap).answer) {
    return { ...lap, attempts: lap.attempts + 1, bot: [...lap.bot, { sectorColor: "green" }] };
  }
  return {
    ...lap,
    index: (lap.index + 1) % questions.length,
    player: [...lap.player, { sectorColor: lap.attempts ? "red" : "green" }],
    attempts: 0,
  };
}
