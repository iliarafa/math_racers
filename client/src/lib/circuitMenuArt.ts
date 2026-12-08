import { CIRCUITS } from '@/lib/gameLogic';
import { ALL_WEEKENDS } from '@/lib/grandPrixWeekends';

export interface CircuitMenuArt {
  /** Setup-card track artwork (full-colour stripped map for all 23 rounds). */
  image: string;
  flag: string;
  /**
   * `false` when `image` is full-colour setup art (sector ribbon, start line)
   * that must NOT be inverted on the card.
   */
  invert?: boolean;
}

/**
 * Every 2026 circuit's setup-card art and flag, derived from `ALL_WEEKENDS` so all 23 rounds
 * share the uniform full-colour stripped setup maps with zero duplication.
 */
export const CIRCUIT_MENU_ART: Record<string, CircuitMenuArt> = Object.fromEntries(
  ALL_WEEKENDS.map((w) => [
    w.circuitId,
    {
      image: w.setupTrackImage ?? w.trackImage,
      flag: w.flagImage,
      invert: !w.setupTrackImage,
    },
  ]),
);

/** v1.4: Season complete — all 23 circuits are unlocked across setup menus. */
export const LOCK_MENU_TO_CURRENT_GP = false;

/** All 23 pickable 2026 circuits in calendar order (Rounds 1 → 23). */
export const MENU_CIRCUITS = ALL_WEEKENDS
  .map((w) => CIRCUITS.find((c) => c.id === w.circuitId))
  .filter((c): c is (typeof CIRCUITS)[number] => Boolean(c));
