import { Capacitor } from '@capacitor/core';
import { DRIVING_SCHOOL_STAGES, loadHighestClearedStage } from '@/lib/drivingSchool';
import { PROFILE_LIST, profileKey, type ProfileId } from './driverProfiles';

/**
 * Driving School licence path: flashcards → reaction test → lane racer.
 * All three done (`hasSuperlicence`) earns the Superlicence — the school's trophy, awarded as a
 * badge in the cabinet. It unlocks nothing: every mode, the Grand Prix included, is always open.
 */

/** Best reaction time must beat this to pass the licence step. */
export const REACTION_LICENCE_MS = 400;

const REACTION_BEST_KEY = 'reactionBestMs';
const LANE_RACER_WIN_KEY = 'laneRacerP1Win';

export function loadReactionBestMs(id?: ProfileId): number | null {
  try {
    const raw = localStorage.getItem(profileKey(REACTION_BEST_KEY, id));
    if (!raw) return null;
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** Record a valid (non-jumpstart) reaction time; keeps the minimum. Returns the new best. */
export function saveReactionTimeMs(ms: number): number {
  const rounded = Math.round(ms);
  const prev = loadReactionBestMs();
  const best = prev === null ? rounded : Math.min(prev, rounded);
  try {
    localStorage.setItem(profileKey(REACTION_BEST_KEY), String(best));
  } catch {
    /* ignore */
  }
  return best;
}

export function hasLaneRacerWin(id?: ProfileId): boolean {
  try {
    return localStorage.getItem(profileKey(LANE_RACER_WIN_KEY, id)) === '1';
  } catch {
    return false;
  }
}

export function saveLaneRacerWin(): void {
  try {
    localStorage.setItem(profileKey(LANE_RACER_WIN_KEY), '1');
  } catch {
    /* ignore */
  }
}

export type LicenceStatus = {
  flashcards: boolean;
  reaction: boolean;
  laneRacer: boolean;
  complete: boolean;
};

export function getLicenceStatus(id?: ProfileId): LicenceStatus {
  const flashcards = loadHighestClearedStage(id) >= DRIVING_SCHOOL_STAGES.length;
  const best = loadReactionBestMs(id);
  const reaction = best !== null && best < REACTION_LICENCE_MS;
  const laneRacer = hasLaneRacerWin(id);
  return { flashcards, reaction, laneRacer, complete: flashcards && reaction && laneRacer };
}

export function hasSuperlicence(): boolean {
  return getLicenceStatus().complete;
}

/**
 * One-time "Superlicence granted" celebration (SuperlicenceSplash).
 * Values: unset = never initialised, '0' = armed (not yet shown), '1' = shown.
 */
const CELEBRATED_KEY = 'superlicenceCelebrated';

/**
 * Run once at app boot, before any page renders. On the first launch with this feature a
 * player who already holds the licence is marked as shown, so nobody gets a retroactive
 * splash; everyone else is armed. Later launches leave the value alone, so a licence
 * completed in a previous session still celebrates on the next Hub visit.
 */
export function initSuperlicenceCelebration(): void {
  // A driver can switch, graduate, and close the app before ever booting as
  // that driver. Arm both now so that graduation still celebrates next launch.
  for (const { id } of PROFILE_LIST) {
    try {
      const key = profileKey(CELEBRATED_KEY, id);
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, getLicenceStatus(id).complete ? '1' : '0');
      }
    } catch { /* ignore */ }
  }
}

export function shouldCelebrateSuperlicence(): boolean {
  try {
    return hasSuperlicence() && localStorage.getItem(profileKey(CELEBRATED_KEY)) !== '1';
  } catch {
    return false;
  }
}

export function markSuperlicenceCelebrated(): void {
  try {
    localStorage.setItem(profileKey(CELEBRATED_KEY), '1');
  } catch {
    /* ignore */
  }
}

/**
 * Dev-only bypass so a Grand Prix phase can be reviewed on the Vite dev server without racing
 * the weekend in order (practice → qualifying → race). It has nothing to do with the licence —
 * the Grand Prix itself is open to everyone. Never true in a built bundle, so the shipped app
 * keeps the phase order. Note the Capacitor app also serves from a `localhost` origin, which is
 * why a hostname check is not used here.
 */
export function grandPrixDevBypass(): boolean {
  return Boolean(import.meta.env.DEV) && !Capacitor.isNativePlatform();
}
