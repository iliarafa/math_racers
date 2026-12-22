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
  /** Relative pace before circuit variation, not a points award. */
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
  position: number | null;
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
  playerPosition: number | null;
  wins: number;
  poles: number;
  completedSeason: boolean;
  seasonChampion: boolean;
  leaderGap: number;
  standings: StandingRow[];
  regionalCups: RegionalCup[];
  cupsWon: number;
}

const FINISH_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Each circuit has a fixed rival order, independent of when the player races or upgrades it. */
function rivalOrder(round: number) {
  return CHAMPIONSHIP_RIVALS.map(({ pace }, index) => ({
    index,
    speed: pace + Math.sin(round * 1.7 + index * 2.3) * 4.5,
  })).sort((a, b) => b.speed - a.speed || a.index - b.index);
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

  const displayName = playerName.trim() || 'You';
  const playerCode = (displayName.replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'YOU').toUpperCase();

  const player = {
    id: 'player', code: playerCode, name: displayName, team: 'Math Racer', teamColor: '#e10600',
    points: 0, wins: 0, poles: 0, isPlayer: true,
  };
  const rivals = CHAMPIONSHIP_RIVALS.map(({ id, code, name, team, teamColor }) => ({
    id, code, name, team, teamColor, points: 0, wins: 0, poles: 0, isPlayer: false,
  }));

  for (const { round, tier } of seasonTrophies) {
    const finish = rivalOrder(round).map(({ index }) => rivals[index]);
    finish.splice(tier === 'bronze' ? 2 : 0, 0, player);
    finish[0].wins++;
    // Gold is the only recorded pole + win. Otherwise the runner-up started on pole.
    finish[tier === 'gold' ? 0 : 1].poles++;
    finish.forEach((driver, index) => {
      driver.points += driver.isPlayer ? trophyChampionshipPoints(tier) : FINISH_POINTS[index];
    });
  }

  const ordered = [player, ...rivals].sort((a, b) => {
    return b.points - a.points || b.wins - a.wins || b.poles - a.poles;
  });

  const standings: StandingRow[] = ordered.map((row, idx) => ({
    ...row,
    position: racedRounds ? idx + 1 : null,
  }));

  const playerRow = standings.find((r) => r.isPlayer)!;
  const completedSeason = racedRounds === SEASON_CALENDAR.length;
  const regionalCups = computeRegionalCups(trophies, season);
  const cupsWon = regionalCups.filter((c) => c.completed).length;

  return {
    season,
    racedRounds,
    totalRounds: SEASON_CALENDAR.length,
    playerPoints: player.points,
    maxPoints: SEASON_CALENDAR.length * CHAMPIONSHIP_POINTS_BY_TIER.gold,
    playerPosition: playerRow.position,
    wins: player.wins,
    poles: player.poles,
    completedSeason,
    seasonChampion: completedSeason && playerRow.position === 1,
    leaderGap: standings[0].points - player.points,
    standings,
    regionalCups,
    cupsWon,
  };
}
