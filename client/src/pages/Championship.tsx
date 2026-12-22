import { useMemo } from "react";
import { Link } from "wouter";
import { ChevronRight, Compass, Trophy } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { TIER_COLORS } from "@/components/RewardStrip";
import { useGameState } from "@/lib/gameLogic";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { playCarouselClick } from "@/lib/uiSound";
import { CHAMPIONSHIP_POINTS_BY_TIER as POINTS, computeChampionship, type ChampionshipSummary } from "@/lib/championship";
import { cn } from "@/lib/utils";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;
const STANDINGS_GRID = 'grid grid-cols-[2rem_minmax(0,1fr)_4.5rem_2rem_2rem] gap-1.5 px-2.5 min-[400px]:gap-2 min-[400px]:px-3.5';

function classification(summary: ChampionshipSummary) {
  if (!summary.racedRounds) return 'Finish a Grand Prix Race Day to score your first points.';
  if (summary.seasonChampion) return `${summary.season} World Drivers’ Champion`;
  if (summary.completedSeason) return 'Season complete. Replay a round to improve your result.';
  if (summary.playerPosition === 1) return 'Leading the championship';
  if (summary.leaderGap === 0) return 'Level on points with the leader';
  return `${summary.leaderGap} ${summary.leaderGap === 1 ? 'pt' : 'pts'} behind the leader`;
}

/**
 * 2026 World Championship Campaign page: Drivers' Standings timing tower,
 * Regional Cup progress, and quick jump into the Season Map to race remaining rounds.
 */
export default function Championship() {
  const { state, activeProfile } = useGameState();
  const summary = useMemo(
    () => computeChampionship(state.trophies, state.playerName),
    [state.trophies, state.playerName],
  );
  const progressPct = Math.round((summary.racedRounds / summary.totalRounds) * 100);
  const click = () => { if (state.soundEnabled) playCarouselClick(); };

  return (
    <GameLayout hideGarageButton lockViewport backHref="/hub" darkBackground menuFrame>
      <div className="flex-1 overflow-y-auto px-4 md:px-8 pt-2 pb-14">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Header */}
          <div className="text-center">
            <div
              className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#e5b949] mb-1"
              style={OXANIUM}
            >
              {summary.season} · {DRIVER_PROFILES[activeProfile].defaultLabel}
            </div>
            <h1
              className="text-2xl md:text-3xl font-bold uppercase tracking-wider text-white"
              style={OXANIUM}
            >
              Championship
            </h1>
          </div>

          {/* Season Hero Card */}
          <div
            className="rounded-2xl border border-[#e5b949]/35 p-5"
            style={{
              background:
                'linear-gradient(135deg, rgba(229,185,73,0.16) 0%, rgba(16,16,20,0.92) 70%)',
            }}
            data-testid="championship-hero"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[10px] uppercase tracking-[0.22em] text-white/50" style={OXANIUM}>
                  {summary.completedSeason ? 'Final Classification' : 'Current Standing'}
                </div>
                <div className="flex items-baseline gap-3 mt-1" style={OXANIUM}>
                  <span className="text-4xl font-bold text-white">
                    {summary.playerPosition ? `P${summary.playerPosition}` : '—'}
                  </span>
                  <span className="text-lg font-bold text-[#e5b949]">
                    {summary.playerPoints} PTS
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-white/60" style={OXANIUM}>
                  {classification(summary)}
                  {summary.racedRounds > 0 && (
                    <div>Wins: {summary.wins} · Poles: {summary.poles}</div>
                  )}
                </div>
              </div>
              <div className="shrink-0">
                {summary.seasonChampion ? (
                  <TrophyCupSvg tier="gold" className="w-14 h-14" />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center" style={OXANIUM}>
                    <span className="text-lg font-bold text-white leading-none">{summary.racedRounds}</span>
                    <span className="text-[9px] uppercase tracking-wider text-white/45 mt-0.5">of {summary.totalRounds}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(progressPct, summary.racedRounds > 0 ? 4 : 0)}%`,
                  background: 'linear-gradient(90deg, #e10600 0%, #e5b949 100%)',
                }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-white/60" style={OXANIUM}>
              <span>Gold {POINTS.gold} pts · Silver {POINTS.silver} pts · Bronze {POINTS.bronze} pts</span>
              <Link href="/map" onClick={click} className="inline-flex items-center gap-1 text-[#e5b949] web-hover-text font-bold">
                <Compass className="w-3.5 h-3.5" /> Season Map
              </Link>
            </div>
          </div>

          {/* 4 Regional Cups */}
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-bold tracking-widest uppercase text-white/75" style={OXANIUM}>
                Regional Cups
              </h2>
              <span className="text-xs font-mono text-white/50">{summary.cupsWon}/{summary.regionalCups.length} won</span>
            </div>
            <div className="grid grid-cols-2 gap-3" data-testid="regional-cups-grid">
              {summary.regionalCups.map((cup) => (
                <Link
                  key={cup.region}
                  href={`/map?region=${cup.region}`}
                  onClick={click}
                  className="block rounded-xl web-hover-glass"
                >
                  <div
                    className={cn(
                      "rounded-xl border p-2.5 min-[400px]:p-3.5 h-full flex flex-col justify-between transition-colors",
                      cup.completed && cup.cupTier
                        ? "bg-white/[0.07]"
                        : "border-white/10 bg-white/[0.04]",
                    )}
                    style={
                      cup.completed && cup.cupTier
                        ? { borderColor: `${TIER_COLORS[cup.cupTier]}70` }
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs min-[400px]:text-sm font-bold uppercase tracking-wider text-white" style={OXANIUM}>
                          {cup.label}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-white/65 mt-0.5" style={OXANIUM}>
                          {cup.racedRounds}/{cup.totalRounds} rounds
                        </div>
                      </div>
                      {cup.cupTier ? (
                        <TrophyCupSvg tier={cup.cupTier} className="w-7 h-7 shrink-0" />
                      ) : (
                        <Trophy className="w-4 h-4 text-white/25 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1 items-center justify-between text-[10px] uppercase tracking-wider" style={OXANIUM}>
                      <span className="font-mono text-white/60">{cup.points} pts</span>
                      <span className="inline-flex items-center gap-0.5 text-white/70">
                        {cup.completed ? `${cup.cupTier} cup` : 'Open map'} <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <p className="mt-2 text-xs text-white/55">
              Finish every round in a region to earn its cup. Your lowest trophy sets the cup’s colour.
            </p>
          </section>

          {/* F1 Timing Tower Standings */}
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-bold tracking-widest uppercase text-white/75" style={OXANIUM}>
                Drivers' Standings
              </h2>
              <span className="text-[10px] uppercase tracking-widest text-white/65" style={OXANIUM}>
                You + {summary.standings.length - 1} AI rivals
              </span>
            </div>
            <div
              className="rounded-xl border border-white/10 bg-zinc-950/90 overflow-hidden"
              data-testid="championship-standings"
            >
              <div className={cn(STANDINGS_GRID, "py-2 border-b border-white/10 text-[9px] font-mono uppercase tracking-widest text-white/55")}>
                <span>Pos</span>
                <span>Driver</span>
                <span>Team</span>
                <span className="text-right">Wins</span>
                <span className="text-right">Pts</span>
              </div>
              {summary.standings.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    STANDINGS_GRID, "items-center py-2.5 border-b border-white/[0.05] last:border-b-0 text-xs min-[400px]:text-sm",
                    row.isPlayer && "bg-[#e10600]/18",
                  )}
                  style={OXANIUM}
                >
                  <span
                    className={cn(
                      "font-mono text-xs font-bold",
                      row.position === 1
                        ? "text-[#e5b949]"
                        : row.position === 2
                          ? "text-zinc-300"
                          : row.position === 3
                            ? "text-[#cd7f32]"
                            : "text-white/50",
                    )}
                  >
                    {row.position ? `P${row.position}` : '—'}
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: row.teamColor }}
                    />
                    <span className="hidden min-[440px]:block font-mono text-[10px] font-bold text-white/55 w-7 shrink-0">
                      {row.code}
                    </span>
                    <span title={row.name} className={cn("truncate", row.isPlayer ? "font-bold text-white" : "text-white/85")}>
                      {row.name}
                    </span>
                  </div>
                  <span className="text-[11px] truncate text-white/80">
                    {row.team}
                  </span>
                  <span className="font-mono text-xs text-right text-white/65">{row.wins}</span>
                  <span className="font-mono text-xs font-bold text-right text-white">
                    {row.points}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </GameLayout>
  );
}
