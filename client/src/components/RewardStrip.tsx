import { BADGES } from "@/lib/trophies";
import { streakLevel } from "@/lib/dailyStreak";
import { STREAK_LEVEL_COLORS, TIER_COLORS, streakLine, type RewardOutcome } from "@/lib/raceReport";

// Task 4 reduces this file to these re-exports once the race report replaces the component below.
export { TIER_COLORS, STREAK_LEVEL_COLORS };
export type { RewardOutcome };

/**
 * Rows for the finish screens: trophy, new badges, streak movement, mastery
 * callout. Renders nothing when the session earned nothing new.
 */
export function RewardStrip({ outcome }: { outcome: RewardOutcome }) {
  const rows: { key: string; text: string; color?: string }[] = [];
  if (outcome.trophy && outcome.trophy.status !== 'unchanged') {
    const { tier, name, status } = outcome.trophy;
    rows.push({
      key: 'trophy',
      text: `${tier.charAt(0).toUpperCase()}${tier.slice(1)} trophy ${status === 'upgraded' ? 'upgraded' : 'earned'} · ${name}`,
      color: TIER_COLORS[tier],
    });
  }
  for (const id of outcome.badges) {
    const badge = BADGES.find((b) => b.id === id);
    rows.push({ key: `badge-${id}`, text: `Badge unlocked · ${badge?.label ?? id}`, color: '#a855f7' });
  }
  if (outcome.streak) {
    const color = STREAK_LEVEL_COLORS[streakLevel(outcome.streak.count)];
    const line = streakLine(outcome.streak);
    if (line) rows.push({ key: 'streak', text: line, color });
    if (outcome.streak.pitStopEarned) rows.push({ key: 'pit-stop', text: `Pit stop earned · you have ${outcome.streak.pitStops}`, color });
  }
  if (outcome.callout) rows.push({ key: 'callout', text: outcome.callout, color: '#19c37d' });
  if (rows.length === 0) return null;

  return (
    <div className="space-y-1" data-testid="reward-strip">
      {rows.map((row) => (
        <div
          key={row.key}
          className="text-sm font-bold"
          style={{ color: row.color, fontFamily: 'Oxanium, sans-serif' }}
          data-testid={`reward-${row.key}`}
        >
          {row.text}
        </div>
      ))}
    </div>
  );
}
