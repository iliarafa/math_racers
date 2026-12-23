import { BADGES, type TrophyTier, type TrophyUpgrade } from './trophies';
import { TRACK_OF_THE_DAY } from './modeNames';
import type { ChampionshipSummary } from './championship';
import { STREAK_LEVELS, streakLevel, weekdayName, type StreakChange, type StreakLevel } from './dailyStreak';
import type { LayoutMode } from './layoutMode';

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

export type FinishMode = 'quick-race' | 'daily' | 'race-day' | 'qualifying' | 'gp-practice' | 'free-practice';
export type SectorColor = 'purple' | 'green' | 'yellow' | 'red';

export const SECTOR_HEX: Record<SectorColor, string> = { purple: '#cf98ff', green: '#56edb3', yellow: '#ffd233', red: '#ff7575' };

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
    case 'daily':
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
  daily: TRACK_OF_THE_DAY.toUpperCase(),
  'race-day': 'RACE DAY',
  qualifying: 'QUALIFYING',
  'gp-practice': 'PRACTICE',
  'free-practice': 'FREE PRACTICE',
};

export function finishModeLabel(mode: FinishMode): string {
  return MODE_LABELS[mode];
}

export type MissedAnswer = { lap: number; question: string; yourAnswer: number; correctAnswer: number };

/** The unfinished lap is absent from the completed sectors. Use the attempt log for the
 * whole debrief, keeping retries together even if the same fact comes up again later. */
export function dnfDebrief(mistakes: readonly MissedAnswer[]) {
  const questions: Array<Omit<MissedAnswer, 'yourAnswer'> & { attempts: number[] }> = [];
  for (const { lap, question, correctAnswer, yourAnswer } of mistakes) {
    const previous = questions[questions.length - 1];
    if (previous?.lap === lap && previous.question === question) {
      previous.attempts.push(yourAnswer);
    } else {
      questions.push({ lap, question, correctAnswer, attempts: [yourAnswer] });
    }
  }
  return questions.reverse();
}

export function finishAccuracy(raceLength: number, mistakes: number): number {
  return Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
}

export function finishStatsLine(i: { mode: FinishMode; mistakes: number; raceLength: number }): string {
  const mistakes = `${i.mistakes} ${i.mistakes === 1 ? 'MISTAKE' : 'MISTAKES'}`;
  return i.mode === 'quick-race' || i.mode === 'daily' || i.mode === 'race-day'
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

export function lapGridColumns(count: number, mode?: FinishMode): number {
  if (mode === 'free-practice' && count > 0 && count % 25 === 0) return 25;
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
  championship?: Pick<ChampionshipSummary, 'playerPosition' | 'playerPoints' | 'seasonChampion'>;
  rewards: RewardOutcome | null;
  localBest: { isNew: boolean; score: number; previousScore: number | null } | null;
  levelLabel: string | null;
  cycles: number;
}): RaceControlMessage[] {
  const out: RaceControlMessage[] = [];
  const { rewards, localBest } = i;
  const trophy = rewards?.trophy;
  if (trophy && trophy.status !== 'unchanged') {
    const standing = i.championship;
    out.push({
      id: 'trophy',
      label: trophy.status === 'upgraded' ? 'TROPHY UPGRADED' : 'TROPHY EARNED',
      value: `${trophy.tier.toUpperCase()} · ${trophy.name}`,
      color: TIER_COLORS[trophy.tier],
      ...(standing?.playerPosition && {
        detail: `${standing.seasonChampion ? 'Season champion' : `Championship P${standing.playerPosition}`} · ${standing.playerPoints} pts`,
      }),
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
    if (localBest.isNew && localBest.previousScore !== null) msg.detail = `Previous best · ${num(localBest.previousScore)} pts`;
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
/** `fromTextField`: the key belongs to a focused control (`keyOwnedByFocus`), a text field or a button inside the report. */
export type FinishInput = { kind: 'key'; key: string; repeat: boolean; fromTextField: boolean } | { kind: 'pointer' };

export function buttonsArmed(sinceButtonsMs: number | null): boolean {
  return sinceButtonsMs !== null && sinceButtonsMs >= FINISH_TIMING.buttonGuardMs;
}

/** `buttonsArmed` from the moment the controls appeared (`shownAtMs`; null while they are not shown). */
export function armedSince(shownAtMs: number | null, nowMs: number): boolean {
  return buttonsArmed(shownAtMs === null ? null : nowMs - shownAtMs);
}

/** An auto-repeated Enter or Space: a held key must not press a button (as `finishInputAction` ignores repeats). */
export function heldPress(key: string, repeat: boolean): boolean {
  return repeat && (key === 'Enter' || key === ' ');
}

/** What has focus when a key goes down on the finish screen. */
export type FinishKeyTarget = 'text-field' | 'report-control' | 'outside-control' | 'other';

/** What the finish screen reads of the element a key went to: an Element in the app, a stub in the tests. */
export type FocusedElement = { matches(selector: string): boolean; isContentEditable?: boolean };

/**
 * Sorts the element a key went to: a text field anywhere, a button or link inside the report
 * (`insideReport`), one outside it (App's mute button), or anything else (the page itself).
 */
export function finishKeyTarget(target: FocusedElement | null, insideReport: boolean): FinishKeyTarget {
  if (!target) return 'other';
  if (target.isContentEditable || target.matches('input, textarea, select')) return 'text-field';
  if (!target.matches('button, a[href], [role="button"]')) return 'other';
  return insideReport ? 'report-control' : 'outside-control';
}

/**
 * Keys aimed at a focused text field (anywhere) or a button or link inside the report belong to
 * it, and the report ignores them. A control outside the report (App's mute button) does not
 * count: it would swallow Enter on every finish screen.
 */
export function keyOwnedByFocus(target: FinishKeyTarget): boolean {
  return target === 'text-field' || target === 'report-control';
}

/**
 * Enter or Space on a focused control outside the report, with no dialog on screen, is report
 * input: the control's own activation must not run as well. A dialog (name prompt, trophy splash,
 * Debrief) keeps its controls' keys.
 */
export function blockOutsideActivation(target: FinishKeyTarget, key: string, dialogOpen: boolean): boolean {
  return target === 'outside-control' && !dialogOpen && (key === 'Enter' || key === ' ');
}

export type FinishLayout = 'phone' | 'wide' | 'compact';

/**
 * One column on phones and iPad portrait; two columns on desktop and in iPad landscape (`wide`).
 * A phone browser held in landscape gets the two columns too (`compact`: tighter padding and
 * buttons), since the one column would push the buttons below a 360 px tall viewport.
 */
export function finishLayout(i: { layoutMode: LayoutMode; ipadLandscape: boolean; landscape: boolean }): FinishLayout {
  if (i.layoutMode === 'desktop' || i.ipadLandscape) return 'wide';
  if (i.layoutMode === 'phone' && i.landscape) return 'compact';
  return 'phone';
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
