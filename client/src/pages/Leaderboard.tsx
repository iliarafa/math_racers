import { useState, useEffect } from "react";
import { GameLayout } from "@/components/layout/GameLayout";
import { featuredWeekend } from "@/lib/grandPrixWeekends";
import { CURRENT_ROUND, SEASON_CALENDAR, openRounds } from "@/lib/seasonCalendar";
import { CIRCUITS, loadSetupOperation, useGameState } from "@/lib/gameLogic";
import {
  LEADERBOARD_OPERATIONS,
  QUICK_RACE_OPERATION,
  circuitPickerIds,
  leaderboardEmptyMessage,
  resolveLeaderboardView,
  type LeaderboardTab,
} from "@/lib/leaderboardRules";
import { getFpLeaderboard, getGpWeekendLeaderboard, getQuickRaceLeaderboard } from "@/lib/supabase";
import { globalHint, selectLocalBests, sessionLabel, type LocalBoard } from "@/lib/localBests";
import { cn } from "@/lib/utils";
import { Trophy, Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIER_COLORS } from "@/components/RewardStrip";

interface LeaderboardEntry {
  id: string;
  playerId: string;
  playerName: string;
  operation: string;
  score: number;
  totalTime: number;
  mistakes: number;
  accuracy: number;
  difficultyAchieved: string;
  createdAt: string;
  circuitName?: string;
  polePosition?: boolean;
  beatBot?: boolean;
}

/** Ranks 1-3 in the trophy tiers' colours. */
const PODIUM_COLORS = [TIER_COLORS.gold, TIER_COLORS.silver, TIER_COLORS.bronze];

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

function formatTime(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const milliseconds = ms % 1000;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
}

export default function Leaderboard() {
  const { state } = useGameState();
  const [featuredId] = useState(() => featuredWeekend().circuitId);
  const [pickerIds] = useState(() => leaderboardPickerIds(featuredId));
  const initial = resolveLeaderboardView({
    search: window.location.search,
    currentCircuitId: featuredId,
    persistedOperation: loadSetupOperation(),
  });
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initial.tab);
  const [selectedOp, setSelectedOp] = useState(initial.operation);
  const [selectedCircuit, setSelectedCircuit] = useState<string | 'all'>(initial.circuitId);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setLoading(true);
    setError(null);
    setShowAll(false);
    setSearchQuery('');
    const circuitId = selectedCircuit === 'all' ? undefined : selectedCircuit;
    const fetchRows = activeTab === 'free-practice'
      ? getFpLeaderboard({ operation: selectedOp, circuitId, limit: 50 })
      : activeTab === 'grand-prix'
        ? getGpWeekendLeaderboard({ operation: selectedOp, circuitId, limit: 50 })
        : getQuickRaceLeaderboard({ circuitId, limit: 50 });
    fetchRows
      .then((data) => {
        setEntries(data.map((e: any) => ({
          id: e.id,
          playerId: e.player_id,
          playerName: e.player_name,
          operation: e.operation,
          score: e.score,
          totalTime: e.total_time,
          mistakes: e.mistakes,
          accuracy: e.accuracy,
          difficultyAchieved: e.difficulty_achieved,
          createdAt: e.created_at,
          circuitName: e.circuit_name,
          polePosition: e.pole_position,
          beatBot: e.beat_bot,
        })));
        setLoading(false);
      })
      .catch(() => {
        setEntries([]);
        setError('offline');
        setLoading(false);
      });
  }, [selectedOp, activeTab, selectedCircuit]);

  const INITIAL_COUNT = 50;
  const filteredEntries = searchQuery
    ? entries.filter(e => e.playerName.toLowerCase().includes(searchQuery.toLowerCase()))
    : entries;
  const visibleEntries = showAll || searchQuery ? filteredEntries : filteredEntries.slice(0, INITIAL_COUNT);
  const hasMore = !searchQuery && filteredEntries.length > INITIAL_COUNT;

  // Local tier: personal bests saved on this device for the selected operation / circuit.
  const board: LocalBoard = activeTab === 'free-practice' ? 'fp' : activeTab === 'grand-prix' ? 'gp' : 'qr';
  const isQuickRaceTab = activeTab === 'quick-race';
  const yourBests = selectLocalBests(state.localBests, {
    board,
    operation: isQuickRaceTab ? QUICK_RACE_OPERATION : selectedOp,
    circuitId: selectedCircuit,
  });
  const hasGlobalRow = entries.some(e => e.playerId === state.playerId);
  const showGlobalHint = !loading && !error && !hasGlobalRow;

  return (
    <GameLayout hideGarageButton lockViewport backHref="/garage" darkBackground menuFrame>
      <div className="fixed inset-0 overflow-y-auto p-4 md:p-8 pb-20" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
        <div className="max-w-2xl md:max-w-4xl mx-auto">

          <div className="mb-5">
            <div className="flex items-center gap-3">
              <Trophy className="w-6 h-6 text-yellow-400" />
              <h1 className="text-lg md:text-xl font-bold tracking-widest uppercase text-white">Leaderboard</h1>
            </div>
            <p className="text-xs text-white/70 mt-1 ml-9">
              {activeTab === 'free-practice'
                ? 'Local bests save after any session · 100 laps posts globally'
                : activeTab === 'grand-prix'
                  ? 'Local bests save after any session · Race Day posts globally'
                  : 'Every finished Quick Race posts · Addition · one best per circuit'}
            </p>
          </div>

          {/* Tab toggle */}
          <div className="flex gap-2 mb-5">
            <button
              onClick={() => setActiveTab('free-practice')}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors",
                activeTab === 'free-practice'
                  ? "bg-yellow-400 text-black"
                  : "bg-white/10 text-white/50 hover:text-white"
              )}
              style={{ fontFamily: 'Oxanium, sans-serif' }}
            >
              Free Practice
            </button>
            <button
              onClick={() => setActiveTab('grand-prix')}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors",
                activeTab === 'grand-prix'
                  ? "bg-yellow-400 text-black"
                  : "bg-white/10 text-white/50 hover:text-white"
              )}
              style={{ fontFamily: 'Oxanium, sans-serif' }}
            >
              Grand Prix
            </button>
            <button
              onClick={() => setActiveTab('quick-race')}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors",
                activeTab === 'quick-race'
                  ? "bg-yellow-400 text-black"
                  : "bg-white/10 text-white/50 hover:text-white"
              )}
              style={{ fontFamily: 'Oxanium, sans-serif' }}
              data-testid="tab-quick-race"
            >
              Quick Race
            </button>
          </div>

          {/* Filters row */}
          <div className="flex items-center gap-3 mb-5">
            {!isQuickRaceTab && (
            <Select value={selectedOp} onValueChange={setSelectedOp}>
              <SelectTrigger
                className="w-48 bg-white/10 border-white/20 text-white text-xs font-medium uppercase tracking-wider web-hover-glass"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-neutral-900 border-white/20">
                {LEADERBOARD_OPERATIONS.map(op => (
                  <SelectItem
                    key={op}
                    value={op}
                    className="text-white text-xs font-medium uppercase tracking-wider focus:bg-yellow-400 focus:text-black"
                    style={{ fontFamily: 'Oxanium, sans-serif' }}
                  >
                    {op}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            )}

            <Select value={selectedCircuit} onValueChange={setSelectedCircuit}>
              <SelectTrigger
                className="w-48 bg-white/10 border-white/20 text-white text-xs font-medium uppercase tracking-wider web-hover-glass"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-neutral-900 border-white/20">
                {pickerIds.map(id => (
                  <SelectItem
                    key={id}
                    value={id}
                    className="text-white text-xs font-medium uppercase tracking-wider focus:bg-yellow-400 focus:text-black"
                    style={{ fontFamily: 'Oxanium, sans-serif' }}
                  >
                    {circuitLabel(id)}
                  </SelectItem>
                ))}
                <SelectItem
                  value="all"
                  className="text-white text-xs font-medium uppercase tracking-wider focus:bg-yellow-400 focus:text-black"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  All circuits
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search player..."
                className="w-full bg-white/10 border border-white/20 rounded-md pl-8 pr-3 py-2 text-white text-xs font-medium uppercase tracking-wider placeholder:text-white/30 focus:outline-none focus:border-yellow-400/50"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              />
            </div>
          </div>

          {/* Your best (local tier) */}
          {(yourBests.length > 0 || showGlobalHint) && (
            <div className="mb-5 rounded-xl bg-white/5 p-3" data-testid="your-best-card">
              <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-400 mb-2" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                Your Best
              </div>
              {yourBests.length === 0 ? (
                <p className="text-xs text-white/50">
                  {isQuickRaceTab ? 'Finish a Quick Race to set your first best.' : `Finish a session to set your first ${selectedOp} best.`}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {yourBests.map(({ session, circuitId, entry }) => (
                    <div key={session} className="flex items-center gap-3" data-testid={`your-best-${session}`}>
                      <span className="w-20 flex-shrink-0 text-[10px] font-bold uppercase tracking-wider text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                        {sessionLabel(board, session)}
                      </span>
                      <div className="flex-1 min-w-0 flex items-center gap-2 text-[10px] text-white/70">
                        {selectedCircuit === 'all' && (
                          <>
                            <span className="uppercase tracking-wider">{circuitLabel(circuitId)}</span>
                            <span className="text-white/50">•</span>
                          </>
                        )}
                        <span>{DIFFICULTY_LABELS[entry.difficultyAchieved] || entry.difficultyAchieved}</span>
                        <span className="text-white/50">•</span>
                        <span className="font-mono">{formatTime(entry.totalTime)}</span>
                        <span className="text-white/50">•</span>
                        <span>{entry.accuracy}%</span>
                        {board === 'gp' && entry.polePosition && (
                          <span className="text-[10px] font-bold text-purple-300 bg-purple-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">POLE</span>
                        )}
                        {board === 'qr' && entry.beatBot && (
                          <span className="text-[10px] font-bold text-green-300 bg-green-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">P1</span>
                        )}
                      </div>
                      <div className="flex-shrink-0 text-right">
                        <div className="text-sm font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>{entry.score.toLocaleString()}</div>
                        <div className="text-[10px] text-white/50 uppercase tracking-wider">pts</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {showGlobalHint && (
                <p className="text-[10px] text-white/50 mt-2" data-testid="your-best-hint">{globalHint(board)}</p>
              )}
            </div>
          )}

          {/* Content */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="text-white/70 text-sm uppercase tracking-widest">Loading...</div>
            </div>
          ) : error === 'offline' ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <Trophy className="w-12 h-12 text-white/40" />
              <div className="text-white/70 text-sm uppercase tracking-widest">Leaderboard Unavailable</div>
              <p className="text-white/50 text-xs">Connect to the internet to view rankings</p>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center py-20">
              <div className="text-red-400 text-sm">{error}</div>
            </div>
          ) : entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <Trophy className="w-12 h-12 text-white/40" />
              <div className="text-white/70 text-sm uppercase tracking-widest">No entries yet</div>
              <p className="text-white/50 text-xs">
                {leaderboardEmptyMessage(activeTab, selectedOp, selectedCircuit === 'all' ? 'all' : circuitLabel(selectedCircuit))}
              </p>
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <Search className="w-12 h-12 text-white/40" />
              <div className="text-white/70 text-sm uppercase tracking-widest">No results</div>
              <p className="text-white/50 text-xs">No players matching "{searchQuery}"</p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {visibleEntries.map((entry) => {
                  const rank = entries.indexOf(entry) + 1;
                  const isCurrentPlayer = entry.playerId === state.playerId;
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl transition-colors",
                        isCurrentPlayer
                          ? "bg-yellow-400/10 border border-yellow-400/30"
                          : "bg-white/5 hover:bg-white/10"
                      )}
                    >
                      {/* Rank */}
                      <div className="w-8 flex-shrink-0 text-center">
                        {rank <= 3 ? (
                          <span
                            className="inline-flex w-7 h-7 items-center justify-center rounded-full text-sm font-bold text-black"
                            style={{ backgroundColor: PODIUM_COLORS[rank - 1], fontFamily: 'Oxanium, sans-serif' }}
                          >
                            {rank}
                          </span>
                        ) : (
                          <span className="text-sm font-bold text-white/70" style={{ fontFamily: 'Oxanium, sans-serif' }}>{rank}</span>
                        )}
                      </div>

                      {/* Player info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={cn("text-sm font-bold truncate", isCurrentPlayer ? "text-yellow-500" : "text-white")} style={{ fontFamily: 'Oxanium, sans-serif' }}>
                            {entry.playerName}
                          </span>
                          {isCurrentPlayer && (
                            <span className="text-[10px] font-bold text-yellow-400 bg-yellow-400/20 px-1.5 py-0.5 rounded uppercase tracking-wider">YOU</span>
                          )}
                          {activeTab === 'grand-prix' && entry.polePosition && (
                            <span className="text-[10px] font-bold text-purple-300 bg-purple-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">POLE</span>
                          )}
                          {activeTab === 'quick-race' && entry.beatBot && (
                            <span className="text-[10px] font-bold text-green-300 bg-green-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">P1</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5">
                          {entry.circuitName && (
                            <>
                              <span className="text-[10px] text-white/70 uppercase tracking-wider">{entry.circuitName}</span>
                              <span className="text-[10px] text-white/50">•</span>
                            </>
                          )}
                          <span className="text-[10px] text-white/70 uppercase tracking-wider">{entry.operation}</span>
                          <span className="text-[10px] text-white/50">•</span>
                          <span className="text-[10px] text-white/70">{DIFFICULTY_LABELS[entry.difficultyAchieved] || entry.difficultyAchieved}</span>
                          <span className="text-[10px] text-white/50">•</span>
                          <span className="text-[10px] text-white/70 font-mono">{formatTime(entry.totalTime)}</span>
                          <span className="text-[10px] text-white/50">•</span>
                          <span className="text-[10px] text-white/70">{entry.accuracy}%</span>
                        </div>
                      </div>

                      {/* Score */}
                      <div className="flex-shrink-0 text-right">
                        <div className={cn("text-lg font-bold", rank <= 3 ? "text-yellow-500" : "text-white")} style={{ fontFamily: 'Oxanium, sans-serif' }}>
                          {entry.score.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-white/50 uppercase tracking-wider">pts</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Show more */}
              {hasMore && !showAll && (
                <button
                  onClick={() => setShowAll(true)}
                  className="w-full mt-3 py-3 text-sm uppercase tracking-wider text-white/40 hover:text-white transition-colors rounded-xl bg-white/5 hover:bg-white/10"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  Show All ({filteredEntries.length - INITIAL_COUNT} more)
                </button>
              )}
            </>
          )}

        </div>
      </div>

    </GameLayout>
  );
}
