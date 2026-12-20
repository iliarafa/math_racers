import {
  CURRENT_SEASON,
  MAP_REGIONS,
  SEASON_CALENDAR,
  roundsInRegion,
  type MapRegion,
} from './seasonCalendar';
import { SEASON_ROUNDS, seasonSlots, type Trophy, type TrophyTier } from './trophies';

/**
 * 2026 World Championship Campaign model.
 *
 * Derived directly from the player's earned season trophies so every weekend
 * already raced during the 2026 season counts immediately with zero migration:
 *   - Gold (pole + win)  = 26 pts (25 win + 1 pole bonus)
 *   - Silver (win)       = 25 pts
 *   - Bronze (finished)  = 15 pts (P3 podium)
 *
 * Also computes the 4 Regional Cups (Americas, Europe, Middle East, Asia-Pacific)
 * and a live 10-driver F1 Drivers' Standings table whose AI rivals score
 * deterministically per round the player completes.
 */

export const CHAMPIONSHIP_POINTS_BY_TIER: Record<TrophyTier, number> = {
  gold: 26,
  silver: 25,
  bronze: 15,
};

export interface RivalDriver {
  id: string;
  code: string;
  name: string;
  team: string;
  teamColor: string;
  /** Average points per round across the season (top contender ~20 pts/round). */
  pace: number;
}

export const CHAMPIONSHIP_RIVALS: readonly RivalDriver[] = [
  { id: 'ver', code: 'VER', name: 'M. Verstappen', team: 'Red Bull', teamColor: '#4781D7', pace: 20.4 },
  { id: 'nor', code: 'NOR', name: 'L. Norris', team: 'McLaren', teamColor: '#FF8000', pace: 19.6 },
  { id: 'lec', code: 'LEC', name: 'C. Leclerc', team: 'Ferrari', teamColor: '#E8002D', pace: 18.1 },
  { id: 'pia', code: 'PIA', name: 'O. Piastri', team: 'McLaren', teamColor: '#FF8000', pace: 16.8 },
  { id: 'rus', code: 'RUS', name: 'G. Russell', team: 'Mercedes', teamColor: '#27F4D2', pace: 15.2 },
  { id: 'ham', code: 'HAM', name: 'L. Hamilton', team: 'Ferrari', teamColor: '#E8002D', pace: 14.0 },
  { id: 'ant', code: 'ANT', name: 'K. Antonelli', team: 'Mercedes', teamColor: '#27F4D2', pace: 11.4 },
  { id: 'alo', code: 'ALO', name: 'F. Alonso', team: 'Aston Martin', teamColor: '#229971', pace: 8.6 },
  { id: 'sai', code: 'SAI', name: 'C. Sainz', team: 'Williams', teamColor: '#64C4FF', pace: 6.5 },
];

export interface StandingRow {
  position: number;
  id: string;
  code: string;
  name: string;
  team: string;
  teamColor: string;
  points: number;
  wins: number;
  poles: number;
  isPlayer: boolean;
}

export interface RegionalCup {
  region: MapRegion;
  label: string;
  totalRounds: number;
  racedRounds: number;
  goldCount: number;
  silverCount: number;
  bronzeCount: number;
  points: number;
  completed: boolean;
  /** Lowest tier earned across all rounds once the region is completed (null until all rounds raced). */
  cupTier: TrophyTier | null;
}

export interface ChampionshipSummary {
  season: number;
  racedRounds: number;
  totalRounds: number;
  playerPoints: number;
  maxPoints: number;
  playerPosition: number;
  wins: number;
  poles: number;
  completedSeason: boolean;
  leaderGap: number;
  standings: StandingRow[];
  regionalCups: RegionalCup[];
  cupsWon: number;
}

/** Deterministic per-round AI point award so standings feel lively and never jitter. */
function rivalRoundPoints(rivalIndex: number, round: number, playerTier: TrophyTier): number {
  const rival = CHAMPIONSHIP_RIVALS[rivalIndex];
  const wave = Math.sin(round * 1.7 + rivalIndex * 2.3);
  const raw = rival.pace + wave * 4.5;
  // When the player wins (silver/gold), the top AI finishes P2 at best (18 pts);
  // when the player finishes bronze (P3), an AI takes P1 (25 pts).
  const cap = playerTier === 'bronze' ? 25 : 18;
  return Math.max(0, Math.min(cap, Math.round(raw)));
}

export function trophyChampionshipPoints(tier: TrophyTier): number {
  return CHAMPIONSHIP_POINTS_BY_TIER[tier];
}

export function computeRegionalCups(
  trophies: readonly Trophy[],
  season: number = CURRENT_SEASON,
): RegionalCup[] {
  const slots = seasonSlots(trophies, season, SEASON_ROUNDS);
  const byRound = new Map<number, Trophy>();
  for (const s of slots) {
    if (s.trophy) byRound.set(s.round, s.trophy);
  }

  return MAP_REGIONS.map((spec) => {
    const rows = roundsInRegion(spec.id);
    let racedRounds = 0;
    let goldCount = 0;
    let silverCount = 0;
    let bronzeCount = 0;
    let points = 0;

    for (const r of rows) {
      const t = byRound.get(r.round);
      if (!t) continue;
      racedRounds++;
      points += trophyChampionshipPoints(t.tier);
      if (t.tier === 'gold') goldCount++;
      else if (t.tier === 'silver') silverCount++;
      else bronzeCount++;
    }

    const completed = racedRounds === rows.length && rows.length > 0;
    let cupTier: TrophyTier | null = null;
    if (completed) {
      if (goldCount === rows.length) cupTier = 'gold';
      else if (bronzeCount === 0) cupTier = 'silver';
      else cupTier = 'bronze';
    }

    return {
      region: spec.id,
      label: spec.label,
      totalRounds: rows.length,
      racedRounds,
      goldCount,
      silverCount,
      bronzeCount,
      points,
      completed,
      cupTier,
    };
  });
}

export function computeChampionship(
  trophies: readonly Trophy[],
  playerName: string,
  season: number = CURRENT_SEASON,
): ChampionshipSummary {
  const slots = seasonSlots(trophies, season, SEASON_ROUNDS);
  const seasonTrophies = slots.flatMap((s) => (s.trophy ? [s.trophy] : []));
  const racedRounds = seasonTrophies.length;

  let playerPoints = 0;
  let wins = 0;
  let poles = 0;
  for (const t of seasonTrophies) {
    playerPoints += trophyChampionshipPoints(t.tier);
    if (t.tier === 'gold' || t.tier === 'silver') wins++;
    if (t.tier === 'gold') poles++;
  }

  const displayName = playerName.trim() || 'You';
  const playerCode = (displayName.replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'YOU').toUpperCase();

  const rivalTotals = CHAMPIONSHIP_RIVALS.map((rival, idx) => {
    let pts = 0;
    let rivalWins = 0;
    for (const t of seasonTrophies) {
      const rp = rivalRoundPoints(idx, t.round, t.tier);
      pts += rp;
      if (rp === 25) rivalWins++;
    }
    return {
      id: rival.id,
      code: rival.code,
      name: rival.name,
      team: rival.team,
      teamColor: rival.teamColor,
      points: pts,
      wins: rivalWins,
      poles: Math.floor(rivalWins / 2),
      isPlayer: false,
    };
  });

  const unsorted = [
    {
      id: 'player',
      code: playerCode,
      name: displayName,
      team: 'Math Racer',
      teamColor: '#e10600',
      points: playerPoints,
      wins,
      poles,
      isPlayer: true,
    },
    ...rivalTotals,
  ];

  // Sort by points desc, then wins desc, then player tie-breaker ahead of rivals
  unsorted.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.isPlayer ? -1 : b.isPlayer ? 1 : 0;
  });

  const standings: StandingRow[] = unsorted.map((row, idx) => ({
    ...row,
    position: idx + 1,
  }));

  const playerRow = standings.find((r) => r.isPlayer)!;
  const leaderPoints = standings[0]?.points ?? 0;
  const regionalCups = computeRegionalCups(trophies, season);
  const cupsWon = regionalCups.filter((c) => c.completed).length;

  return {
    season,
    racedRounds,
    totalRounds: SEASON_CALENDAR.length,
    playerPoints,
    maxPoints: SEASON_CALENDAR.length * CHAMPIONSHIP_POINTS_BY_TIER.gold,
    playerPosition: playerRow.position,
    wins,
    poles,
    completedSeason: racedRounds >= SEASON_CALENDAR.length,
    leaderGap: Math.max(0, leaderPoints - playerPoints),
    standings,
    regionalCups,
    cupsWon,
  };
}
