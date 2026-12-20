import { useMemo } from "react";
import { Link } from "wouter";
import { ChevronRight, Compass, Trophy } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { TIER_COLORS } from "@/components/RewardStrip";
import { useGameState } from "@/lib/gameLogic";
import { playCarouselClick } from "@/lib/uiSound";
import { CURRENT_SEASON } from "@/lib/seasonCalendar";
import { computeChampionship } from "@/lib/championship";
import { cn } from "@/lib/utils";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;

/**
 * 2026 World Championship Campaign page: Drivers' Standings timing tower,
 * Regional Cup progress, and quick jump into the Season Map to race remaining rounds.
 */
export default function Championship() {
  const { state, activeProfile } = useGameState();
  const summary = useMemo(
    () => computeChampionship(state.trophies, state.playerName, CURRENT_SEASON),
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
              {CURRENT_SEASON} World Drivers' Championship · {activeProfile === 'pro' ? 'Pro Adult' : 'Junior'}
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
                    {summary.racedRounds === 0 ? '—' : `P${summary.playerPosition}`}
                  </span>
                  <span className="text-lg font-bold text-[#e5b949]">
                    {summary.playerPoints} PTS
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-white/60" style={OXANIUM}>
                  {summary.racedRounds === 0
                    ? 'Finish any Grand Prix Race Day on the Season Map to score points.'
                    : summary.completedSeason && summary.playerPosition === 1
                      ? '2026 World Drivers’ Champion. Every round conquered.'
                      : summary.leaderGap === 0
                        ? `Leading the championship · ${summary.wins} wins · ${summary.poles} poles`
                        : `${summary.leaderGap} pts behind the leader · ${summary.wins} wins · ${summary.poles} poles`}
                </div>
              </div>
              <div className="shrink-0">
                {summary.completedSeason ? (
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

            <div className="mt-4 flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-white/45" style={OXANIUM}>
              <span>Gold 26 pts · Silver 25 pts · Bronze 15 pts</span>
              <Link href="/map" onClick={click} className="inline-flex items-center gap-1 text-white hover:text-[#e5b949] font-bold">
                <Compass className="w-3.5 h-3.5" /> Race next round
              </Link>
            </div>
          </div>

          {/* 4 Regional Cups */}
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-bold tracking-widest uppercase text-white/45" style={OXANIUM}>
                Regional Cups
              </h2>
              <span className="text-xs font-mono text-white/40">{summary.cupsWon}/4 won</span>
            </div>
            <div className="grid grid-cols-2 gap-3" data-testid="regional-cups-grid">
              {summary.regionalCups.map((cup) => (
                <Link
                  key={cup.region}
                  href={`/map?region=${cup.region}`}
                  onClick={click}
                  className="block web-hover-glass"
                >
                  <div
                    className={cn(
                      "rounded-xl border p-3.5 h-full flex flex-col justify-between transition-colors",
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
                        <div className="text-sm font-bold uppercase tracking-wider text-white" style={OXANIUM}>
                          {cup.label}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-white/50 mt-0.5" style={OXANIUM}>
                          {cup.racedRounds}/{cup.totalRounds} rounds
                        </div>
                      </div>
                      {cup.cupTier ? (
                        <TrophyCupSvg tier={cup.cupTier} className="w-7 h-7 shrink-0" />
                      ) : (
                        <Trophy className="w-4 h-4 text-white/25 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[10px] uppercase tracking-wider" style={OXANIUM}>
                      <span className="font-mono text-white/60">{cup.points} pts</span>
                      <span className="inline-flex items-center gap-0.5 text-white/45">
                        {cup.completed ? `${cup.cupTier} cup` : 'Open map'} <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* F1 Timing Tower Standings */}
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs font-bold tracking-widest uppercase text-white/45" style={OXANIUM}>
                Drivers' Standings
              </h2>
              <span className="text-[10px] uppercase tracking-widest text-white/35" style={OXANIUM}>
                Top 10
              </span>
            </div>
            <div
              className="rounded-xl border border-white/10 bg-zinc-950/90 overflow-hidden"
              data-testid="championship-standings"
            >
              <div className="grid grid-cols-[2.4rem_1fr_5rem_3.4rem] gap-2 px-3.5 py-2 border-b border-white/10 text-[9px] font-mono uppercase tracking-widest text-white/35">
                <span>Pos</span>
                <span>Driver</span>
                <span>Team</span>
                <span className="text-right">Pts</span>
              </div>
              {summary.standings.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    "grid grid-cols-[2.4rem_1fr_5rem_3.4rem] items-center gap-2 px-3.5 py-2.5 border-b border-white/[0.05] last:border-b-0 text-sm",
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
                    P{row.position}
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: row.teamColor }}
                    />
                    <span className="font-mono text-[10px] font-bold text-white/55 w-7 shrink-0">
                      {row.code}
                    </span>
                    <span className={cn("truncate", row.isPlayer ? "font-bold text-white" : "text-white/85")}>
                      {row.name}
                    </span>
                  </div>
                  <span className="text-[11px] truncate" style={{ color: row.teamColor }}>
                    {row.team}
                  </span>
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
