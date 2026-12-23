import { useMemo } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { ChevronLeft, ChevronRight, Info, Map as MapIcon } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { useMenuBack } from "@/hooks/use-menu-back";
import { championshipView, DRIVER_STANDINGS, REGIONAL_CUPS } from "@/lib/modeNames";
import { GameLayout } from "@/components/layout/GameLayout";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CHAMPIONSHIP_POINTS_BY_TIER as POINTS, computeChampionship, type ChampionshipSummary } from "@/lib/championship";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { useGameState } from "@/lib/gameLogic";
import { roundsInRegion } from "@/lib/seasonCalendar";
import { seasonSlots, type Trophy } from "@/lib/trophies";
import { playCarouselClick } from "@/lib/uiSound";
import "./Leaderboard.css";
import "./Championship.css";

function classification(summary: ChampionshipSummary) {
  if (!summary.racedRounds) return "Awaiting results";
  if (summary.seasonChampion) return "World champion";
  if (summary.completedSeason) return "Season complete";
  if (summary.playerPosition === 1) return "Leading the championship";
  if (summary.leaderGap === 0) return "Level with the leader";
  return `${summary.leaderGap} ${summary.leaderGap === 1 ? "pt" : "pts"} off the lead`;
}

function Standings({ summary }: { summary: ChampionshipSummary }) {
  return (
    <section aria-label="Drivers’ standings" data-testid="championship-standings">
      <div className="tower-line tower-labels" aria-hidden="true">
        <span>Pos</span><span>Driver</span><span>Wins</span><span>Pts</span>
      </div>
      {summary.standings.map(row => (
        <details key={row.id} className="tower-driver" data-mine={row.isPlayer}>
          <summary className="tower-line">
            <em data-first={row.position === 1}>{row.position ? `P${row.position}` : "—"}</em>
            <span className="champ-driver">
              <i aria-hidden style={{ backgroundColor: row.isPlayer ? "currentColor" : row.teamColor }} />
              <span className="tower-name">{row.isPlayer ? "You" : row.name}</span>
            </span>
            <span>{row.wins}<span className="sr-only"> wins</span></span>
            <strong>{row.points}<span className="sr-only"> points</span></strong>
          </summary>
          <p>
            {row.isPlayer && row.name !== "You" && row.name + " · "}
            {row.team} · {row.code} · {row.poles} {row.poles === 1 ? "pole" : "poles"}
          </p>
        </details>
      ))}
    </section>
  );
}

function RegionalCups({ summary, trophies, onSelect }: {
  summary: ChampionshipSummary;
  trophies: readonly Trophy[];
  onSelect: () => void;
}) {
  const slots = seasonSlots(trophies, summary.season, summary.totalRounds);
  return (
    <div className="champ-cups" data-testid="regional-cups-grid">
      {summary.regionalCups.map(({ region, label, totalRounds, racedRounds, cupTier, points }) => (
        <Link key={region} href={`/map?region=${region}`} state={{ from: "cups" }} onClick={onSelect}
          className="champ-cup web-hover-brighten" data-tier={cupTier ?? "open"} data-testid={`cup-${region}`}
          aria-label={`${label}, ${racedRounds} of ${totalRounds} rounds, ${points} points${cupTier ? ", " + cupTier + " cup" : ""}. Open region on the map`}>
          <ChevronRight className="absolute right-2 top-2 text-[#b6c3d6]" size={16} aria-hidden />
          <TrophyCupSvg tier={cupTier ?? "silver"} showcase className="champ-art" />
          <strong>{label}</strong>
          <span className="champ-cup-status">
            {cupTier ? <span className="capitalize">{cupTier} cup</span> : `${racedRounds} / ${totalRounds} rounds`}
            <span> · {points} pts</span>
          </span>
          <div className="champ-sectors" aria-hidden>
            {roundsInRegion(region).map(({ round }) => (
              <i key={round} data-round={round} data-raced={!!slots[round - 1]?.trophy} />
            ))}
          </div>
        </Link>
      ))}
    </div>
  );
}

function Scoring({ summary }: { summary: ChampionshipSummary }) {
  return (
    <Dialog>
      <DialogTrigger className="champ-info web-hover-brighten" aria-label="Points and season details" data-testid="championship-info">
        <Info size={21} />
      </DialogTrigger>
      <DialogContent className="champ-scoring" aria-describedby={undefined}>
        <DialogTitle>Scoring</DialogTitle>
        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
          <strong className="text-[#56edb3]">{summary.playerPoints} pts</strong>
          <span>{summary.wins} {summary.wins === 1 ? "win" : "wins"} · {summary.poles} {summary.poles === 1 ? "pole" : "poles"}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {(["gold", "silver", "bronze"] as const).map(tier => (
            <div key={tier} className="rounded-xl bg-school-panel py-3 text-sm capitalize" data-tier={tier}>
              <TrophyCupSvg tier={tier} showcase className="mx-auto mb-1 size-12" />
              {tier}
              <strong className="block text-lg normal-case">{POINTS[tier]} pts</strong>
            </div>
          ))}
        </div>
        <p><b>Race Day</b>Finish for bronze, win for silver, or take pole and win for gold. Only your best trophy from each round counts.</p>
        <p><b>Regional cups</b>Finish every round in a region. Your lowest trophy sets the cup’s colour.</p>
        <p><b>World champion</b>Complete all {summary.totalRounds} rounds and finish first in the standings. Replay a round to improve your result.</p>
      </DialogContent>
    </Dialog>
  );
}

export default function Championship() {
  const { state, activeProfile, toggleSound } = useGameState();
  const { from, onBack, backLabel } = useMenuBack();
  const [, navigate] = useLocation();
  const tab = championshipView(useSearch());
  const summary = useMemo(
    () => computeChampionship(state.trophies, state.playerName),
    [state.trophies, state.playerName],
  );
  const click = () => { if (state.soundEnabled) playCarouselClick(); };

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="tower-scroll championship-scroll">
        <Tabs.Root className="tower championship" value={tab} onValueChange={next => {
          click();
          navigate(next === "cups" ? "/championship?tab=cups" : "/championship", { replace: true, state: { from } });
        }}>
          <header>
            <button type="button" className="champ-back web-hover-text" aria-label={backLabel} data-testid="button-back"
              onClick={() => { click(); onBack(); }}>
              <ChevronLeft size={22} />
            </button>
            <div>
              <div className="champ-season">{summary.season} Championship · {DRIVER_PROFILES[activeProfile].defaultLabel}</div>
              <h1>{tab === "cups" ? REGIONAL_CUPS : DRIVER_STANDINGS}</h1>
            </div>
            <MenuSoundButton enabled={state.soundEnabled} onToggle={toggleSound} inline />
          </header>
          <Tabs.List className="tower-modes" aria-label="Championship views">
            <Tabs.Trigger value="standings" data-testid="tab-standings">Standings</Tabs.Trigger>
            <Tabs.Trigger value="cups" data-testid="tab-regional-cups">{REGIONAL_CUPS}</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="standings" className="champ-view">
            <div className="champ-meta" data-testid="championship-hero">
              <span>{summary.racedRounds} / {summary.totalRounds} rounds</span>
              <span>{classification(summary)}</span>
            </div>
            <Standings summary={summary} />
          </Tabs.Content>
          <Tabs.Content value="cups" className="champ-view">
            <div className="champ-meta">
              <span>{summary.racedRounds} / {summary.totalRounds} rounds</span>
              <span>{summary.cupsWon} / {summary.regionalCups.length} cups won</span>
            </div>
            <RegionalCups summary={summary} trophies={state.trophies} onSelect={click} />
          </Tabs.Content>
          <footer>
            <Link href="/map" state={{ from: tab }} className="champ-map web-hover-darken" data-testid="championship-map" onClick={click}>
              <MapIcon size={20} /> Season Map
            </Link>
            <Scoring summary={summary} />
          </footer>
        </Tabs.Root>
      </div>
    </GameLayout>
  );
}
