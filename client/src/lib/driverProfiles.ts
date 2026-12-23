import type { Difficulty } from '@shared/mathEngine';

/**
 * Driver profiles: keeps a child's progress ("Junior") and an adult/parent's
 * progress ("Pro") completely isolated on a shared device.
 *
 * `junior` uses the original `f1-math-racer-state` key so every existing player's
 * trophies, streak, fact mastery and local bests migrate with zero data loss.
 */

export type ProfileId = 'junior' | 'pro';

/** Resolve at read/write time: setup helpers outlive a switch in the Garage. */
export function profileKey(legacyKey: string, id: ProfileId = getActiveProfileId()): string {
  return id === 'junior' ? legacyKey : `${legacyKey}:${id}`;
}

// Only these local preferences and records belong to a career. Never clear
// the entire origin: it also holds purchases and the other driver's progress.
const CAREER_KEYS = [
  'difficultyMode', 'lockedDifficulty', 'setupOperation', 'freePracticeCircuitId',
  'freePracticeLaps', 'lastSelectedDriverId', 'quickRaceIntroSeen',
  'multiplayerRating', 'quickRaceLaps', 'quickRaceOperation', 'quickRaceDifficultyMode', 'quickRaceLockedDifficulty',
  'laneRacerDifficultyMode', 'laneRacerLockedDifficulty', 'lastSelectedTeam', 'laneRacerRenderer',
  'drivingSchoolHighestCleared', 'reactionBestMs', 'laneRacerP1Win',
] as const;

export function resetProfileExtras(): void {
  const id = getActiveProfileId();
  try {
    for (const key of CAREER_KEYS) localStorage.removeItem(profileKey(key, id));
    // Missing means a pre-celebration install. A reset career is explicitly armed.
    localStorage.setItem(profileKey('superlicenceCelebrated', id), '0');
  } catch { /* storage unavailable */ }
  try {
    sessionStorage.removeItem(profileKey('f1-session-lap-times', id));
  } catch { /* storage unavailable */ }
}

export interface DriverProfileSpec {
  id: ProfileId;
  defaultLabel: string;
  tagline: string;
  accentColor: string;
  isAdult: boolean;
  stateStorageKey: string;
  difficultyModeKey: string;
  lockedDifficultyKey: string;
  defaultDifficultyMode: 'adaptive' | 'locked';
  defaultLockedDifficulty: Difficulty;
  defaultTeamRadio: boolean;
}

export const DRIVER_PROFILES: Record<ProfileId, DriverProfileSpec> = {
  junior: {
    id: 'junior',
    defaultLabel: 'Junior',
    tagline: 'Karting to F1 · Ages 6+',
    accentColor: '#e10600',
    isAdult: false,
    stateStorageKey: 'f1-math-racer-state',
    difficultyModeKey: 'difficultyMode',
    lockedDifficultyKey: 'lockedDifficulty',
    defaultDifficultyMode: 'adaptive',
    defaultLockedDifficulty: 'beginner',
    defaultTeamRadio: true,
  },
  pro: {
    id: 'pro',
    defaultLabel: 'Pro',
    tagline: 'Parent & Adult · Hard Mental Maths',
    accentColor: '#f59e0b',
    isAdult: true,
    stateStorageKey: profileKey('f1-math-racer-state', 'pro'),
    difficultyModeKey: profileKey('difficultyMode', 'pro'),
    lockedDifficultyKey: profileKey('lockedDifficulty', 'pro'),
    defaultDifficultyMode: 'locked',
    defaultLockedDifficulty: 'pro',
    defaultTeamRadio: false,
  },
};

export const PROFILE_LIST: readonly DriverProfileSpec[] = [DRIVER_PROFILES.junior, DRIVER_PROFILES.pro];

const ACTIVE_PROFILE_KEY = 'f1-math-racer-active-profile';

export function parseProfileId(raw: unknown): ProfileId {
  return raw === 'pro' ? 'pro' : 'junior';
}

const profileListeners = new Set<(id: ProfileId) => void>();

// Another tab can choose a different driver while this one is racing. Its
// persisted selection is for the next launch, not this tab's next answer.
let current: { storage: Storage; id: ProfileId } | undefined;

export function getActiveProfileId(): ProfileId {
  try {
    if (current?.storage !== localStorage) {
      current = { storage: localStorage, id: parseProfileId(localStorage.getItem(ACTIVE_PROFILE_KEY)) };
    }
    return current.id;
  } catch {
    return 'junior';
  }
}

export function getActiveProfileSpec(): DriverProfileSpec {
  return DRIVER_PROFILES[getActiveProfileId()];
}

export function setActiveProfileId(id: ProfileId): ProfileId {
  const valid = parseProfileId(id);
  try {
    localStorage.setItem(ACTIVE_PROFILE_KEY, valid);
    current = { storage: localStorage, id: valid };
  } catch {
    // Never report a switch if subsequent writes would still target the old driver.
    return getActiveProfileId();
  }
  profileListeners.forEach((fn) => fn(valid));
  return valid;
}

export function subscribeActiveProfile(listener: (id: ProfileId) => void): () => void {
  profileListeners.add(listener);
  return () => {
    profileListeners.delete(listener);
  };
}
