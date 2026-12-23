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

export const CODE_LENGTH = 6;
export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const MATCH_WAIT_MS = 60_000;

export type Seat = "host" | "guest";
export type Entry =
  | { kind: "host"; setup: MultiplayerSetup }
  | { kind: "join"; code: string }
  | { kind: "find"; skill: number };

export type RaceAction =
  | { type: "setup"; setup: MultiplayerSetup }
  | { type: "ready"; ready: boolean }
  | { type: "start" | "again" | "aero" | "overtake" }
  | { type: "answer"; id: number; value: number };

export type MultiplayerSector = { sectorColor: "purple" | "green" | "yellow" | "red"; isBonus?: boolean };
export type Timing = { sectors: MultiplayerSector[]; mistakes: number; finish: number | null };

export interface RoomState {
  type: "room";
  seat: Seat;
  code: string | null;
  name: string;
  rival: string;
  rivalLeft: boolean;
  setup: MultiplayerSetup;
  ready: boolean;
  again: boolean;
  active: boolean;
}

export interface RaceState {
  type: "race";
  mine: Timing;
  rival: Timing;
  question: { id: number; display: string } | null;
  elapsed: number;
  level: Difficulty;
  retry: boolean;
  energy: number;
  boostMs: number;
  aero: "available" | "active" | "off";
  acknowledged?: boolean;
  grade?: { correct: boolean; penalty: number };
  result: MultiplayerResult | null;
}

export type MultiplayerEvent = RoomState | RaceState
  | { type: "ping" | "queued" }
  | { type: "lights"; lit: number }
  | { type: "error"; message: string; fatal: boolean };
