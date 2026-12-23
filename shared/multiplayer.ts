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
export const ROOM_PING_MS = 6000;
export const ROOM_TIMEOUT_MS = ROOM_PING_MS * 3;

export interface MultiplayerResult {
  winnerId: string | null;
  hostFinishTime: number;
  guestFinishTime: number;
  hostMistakes: number;
  guestMistakes: number;
}

/** A classified driver always beats a retirement, even with more mistakes. */
export function multiplayerWinner(host: { time: number; mistakes: number }, guest: { time: number; mistakes: number }) {
  if (host.time === DNF_TIME) return guest.time === DNF_TIME ? null : "guest";
  if (guest.time === DNF_TIME) return "host";
  if (host.mistakes !== guest.mistakes) return host.mistakes < guest.mistakes ? "host" : "guest";
  return host.time <= guest.time ? "host" : "guest";
}
