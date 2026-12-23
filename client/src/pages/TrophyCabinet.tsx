import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { ChevronDown, ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem } from "@/components/ui/select";
import { Trigger as SeasonTrigger } from "@radix-ui/react-select";
import { useGameState, type GameState } from "@/lib/gameLogic";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { CURRENT_ROUND, CURRENT_SEASON, calendarRound, isRoundOpen } from "@/lib/seasonCalendar";
import { CHAMPIONSHIP_POINTS_BY_TIER as POINTS } from "@/lib/championship";
import { BADGES, seasonSlots, trophyCode, type Trophy } from "@/lib/trophies";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { DailyStreakCard } from "@/components/DailyStreakCard";
import { GrowthPanel } from "@/components/GrowthPanel";
import "./TrophyCabinet.css";

const TABS = ["Season", "Badges", "Growth"] as const;
const TIER_GOALS = [
  ["gold", "Take pole and win"],
  ["silver", "Beat the bot"],
  ["bronze", "Finish Race Day"],
] as const;

function SeasonPoints({ earned, current }: { earned: Trophy[]; current: boolean }) {
  const total = earned.reduce((sum, trophy) => sum + POINTS[trophy.tier], 0);
  return (
    <Dialog>
      <DialogTrigger className="cabinet-link" data-testid="season-points">
        Season points <ChevronRight size={16} />
      </DialogTrigger>
      <DialogContent className="cabinet-dialog" aria-describedby={undefined}>
        <DialogTitle>Season points</DialogTitle>
        <p className="text-3xl font-bold">{total} pts</p>
        {TIER_GOALS.map(([tier, goal]) => (
          <div key={tier} className="flex items-center gap-2 text-sm">
            <TrophyCupSvg tier={tier} />
            <div className="flex-1">
              <strong data-tier={tier} className="capitalize">{tier}</strong>
              <p className="text-xs text-white/75">{goal}</p>
            </div>
            <span>{earned.filter(t => t.tier === tier).length} × {POINTS[tier]} pts</span>
          </div>
        ))}
        {current && <Link href="/championship" state={{ from: "trophies" }} className="cabinet-cta">Driver Standings <ChevronRight size={17} /></Link>}
      </DialogContent>
    </Dialog>
  );
}

function Showcase({ trophy, earned, select, close }: {
  trophy: Trophy;
  earned: Trophy[];
  select: (round: number) => void;
  close: () => void;
}) {
  const canBrowse = earned.length > 1;
  const canRace = trophy.season === CURRENT_SEASON && isRoundOpen(trophy.round);
  const step = (direction: number) => {
    const index = earned.indexOf(trophy);
    select(earned[(index + direction + earned.length) % earned.length].round);
  };
  return (
    <div className="cabinet-showcase" data-testid="trophy-showcase" data-tier={trophy.tier}
      onKeyDown={event => {
        if (event.key === "Escape") close();
        if (canBrowse && event.key === "ArrowLeft") step(-1);
        if (canBrowse && event.key === "ArrowRight") step(1);
      }}>
      <div className="cabinet-spotlight">
        {canBrowse && (
          <button type="button" aria-label="Previous trophy" onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
        )}
        <TrophyCupSvg tier={trophy.tier} className="cabinet-cup" showcase />
        {canBrowse && (
          <button type="button" aria-label="Next trophy" onClick={() => step(1)}>
            <ChevronRight />
          </button>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <h2>{trophy.name}</h2>
        <p>{trophy.tier} · {POINTS[trophy.tier]} pts · {trophy.operation}</p>
      </div>
      <div className="cabinet-actions">
        <button type="button" autoFocus className="cabinet-cta" onClick={close}>All rounds</button>
        {canRace && <Link href={`/game/grand-prix?round=${trophy.round}`} className="cabinet-link">Race again <ChevronRight size={16} /></Link>}
      </div>
    </div>
  );
}

function BadgeCollection({ earned }: { earned: string[] }) {
  const unlocked = BADGES.filter(b => earned.includes(b.id));
  const [selected, setSelected] = useState(unlocked[0] ?? BADGES[0]);
  return (
    <>
      <div className="cabinet-meta">
        <span><strong>{unlocked.length}</strong> / {BADGES.length} badges</span>
      </div>
      <div className="cabinet-grid cabinet-badges">
        {BADGES.map(badge => {
          const won = earned.includes(badge.id);
          return (
            <button type="button" key={badge.id} data-testid={`badge-${badge.id}`}
              aria-label={`${badge.label} · ${won ? "Earned" : "Locked"}`} aria-pressed={badge === selected}
              onClick={() => setSelected(badge)}>
              <span className="cabinet-crest" data-earned={won}>{badge.glyph}</span>
            </button>
          );
        })}
      </div>
      <div className="cabinet-caption" aria-live="polite">
        <div>
          <h2>{selected.label} <small>{earned.includes(selected.id) ? "Earned" : "Locked"}</small></h2>
          <p>{selected.blurb}</p>
        </div>
      </div>
    </>
  );
}

function Cabinet({ state, profile }: { state: GameState; profile: string }) {
  const search = useSearch();
  const fromLog = useHistoryState<{ from?: string } | null>()?.from === "racer-log";
  const [tab, setTab] = useState<typeof TABS[number]>(() =>
    new URLSearchParams(search).get("tab") === "badges" ? "Badges" : "Season"
  );
  const [season, setSeason] = useState(CURRENT_SEASON);
  const [round, setRound] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const gridFocus = useRef<HTMLButtonElement>(null);
  const current = season === CURRENT_SEASON;
  const earlier = Array.from(new Set(state.trophies.map(t => t.season).filter(year => year !== CURRENT_SEASON))).sort((a, b) => b - a);
  // Past seasons retain the trophies actually earned, independent of today's calendar.
  const slots = current ? seasonSlots(state.trophies, season) : state.trophies
    .filter(t => t.season === season).sort((a, b) => a.round - b.round)
    .map(trophy => ({ round: trophy.round, trophy }));
  const earned = slots.flatMap(slot => slot.trophy ? [slot.trophy] : []);
  const latest = earned.reduce<Trophy | undefined>((last, t) => !last || t.at > last.at ? t : last, undefined);
  const selected = slots.find(slot => slot.round === (round ?? latest?.round ?? CURRENT_ROUND))
    ?? slots.find(slot => isRoundOpen(slot.round)) ?? slots[0];
  const trophy = selected?.trophy;
  const closeShowcase = () => {
    setExpanded(false);
    requestAnimationFrame(() => gridFocus.current?.focus({ preventScroll: true }));
  };

  return (
    <div className="cabinet">
      <header>
        {expanded ? (
          <button type="button" className="cabinet-back" aria-label="Back to season grid" onClick={closeShowcase}>
            <ChevronLeft />
          </button>
        ) : fromLog ? (
          <button type="button" className="cabinet-back" aria-label="Back to Racer Log" data-testid="button-back"
            onClick={() => window.history.back()}>
            <ChevronLeft />
          </button>
        ) : (
          <Link href="/garage" className="cabinet-back" aria-label="Back to Garage" data-testid="button-back">
            <ChevronLeft />
          </Link>
        )}
        <div className="cabinet-profile">
          {profile}
          {tab === "Season" && (
            <>
              <span>·</span>
              {earlier.length === 0 ? season : (
                <Select value={String(season)} onValueChange={year => {
                  setSeason(Number(year));
                  setRound(null);
                  setExpanded(false);
                }}>
                  <SeasonTrigger aria-label={`Season ${season}`}>{season} <ChevronDown size={14} /></SeasonTrigger>
                  <SelectContent className="cabinet-years" collisionPadding={12}>
                    {[CURRENT_SEASON, ...earlier].map(year => <SelectItem key={year} value={String(year)}>{year}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </>
          )}
        </div>
        <h1>Trophies</h1>
        <div className="cabinet-tabs" role="group" aria-label="Collection">
          {TABS.map(name => (
            <button type="button" key={name} aria-pressed={tab === name} onClick={() => {
              setTab(name);
              setExpanded(false);
            }}>{name}</button>
          ))}
        </div>
      </header>

      <section className="cabinet-view" aria-label={tab}>
        {tab === "Season" && selected && (
          <>
            <div className="cabinet-meta">
              <span><strong>{earned.length}</strong>{current ? ` / ${slots.length} rounds` : earned.length === 1 ? " trophy" : " trophies"}</span>
              <SeasonPoints earned={earned} current={current} />
            </div>
            {expanded && trophy ? (
              <Showcase trophy={trophy} earned={earned} select={setRound} close={closeShowcase} />
            ) : (
              <>
                <div className="cabinet-grid" data-testid="season-grid">
                  {slots.map(slot => {
                    const { round, trophy } = slot;
                    const locked = !trophy && !isRoundOpen(round);
                    const name = trophy?.name ?? calendarRound(round)?.name;
                    const label = trophy ? `${trophy.tier} · ${POINTS[trophy.tier]} pts` : locked ? "Locked" : "Open";
                    return (
                      <button key={round} type="button" disabled={locked}
                        ref={slot === selected ? gridFocus : undefined}
                        aria-label={`Round ${round} · ${name} · ${label}`}
                        aria-pressed={slot === selected}
                        aria-current={current && round === CURRENT_ROUND ? "step" : undefined}
                        data-tier={trophy?.tier} data-testid={`trophy-slot-${round}`}
                        onClick={() => {
                          setRound(round);
                          setExpanded(Boolean(trophy));
                        }}>
                        {trophy ? (
                          <><TrophyCupSvg tier={trophy.tier} />{trophyCode(trophy)}</>
                        ) : (
                          <>{locked && <LockKeyhole size={13} />}R{round}</>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="cabinet-caption">
                  <div aria-live="polite" aria-atomic="true">
                    <h2>{trophy?.name ?? calendarRound(selected.round)?.name}</h2>
                    <p>{trophy ? `${trophy.tier} · ${POINTS[trophy.tier]} pts` : isRoundOpen(selected.round) ? "Finish Race Day for bronze" : "Round locked"}</p>
                  </div>
                  {trophy ? (
                    <button type="button" className="cabinet-cta" onClick={() => setExpanded(true)}>Details <ChevronRight size={17} /></button>
                  ) : isRoundOpen(selected.round) && (
                    <Link className="cabinet-cta" href={`/game/grand-prix?round=${selected.round}`}>Race <ChevronRight size={17} /></Link>
                  )}
                </div>
              </>
            )}
          </>
        )}
        {tab === "Badges" && <BadgeCollection earned={state.earnedBadges} />}
        {tab === "Growth" && <GrowthPanel factStats={state.factStats} />}
      </section>
      <DailyStreakCard streak={state.dailyStreak} earnedBadges={state.earnedBadges} />
    </div>
  );
}

export default function TrophyCabinet() {
  const { state, activeProfile, markRewardsSeen } = useGameState();
  useEffect(() => {
    markRewardsSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile]);

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="cabinet-scroll">
        <Cabinet key={activeProfile} state={state} profile={DRIVER_PROFILES[activeProfile].defaultLabel} />
      </div>
    </GameLayout>
  );
}
