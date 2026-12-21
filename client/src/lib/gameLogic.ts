import { useState, useEffect } from 'react';
import type { Difficulty, Question } from '@shared/mathEngine';
import { compareLocalBest, sanitizeLocalBests, type LocalBestEntry, type LocalBests } from './localBests';
import { evaluateMilestones, sanitizeTrophies, upgradeTrophy, type Trophy, type TrophyUpgrade } from './trophies';
import { EMPTY_STREAK, advanceDailyStreak, localDayString, sanitizeDailyStreak, type DailyStreak, type StreakAdvance } from './dailyStreak';
import { countMastered, ingestSession, sanitizeFactStats, type FactRow, type FactStats, type IngestOutcome } from './factMastery';
import {
  countDailyCompletions,
  mergeDailyCompletion,
  sanitizeDailyCompletions,
  type DailyCompletion,
  type DailyCompletions,
} from './dailyChallenge';
import { computeChampionship } from './championship';
import {
  getActiveProfileId,
  getActiveProfileSpec,
  setActiveProfileId,
  subscribeActiveProfile,
  type ProfileId,
} from './driverProfiles';

export type { Difficulty, Question, DynamicDifficultyState } from '@shared/mathEngine';
export {
  initDynamicDifficulty,
  updateDynamicDifficulty,
  getHarderDifficulty,
  getEasierDifficulty,
  getExpectedTime,
  calculateEnergyHarvest,
  generateQuestion,
} from '@shared/mathEngine';

export type Operation = '+' | '-' | 'x' | '÷' | 'var';

export interface Driver {
  id: string;
  name: string;
  difficulty: Difficulty;
  label: string;
}

export interface CircuitPaths {
  s1: string;
  s2: string;
  s3: string;
}

export interface Circuit {
  id: string;
  name: string;
  type: string;
  description: string;
  mapUrl: string;
  paths: CircuitPaths;
}

export interface LapEntry {
  time: number;
  trackName: string;
  timestamp: number;
  series?: string;  // 'karting' | 'f3' | 'f2' | 'f1' - optional for backwards compatibility
}

export interface GameState {
  coins: number;
  unlockedItems: string[];
  equippedLivery: string;
  equippedTires: string;
  /** Correct answers in a row inside the current race; see `dailyStreak` for days. */
  streak: number;
  totalLaps: number;
  careerPoints: number;
  racesWon: number;
  /** Persistent achievement ids (e.g. Free Practice purple lap). */
  earnedBadges: string[];

  soundEnabled: boolean;
  /** The team radio's answer reveal (lib/answerReveal.ts); switched in the Garage, on by default. */
  teamRadioEnabled: boolean;
  simMode: boolean;
  powerUpsEnabled: boolean;
  personalBests: { [circuitId: string]: number };
  lapHistory: LapEntry[];
  playerName: string;
  playerId: string;
  /** Local leaderboard tier, keyed by localBestKey(). Higher score wins. */
  localBests: LocalBests;
  /** Trophy cabinet: one per Grand Prix weekend raced (lib/trophies.ts). */
  trophies: Trophy[];
  /** Consecutive days with a finished session (lib/dailyStreak.ts). */
  dailyStreak: DailyStreak;
  /** Per-fact response statistics (lib/factMastery.ts). */
  factStats: FactStats;
  /** Completed Daily Grand Prix days (lib/dailyChallenge.ts). */
  dailyCompletions: DailyCompletions;
  /** Trophy and badge ids earned but not yet viewed on the trophies page. */
  unseenRewards: string[];
}

export { BADGE_EVERYTHING_IS_PURPLE } from './trophies';

export const TEAM_COLORS = [
  { id: 'ferrari', name: 'Scuderia Racing', hex: '#ff2800' },
  { id: 'mclaren', name: 'Papaya Racing', hex: '#ff8000' },
  { id: 'redbull', name: 'Red Bulls', hex: '#0600ef' },
  { id: 'mercedes', name: 'Silver Arrows Racing', hex: '#00d2be' },
];

export const RACE_LENGTH = 20;
export const GRAND_PRIX_PRACTICE_LENGTH = 30;

export const SIM_LAP_COUNTS: { [circuitId: string]: number } = {
  suzuka: 53,
  monaco: 78,
  spa: 44,
  silverstone: 52,
  monza: 53,
  melbourne: 58,
  china: 56,
  bahrain: 57,
  canada: 70,
  miami: 57,
  barcelona: 66,
  austria: 70,
  hungary: 70,
  zandvoort: 72,
  madrid: 57,
  baku: 51,
  malaysia: 56,
  singapore: 62,
  austin: 56,
  mexico: 71,
  brazil: 71,
  lasvegas: 50,
  qatar: 57,
  abudhabi: 58,
};

export const getRaceLength = (circuitId: string, simMode: boolean): number => {
  if (simMode && SIM_LAP_COUNTS[circuitId]) {
    return SIM_LAP_COUNTS[circuitId];
  }
  return RACE_LENGTH;
};

export const DRIVERS: Driver[] = [
  { id: "karting", name: "Karting", difficulty: "beginner", label: "Karting" },
  { id: "f3", name: "F3", difficulty: "easy", label: "Formula 3" },
  { id: "f2", name: "F2", difficulty: "medium", label: "Formula 2" },
  { id: "f1", name: "F1", difficulty: "hard", label: "Formula 1" },
  { id: "pro", name: "Pro", difficulty: "pro", label: "Pro" },
];

/** Parse a stored difficulty string; unknown values fall back to beginner. */
export function parseDifficulty(v: string | null | undefined): Difficulty | null {
  if (v === 'beginner' || v === 'easy' || v === 'medium' || v === 'hard' || v === 'pro') return v;
  return null;
}

/** Solo setup: Adaptive (live) vs Locked (fixed series for the race). GP is always adaptive. */
export type DifficultyMode = 'adaptive' | 'locked';

/**
 * Difficulty prefs bound to a pair of localStorage keys.
 *
 * Each game keeps its own namespace on purpose — picking a level in Lane Racer must not
 * move Free Practice's. One implementation, several namespaces.
 */
export function createDifficultyPrefs(modeKey: string, lockedKey: string) {
  return {
    loadMode(): DifficultyMode {
      try {
        return localStorage.getItem(modeKey) === 'locked' ? 'locked' : 'adaptive';
      } catch {
        return 'adaptive';
      }
    },
    loadLocked(): Difficulty {
      try {
        return parseDifficulty(localStorage.getItem(lockedKey)) ?? 'beginner';
      } catch { /* ignore */ }
      return 'beginner';
    },
    save(mode: DifficultyMode, locked: Difficulty) {
      try {
        localStorage.setItem(modeKey, mode);
        localStorage.setItem(lockedKey, locked);
      } catch { /* ignore */ }
    },
  };
}

/** Free Practice / Grand Prix / Multiplayer namespace (follows the active driver profile). */
export function loadDifficultyMode(): DifficultyMode {
  const profile = getActiveProfileSpec();
  try {
    const raw = localStorage.getItem(profile.difficultyModeKey);
    if (raw === 'locked' || raw === 'adaptive') return raw;
  } catch { /* ignore */ }
  return profile.defaultDifficultyMode;
}

export function loadLockedDifficulty(): Difficulty {
  const profile = getActiveProfileSpec();
  try {
    return parseDifficulty(localStorage.getItem(profile.lockedDifficultyKey)) ?? profile.defaultLockedDifficulty;
  } catch { /* ignore */ }
  return profile.defaultLockedDifficulty;
}

export function saveDifficultyPrefs(mode: DifficultyMode, locked: Difficulty) {
  const profile = getActiveProfileSpec();
  try {
    localStorage.setItem(profile.difficultyModeKey, mode);
    localStorage.setItem(profile.lockedDifficultyKey, locked);
  } catch { /* ignore */ }
}

export function driverForDifficulty(difficulty: Difficulty): Driver {
  return DRIVERS.find(d => d.difficulty === difficulty) ?? DRIVERS[0];
}

/** Series colours for the in-race HUD's level readout (setup rows render plain white). */
export const LOCKED_LEVEL_COLORS: Record<Difficulty, string> = {
  beginner: '#00e5ff', // Karting — electric blue
  easy: '#ec4899',     // F3 — magenta; readable on both the light race HUD and the dark setup drums (was #000000)
  medium: '#38bdf8',   // F2 — light blue
  hard: '#ef4444',     // F1 — red
  pro: '#f59e0b',      // Pro — amber (distinct from F1 red)
};

export interface DifficultyDrumOption {
  id: string;
  label: string;
  mode: DifficultyMode;
  locked: Difficulty | null;
}

/**
 * The setup drum: Adaptive first, then one entry per series.
 *
 * Derived from DRIVERS rather than hand-listed so the two can't drift apart. The
 * underlying state is still the mode/locked pair — this is only how it's presented.
 */
export const DIFFICULTY_DRUM_OPTIONS: DifficultyDrumOption[] = [
  { id: 'adaptive', label: 'Adaptive', mode: 'adaptive', locked: null },
  ...DRIVERS.map((d) => ({
    id: d.id,
    label: d.name,
    mode: 'locked' as const,
    locked: d.difficulty,
  })),
];

/** Maps the stored mode/locked pair onto a drum index. */
export function difficultyDrumIndex(mode: DifficultyMode, locked: Difficulty): number {
  if (mode !== 'locked') return 0;
  const i = DIFFICULTY_DRUM_OPTIONS.findIndex((o) => o.mode === 'locked' && o.locked === locked);
  return i >= 0 ? i : 1;
}

export const POSITION_POINTS: Record<number, number> = {
  1: 25, 2: 18, 3: 15, 4: 12, 5: 10, 6: 8, 7: 6, 8: 4, 9: 2, 10: 1
};


export const CIRCUITS: Circuit[] = [
  {
    id: "spa",
    name: "SPA",
    type: "Addition",
    description: "The Longest Lap",
    mapUrl: "",
    paths: {
      s1: "M 90 120 L 50 135 L 40 125 Q 60 110 80 100 L 200 30 L 220 30",
      s2: "M 220 30 L 230 40 Q 260 50 260 80 L 230 100 L 270 120",
      s3: "M 270 120 Q 180 150 110 130 L 100 125 L 90 120"
    }
  },
  {
    id: "monaco",
    name: "MONACO",
    type: "Subtraction",
    description: "Street Circuit",
    mapUrl: "",
    paths: {
      s1: "M 40 125 L 80 120 L 90 105 Q 120 70 160 50 L 200 40",
      s2: "M 200 40 L 220 55 L 240 55 L 235 65 L 240 80 Q 200 100 150 100 L 140 105",
      s3: "M 140 105 L 110 100 L 90 105 L 70 105 Q 40 105 40 120 L 40 125"
    }
  },
  {
    id: "monza",
    name: "MONZA",
    type: "Multiplication",
    description: "The Temple of Speed",
    mapUrl: "",
    paths: {
      s1: "M 200 130 L 70 130 L 60 120 L 50 130 Q 30 130 30 90 Q 30 60 80 50 L 90 45",
      s2: "M 90 45 L 100 50 L 120 45 Q 140 20 150 45 L 160 85 L 170 95 L 180 85",
      s3: "M 180 85 L 250 85 Q 290 85 290 110 Q 290 130 250 130 L 200 130"
    }
  },
  {
    id: "suzuka",
    name: "SUZUKA",
    type: "Division",
    description: "Figure-8 Track",
    mapUrl: "",
    paths: {
      s1: "M 250 125 L 180 125 Q 160 125 155 105 Q 150 85 180 75 Q 210 65 210 45 Q 210 25 180 25 L 140 25 L 120 35",
      s2: "M 120 35 L 110 55 Q 100 85 70 85 L 50 85 Q 20 85 20 60 L 20 50 Q 20 20 50 20 L 100 20 L 130 30 L 160 35",
      s3: "M 160 35 L 190 35 L 250 35 Q 280 35 280 80 Q 280 125 250 125"
    }
  },
  {
    id: "silverstone",
    name: "SILVERSTONE",
    type: "Variables",
    description: "Home of F1",
    mapUrl: "",
    paths: {
      s1: "M 145 25 L 190 15 Q 210 15 215 35 L 200 70 L 180 100 Q 170 120 145 125 L 135 120 L 125 130 Q 110 145 90 145 L 70 145 Q 50 145 50 125 L 55 115 L 80 60 L 85 50 Q 95 35 75 35",
      s2: "M 75 35 Q 55 35 55 65 Q 55 95 80 95 L 100 95 L 120 70 L 140 25 Q 150 5 170 5 L 200 5 Q 225 5 230 25 L 230 40 Q 230 60 250 65 L 265 60 Q 285 55 285 85 L 285 115",
      s3: "M 285 115 Q 285 140 255 140 L 220 140 L 200 115 L 190 125 L 175 125 Q 155 125 150 105 L 145 25"
    }
  },
  {
    id: "canada",
    name: "CANADA",
    type: "Addition",
    description: "Circuit Gilles-Villeneuve",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "miami",
    name: "MIAMI",
    type: "Multiplication",
    description: "Miami International Autodrome",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "barcelona",
    name: "BARCELONA",
    type: "Variables",
    description: "Circuit de Barcelona-Catalunya",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "austria",
    name: "AUSTRIA",
    type: "Variables",
    description: "Red Bull Ring, Spielberg",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "hungary",
    name: "HUNGARY",
    type: "Variables",
    description: "Hungaroring, Mogyoród",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "zandvoort",
    name: "ZANDVOORT",
    type: "Variables",
    description: "Circuit Zandvoort, Netherlands",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "madrid",
    name: "MADRID",
    type: "Variables",
    description: "Circuito IFEMA Madrid, Madring",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "baku",
    name: "BAKU",
    type: "Variables",
    description: "Baku City Circuit, Azerbaijan",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "malaysia",
    name: "MALAYSIA",
    type: "Variables",
    description: "Sepang International Circuit, Malaysia",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "singapore",
    name: "SINGAPORE",
    type: "Variables",
    description: "Marina Bay Street Circuit, Singapore",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "austin",
    name: "AUSTIN",
    type: "Variables",
    description: "Circuit of the Americas, Austin",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "mexico",
    name: "MEXICO CITY",
    type: "Variables",
    description: "Autódromo Hermanos Rodríguez, Mexico City",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "brazil",
    name: "SÃO PAULO",
    type: "Variables",
    description: "Interlagos Circuit, São Paulo",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "lasvegas",
    name: "LAS VEGAS",
    type: "Variables",
    description: "Las Vegas Strip Circuit, Las Vegas",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "qatar",
    name: "QATAR",
    type: "Variables",
    description: "Lusail International Circuit, Lusail",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "abudhabi",
    name: "ABU DHABI",
    type: "Variables",
    description: "Yas Marina Circuit, Yas Island",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "melbourne",
    name: "MELBOURNE",
    type: "Addition",
    description: "Albert Park Circuit, Melbourne",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  },
  {
    id: "china",
    name: "SHANGHAI",
    type: "Multiplication",
    description: "Shanghai International Circuit, Shanghai",
    mapUrl: "",
    paths: { s1: "", s2: "", s3: "" }
  }
];

const INITIAL_STATE: GameState = {
  coins: 0,
  unlockedItems: ['red-livery', 'hard-tires'],
  equippedLivery: 'red-livery',
  equippedTires: 'hard-tires',
  streak: 0,
  totalLaps: 0,
  careerPoints: 0,
  racesWon: 0,
  earnedBadges: [],

  soundEnabled: true,
  teamRadioEnabled: true,
  simMode: false,
  powerUpsEnabled: true,
  personalBests: {},
  lapHistory: [],
  playerName: '',
  playerId: '',
  localBests: {},
  trophies: [],
  dailyStreak: EMPTY_STREAK,
  factStats: {},
  dailyCompletions: {},
  unseenRewards: [],
};

function initialStateForActiveProfile(): GameState {
  const spec = getActiveProfileSpec();
  return {
    ...INITIAL_STATE,
    teamRadioEnabled: spec.defaultTeamRadio,
  };
}

/** Maths type, persisted under its own key rather than in the GameState blob. */
const SETUP_OPERATION_KEY = 'setupOperation';
const FP_CIRCUIT_KEY = 'freePracticeCircuitId';

const OPERATIONS = ['Addition', 'Subtraction', 'Multiplication', 'Division', 'Variables'];

export function loadSetupOperation(): string {
  try {
    const stored = localStorage.getItem(SETUP_OPERATION_KEY);
    if (stored && OPERATIONS.includes(stored)) return stored;
  } catch { /* ignore */ }
  return 'Addition';
}

export function saveSetupOperation(operation: string) {
  try {
    localStorage.setItem(SETUP_OPERATION_KEY, operation);
  } catch { /* ignore */ }
}

export function loadFreePracticeCircuitId(fallback: string): string {
  try {
    const stored = localStorage.getItem(FP_CIRCUIT_KEY);
    if (stored && SIM_LAP_COUNTS[stored]) return stored;
  } catch { /* ignore */ }
  return fallback;
}

export function saveFreePracticeCircuitId(circuitId: string) {
  try {
    localStorage.setItem(FP_CIRCUIT_KEY, circuitId);
  } catch { /* ignore */ }
}

export const SHOP_ITEMS = [
  { id: 'red-livery', name: 'Scuderia Red', type: 'livery', cost: 0, color: 'bg-red-600' },
  { id: 'blue-livery', name: 'Racing Blue', type: 'livery', cost: 100, color: 'bg-blue-600' },
  { id: 'orange-livery', name: 'Papaya Orange', type: 'livery', cost: 200, color: 'bg-orange-500' },
  { id: 'silver-livery', name: 'Silver Arrow', type: 'livery', cost: 300, color: 'bg-slate-400' },
  { id: 'hard-tires', name: 'Hard Tires (White)', type: 'tires', cost: 0, color: 'border-white' },
  { id: 'medium-tires', name: 'Medium Tires (Yellow)', type: 'tires', cost: 150, color: 'border-yellow-400' },
  { id: 'soft-tires', name: 'Soft Tires (Red)', type: 'tires', cost: 250, color: 'border-red-600' },
];

const getSessionLapTimes = (): number[] => {
  try {
    const saved = sessionStorage.getItem('f1-session-lap-times');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

const saveSessionLapTimes = (times: number[]) => {
  try {
    sessionStorage.setItem('f1-session-lap-times', JSON.stringify(times));
  } catch {
    // Silent fail
  }
};

function currentStateStorageKey(): string {
  return getActiveProfileSpec().stateStorageKey;
}

function newPlayerId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2) + Date.now().toString(36);
}

/** Build a GameState from a saved blob, filling defaults and sanitizing. */
function parseGameState(parsed: Record<string, any>): GameState {
  const defaultTeamRadio = getActiveProfileSpec().defaultTeamRadio;
  return {
    coins: parsed.coins ?? 0,
    unlockedItems: parsed.unlockedItems ?? ['red-livery', 'hard-tires'],
    equippedLivery: parsed.equippedLivery ?? 'red-livery',
    equippedTires: parsed.equippedTires ?? 'hard-tires',
    streak: parsed.streak ?? 0,
    totalLaps: parsed.totalLaps ?? 0,
    careerPoints: parsed.careerPoints ?? 0,
    racesWon: parsed.racesWon ?? 0,
    earnedBadges: Array.isArray(parsed.earnedBadges) ? parsed.earnedBadges.filter((b: unknown) => typeof b === 'string') : [],

    soundEnabled: parsed.soundEnabled ?? true,
    teamRadioEnabled: parsed.teamRadioEnabled ?? defaultTeamRadio,
    simMode: parsed.simMode ?? false,
    powerUpsEnabled: parsed.powerUpsEnabled ?? true,
    personalBests: parsed.personalBests ?? {},
    lapHistory: parsed.lapHistory ?? [],
    playerName: parsed.playerName ?? '',
    playerId: typeof parsed.playerId === 'string' ? parsed.playerId : '',
    localBests: sanitizeLocalBests(parsed.localBests),
    trophies: sanitizeTrophies(parsed.trophies),
    dailyStreak: sanitizeDailyStreak(parsed.dailyStreak),
    factStats: sanitizeFactStats(parsed.factStats),
    dailyCompletions: sanitizeDailyCompletions(parsed.dailyCompletions),
    unseenRewards: Array.isArray(parsed.unseenRewards) ? parsed.unseenRewards.filter((id: unknown) => typeof id === 'string') : [],
  };
}

/*
 * The saved blob is the source of truth. Every useGameState instance (each
 * page, plus MenuMusic in App.tsx) reads it fresh before mutating and writes
 * it back synchronously, so a long-lived instance can never overwrite what a
 * page saved after it mounted. `cached` only stands in when the disk cannot
 * be read or refuses writes.
 */
let cached: GameState | null = null;
let cachedKey: string | null = null;
let diskUnreliable = false;
const listeners = new Set<(state: GameState) => void>();

export function loadGameState(): GameState {
  const key = currentStateStorageKey();
  if (diskUnreliable && cached && cachedKey === key) return cached;
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      cached = parseGameState(JSON.parse(saved));
      cachedKey = key;
      return cached;
    }
  } catch (error) {
    console.error('Failed to load saved state:', error);
    if (cached && cachedKey === key) return cached;
  }
  return initialStateForActiveProfile();
}

/** Persist and broadcast; fills in a missing player id. Returns what was saved. */
export function saveGameState(state: GameState): GameState {
  const key = currentStateStorageKey();
  const next = state.playerId ? state : { ...state, playerId: newPlayerId() };
  cached = next;
  cachedKey = key;
  try {
    localStorage.setItem(key, JSON.stringify(next));
    diskUnreliable = false;
  } catch (error) {
    diskUnreliable = true;
    console.error('Failed to save state:', error);
  }
  listeners.forEach((listener) => listener(next));
  return next;
}

/** Switch drivers without changing the device's current sound setting. */
export function switchDriverProfile(id: ProfileId): GameState {
  const { soundEnabled } = loadGameState();
  cached = null;
  cachedKey = null;
  diskUnreliable = false;
  setActiveProfileId(id);
  const next = loadGameState();
  if (next.soundEnabled !== soundEnabled) {
    return saveGameState({ ...next, soundEnabled });
  }
  listeners.forEach((listener) => listener(next));
  return next;
}

/** Apply `fn` to the saved state and persist the result. Returns what was saved. */
export function mutateGameState(fn: (state: GameState) => GameState): GameState {
  return saveGameState(fn(loadGameState()));
}

/** Called after every save; returns the unsubscribe function. */
export function subscribeGameState(listener: (state: GameState) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Wipe all progress for the active driver profile and tell every mounted instance. */
export function resetGameState(): void {
  const key = currentStateStorageKey();
  cached = null;
  cachedKey = null;
  diskUnreliable = false;
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.error('Failed to reset data:', error);
  }
  listeners.forEach((listener) => listener(initialStateForActiveProfile()));
}

// ── Rewards: trophies, daily streak, mastery, badges ───────────────
// Pure state transitions; the hook wraps each one in `mutate`.

function addUnseen(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

export function applyWeekendTrophy(state: GameState, incoming: Trophy): { state: GameState; status: TrophyUpgrade['status'] } {
  const existing = state.trophies.find((t) => t.id === incoming.id);
  const { trophy, status } = upgradeTrophy(existing, incoming);
  if (status === 'unchanged') return { state, status };
  const trophies = existing
    ? state.trophies.map((t) => (t.id === trophy.id ? trophy : t))
    : [...state.trophies, trophy];
  return { state: { ...state, trophies, unseenRewards: addUnseen(state.unseenRewards, trophy.id) }, status };
}

/** What counting today's session did to the streak, plus the badges it settled. */
export type StreakTouch = Omit<StreakAdvance, 'next'> & { streak: DailyStreak; badges: string[] };

export function applyDailyStreak(
  state: GameState,
  today: string = localDayString(),
): { state: GameState } & Omit<StreakAdvance, 'next'> {
  const { next, change, saved, pitStopEarned } = advanceDailyStreak(state.dailyStreak, today);
  return { state: change === 'same' ? state : { ...state, dailyStreak: next }, change, saved, pitStopEarned };
}

export function applyFactResults(state: GameState, rows: readonly FactRow[], now: number = Date.now()): { state: GameState } & Omit<IngestOutcome, 'stats'> {
  const { stats, improved, newlyMastered } = ingestSession(state.factStats, rows, now);
  return { state: { ...state, factStats: stats }, improved, newlyMastered };
}

export function applyBadge(state: GameState, id: string): { state: GameState; newlyEarned: boolean } {
  if (state.earnedBadges.includes(id)) return { state, newlyEarned: false };
  return {
    state: { ...state, earnedBadges: [...state.earnedBadges, id], unseenRewards: addUnseen(state.unseenRewards, id) },
    newlyEarned: true,
  };
}

/**
 * What the session just did, for the badges that cannot be read from the saved state.
 * `superlicence` comes from `hasSuperlicence()` at the call site — the licence lives in its own
 * localStorage keys, and importing it here would make an import cycle.
 */
export type MilestoneSession = {
  allPurpleRaceDay?: boolean;
  superlicence?: boolean;
  proWin?: boolean;
};

/**
 * Award every milestone badge the state has reached. Everything but the `session` flags is read
 * from the state itself, so any mode that saves progress can settle them. Newly earned ids come
 * back in BADGES order. Omitting a flag never revokes a badge already held — `evaluateMilestones`
 * only ever adds ids that are not in `earnedBadges`.
 */
export function applyMilestones(state: GameState, session: MilestoneSession = {}): { state: GameState; badges: string[] } {
  const championship = computeChampionship(state.trophies, state.playerName);
  const badges = evaluateMilestones({
    totalLaps: state.totalLaps,
    racesWon: state.racesWon,
    dailyStreak: state.dailyStreak.count,
    factsMastered: countMastered(state.factStats),
    allPurpleRaceDay: session.allPurpleRaceDay === true,
    superlicence: session.superlicence === true,
    dailyCompletions: countDailyCompletions(state.dailyCompletions),
    regionalCupsWon: championship.cupsWon,
    completedSeason: championship.completedSeason,
    proWin: session.proWin === true,
  }, state.earnedBadges);
  let next = state;
  for (const id of badges) next = applyBadge(next, id).state;
  return { state: next, badges };
}

export function applyRewardsSeen(state: GameState): GameState {
  return state.unseenRewards.length === 0 ? state : { ...state, unseenRewards: [] };
}

export function useGameState() {
  const [sessionLapTimes, setSessionLapTimes] = useState<number[]>(getSessionLapTimes);
  const [state, setState] = useState<GameState>(loadGameState);
  const [activeProfile, setActiveProfile] = useState<ProfileId>(getActiveProfileId);

  // Follow saves made by any other instance (another page, MenuMusic) and profile switches.
  useEffect(() => subscribeGameState(setState), []);
  useEffect(() => subscribeActiveProfile(setActiveProfile), []);

  // A fresh install has no player id until something is saved; make one now
  // so a leaderboard submission never goes out with an empty id.
  useEffect(() => {
    if (!state.playerId) setState(mutateGameState((s) => s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync session lap times from sessionStorage on mount (for cross-component sharing)
  useEffect(() => {
    setSessionLapTimes(getSessionLapTimes());
  }, []);

  /** Every change goes through the saved blob; see mutateGameState. */
  const mutate = (fn: (prev: GameState) => GameState): GameState => {
    const next = mutateGameState(fn);
    setState(next);
    return next;
  };

  const addCoins = (amount: number) => {
    mutate(prev => ({ ...prev, coins: prev.coins + amount }));
  };

  const incrementStreak = () => {
    mutate(prev => ({ ...prev, streak: prev.streak + 1 }));
  };

  const resetStreak = () => {
    mutate(prev => ({ ...prev, streak: 0 }));
  };

  const buyItem = (itemId: string, cost: number) => {
    let bought = false;
    mutate(prev => {
      if (prev.coins < cost || prev.unlockedItems.includes(itemId)) return prev;
      bought = true;
      return {
        ...prev,
        coins: prev.coins - cost,
        unlockedItems: [...prev.unlockedItems, itemId]
      };
    });
    return bought;
  };

  const equipItem = (itemId: string, type: 'livery' | 'tires') => {
    mutate(prev => prev.unlockedItems.includes(itemId)
      ? { ...prev, [type === 'livery' ? 'equippedLivery' : 'equippedTires']: itemId }
      : prev);
  };

  const toggleSound = () => {
    mutate(prev => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const toggleTeamRadio = () => {
    mutate(prev => ({ ...prev, teamRadioEnabled: !prev.teamRadioEnabled }));
  };

  const toggleSimMode = () => {
    mutate(prev => ({ ...prev, simMode: !prev.simMode }));
  };

  const togglePowerUps = () => {
    mutate(prev => ({ ...prev, powerUpsEnabled: !prev.powerUpsEnabled }));
  };

  const incrementLaps = () => {
    mutate(prev => ({ ...prev, totalLaps: prev.totalLaps + 1 }));
  };

  const addCareerPoints = (points: number) => {
    mutate(prev => ({ ...prev, careerPoints: prev.careerPoints + points }));
  };

  const incrementRacesWon = () => {
    mutate(prev => ({ ...prev, racesWon: prev.racesWon + 1 }));
  };

  /** Returns true only when the badge was newly earned. */
  const earnBadge = (id: string): boolean => {
    let newlyEarned = false;
    mutate(prev => {
      const result = applyBadge(prev, id);
      newlyEarned = result.newlyEarned;
      return result.state;
    });
    return newlyEarned;
  };

  const awardWeekendTrophy = (trophy: Trophy): TrophyUpgrade['status'] => {
    let status: TrophyUpgrade['status'] = 'unchanged';
    mutate(prev => {
      const result = applyWeekendTrophy(prev, trophy);
      status = result.status;
      return result.state;
    });
    return status;
  };

  /**
   * Counts today once and settles any milestone badge the saved state has reached, so a streak
   * kept up in Driving School, Lane Racer or Multiplayer earns its badge too. Returns how the
   * streak moved (and any pit stop spent or earned), its new value and the newly earned badge ids.
   */
  const touchDailyStreak = (): StreakTouch => {
    let counted: Omit<StreakAdvance, 'next'> = { change: 'same', saved: [], pitStopEarned: false };
    let badges: string[] = [];
    const next = mutate(prev => {
      const result = applyDailyStreak(prev);
      counted = { change: result.change, saved: result.saved, pitStopEarned: result.pitStopEarned };
      const settled = applyMilestones(result.state);
      badges = settled.badges;
      return settled.state;
    });
    return { ...counted, streak: next.dailyStreak, badges };
  };

  /** Award the milestone badges reached by the saved state plus this session; returns the new ids. */
  const settleMilestones = (session: MilestoneSession = {}): string[] => {
    let badges: string[] = [];
    mutate(prev => {
      const settled = applyMilestones(prev, session);
      badges = settled.badges;
      return settled.state;
    });
    return badges;
  };

  const ingestFactResults = (rows: readonly FactRow[]): Omit<IngestOutcome, 'stats'> => {
    let outcome: Omit<IngestOutcome, 'stats'> = { improved: [], newlyMastered: [] };
    mutate(prev => {
      const result = applyFactResults(prev, rows);
      outcome = { improved: result.improved, newlyMastered: result.newlyMastered };
      return result.state;
    });
    return outcome;
  };

  const markRewardsSeen = () => {
    mutate(applyRewardsSeen);
  };

  const updatePersonalBest = (circuitId: string, time: number, difficulty?: Difficulty) => {
    mutate(prev => {
      const key = difficulty ? `${circuitId}:${difficulty}` : circuitId;
      const currentBest = prev.personalBests[key];
      if (!currentBest || time < currentBest) {
        return {
          ...prev,
          personalBests: { ...prev.personalBests, [key]: time }
        };
      }
      return prev;
    });
  };

  /**
   * Local leaderboard tier. Returns the best on file before this call and
   * whether the new entry replaced it.
   */
  const recordLocalBest = (key: string, entry: LocalBestEntry): { previous: LocalBestEntry | null; isNew: boolean } => {
    const previous = loadGameState().localBests[key] ?? null;
    const isNew = compareLocalBest(previous ?? undefined, entry);
    if (isNew) {
      mutate(prev => ({ ...prev, localBests: { ...prev.localBests, [key]: entry } }));
    }
    return { previous, isNew };
  };

  const recordDailyCompletion = (completion: DailyCompletion): { isFirstToday: boolean; isBestToday: boolean } => {
    let meta = { isFirstToday: false, isBestToday: false };
    mutate(prev => {
      const merged = mergeDailyCompletion(prev.dailyCompletions, completion);
      meta = { isFirstToday: merged.isFirstToday, isBestToday: merged.isBestToday };
      return { ...prev, dailyCompletions: merged.completions };
    });
    return meta;
  };

  const switchProfile = (id: ProfileId) => {
    const next = switchDriverProfile(id);
    setState(next);
    setActiveProfile(id);
  };

  const resetAllData = () => {
    resetGameState();
    try {
      sessionStorage.removeItem('f1-session-lap-times');
    } catch (error) {
      console.error('Failed to reset session data:', error);
    }
    setState(initialStateForActiveProfile());
    setSessionLapTimes([]);
  };

  const recordLapTime = (time: number, trackName?: string, series?: string) => {
    const newTimes = [...sessionLapTimes, time].sort((a, b) => a - b).slice(0, 10);
    setSessionLapTimes(newTimes);
    saveSessionLapTimes(newTimes);

    if (trackName) {
      const newLapEntry: LapEntry = {
        time,
        trackName,
        timestamp: Date.now(),
        series
      };
      mutate(prev => ({
        ...prev,
        lapHistory: [newLapEntry, ...prev.lapHistory].slice(0, 100)
      }));
    }
  };

  const getTopLapTimes = (count: number = 3) => {
    return getSessionLapTimes().slice(0, count);
  };

  const setPlayerName = (name: string) => {
    mutate(prev => ({ ...prev, playerName: name }));
  };

  const getLapHistory = (count: number = 20): LapEntry[] => {
    return state.lapHistory.slice(0, count);
  };

  return {
    state,
    activeProfile,
    switchProfile,
    sessionLapTimes,
    addCoins,
    incrementStreak,
    resetStreak,
    buyItem,
    equipItem,

    toggleSound,
    toggleTeamRadio,
    toggleSimMode,
    togglePowerUps,
    incrementLaps,
    addCareerPoints,
    incrementRacesWon,
    earnBadge,
    awardWeekendTrophy,
    touchDailyStreak,
    settleMilestones,
    ingestFactResults,
    markRewardsSeen,
    updatePersonalBest,
    recordLocalBest,
    recordDailyCompletion,
    resetAllData,
    recordLapTime,
    getTopLapTimes,
    getLapHistory,
    setPlayerName
  };
}

// Get AERO zones based on race length and sim mode
// Normal mode: 2 zones (at 25% and 65%)
// Realism mode: 5 zones evenly distributed (at 15%, 30%, 50%, 70%, 85%)
export function getAeroZones(raceLength: number, simMode: boolean): number[] {
  if (simMode) {
    // 5 zones evenly distributed
    return [0.15, 0.30, 0.50, 0.70, 0.85].map(p => Math.floor(raceLength * p));
  }
  // Normal: 2 zones
  return [0.25, 0.65].map(p => Math.floor(raceLength * p));
}

// Check if current progress is within an AERO zone
// Each zone lasts for 3 questions
export function isInAeroZone(progress: number, zones: number[], zoneWindow: number = 3): boolean {
  return zones.some(zone => progress >= zone && progress < zone + zoneWindow);
}

// Get the current zone start position (if in a zone)
export function getCurrentAeroZone(progress: number, zones: number[], zoneWindow: number = 3): number | undefined {
  return zones.find(zone => progress >= zone && progress < zone + zoneWindow);
}

// AERO zones for one single-player session. Power-ups are Grand Prix only, so any other
// session gets none and AERO can never become available there, whatever key is pressed.
// Practice sessions: one zone per 10 laps, evenly spaced. Races: getAeroZones.
export function getSessionAeroZones(
  raceLength: number,
  { powerUpsEnabled, practice, simMode }: { powerUpsEnabled: boolean; practice: boolean; simMode: boolean },
): number[] {
  if (!powerUpsEnabled) return [];
  if (practice) {
    const count = Math.floor(raceLength / 10);
    const spacing = raceLength / (count + 1);
    return Array.from({ length: count }, (_, i) => Math.floor(spacing * (i + 1)));
  }
  return getAeroZones(raceLength, simMode);
}

export function generateWrongAnswers(correctAnswer: number, count: number): number[] {
  const results: number[] = [];
  const maxRange = correctAnswer <= 5 ? 3 : correctAnswer <= 20 ? 5 : Math.min(Math.ceil(correctAnswer * 0.3), 20);

  for (let i = 0; i < count; i++) {
    let attempts = 0;
    let wrong: number;
    do {
      const offset = Math.floor(Math.random() * maxRange) + 1;
      wrong = correctAnswer + (Math.random() < 0.5 ? offset : -offset);
      if (wrong < 1) wrong = correctAnswer + offset;
      attempts++;
    } while ((wrong === correctAnswer || results.includes(wrong) || wrong < 1) && attempts < 20);
    results.push(wrong);
  }
  return results;
}

// Calculate composite PST score
// score = (lapCount / timeInSeconds) * (correctAnswers / lapCount) * difficultyMultiplier * 1000
export function calculatePSTScore(
  totalTimeMs: number,
  mistakes: number,
  difficultyAchieved: Difficulty,
  lapCount: number = 57
): number {
  if (totalTimeMs <= 0 || lapCount <= 0) return 0;
  const timeInSeconds = totalTimeMs / 1000;
  const correctAnswers = Math.max(0, lapCount - mistakes);
  const difficultyMultipliers: Record<Difficulty, number> = {
    beginner: 1.0,
    easy: 1.5,
    medium: 2.0,
    hard: 3.0,
    pro: 4.0,
  };
  const multiplier = difficultyMultipliers[difficultyAchieved] ?? 1.0;
  const score = (lapCount / timeInSeconds) * (correctAnswers / lapCount) * multiplier * 1000;
  return Math.min(Math.round(score), 100000);
}

// Calculate Grand Prix score: Race Day result via the shared formula, x1.25 if pole.
export function calculateGPScore(
  totalTimeMs: number,
  mistakes: number,
  difficultyAchieved: Difficulty,
  raceLength: number,
  polePosition: boolean
): number {
  if (totalTimeMs <= 0 || raceLength <= 0) return 0;
  const timeInSeconds = totalTimeMs / 1000;
  const correctAnswers = Math.max(0, raceLength - mistakes);
  const difficultyMultipliers: Record<Difficulty, number> = {
    beginner: 1.0,
    easy: 1.5,
    medium: 2.0,
    hard: 3.0,
    pro: 4.0,
  };
  const multiplier = difficultyMultipliers[difficultyAchieved] ?? 1.0;
  let score = (raceLength / timeInSeconds) * (correctAnswers / raceLength) * multiplier * 1000;
  if (polePosition) score *= 1.25;
  return Math.min(Math.round(score), 100000);
}

// Calculate Lane Racer score (same formula as PST)
export function calculateLaneRacerScore(
  totalTimeMs: number,
  correctCount: number,
  raceLength: number,
  difficultyAchieved: Difficulty
): number {
  if (totalTimeMs <= 0 || raceLength <= 0) return 0;
  const timeInSeconds = totalTimeMs / 1000;
  const difficultyMultipliers: Record<Difficulty, number> = {
    beginner: 1.0,
    easy: 1.5,
    medium: 2.0,
    hard: 3.0,
    pro: 4.0,
  };
  const multiplier = difficultyMultipliers[difficultyAchieved] ?? 1.0;
  const score = (raceLength / timeInSeconds) * (correctCount / raceLength) * multiplier * 1000;
  return Math.min(Math.round(score), 100000);
}

// --- Rival pacing (Lane Racer "sense of racing") -------------------------
// Deterministic per-question bot time (no randomness/complexity) used only to
// pace the on-screen rival marker. Mirrors the base + operation modifier used
// in calculateBotTime so the rival feels consistent with the difficulty.
export function estimateBotQuestionMs(difficulty: Difficulty, operation: string): number {
  const base: Record<Difficulty, number> = {
    beginner: 2500,
    easy: 3500,
    medium: 4500,
    hard: 6000,
    pro: 5800,
  };
  const opMod: Record<string, number> = {
    Addition: 0.85,
    Subtraction: 0.95,
    Multiplication: 1.15,
    Division: 1.20,
    Variables: 1.25,
  };
  return Math.round(base[difficulty] * (opMod[operation] ?? 1.0));
}

export function estimateRivalRaceTimeMs(
  raceLength: number,
  difficulty: Difficulty,
  operation: string,
): number {
  return raceLength * estimateBotQuestionMs(difficulty, operation);
}

export function rivalProgress(elapsedMs: number, rivalTargetMs: number): number {
  if (rivalTargetMs <= 0) return 0;
  return Math.max(0, Math.min(1, elapsedMs / rivalTargetMs));
}

// 1 (ahead/tied) or 2 (behind) relative to the rival.
export function rivalPosition(playerProgress: number, rivalProg: number): 1 | 2 {
  return playerProgress >= rivalProg ? 1 : 2;
}
