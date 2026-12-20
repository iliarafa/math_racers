import { useEffect } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { useGameState } from "@/lib/gameLogic";
import { CURRENT_SEASON } from "@/lib/seasonCalendar";
import { BADGES, SEASON_ROUNDS, seasonSlots, trophyCode, type Trophy } from "@/lib/trophies";
import { BadgeTile } from "@/components/BadgeTile";
import { DailyStreakCard } from "@/components/DailyStreakCard";
import { GrowthPanel } from "@/components/GrowthPanel";
import { TIER_COLORS } from "@/components/RewardStrip";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { cn } from "@/lib/utils";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;

function SectionTitle({ children, aside }: { children: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between mb-3 pb-2">
      <h2 className="text-xs font-bold tracking-widest uppercase text-white/40">{children}</h2>
      {aside && <span className="text-xs text-white/40 font-mono">{aside}</span>}
    </div>
  );
}

function TrophyTile({ round, trophy }: { round: number; trophy?: Trophy }) {
  if (!trophy) {
    return (
      <Link href={`/game/grand-prix?round=${round}`} className="block">
        <div
          className={cn(
            'aspect-square rounded-lg border border-white/8 bg-white/[0.04] flex flex-col items-center justify-center transition-colors web-hover-glass',
          )}
          style={OXANIUM}
          data-testid={`trophy-slot-${round}`}
        >
          <span className="text-[10px] font-bold text-white/30">R{round}</span>
        </div>
      </Link>
    );
  }
  const color = TIER_COLORS[trophy.tier];
  return (
    <Link href={`/game/grand-prix?round=${round}`} className="block">
      <div
        className="aspect-square rounded-lg flex flex-col items-center justify-center gap-0.5 px-0.5 web-hover-brighten"
        style={{ ...OXANIUM, backgroundColor: `${color}1f`, border: `1px solid ${color}80` }}
        title={`${trophy.name} · ${trophy.tier} · ${trophy.operation}`}
        data-testid={`trophy-slot-${round}`}
        data-tier={trophy.tier}
      >
        <TrophyCupSvg tier={trophy.tier} className="w-8 h-8 shrink-0" />
        <span className="text-[10px] font-bold uppercase tracking-wider leading-tight text-center" style={{ color }}>
          {trophyCode(trophy)}
        </span>
      </div>
    </Link>
  );
}

/** The trophy cabinet: daily streak, 2026 championship silverware, bespoke badges and fact growth. */
export default function TrophyCabinet() {
  const { state, activeProfile, markRewardsSeen } = useGameState();
  useEffect(() => {
    markRewardsSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-white/40 mb-1">
            {activeProfile === 'pro' ? 'Pro · Adult Profile' : 'Junior Profile'}
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-wider text-white">
            TROPHIES
          </h1>
        </div>
        <div className="max-w-2xl md:max-w-4xl mx-auto space-y-8">
          <section>
            <SectionTitle aside={state.dailyStreak.best > 0 ? `best ${state.dailyStreak.best}` : undefined}>Daily streak</SectionTitle>
            <DailyStreakCard streak={state.dailyStreak} earnedBadges={state.earnedBadges} />
          </section>

          <section>
            <div className="flex items-baseline justify-between mb-3 pb-2">
              <h2 className="text-xs font-bold tracking-widest uppercase text-white/40">{`Season ${season}`}</h2>
              <Link
                href="/championship"
                className="inline-flex items-center gap-1 text-xs font-mono text-[#e5b949] hover:opacity-80"
              >
                {raced}/{SEASON_ROUNDS} · Standings <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-6 gap-2" data-testid="season-grid">
              {slots.map((slot) => (
                <TrophyTile key={slot.round} round={slot.round} trophy={slot.trophy} />
              ))}
            </div>
            <p className="mt-3 text-[10px] text-white/40">
              Finish a Grand Prix Race Day for bronze (15 pts), beat the bot for silver (25 pts), take pole and the win for gold (26 pts). Tap any round to race it.
            </p>
          </section>

          {earlier.length > 0 && (
            <section>
              <SectionTitle>Earlier seasons</SectionTitle>
              <div className="grid grid-cols-6 gap-2">
                {earlier.map((t) => (
                  <TrophyTile key={t.id} round={t.round} trophy={t} />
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
