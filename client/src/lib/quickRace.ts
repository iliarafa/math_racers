export const QUICK_RACE_LAPS = [10, 20, 40] as const;
export type QuickRaceLaps = (typeof QUICK_RACE_LAPS)[number];
export const DEFAULT_QUICK_RACE_LAPS: QuickRaceLaps = 20;

/** Old leaderboard links and first visits use the original 20-lap distance. */
export function quickRaceLaps(value: string | null): QuickRaceLaps {
  return QUICK_RACE_LAPS.find(laps => String(laps) === value) ?? DEFAULT_QUICK_RACE_LAPS;
}
