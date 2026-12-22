import {
  MAX_PIT_STOPS,
  PIT_STOP_EVERY,
  liveCount,
  localDayString,
  streakGap,
  streakLevel,
  streakDots,
  streakStatus,
  weekdayName,
  type DailyStreak,
} from "@/lib/dailyStreak";
import { nextStreakGoal } from "@/lib/trophies";
import { STREAK_LEVEL_COLORS } from "@/components/RewardStrip";
import { ChevronRight, Flame } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function DailyStreakCard({ streak, earnedBadges }: { streak: DailyStreak; earnedBadges: readonly string[] }) {
  const today = localDayString();
  const status = streakStatus(streak, today);
  const { missed } = streakGap(streak, today);
  const atRisk = status === 'at-risk';
  const count = liveCount(streak, today);
  const level = streakLevel(count);
  const color = STREAK_LEVEL_COLORS[level];
  const label = count ? `${count}-day streak` : 'Daily streak';
  const line =
    status === 'broken' ? (streak.best > 0 ? 'Race today to start a new streak' : 'Race today to start a streak')
    : missed.length > 0 ? `Race today and ${missed.length === 1 ? 'a pit stop covers' : 'pit stops cover'} ${missed.map(weekdayName).join(' and ')}`
    : atRisk ? 'Race today to keep it'
    : nextStreakGoal(count, earnedBadges) ?? `Back tomorrow for day ${count + 1}`;

  return (
    <Dialog>
      <DialogTrigger className="cabinet-streak" data-testid="daily-streak-card" data-status={status} data-level={level}>
        <Flame size={20} className={atRisk ? "text-amber-400" : "text-[#56edb3]"} aria-hidden />
        <strong>{label}</strong>
        <span className="ml-auto text-xs text-white/75">
          {atRisk ? "Race today" : streak.best > 0 ? `Best ${streak.best}` : "How it works"}
        </span>
        <ChevronRight size={16} />
      </DialogTrigger>
      <DialogContent className="cabinet-dialog">
        <DialogTitle data-testid="daily-streak-count">{label}</DialogTitle>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {level !== "none" && level !== "base" && (
            <strong className="capitalize" style={{ color }} data-testid="daily-streak-level">{level}</strong>
          )}
          <span>Best {streak.best}</span>
          <span data-testid="daily-streak-pit-stops">Pit stops {streak.pitStops}</span>
        </div>
        <div className="grid grid-cols-7 gap-1" data-testid="daily-streak-week">
          {streakDots(streak, today).map(dot => (
            <span key={dot.day} className="cabinet-day" aria-current={dot.isToday ? "date" : undefined}
              data-state={dot.state}
              style={{
                backgroundColor: dot.state === "raced" ? color : undefined,
                borderColor: dot.state === "today" && atRisk ? "#ffb020" : undefined,
              }}>
              {dot.day}
            </span>
          ))}
        </div>
        <DialogDescription className={atRisk ? "text-amber-400" : "text-white"} data-testid="daily-streak-line">
          {line}
        </DialogDescription>
        <p className="text-xs leading-relaxed text-white/75">
          Bronze at 7 days, silver at 14, gold at 30 and purple at 100. Earn a pit stop every {PIT_STOP_EVERY} days
          and keep up to {MAX_PIT_STOPS}. Each covers one missed day.
        </p>
      </DialogContent>
    </Dialog>
  );
}
