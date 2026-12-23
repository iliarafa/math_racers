import * as Tabs from "@radix-ui/react-tabs";
import { Award, ChevronLeft, ChevronRight, Timer } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { GameLayout } from "@/components/layout/GameLayout";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { DRIVERS, useGameState, type LapEntry } from "@/lib/gameLogic";
import { ALL_WEEKENDS } from "@/lib/grandPrixWeekends";
import { formatRaceTime } from "@/lib/raceReport";
import { BADGES } from "@/lib/trophies";
import { playCarouselClick } from "@/lib/uiSound";
import "./Leaderboard.css";
import "./RacerLog.css";

const PAGE_SIZE = 6;
const SERIES = [...DRIVERS].reverse();
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

// Older saves can use the circuit ID or the full circuit name instead of the calendar label.
const circuits = new Map(ALL_WEEKENDS.flatMap(weekend =>
  [weekend.name, weekend.circuitId, weekend.circuitName].map(name => [name.toUpperCase(), weekend] as const)
));

function logEntry(lap: LapEntry, index: number) {
  const name = lap.trackName.trim();
  const circuit = circuits.get(name.toUpperCase());
  const seriesName = lap.series?.trim() ?? "";
  const series = SERIES.find(driver => driver.id === seriesName.toLowerCase());
  return {
    index,
    track: circuit?.name ?? name,
    flag: circuit?.flagImage,
    series: series?.name ?? seriesName,
    date: new Date(lap.timestamp),
    time: formatRaceTime(lap.time).replace(/^0/, ""),
  };
}

type Entry = ReturnType<typeof logEntry>;
type LogView = { tab?: string; series?: string; entry?: number; page?: number };

function CareerTotals({ laps, points, wins }: { laps: number; points: number; wins: number }) {
  return (
    <dl className="log-totals" aria-label="Career totals">
      <div><dt>Total laps</dt><dd>{laps.toLocaleString()}</dd></div>
      <div><dt>Career pts</dt><dd>{points.toLocaleString()}</dd></div>
      <div><dt>Wins</dt><dd>{wins.toLocaleString()}</dd></div>
    </dl>
  );
}

function Circuit({ entry }: { entry: Entry }) {
  return (
    <span className="log-circuit">
      {entry.flag && <img src={entry.flag} alt="" />}
      <span>{entry.track.toLowerCase()}</span>
    </span>
  );
}

function SeriesList({ entries, onSelect }: { entries: Entry[]; onSelect: (name: string) => void }) {
  const counts = new Map(SERIES.map(driver => [driver.name, 0]));
  for (const entry of entries) counts.set(entry.series, (counts.get(entry.series) ?? 0) + 1);
  return (
    <div className="log-groups">
      {Array.from(counts, ([name, count]) => count > 0 && (
        <button key={name} type="button" data-series={name} onClick={() => onSelect(name)}>
          <strong>{name || "No series"}</strong>
          <span>{count} {count === 1 ? "entry" : "entries"}</span>
          <ChevronRight size={17} aria-hidden />
        </button>
      ))}
    </div>
  );
}

function Times({ entries, selected, page, onPage, onSelect }: {
  entries: Entry[];
  selected?: Entry;
  page: number;
  onPage: (page: number) => void;
  onSelect: (entry: Entry) => void;
}) {
  const first = page * PAGE_SIZE;
  const end = Math.min(first + PAGE_SIZE, entries.length);
  const visible = entries.slice(first, end);
  return (
    <>
      <div key={page} className="log-table" data-testid="racer-log-times" role="group" aria-label="Recorded times">
        <div className="tower-line tower-labels">
          {selected ? <><span>Date</span><span>Saved</span><span>Series</span></>
            : <><span>Circuit</span><span>Series</span><span>Date</span></>}
          <span>Time</span>
        </div>
        {visible.map(entry => {
          const { index, series, date, time } = entry;
          const day = shortDate.format(date);
          const saved = clock.format(date);
          const year = date.getFullYear();
          return selected ? (
            <div className="tower-line" key={index} data-highlight={index === selected.index}>
              <span>{day} {year}</span>
              <span>{saved}</span>
              <span>{series || "—"}</span>
              <strong>{time}</strong>
            </div>
          ) : (
            <button type="button" key={index} className="tower-line" data-highlight={index === 0}
              aria-label={`${entry.track}, ${series || "no series"}, ${day} ${year} at ${saved}, ${time}. Open circuit history`}
              onClick={() => onSelect(entry)}>
              <Circuit entry={entry} />
              <span>{series || "—"}</span>
              <span>{day}</span>
              <strong>{time}</strong>
            </button>
          );
        })}
      </div>
      {entries.length > PAGE_SIZE && (
        <nav className="log-pages" aria-label="Recorded times">
          <span aria-live="polite">{first + 1}–{end} of {entries.length}</span>
          <button type="button" aria-label="Newer times" disabled={!first} onClick={() => onPage(page - 1)}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" aria-label="Older times" disabled={end === entries.length} onClick={() => onPage(page + 1)}>
            <ChevronRight size={20} />
          </button>
        </nav>
      )}
    </>
  );
}

export default function RacerLog() {
  const { state, activeProfile, toggleSound } = useGameState();
  const [, navigate] = useLocation();
  // Replace tab/page changes, but push drill-downs so Back restores the exact list and page.
  const view = useHistoryState<{ racerLog?: LogView } | null>()?.racerLog ?? {};
  const entries = state.lapHistory.map(logEntry);
  const selected = view.entry === undefined ? undefined : entries[view.entry];
  const bySeries = view.series !== undefined;
  const detail = !!selected || bySeries;
  const results = selected ? entries.filter(e => e.track === selected.track)
    : bySeries ? entries.filter(e => e.series === view.series) : entries;
  const page = Math.min(view.page ?? 0, Math.max(0, Math.ceil(results.length / PAGE_SIZE) - 1));
  const profile = DRIVER_PROFILES[activeProfile].defaultLabel;
  const name = state.playerName.trim();
  const badgeCount = BADGES.filter(b => state.earnedBadges.includes(b.id)).length;
  const click = () => { if (state.soundEnabled) playCarouselClick(); };
  const show = (next: LogView, replace = false) => {
    click();
    navigate("/racer-log", { replace, state: { racerLog: next } });
  };
  const back = () => { click(); window.history.back(); };
  const backLabel = selected ? "History" : "All series";
  const times = (
    <Times entries={results} selected={selected} page={page}
      onPage={page => show({ ...view, page }, true)}
      onSelect={entry => {
        const trackIndex = entries.filter(e => e.track === entry.track && e.index < entry.index).length;
        show({ entry: entry.index, page: Math.floor(trackIndex / PAGE_SIZE) });
      }} />
  );

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="tower-scroll log-scroll">
        <div className="tower racer-log" data-testid="racer-log">
          <header>
            {detail ? (
              <button type="button" aria-label={`Back to ${backLabel}`} onClick={back}><ChevronLeft /></button>
            ) : (
              <Link href="/garage" aria-label="Back to Garage" data-testid="button-back" onClick={click}><ChevronLeft /></Link>
            )}
            <div>
              <div className="log-profile">
                {bySeries ? "Racer Log" : <>{name && <><span>{name}</span> · </>}{profile}</>}
              </div>
              <h1>{bySeries ? view.series || "No series" : "Racer Log"}</h1>
            </div>
            <MenuSoundButton inline enabled={state.soundEnabled} onToggle={toggleSound} />
          </header>

          {selected && (
            <div className="log-focus">
              <Circuit entry={selected} />
              <span>{results.length} {results.length === 1 ? "entry" : "entries"}</span>
            </div>
          )}
          {!detail && <CareerTotals laps={state.totalLaps} points={state.careerPoints} wins={state.racesWon} />}

          {detail ? <section className="log-pane" aria-label="History">{times}</section>
            : !entries.length ? (
              <section className="log-empty">
                <Timer size={36} aria-hidden />
                <h2>No times yet</h2>
                <p>Finish a race to see your first time here.</p>
              </section>
            ) : (
              <Tabs.Root className="log-tabs" value={view.tab ?? "recent"} onValueChange={tab => show({ tab }, true)}>
                <Tabs.List className="tower-modes" aria-label="History view">
                  <Tabs.Trigger value="recent">Recent</Tabs.Trigger>
                  <Tabs.Trigger value="series">By series</Tabs.Trigger>
                </Tabs.List>
                <Tabs.Content value="recent" className="log-pane">{times}</Tabs.Content>
                <Tabs.Content value="series" className="log-pane">
                  <SeriesList entries={entries} onSelect={series => show({ series })} />
                </Tabs.Content>
              </Tabs.Root>
            )}

          {detail ? (
            <button type="button" className="log-return web-hover-brighten" onClick={back}>
              <ChevronLeft size={19} /> {backLabel}
            </button>
          ) : (
            <Link className="log-badges web-hover-brighten" href="/trophies?tab=badges" state={{ from: "racer-log" }}
              onClick={click} data-testid="racer-log-badges">
              <Award size={20} aria-hidden /> Badges <span>{badgeCount} / {BADGES.length}</span>
              <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
