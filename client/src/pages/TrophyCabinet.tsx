import { useEffect, type ReactNode } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { useGameState } from "@/lib/gameLogic";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { CURRENT_ROUND, CURRENT_SEASON, calendarRound, isRoundOpen } from "@/lib/seasonCalendar";
import { CHAMPIONSHIP_POINTS_BY_TIER as POINTS } from "@/lib/championship";
import { BADGES, SEASON_ROUNDS, seasonSlots, trophyCode, type Trophy } from "@/lib/trophies";
import { BadgeTile } from "@/components/BadgeTile";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { DailyStreakCard } from "@/components/DailyStreakCard";
import { GrowthPanel } from "@/components/GrowthPanel";
import { TIER_COLORS } from "@/components/RewardStrip";
import { cn } from "@/lib/utils";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;

function SectionTitle({ children, aside }: { children: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between mb-3 pb-2">
      <h2 className="text-xs font-bold tracking-widest uppercase text-white/40">{children}</h2>
      {aside && <span className="text-xs text-white/40 font-mono">{aside}</span>}
    </div>
  );
}

function TrophyTile({ round, trophy, current }: { round: number; trophy?: Trophy; current: boolean }) {
  if (!trophy) {
    return (
      <div
        className={cn(
          'aspect-square rounded-lg border bg-white/[0.04] flex flex-col items-center justify-center',
          current ? 'border-dashed border-white/40' : 'border-white/10'
        )}
        style={OXANIUM}
        data-testid={`trophy-slot-${round}`}
      >
        <span className="text-[10px] font-bold text-white/50">R{round}</span>
        {current && <span className="mt-0.5 text-[7px] uppercase tracking-widest text-white/50">This week</span>}
      </div>
    );
  }
  const color = TIER_COLORS[trophy.tier];
  return (
    <div
      className="aspect-square rounded-lg flex flex-col items-center justify-center gap-0.5 px-0.5"
      style={{ ...OXANIUM, backgroundColor: `${color}1f`, border: `1px solid ${color}80` }}
      title={`${trophy.name} · ${trophy.tier} · ${trophy.operation}`}
      data-testid={`trophy-slot-${round}`}
      data-tier={trophy.tier}
    >
      <TrophyCupSvg tier={trophy.tier} className="w-8 h-8 min-h-0" />
      <span className="text-[10px] font-bold uppercase tracking-wider leading-tight text-center" style={{ color }}>{trophyCode(trophy)}</span>
    </div>
  );
}

/** The trophy cabinet: the daily streak, this season's weekends, badges and fact growth. Opening it marks rewards seen. */
export default function TrophyCabinet() {
  const { state, activeProfile, markRewardsSeen } = useGameState();
  useEffect(() => {
    markRewardsSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile]);

  const season = CURRENT_SEASON;
  const slots = seasonSlots(state.trophies, season, SEASON_ROUNDS);
  const raced = slots.filter((s) => s.trophy).length;
  const earlier = state.trophies
    .filter((t) => t.season !== season)
    .sort((a, b) => b.season - a.season || b.round - a.round);

  return (
    <GameLayout hideGarageButton lockViewport backHref="/garage" darkBackground menuFrame>
      <div className="flex-1 overflow-y-auto p-4 md:p-8 pb-12">
        <div className="text-center mb-6" style={OXANIUM}>
          <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-white/50 mb-1">
            {DRIVER_PROFILES[activeProfile].defaultLabel}
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-wider text-white">TROPHIES</h1>
        </div>
        <div className="max-w-2xl md:max-w-4xl mx-auto space-y-8">
          <section>
            <SectionTitle aside={state.dailyStreak.best > 0 ? `best ${state.dailyStreak.best}` : undefined}>Daily streak</SectionTitle>
            <DailyStreakCard streak={state.dailyStreak} earnedBadges={state.earnedBadges} />
          </section>

          <section>
            <SectionTitle aside={
              <Link href="/championship" className="inline-flex items-center gap-1 text-[#e5b949] web-hover-text">
                {raced}/{SEASON_ROUNDS} · Standings <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }>{`Season ${season}`}</SectionTitle>
            <div className="grid grid-cols-6 gap-2" data-testid="season-grid">
              {slots.map(({ round, trophy }) => {
                const tile = <TrophyTile key={round} round={round} trophy={trophy} current={round === CURRENT_ROUND} />;
                if (!isRoundOpen(round)) return tile;
                const label = `Race round ${round} · ${calendarRound(round)?.circuitName}`;
                return (
                  <Link
                    key={round}
                    href={`/game/grand-prix?round=${round}`}
                    aria-label={trophy ? `${label} · ${trophy.tier} · ${POINTS[trophy.tier]} pts` : label}
                    className="block rounded-lg web-hover-glass"
                  >
                    {tile}
                  </Link>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-white/55">
              Finish Race Day for bronze ({POINTS.bronze} pts), beat the bot for silver ({POINTS.silver} pts), or take pole and win for gold ({POINTS.gold} pts). Pick an open round to race it.
            </p>
          </section>

          {earlier.length > 0 && (
            <section>
              <SectionTitle>Earlier seasons</SectionTitle>
              <div className="grid grid-cols-6 gap-2">
                {earlier.map((t) => (
                  <TrophyTile key={t.id} round={t.round} trophy={t} current={false} />
                ))}
              </div>
            </section>
          )}

          <section>
            <SectionTitle aside={`${state.earnedBadges.length}/${BADGES.length}`}>Badges</SectionTitle>
            <div className="flex flex-wrap gap-3">
              {BADGES.map((badge) => (
                <BadgeTile key={badge.id} badge={badge} earned={state.earnedBadges.includes(badge.id)} />
              ))}
            </div>
          </section>

          <section>
            <SectionTitle>Growth</SectionTitle>
            <GrowthPanel factStats={state.factStats} />
          </section>
        </div>
      </div>
    </GameLayout>
  );
}
