import type { Difficulty } from "./mathEngine";

/** One snapshot for the host's setup, the waiting room and the countdown. */
export interface MultiplayerSetup {
  circuitId: string;
  operation: string;
  difficultyMode: "adaptive" | "locked";
  lockedDifficulty: Difficulty;
  powerUpsEnabled: boolean;
  raceLength: number;
}

export const DNF_TIME = 999999;

export interface MultiplayerResult {
  winnerId: string;
  hostFinishTime: number;
  guestFinishTime: number;
  hostMistakes: number;
  guestMistakes: number;
}
