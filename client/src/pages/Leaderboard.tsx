import { useState, useEffect } from "react";
import { GameLayout } from "@/components/layout/GameLayout";
import { featuredWeekend, weekendForCircuitId } from "@/lib/grandPrixWeekends";
import { CURRENT_ROUND, SEASON_CALENDAR, openRounds } from "@/lib/seasonCalendar";
import { CIRCUITS, loadSetupOperation, useGameState } from "@/lib/gameLogic";
import {
  LEADERBOARD_OPERATIONS,
  circuitPickerIds,
  leaderboardEmptyMessage,
  resolveLeaderboardView,
  type LeaderboardTab,
} from "@/lib/leaderboardRules";
import { getFpLeaderboard, getGpWeekendLeaderboard, getQuickRaceLeaderboard } from "@/lib/supabase";
import { globalHint, quickRaceSession, selectLocalBests, sessionLabel, type LocalBoard } from "@/lib/localBests";
import { QUICK_RACE_LAPS, quickRaceLaps } from "@/lib/quickRace";
import { ChevronDown, ChevronLeft, Search, X } from "lucide-react";
import { useMenuBack } from "@/hooks/use-menu-back";
import { formatRaceTime } from "@/lib/raceReport";
import { Trigger as FilterTrigger } from "@radix-ui/react-select";
import { Select, SelectContent, SelectItem } from "@/components/ui/select";
import "./Leaderboard.css";

interface LeaderboardEntry {
  id: string;
  playerId: string;
  playerName: string;
  score: number;
  totalTime: number;
  accuracy: number;
  difficultyAchieved: string;
  circuitName?: string;
  polePosition?: boolean;
  beatBot?: boolean;
}

const MODES = [
  ["free-practice", "Free Practice"],
  ["grand-prix", "Grand Prix"],
  ["quick-race", "Quick Race"],
] as const;

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Karting',
  easy: 'F3',
  medium: 'F2',
  hard: 'F1',
  pro: 'Pro',
};

/**
 * Every open round's circuit, the featured one first (the track of the day between seasons). The
 * rest run in calendar order off-season, newest first while a season runs. Built per visit.
 */
function leaderboardPickerIds(featuredId: string): string[] {
  const ids = openRounds().map((r) => r.circuitId);
  return circuitPickerIds(featuredId, CURRENT_ROUND === null ? ids : ids.reverse());
}

function circuitLabel(id: string): string {
  const fromCalendar = SEASON_CALENDAR.find((r) => r.circuitId === id);
  if (fromCalendar) return fromCalendar.circuitName;
  const fromCircuits = CIRCUITS.find((c) => c.id === id);
  if (fromCircuits) return fromCircuits.name.charAt(0) + fromCircuits.name.slice(1).toLowerCase();
  return id;
}

function resultDetails(entry: Pick<LeaderboardEntry, "difficultyAchieved" | "totalTime" | "accuracy" | "polePosition" | "beatBot">) {
  return [
    DIFFICULTY_LABELS[entry.difficultyAchieved] || entry.difficultyAchieved,
    formatRaceTime(entry.totalTime),
    entry.accuracy + "% accuracy",
    entry.polePosition && "Pole",
    entry.beatBot && "Race win",
  ].filter(Boolean).join(" · ");
}

export default function Leaderboard({ backTo }: { backTo?: "race setup" | "race result" }) {
  const { state } = useGameState();
  const { backLabel, onBack } = useMenuBack("/garage", "Garage");
  const [featuredId] = useState(() => featuredWeekend().circuitId);
  const [pickerIds] = useState(() => leaderboardPickerIds(featuredId));
  const [initial] = useState(() => resolveLeaderboardView({
    search: window.location.search,
    currentCircuitId: featuredId,
    persistedOperation: loadSetupOperation(),
  }));
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initial.tab);
  const [operation, setOperation] = useState(initial.operation);
  const [laps, setLaps] = useState(initial.laps);
  const quick = activeTab === "quick-race";
  const [selectedCircuit, setSelectedCircuit] = useState<string | 'all'>(initial.circuitId);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showBests, setShowBests] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setLoading(true);
    setError(null);
    let current = true;
    setShowBests(false);
    setSearching(false);
    setSearchQuery('');
    const circuitId = selectedCircuit === 'all' ? undefined : selectedCircuit;
    const fetchRows = activeTab === 'free-practice'
      ? getFpLeaderboard({ operation, circuitId, limit: 50 })
      : activeTab === 'grand-prix'
        ? getGpWeekendLeaderboard({ operation, circuitId, limit: 50 })
        : getQuickRaceLeaderboard({ operation, laps, circuitId, limit: 50 });
    fetchRows
      .then((data) => {
        if (!current) return;
        setEntries(data.map((e: any) => ({
          id: e.id,
          playerId: e.player_id,
          playerName: e.player_name,
          score: e.score,
          totalTime: e.total_time,
          accuracy: e.accuracy,
          difficultyAchieved: e.difficulty_achieved,
          circuitName: e.circuit_name,
          polePosition: e.pole_position,
          beatBot: e.beat_bot,
        })));
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setEntries([]);
        setError('offline');
        setLoading(false);
      });
    return () => { current = false; };
  }, [operation, activeTab, selectedCircuit, laps]);

  const board: LocalBoard = quick ? "qr" : activeTab === "grand-prix" ? "gp" : "fp";
  const all = selectedCircuit === "all";
  const weekend = weekendForCircuitId(selectedCircuit);
  const circuit = all ? "All circuits" : weekend?.name ?? circuitLabel(selectedCircuit);
  const flag = weekend?.flagImage;
  const yourBests = selectLocalBests(state.localBests, { board, operation, circuitId: selectedCircuit })
    .filter(best => !quick || best.session === quickRaceSession(laps));
  const hasGlobalRow = entries.some(e => e.playerId === state.playerId);
  const query = searchQuery.trim().toLowerCase();
  const rows = entries.map((entry, i) => ({ entry, rank: i + 1 }))
    .filter(({ entry }) => entry.playerName.toLowerCase().includes(query));
  const closeSearch = () => {
    setSearchQuery("");
    setSearching(false);
  };

  return (
    <GameLayout hideHeader lockViewport shellStyle={{ background: "var(--color-school-navy)" }}>
      <div className="tower-scroll">
        <button type="button" onClick={backTo ? () => window.history.back() : onBack} className="tower-back"
          aria-label={backTo ? `Back to ${backTo}` : backLabel} data-testid="button-back">
          <ChevronLeft />
        </button>
        <div className="tower">
          <div className="tower-filters">
            <Select value={selectedCircuit} onValueChange={setSelectedCircuit}>
              <FilterTrigger aria-label={`Circuit: ${circuit}`}>
                {flag && <img src={flag} alt="" />}
                {circuit}<ChevronDown size={14} />
              </FilterTrigger>
              <SelectContent className="tower-menu" align="start" collisionPadding={12}>
                {pickerIds.map(id => {
                  const track = weekendForCircuitId(id);
                  return (
                    <SelectItem key={id} value={id}>
                      {track && <img src={track.flagImage} alt="" />}
                      {track?.name ?? circuitLabel(id)}
                    </SelectItem>
                  );
                })}
                <SelectItem value="all">All circuits</SelectItem>
              </SelectContent>
            </Select>
            <span aria-hidden>·</span>
            <Select value={operation} onValueChange={setOperation}>
              <FilterTrigger aria-label={`Operation: ${operation}`}>
                {operation}<ChevronDown size={14} />
              </FilterTrigger>
              <SelectContent className="tower-menu" align="end" collisionPadding={12}>
                {LEADERBOARD_OPERATIONS.map(op => <SelectItem key={op} value={op}>{op}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <h1>Leaderboard</h1>
          <div className="tower-modes" role="group" aria-label="Race mode">
            {MODES.map(([mode, name]) => (
              <button key={mode} aria-pressed={mode === activeTab} data-testid={"tab-" + mode}
                onClick={() => setActiveTab(mode)}>{name}</button>
            ))}
          </div>
          <div key={[activeTab, selectedCircuit, operation].join(":")}>
            <div className="tower-tools">
              {searching ? (
                <>
                  <input type="search" autoFocus aria-label="Search drivers" placeholder="Search drivers"
                    value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === "Escape") closeSearch(); }} />
                  <button aria-label="Close search" onClick={closeSearch}><X size={18} /></button>
                </>
              ) : (
                <>
                  {quick ? (
                    <Select value={String(laps)} onValueChange={value => setLaps(quickRaceLaps(value))}>
                      <FilterTrigger className="tower-distance" aria-label={`Quick Race distance: ${laps} laps`}>
                        Global · {laps} laps <ChevronDown size={15} />
                      </FilterTrigger>
                      <SelectContent className="tower-menu" align="start" collisionPadding={12}>
                        {QUICK_RACE_LAPS.map(n => <SelectItem key={n} value={String(n)}>{n} laps</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : <span>Global · {board === "fp" ? "100 laps" : "Race Day"}</span>}
                  {yourBests.length > 0 && (
                    <button className="tower-toggle" aria-expanded={showBests} aria-controls="tower-bests"
                      onClick={() => setShowBests(!showBests)}>Your best <ChevronDown size={15} /></button>
                  )}
                  <button aria-label="Search drivers" onClick={() => setSearching(true)}><Search size={18} /></button>
                </>
              )}
            </div>
            {!searching && yourBests.length > 0 && (
              <div id="tower-bests" hidden={!showBests} className="tower-bests" data-testid="your-best-card">
                {yourBests.map(({ session, circuitId, entry }) => (
                  <div key={session} data-testid={"your-best-" + session}>
                    <strong>{sessionLabel(board, session)}{all && " · " + circuitLabel(circuitId)}</strong>
                    <b>{entry.score.toLocaleString()} pts</b>
                    <p>{resultDetails(entry)}</p>
                  </div>
                ))}
              </div>
            )}
            {loading ? <p className="tower-status" role="status">Loading standings…</p>
              : error ? <p className="tower-status" role="status">Connect to the internet to view global standings.</p>
              : !entries.length ? <p className="tower-status">{leaderboardEmptyMessage(activeTab, operation, all ? "all" : circuit)}</p>
              : !rows.length ? <p className="tower-status" role="status">No matching drivers</p>
              : (
                <>
                  <div className="tower-line tower-labels" aria-hidden="true">
                    <span>Pos</span><span>Driver</span><span>Pts</span>
                  </div>
                  {rows.map(({ entry, rank }) => {
                    const mine = entry.playerId === state.playerId;
                    return (
                      <details key={entry.id} className="tower-driver" data-mine={mine}>
                        <summary className="tower-line">
                          <em data-first={rank === 1}>P{rank}</em>
                          <span>
                            <span className="tower-name">{mine ? "You" : entry.playerName}</span>
                            {all && entry.circuitName && <small>{entry.circuitName}</small>}
                          </span>
                          <b>{entry.score.toLocaleString()}<span className="sr-only"> points</span></b>
                        </summary>
                        <p>{mine && entry.playerName + " · "}{resultDetails(entry)}</p>
                      </details>
                    );
                  })}
                </>
              )}
            {!loading && !error && !hasGlobalRow && !searching && (
              <p className="tower-hint" data-testid="your-best-hint">{globalHint(board)}</p>
            )}
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
