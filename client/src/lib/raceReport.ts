import { BADGES, type TrophyTier, type TrophyUpgrade } from './trophies';
import { STREAK_LEVELS, streakLevel, weekdayName, type StreakChange, type StreakLevel } from './dailyStreak';
import { factLabel } from './factMastery';

/** What a finished session earned; built once by Game.tsx's reward effect. */
export type RewardOutcome = {
  trophy: { status: TrophyUpgrade['status']; tier: TrophyTier; name: string } | null;
  /** Newly earned badge ids. */
  badges: string[];
  streak: {
    change: StreakChange;
    count: number;
    /** Missed days a pit stop covered this session. */
    saved: string[];
    pitStopEarned: boolean;
    /** Pit stops held after this session. */
    pitStops: number;
  } | null;
  /** Mastery line, e.g. "You got faster at 7 × 8". */
  callout: string | null;
};

export const TIER_COLORS: Record<TrophyTier, string> = {
  bronze: '#cd7f32',
  silver: '#c0c0c0',
  // A warm metallic gold, not the app's yellow accent (#ffcc00), so it reads as a medal.
  gold: '#e2b64c',
};

/** Streak colours by level: orange to start, then the trophy tiers, then purple. */
export const STREAK_LEVEL_COLORS: Record<StreakLevel, string> = {
  none: '#ff8000',
  base: '#ff8000',
  bronze: TIER_COLORS.bronze,
  silver: TIER_COLORS.silver,
  gold: TIER_COLORS.gold,
  purple: '#a855f7',
};

export function streakLine(streak: NonNullable<RewardOutcome['streak']>): string | null {
  switch (streak.change) {
    case 'started': return 'Day 1 · race again tomorrow to keep it going';
    case 'reset': return 'Streak restarted · day 1';
    case 'incremented': {
      const reached = STREAK_LEVELS.find((step) => step.from === streak.count && step.level !== 'base');
      const line = reached
        ? `${reached.level.charAt(0).toUpperCase()}${reached.level.slice(1)} streak · ${streak.count} days`
        : `${streak.count}-day streak`;
      if (streak.saved.length === 0) return line;
      const covered = streak.saved.map(weekdayName).join(' and ');
      return `${line} · ${streak.saved.length === 1 ? 'a pit stop' : 'pit stops'} covered ${covered}`;
    }
    default: return null;
  }
}

export type FinishMode = 'quick-race' | 'race-day' | 'qualifying' | 'gp-practice' | 'free-practice';
export type SectorColor = 'purple' | 'green' | 'yellow' | 'red';

export const SECTOR_HEX: Record<SectorColor, string> = { purple: '#7c3aed', green: '#16a34a', yellow: '#ca8a04', red: '#dc2626' };

/** Milliseconds from the flag starting, unless a key says otherwise. */
export const FINISH_TIMING = {
  flagMs: 1150,
  flagCoverMs: 550,
  clockAtMs: 800,
  clockFlickerMs: 300,
  slamAtMs: 1150,
  slamMs: 420,
  shakeMs: 280,
  verdictAtMs: 1600,
  momentEndMs: 2100,
  skipGuardMs: 700,
  buttonGuardMs: 400,
  cellsStartMs: 200,
  cellStaggerMaxMs: 60,
  cellFillCapMs: 1200,
  cellAnimMs: 180,
  messageStaggerMs: 300,
  scoreCountMs: 700,
  raceDayFlashMs: 600,
} as const;

export type FinishHeadline = { headline: string | null; verdict: string; win: boolean };

/** `headline: null` means the finish time is the headline. */
export function finishHeadline(i: { mode: FinishMode; position: number; pole: boolean }): FinishHeadline {
  switch (i.mode) {
    case 'quick-race':
    case 'race-day':
      return i.position === 1
        ? { headline: 'P1', verdict: 'RACE WINNER', win: true }
        : { headline: `P${i.position}`, verdict: 'FINISHED', win: false };
    case 'qualifying':
      return i.pole
        ? { headline: 'P1', verdict: 'POLE POSITION', win: true }
        : { headline: 'P2', verdict: 'FRONT ROW', win: false };
    default:
      return { headline: null, verdict: 'SESSION COMPLETE', win: false };
  }
}

const MODE_LABELS: Record<FinishMode, string> = {
  'quick-race': 'QUICK RACE',
  'race-day': 'RACE DAY',
  qualifying: 'QUALIFYING',
  'gp-practice': 'PRACTICE',
  'free-practice': 'FREE PRACTICE',
};

export function finishModeLabel(mode: FinishMode): string {
  return MODE_LABELS[mode];
}

export function finishAccuracy(raceLength: number, mistakes: number): number {
  return Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
}

export function finishStatsLine(i: { mode: FinishMode; mistakes: number; raceLength: number }): string {
  const mistakes = `${i.mistakes} ${i.mistakes === 1 ? 'MISTAKE' : 'MISTAKES'}`;
  return i.mode === 'quick-race' || i.mode === 'race-day'
    ? `${mistakes} · ${finishAccuracy(i.raceLength, i.mistakes)}% ACCURACY`
    : mistakes;
}

/** `MM:SS.mmm` */
export function formatRaceTime(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const milliseconds = ms % 1000;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
}

const COLOR_ORDER: readonly SectorColor[] = ['purple', 'green', 'yellow', 'red'];

/** Rows per colour (bonus rows included), in purple-green-yellow-red order, empty colours dropped. */
export function lapColorCounts(rows: ReadonlyArray<{ sectorColor: SectorColor }>): Array<{ color: SectorColor; count: number }> {
  return COLOR_ORDER
    .map((color) => ({ color, count: rows.filter((r) => r.sectorColor === color).length }))
    .filter((c) => c.count > 0);
}

export function lapGridColumns(count: number): number {
  return count <= 50 ? 10 : 20;
}

export function lapCellStaggerMs(count: number): number {
  return count <= 1 ? 0 : Math.min(FINISH_TIMING.cellStaggerMaxMs, Math.floor(FINISH_TIMING.cellFillCapMs / (count - 1)));
}

/** Milliseconds from the report starting to build. */
export function reportSchedule(cellCount: number, messageCount: number, reducedMotion: boolean): {
  cellsStartMs: number; cellStaggerMs: number; messagesAtMs: number[]; buttonsAtMs: number;
} {
  if (reducedMotion) {
    return { cellsStartMs: 0, cellStaggerMs: 0, messagesAtMs: Array.from({ length: messageCount }, () => 0), buttonsAtMs: 0 };
  }
  const { cellsStartMs, cellAnimMs, messageStaggerMs } = FINISH_TIMING;
  const cellStaggerMs = lapCellStaggerMs(cellCount);
  const firstMessage = cellCount > 0 ? cellsStartMs + (cellCount - 1) * cellStaggerMs + cellAnimMs : cellsStartMs;
  const messagesAtMs = Array.from({ length: messageCount }, (_, k) => firstMessage + k * messageStaggerMs);
  const buttonsAtMs = messageCount > 0 ? messagesAtMs[messageCount - 1] + messageStaggerMs : firstMessage;
  return { cellsStartMs, cellStaggerMs, messagesAtMs, buttonsAtMs };
}

export type RaceControlMessage = { id: string; label: string; value: string; detail?: string; color: string; countTo?: number };

const num = (n: number) => n.toLocaleString('en-US');

export function raceControlMessages(i: {
  mode: FinishMode;
  rewards: RewardOutcome | null;
  localBest: { isNew: boolean; score: number; previousScore: number | null } | null;
  levelLabel: string | null;
  cycles: number;
}): RaceControlMessage[] {
  const out: RaceControlMessage[] = [];
  const { rewards, localBest } = i;
  const trophy = rewards?.trophy;
  if (trophy && trophy.status !== 'unchanged') {
    out.push({
      id: 'trophy',
      label: trophy.status === 'upgraded' ? 'TROPHY UPGRADED' : 'TROPHY EARNED',
      value: `${trophy.tier.toUpperCase()} · ${trophy.name}`,
      color: TIER_COLORS[trophy.tier],
    });
  }
  if (localBest) {
    const msg: RaceControlMessage = {
      id: 'score',
      label: localBest.isNew ? 'PERSONAL BEST' : 'SCORE',
      value: `${num(localBest.score)} PTS`,
      color: localBest.isNew ? '#22c55e' : '#d4d4d8',
      countTo: localBest.score,
    };
    if (!localBest.isNew && localBest.previousScore !== null) msg.detail = `Best ${num(localBest.previousScore)} pts`;
    out.push(msg);
  }
  if ((i.mode === 'gp-practice' || i.mode === 'free-practice') && i.levelLabel) {
    out.push({
      id: 'level',
      label: i.mode === 'free-practice' ? 'LEVEL REACHED' : 'LEVEL LOCKED FOR THE WEEKEND',
      value: i.levelLabel,
      color: '#ffffff',
    });
  }
  for (const id of rewards?.badges ?? []) {
    const badge = BADGES.find((b) => b.id === id);
    out.push({ id: `badge-${id}`, label: 'BADGE UNLOCKED', value: (badge?.label ?? id).toUpperCase(), color: '#a855f7' });
  }
  if (rewards?.streak) {
    const color = STREAK_LEVEL_COLORS[streakLevel(rewards.streak.count)];
    const line = streakLine(rewards.streak);
    if (line) out.push({ id: 'streak', label: 'DAILY STREAK', value: line, color });
    if (rewards.streak.pitStopEarned) out.push({ id: 'pit-stop', label: 'PIT STOP EARNED', value: `You have ${rewards.streak.pitStops}`, color });
  }
  if (rewards?.callout) {
    const faster = /^You got faster at (.+)$/.exec(rewards.callout);
    const mastered = /^(.+) mastered$/.exec(rewards.callout);
    if (faster) out.push({ id: 'callout', label: 'GETTING FASTER', value: faster[1], color: '#19c37d' });
    else if (mastered) out.push({ id: 'callout', label: 'FACT MASTERED', value: mastered[1], color: '#19c37d' });
  }
  if (i.mode === 'free-practice' && i.cycles > 0) {
    out.push({ id: 'cycles', label: 'CYCLES COMPLETED', value: String(i.cycles), color: '#ffffff' });
  }
  return out;
}

export type FinishStage = 'moment' | 'held' | 'building' | 'settled';
export type FinishInput = { kind: 'key'; key: string; repeat: boolean; fromTextField: boolean } | { kind: 'pointer' };

export function buttonsArmed(sinceButtonsMs: number | null): boolean {
  return sinceButtonsMs !== null && sinceButtonsMs >= FINISH_TIMING.buttonGuardMs;
}

/** What a key press or tap does on the finish screen; guards keep stray input from skipping or leaving it. */
export function finishInputAction(
  input: FinishInput,
  ctx: { stage: FinishStage; sinceFlagMs: number; sinceButtonsMs: number | null },
): 'skip' | 'primary' | 'none' {
  if (ctx.stage === 'held') return 'none';
  if (input.kind === 'key') {
    if (input.fromTextField || input.repeat) return 'none';
    if (ctx.stage === 'settled') return input.key === 'Enter' && buttonsArmed(ctx.sinceButtonsMs) ? 'primary' : 'none';
    if (input.key !== 'Enter' && input.key !== ' ') return 'none';
  } else if (ctx.stage === 'settled') {
    return 'none';
  }
  return ctx.sinceFlagMs >= FINISH_TIMING.skipGuardMs ? 'skip' : 'none';
}
