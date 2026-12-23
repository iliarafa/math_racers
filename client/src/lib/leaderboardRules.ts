import { quickRaceLaps, type QuickRaceLaps } from './quickRace';

export const LEADERBOARD_OPERATIONS = [
  'Addition',
  'Subtraction',
  'Multiplication',
  'Division',
  'Variables',
] as const;

export type LeaderboardTab = 'free-practice' | 'grand-prix' | 'quick-race';

// Board filters belong to the shared URL. Only this visit knows about the race behind it.
export type RaceBoardState = { raceOrigin: { path: string; search: string } };

export function raceBehindBoard(path: string, state: RaceBoardState | null) {
  const origin = state?.raceOrigin;
  if (path !== '/leaderboard' || !origin || typeof origin.search !== 'string') return;
  if (/^\/game(?:\/(?:quick-race|grand-prix|free-practice))?\/?$/.test(origin.path)) return origin;
}

export function shouldReplaceBest(existingScore: number | null, incomingScore: number): boolean {
  return existingScore === null || incomingScore > existingScore;
}

function parseOperation(raw: string | null, persistedOperation: string): string {
  if (raw && (LEADERBOARD_OPERATIONS as readonly string[]).includes(raw)) return raw;
  if ((LEADERBOARD_OPERATIONS as readonly string[]).includes(persistedOperation)) return persistedOperation;
  return 'Addition';
}

function parseTab(mode: string | null): LeaderboardTab {
  if (mode === 'grand-prix') return 'grand-prix';
  if (mode === 'quick-race') return 'quick-race';
  return 'free-practice';
}

export function resolveLeaderboardView(input: {
  search: string;
  currentCircuitId: string;
  persistedOperation: string;
}): { tab: LeaderboardTab; circuitId: string | 'all'; operation: string; laps: QuickRaceLaps } {
  const params = new URLSearchParams(input.search.startsWith('?') ? input.search.slice(1) : input.search);
  const circuitRaw = params.get('circuit');
  const tab = parseTab(params.get('mode'));
  return {
    tab,
    circuitId: circuitRaw === 'all' ? 'all' : (circuitRaw || input.currentCircuitId),
    operation: parseOperation(params.get('operation'), tab === 'quick-race' ? 'Addition' : input.persistedOperation),
    laps: quickRaceLaps(params.get('laps')),
  };
}

export function leaderboardEmptyMessage(
  tab: LeaderboardTab,
  operation: string,
  circuitLabel: string | 'all',
): string {
  const session =
    tab === 'free-practice' ? `100-lap ${operation}`
    : tab === 'grand-prix' ? `Race Day ${operation}`
    : `Quick Race ${operation}`;
  if (circuitLabel === 'all') return `No ${session} times yet`;
  return `No ${session} times at ${circuitLabel} yet`;
}

export function circuitPickerIds(currentCircuitId: string, historyIds: string[]): string[] {
  const rest = historyIds.filter((id) => id !== currentCircuitId);
  return [currentCircuitId, ...rest];
}
