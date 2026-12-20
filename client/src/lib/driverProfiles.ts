import type { Difficulty } from '@shared/mathEngine';

/**
 * Driver profiles: keeps a child's progress ("Junior") and an adult/parent's
 * progress ("Pro") completely isolated on a shared device.
 *
 * `junior` uses the original `f1-math-racer-state` key so every existing player's
 * trophies, streak, fact mastery and local bests migrate with zero data loss.
 */

export type ProfileId = 'junior' | 'pro';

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
    stateStorageKey: 'f1-math-racer-state:pro',
    difficultyModeKey: 'difficultyMode:pro',
    lockedDifficultyKey: 'lockedDifficulty:pro',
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

export function getActiveProfileId(): ProfileId {
  try {
    return parseProfileId(localStorage.getItem(ACTIVE_PROFILE_KEY));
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
  } catch {
    /* ignore storage failures */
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
