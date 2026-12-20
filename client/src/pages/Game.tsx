import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { GameLayout } from "@/components/layout/GameLayout";
import { getMapLapLength } from "@/components/LiveCircuitMap";
import { SectorProgressGrid } from "@/components/SectorProgressGrid";
import { getCircuitPathsForId } from "@/lib/circuitPaths";
import { useIpadLandscape } from "@/hooks/use-ipad-landscape";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { useKeyEcho } from "@/hooks/use-key-echo";
import type { KeyStripKey } from "@/lib/keyStrip";
import { DesktopRaceScreen } from "@/components/desktop/DesktopRaceScreen";
import { HudClock, HudMessages, HudPauseButton } from "@/components/desktop/RaceHud";
import { KeyStrip } from "@/components/desktop/KeyStrip";
import { PowerUpControls } from "@/components/desktop/PowerUpControls";
import { QuestionPane } from "@/components/desktop/QuestionPane";
import { StartLights } from "@/components/race/StartLights";
import { RacingScreen, RacingScreenColumn, RacingScreenLeft, RacingScreenRight } from "@/components/race/RacingScreen";
import { PhoneQuestionPane } from "@/components/race/PhoneQuestionPane";
import { RaceKeypad } from "@/components/race/RaceKeypad";
import { isIpad, isPortrait, lockLandscapeOnIpad, unlockOrientation } from "@/lib/orientationLock";
import { useGameState, generateQuestion, Question, RACE_LENGTH, GRAND_PRIX_PRACTICE_LENGTH, getRaceLength, POSITION_POINTS, Circuit, DRIVERS, Driver, getSessionAeroZones, getCurrentAeroZone, calculateEnergyHarvest, Difficulty, DynamicDifficultyState, initDynamicDifficulty, updateDynamicDifficulty, getEasierDifficulty, calculatePSTScore, calculateGPScore, DifficultyMode, loadDifficultyMode, loadLockedDifficulty, saveDifficultyPrefs, driverForDifficulty, LOCKED_LEVEL_COLORS, BADGE_EVERYTHING_IS_PURPLE } from "@/lib/gameLogic";
import { getAudioContext, playCarouselClick } from "@/lib/uiSound";
import { initAudio, playBeep, playCorrectSound, playIncorrectSound, playKeypadClick, playRadioChirp } from "@/lib/raceSounds";
import { RADIO_HOLD_MS, ghostDigits, queueReask, revealsOnMiss, takeReask, type Reask } from "@/lib/answerReveal";
import type { DifficultyDrumOption } from "@/lib/gameLogic";
import { loadSetupOperation, saveSetupOperation, loadFreePracticeCircuitId, saveFreePracticeCircuitId } from "@/lib/gameLogic";
import { RaceSetupCard, type SetupRowSpec } from "@/components/setup/RaceSetupCard";
import { operationRow, levelRow } from "@/components/setup/setupRows";
import { submitFpLeaderboardEntry, submitGpWeekendEntry, submitQuickRaceEntry, GpWeekendLeaderboardSubmission, QuickRaceLeaderboardSubmission } from "@/lib/supabase";
import { localBestKey, fpSessionForLaps, sessionLabel, localTierNote, type LocalBestEntry, type LocalBoard, type LocalSession } from "@/lib/localBests";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { X, RotateCcw, Home, Timer, Pause, Play, BarChart3, ChevronLeft, Download, Share2, Trophy, RotateCw, Map as MapIcon, BookOpen } from "lucide-react";
import { usePurchase } from "@/hooks/use-purchase";
import { Paywall } from "@/components/Paywall";
import { grandPrixDevBypass } from "@/lib/drivingSchoolLicence";
import { factKey, pickCallout } from "@/lib/factMastery";
import { trophyId, weekendTrophyTier } from "@/lib/trophies";
import { announceRewards } from "@/lib/announceRewards";
import { RewardStrip, type RewardOutcome } from "@/components/RewardStrip";
import { TrophySplash } from "@/components/TrophySplash";

/** Temporary QA: force purple-lap lit (level → ALL PURPLE) as soon as Free Practice starts. */
const FORCE_PURPLE_LAP_PREVIEW = false;

const GP_RACE_FLASH: Record<'purple' | 'green' | 'yellow' | 'red', string> = {
  purple: '#a855f7',
  green: '#22c55e',
  yellow: '#eab308',
  red: '#ef4444',
};

// Import assets
import tireHard from "@assets/IMG_0385_1768772937370.png";
import tireMedium from "@assets/IMG_0384_1768772937370.png";
import tireSoft from "@assets/IMG_0383_1768772937370.png";
import flagItaly from "@/assets/flag_italy.png";
import flagBelgium from "@/assets/flag_belgium.png";
import flagMonaco from "@/assets/flag_monaco.png";
import flagJapan from "@/assets/flag_japan.png";
import flagUK from "@/assets/flag_uk.png";
import flagAustralia from "@/assets/flag_australia.png";
import flagChina from "@/assets/flag_china.png";
import flagBahrain from "@/assets/flag_bahrain.jpeg";
import trackMelbourne from "@/assets/track_melbourne.png";
import trackChina from "@/assets/track_china.png";
import circuitMonzaRed from "@/assets/circuit_monza_red.png";
import circuitMonzaBlack from "@/assets/circuit_monza_black.png";
import circuitSuzukaRed from "@/assets/circuit_suzuka_red.png";
import circuitSuzukaBlack from "@/assets/circuit_suzuka_black.png";
import circuitMonacoRed from "@/assets/circuit_monaco_red.png";
import circuitMonacoBlack from "@/assets/circuit_monaco_black.png";
import circuitSilverstoneRed from "@/assets/circuit_silverstone_red.png";
import circuitSilverstoneBlack from "@/assets/circuit_silverstone_black.png";
import circuitSpaRed from "@/assets/circuit_spa_red.png";
import circuitSpaBlack from "@/assets/circuit_spa_black.png";
import circuitHungaryBlack from "@/assets/circuit_hungary_black.png";
import trackBahrain from "@/assets/track_bahrain.png";
import { CURRENT_GRAND_PRIX } from "@/lib/currentGrandPrix";
import { ALL_WEEKENDS, weekendForCircuitId, weekendForRound, type GrandPrixWeekend } from "@/lib/grandPrixWeekends";
import { parseWeekendRound } from "@/lib/seasonCalendar";
import { getGrandPrixHistory } from "@/lib/grandPrixHistory";
import { dailyChallengeForDate, generateDailyQuestions } from "@/lib/dailyChallenge";
import { localDayString } from "@/lib/dailyStreak";
import { TelemetryBattleStrip } from "@/components/race/TelemetryBattleStrip";
import simplyLovelyAudio from "@/assets/simply_lovely.m4a";
import logoImage from "@assets/1Asset_3@2x_1767902844976.png";
import chooseTrackVideo from "@assets/choose_TRACK.mp4";

const FLAG_IMAGES: { [circuitId: string]: string } = {
  "monza": flagItaly,
  "spa": flagBelgium,
  "monaco": flagMonaco,
  "suzuka": flagJapan,
  "silverstone": flagUK,
  [CURRENT_GRAND_PRIX.circuitId]: CURRENT_GRAND_PRIX.flagImage,
  "bahrain": flagBahrain,
};

const CIRCUIT_MAP_IMAGES: { [circuitId: string]: { red: string; black: string } } = {
  "monza": { red: circuitMonzaRed, black: circuitMonzaBlack },
  "suzuka": { red: circuitSuzukaRed, black: circuitSuzukaBlack },
  "monaco": { red: circuitMonacoRed, black: circuitMonacoBlack },
  "silverstone": { red: circuitSilverstoneRed, black: circuitSilverstoneBlack },
  "spa": { red: circuitSpaRed, black: circuitSpaBlack },
  // Thin Spa-style line art for setup TRACK — not the thick Live Map ribbon.
  "hungary": { red: circuitHungaryBlack, black: circuitHungaryBlack },
  [CURRENT_GRAND_PRIX.circuitId]:
    CURRENT_GRAND_PRIX.circuitId === 'hungary'
      ? { red: circuitHungaryBlack, black: circuitHungaryBlack }
      : { red: CURRENT_GRAND_PRIX.trackImage, black: CURRENT_GRAND_PRIX.trackImage },
};

// Custom checkered flag icon component
const CheckeredFlag = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
    <path d="M4 21V4" />
    <rect x="4" y="4" width="16" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <rect x="4" y="4" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="12" y="4" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="8" y="6.5" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="16" y="6.5" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="4" y="9" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="12" y="9" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="8" y="11.5" width="4" height="2.5" fill="currentColor" stroke="none" />
    <rect x="16" y="11.5" width="4" height="2.5" fill="currentColor" stroke="none" />
  </svg>
);

const createGrandPrixCircuit = (op: string, weekend: GrandPrixWeekend): Circuit => ({
  id: weekend.circuitId,
  name: weekend.name,
  type: op,
  description: 'Grand Prix',
  mapUrl: '',
  paths: getCircuitPathsForId(weekend.circuitId),
});

const createFreePracticeCircuit = (op: string, weekend: GrandPrixWeekend = CURRENT_GRAND_PRIX): Circuit => ({
  id: weekend.circuitId,
  name: weekend.name,
  type: op,
  description: 'Free Practice',
  mapUrl: '',
  paths: getCircuitPathsForId(weekend.circuitId),
});

const QUICK_RACE_INTRO_KEY = 'quickRaceIntroSeen';

/** Free Practice session lengths; only the full 100 posts to the leaderboard. */
const FP_LAP_OPTIONS = [25, 50, 100];

const createQuickRaceCircuit = (op: string, weekend: GrandPrixWeekend = CURRENT_GRAND_PRIX, label: string = 'Quick Race'): Circuit => ({
  id: weekend.circuitId,
  name: weekend.name,
  type: op,
  description: label,
  mapUrl: '',
  paths: getCircuitPathsForId(weekend.circuitId),
});

function pickRandomWeekend(): GrandPrixWeekend {
  return ALL_WEEKENDS[Math.floor(Math.random() * ALL_WEEKENDS.length)] ?? CURRENT_GRAND_PRIX;
}

const OPERATION_OPTIONS = [
  { label: '+', type: 'Addition' },
  { label: '−', type: 'Subtraction' },
  { label: '×', type: 'Multiplication' },
  { label: '÷', type: 'Division' },
  { label: 'x=?', type: 'Variables' },
];

const playSimplyLovely = () => {
  try {
    const audio = new Audio(simplyLovelyAudio);
    audio.volume = 0.7;
    audio.play();
  } catch (e) {
    // Silent fail
  }
};

const playBoostChargedSound = () => {
  try {
    const ctx = getAudioContext();
    // Play two quick ascending tones for "power up" effect
    [0, 0.1].forEach((delay, i) => {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.type = 'sine';
      oscillator.frequency.value = i === 0 ? 880 : 1320; // A5, E6
      gainNode.gain.setValueAtTime(0.25, ctx.currentTime + delay);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + delay + 0.15);
      oscillator.start(ctx.currentTime + delay);
      oscillator.stop(ctx.currentTime + delay + 0.15);
    });
  } catch (e) {
    // Silent fail
  }
};

const playOvertakeActivatedSound = () => {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(440, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2);
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.3);
  } catch (e) {
    // Silent fail
  }
};

const playAeroChargedSound = () => {
  try {
    const ctx = getAudioContext();
    // Whoosh-like ascending sweep
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(300, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.2);
    gainNode.gain.setValueAtTime(0.2, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.25);
  } catch (e) {
    // Silent fail
  }
};

const playAeroActivatedSound = () => {
  try {
    const ctx = getAudioContext();
    // Wind/whoosh effect using noise-like oscillator
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(200, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.15);
    oscillator.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.3);
    gainNode.gain.setValueAtTime(0.25, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.35);
  } catch (e) {
    // Silent fail
  }
};

export default function Game() {
  const { state, activeProfile, addCoins, incrementStreak, resetStreak, incrementLaps, addCareerPoints, incrementRacesWon, earnBadge, awardWeekendTrophy, touchDailyStreak, settleMilestones, ingestFactResults, updatePersonalBest, recordLocalBest, recordDailyCompletion, recordLapTime, setPlayerName } = useGameState();
  const { isPremium, isLoading: isPurchaseLoading } = usePurchase();
  const [, setLocation] = useLocation();
  /** `/game/free-practice` | `/game/grand-prix` | `/game/quick-race` | `/game/daily` */
  const routeMode = useParams<{ mode?: string }>().mode;
  const isDailyGp = routeMode === 'daily';
  const isQuickRace = routeMode === 'quick-race';
  const isInstantBotRace = isQuickRace || isDailyGp;
  const isProProfile = activeProfile === 'pro';
  const search = useSearch();
  const todayDate = localDayString();
  const todayDaily = dailyChallengeForDate(todayDate);

  // Free Practice can pick any of the 23 circuits (honouring `?circuit=` from Season Map).
  const [fpCircuitId, setFpCircuitIdState] = useState<string>(() => {
    const fromQuery = new URLSearchParams(search).get('circuit');
    if (fromQuery && weekendForCircuitId(fromQuery)) return fromQuery;
    return loadFreePracticeCircuitId(CURRENT_GRAND_PRIX.circuitId);
  });
  const setFpCircuitId = (id: string) => {
    setFpCircuitIdState(id);
    saveFreePracticeCircuitId(id);
  };

  // Race Now picks a fresh 2026 circuit instead of staying stuck on Abu Dhabi.
  const [quickRaceWeekend] = useState<GrandPrixWeekend>(() => pickRandomWeekend());

  const mapWeekend = routeMode === 'grand-prix' ? weekendForRound(parseWeekendRound(search) ?? 0) : undefined;
  const gp: GrandPrixWeekend = isDailyGp
    ? (weekendForCircuitId(todayDaily.circuitId) ?? CURRENT_GRAND_PRIX)
    : isQuickRace
      ? quickRaceWeekend
      : routeMode === 'grand-prix'
        ? (mapWeekend ?? CURRENT_GRAND_PRIX)
        : (weekendForCircuitId(fpCircuitId) ?? CURRENT_GRAND_PRIX);

  /** Leaving a weekend started on the map goes back to its region there, so the new medal shows. */
  const exitHref = mapWeekend ? `/map?region=${mapWeekend.region}` : '/hub';
  const dailyQuestionsRef = useRef<Question[]>([]);
  const dailyQuestionIdxRef = useRef(0);
  const [raceMode, setRaceMode] = useState<'solo' | 'bot' | 'multiplayer'>('bot');
  const [botProgress, setBotProgress] = useState(0);
  const [botLapResults, setBotLapResults] = useState<Array<{
    sectorColor: 'purple' | 'green' | 'yellow';
    botTime: number;
  }>>([]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(
    () => DRIVERS.find(d => d.id === (isProProfile ? 'pro' : 'karting')) ?? null,
  );
  const currentDifficultyRef = useRef<Difficulty>(isProProfile ? 'pro' : 'easy');
  const [selectedCircuit, setSelectedCircuit] = useState<Circuit | null>(() =>
    isDailyGp
      ? createQuickRaceCircuit(todayDaily.operation, gp, 'Daily Grand Prix')
      : isQuickRace
        ? createQuickRaceCircuit('Addition', gp)
        : null,
  );
  const [isPracticeMode, setIsPracticeMode] = useState(() => !isInstantBotRace);
  const [isGrandPrix, setIsGrandPrix] = useState(() => routeMode === 'grand-prix');
  // iPad landscape splits the racing HUD: question/answer/grid left, keypad right.
  const ipadLandscape = useIpadLandscape();
  // Desktop and laptop browsers render the two-pane race instead of the phone stack.
  const isDesktop = useLayoutMode() === 'desktop';
  const [isPreSeasonTesting, setIsPreSeasonTesting] = useState(
    () => routeMode !== 'grand-prix' && !isInstantBotRace,
  );
  const [pstSessionLog, setPstSessionLog] = useState(false);
  /** Free Practice session length. Only full 100-lap sessions post to the leaderboard. */
  const [fpLaps, setFpLapsState] = useState<number>(() => {
    try {
      const n = parseInt(localStorage.getItem('freePracticeLaps') ?? '', 10);
      return FP_LAP_OPTIONS.includes(n) ? n : 100;
    } catch {
      return 100;
    }
  });
  const setFpLaps = (n: number) => {
    setFpLapsState(n);
    try {
      localStorage.setItem('freePracticeLaps', String(n));
    } catch {
      /* ignore */
    }
  };
  const pstStintsRef = useRef<Array<{ startIndex: number; endIndex: number; time: number }>>([]); // tracks each stint's lap range and elapsed time
  const [selectedOperation, setSelectedOperation] = useState<string>(() =>
    isDailyGp ? todayDaily.operation : isQuickRace ? 'Addition' : loadSetupOperation(),
  );
  const [showNamePrompt, setShowNamePrompt] = useState(false);
  const [pendingScoreSubmission, setPendingScoreSubmission] = useState<{
    playerId: string;
    circuitId: string;
    circuitName: string;
    operation: string;
    score: number;
    totalTime: number;
    mistakes: number;
    accuracy: number;
    difficultyAchieved: string;
  } | null>(null);
  const [pendingGPSubmission, setPendingGPSubmission] = useState<Omit<GpWeekendLeaderboardSubmission, 'playerName'> | null>(null);
  const [pendingQuickRaceSubmission, setPendingQuickRaceSubmission] = useState<Omit<QuickRaceLeaderboardSubmission, 'playerName'> | null>(null);
  const [leaderboardNotice, setLeaderboardNotice] = useState<string | null>(null);

  const handleWriteResult = (result: 'inserted' | 'updated' | 'kept') => {
    if (result === 'inserted' || result === 'updated') {
      setLeaderboardNotice('Personal best posted');
    } else {
      setLeaderboardNotice('Below your global best');
    }
  };

  const handleWriteError = () => {
    setLeaderboardNotice('Couldn’t reach the leaderboard.');
  };

  /** Name prompt confirmed: post whatever submission was waiting on a name, then clear it. */
  const flushPendingSubmissions = (playerName: string) => {
    if (pendingScoreSubmission) {
      submitFpLeaderboardEntry({ ...pendingScoreSubmission, playerName }).then(handleWriteResult).catch(handleWriteError);
    }
    if (pendingGPSubmission) {
      submitGpWeekendEntry({ ...pendingGPSubmission, playerName }).then(handleWriteResult).catch(handleWriteError);
    }
    if (pendingQuickRaceSubmission) {
      submitQuickRaceEntry({ ...pendingQuickRaceSubmission, playerName }).then(handleWriteResult).catch(handleWriteError);
    }
    setPendingScoreSubmission(null);
    setPendingGPSubmission(null);
    setPendingQuickRaceSubmission(null);
  };

  /** Local leaderboard tier result for the session just finished (drives the finish-screen rows). */
  const [localBestOutcome, setLocalBestOutcome] = useState<{
    board: LocalBoard;
    session: LocalSession;
    entry: LocalBestEntry;
    previous: LocalBestEntry | null;
    isNew: boolean;
  } | null>(null);

  const commitLocalBest = (board: LocalBoard, session: LocalSession, entry: LocalBestEntry) => {
    const key = localBestKey(board, gp.circuitId, selectedOperation, session);
    const { previous, isNew } = recordLocalBest(key, entry);
    setLocalBestOutcome({ board, session, entry, previous, isNew });
  };
  const [pstCycleCount, setPstCycleCount] = useState(0);
  const [nameInput, setNameInput] = useState('');
  // Grand Prix session state
  const [grandPrixPhase, setGrandPrixPhase] = useState<'rw_practice' | 'rw_qualifying' | 'rw_race'>('rw_practice');
  const dynamicDifficultyRef = useRef<DynamicDifficultyState | null>(null);
  const [grandPrixLockedDifficulty, setGrandPrixLockedDifficulty] = useState<Difficulty | null>(null);
  const [grandPrixPolePosition, setGrandPrixPolePosition] = useState(false);
  const polePositionUsedRef = useRef(false);
  const [grandPrixPracticeCompleted, setGrandPrixPracticeCompleted] = useState(false);
  const [grandPrixQualifyingCompleted, setGrandPrixQualifyingCompleted] = useState(false);
  const [gpRaceFlash, setGpRaceFlash] = useState<'purple' | 'green' | 'yellow' | 'red' | null>(null);
  const [showFinalLap, setShowFinalLap] = useState(false);
  const [showRetireConfirm, setShowRetireConfirm] = useState(false);
  const [showRetireDnf, setShowRetireDnf] = useState(false);
  const retireLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dynamicDifficultyDisplay, setDynamicDifficultyDisplay] = useState<Difficulty>('beginner');
  // Free Practice only — GP Practice is always adaptive; Quick Race is always adaptive
  const [difficultyMode, setDifficultyMode] = useState<DifficultyMode>(() =>
    routeMode === 'quick-race' ? 'adaptive' : loadDifficultyMode(),
  );
  const [lockedDifficulty, setLockedDifficulty] = useState<Difficulty>(() => loadLockedDifficulty());

  // Force sim mode on for Grand Prix and Pre-Season Testing; Quick Race and Daily GP are always 20 laps
  const effectiveSimMode = isInstantBotRace
    ? false
    : (isGrandPrix || isPreSeasonTesting) ? true : state.simMode;

  /**
   * Power-ups by mode (Garage toggle removed):
   * Grand Prix — on for Practice, Qualifying, and Race Day.
   * Quick Race / Daily GP / Free Practice — off.
   */
  const powerUpsEnabled = isGrandPrix;

  const leaderboardHref = isGrandPrix
    ? `/leaderboard?mode=grand-prix&circuit=${gp.circuitId}&operation=${encodeURIComponent(selectedOperation)}`
    : isQuickRace
      ? `/leaderboard?mode=quick-race&circuit=${gp.circuitId}`
      : `/leaderboard?mode=free-practice&circuit=${gp.circuitId}&operation=${encodeURIComponent(selectedOperation)}`;

  const raceLength = (() => {
    if (isInstantBotRace) return RACE_LENGTH;
    if (isPracticeMode && !isGrandPrix) return fpLaps;
    if (!selectedCircuit) return RACE_LENGTH;
    if (isGrandPrix && grandPrixPhase === 'rw_practice') return GRAND_PRIX_PRACTICE_LENGTH;
    if (isGrandPrix && grandPrixPhase === 'rw_qualifying') return RACE_LENGTH;
    return getRaceLength(selectedCircuit.id, !isPracticeMode && effectiveSimMode);
  })();
  const botFinished = botProgress >= raceLength;
  const [selectedTab, setSelectedTab] = useState<'race' | 'practice' | 'rw_practice' | 'rw_qualifying' | 'rw_race' | 'testing'>('race');
  const [isPaused, setIsPaused] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'incorrect'>('idle');
  const [progress, setProgress] = useState(0);

  const [lapResults, setLapResults] = useState<Array<{
    result: 'correct' | 'incorrect';
    speed: 'fast' | 'normal' | 'slow';
    question: string;
    playerAnswer: number;
    correctAnswer: number;
    sectorColor: 'green' | 'purple' | 'yellow' | 'red';
    responseTime: number;
    wrongAttempts?: number[];
    /** Mastery key (lib/factMastery.ts); the reward effect folds these in. */
    fact?: string;
    /** The extra sector an AERO/OVERTAKE gain adds; not a second answer. */
    isBonus?: boolean;
  }>>([]);
  const [mistakes, setMistakes] = useState(0);
  const [inPurpleMode, setInPurpleMode] = useState(false);
  /** Free Practice: lit after an all-purple circuit tour until next non-purple sector. */
  const [purpleLapLit, setPurpleLapLit] = useState(false);
  const questionStartTimeRef = useRef<number>(Date.now());
  // Track the best time for each sector and who holds it (F1-style competitive timing)
  const [revealedAttempts, setRevealedAttempts] = useState<Set<string>>(new Set());
  const [gameStatus, setGameStatus] = useState<'selecting' | 'countdown' | 'go' | 'racing' | 'finished' | 'crashed' | 'paywall'>(() =>
    routeMode === 'quick-race' ? 'countdown' : 'selecting',
  );
  // Race Weekend modes (Free Practice + Grand Prix) race in landscape on iPad. The lock is
  // taken when the lights are about to start (see handleStartRace) so the setup card still
  // follows the device; it is released back at setup and on unmount. No-op off iPad.
  const raceWeekendOnIpad = (isGrandPrix || isPreSeasonTesting) && isIpad();
  const [awaitingLandscape, setAwaitingLandscape] = useState(false);
  useEffect(() => {
    if (gameStatus === 'selecting') void unlockOrientation();
  }, [gameStatus]);
  useEffect(() => () => { void unlockOrientation(); }, []);
  /** First-run Quick Race onboarding — holds the start lights until dismissed. */
  const [showQuickRaceIntro, setShowQuickRaceIntro] = useState(() => {
    if (routeMode !== 'quick-race') return false;
    try {
      return !localStorage.getItem(QUICK_RACE_INTRO_KEY);
    } catch {
      return false;
    }
  });
  const [elapsedTime, setElapsedTime] = useState(0);
  const [countdownLight, setCountdownLight] = useState(0);
  const [finalMistakes, setFinalMistakes] = useState(0);
  const [showCrashDebrief, setShowCrashDebrief] = useState(false);
  const [showPenalty, setShowPenalty] = useState(false);
  const [showFiveSecPenalty, setShowFiveSecPenalty] = useState(false);
  const [penaltyMessage, setPenaltyMessage] = useState<{ text: string; color: string }>({ text: '', color: 'red' });
  const [mistakeLog, setMistakeLog] = useState<Array<{ question: string; yourAnswer: number; correctAnswer: number }>>([]);
  const [questionAttempts, setQuestionAttempts] = useState(0);
  const [currentSectorRed, setCurrentSectorRed] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  // OVERTAKE system state (energy bar based)
  const [overtakeEnergy, setOvertakeEnergy] = useState(0);           // 0-100% energy meter
  const [overtakeActive, setOvertakeActive] = useState(false);       // Currently draining?
  const [overtakeStartTime, setOvertakeStartTime] = useState<number | null>(null);
  const [overtakeStartEnergy, setOvertakeStartEnergy] = useState(0);
  const [botFrozen, setBotFrozen] = useState(false);        // Bot freeze state
  const [showBoostMessage, setShowBoostMessage] = useState<string | null>(null);
  const [overtakeAvailable, setOvertakeAvailable] = useState(false);       // Latched availability
  const overtakeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const overtakeRemainingRef = useRef<number>(0);  // Remaining ms when paused
  const wrongAttemptsRef = useRef<number[]>([]);
  // Team radio (lib/answerReveal.ts): the answer the second miss reveals, and the key hold after it.
  // The token voids a reveal still waiting on its red flash when the session moves on.
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null);
  const [radioHold, setRadioHold] = useState(false);
  const radioTokenRef = useRef(0);
  const inputLocked = feedback !== 'idle' || radioHold;
  // Questions answered by the radio wait here to be asked again (REASK_AFTER questions on).
  const questionSerialRef = useRef(0);
  const reaskQueueRef = useRef<Reask<Question>[]>([]);
  // AERO system state (DRS-style zone-based)
  const [aeroZones, setAeroZones] = useState<number[]>([]);           // Zone start positions
  const [aeroAvailable, setAeroAvailable] = useState(false);          // Currently in an unused zone?
  const [aeroActive, setAeroActive] = useState(false);                // Activated in this zone?
  const [aeroUsedZones, setAeroUsedZones] = useState<Set<number>>(new Set()); // Track used zones
  const [showAeroMessage, setShowAeroMessage] = useState<string | null>(null);
  // Desktop key strip echo: which physical key was just pressed. Display only.
  const keyEcho = useKeyEcho(isDesktop && (gameStatus === 'racing' || gameStatus === 'go'));
  const penaltyTimeRef = useRef(0);
  const raceStartTimeRef = useRef<number | null>(null);
  const pauseStartTimeRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(state.soundEnabled);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const sectorBestTimesRef = useRef<Array<{bestTime: number; holder: 'player' | 'bot'}>>([]);

  useEffect(() => {
    soundEnabledRef.current = state.soundEnabled;
  }, [state.soundEnabled]);

  // Latch OVERTAKE availability: once within range, stays available until explicitly cleared
  useEffect(() => {
    // Latch ON: once player is behind bot and within 2 sectors, mark available
    // In practice mode, available whenever there's energy
    if (
      !overtakeAvailable &&
      !overtakeActive &&
      overtakeEnergy > 0 &&
      (isPracticeMode || (botProgress > progress && (botProgress - progress) <= 2 && !botFinished)) &&
      gameStatus === 'racing'
    ) {
      setOvertakeAvailable(true);
    }
    // Latch OFF: clear if energy gone, bot finished (not in practice), or race not active
    if (
      overtakeAvailable &&
      !overtakeActive &&
      (overtakeEnergy <= 0 || (!isPracticeMode && botFinished) || gameStatus !== 'racing')
    ) {
      setOvertakeAvailable(false);
    }
  }, [botProgress, progress, overtakeEnergy, overtakeActive, botFinished, gameStatus, overtakeAvailable]);


  // Keep difficulty ref in sync with selected driver
  useEffect(() => {
    if (selectedDriver?.difficulty) {
      currentDifficultyRef.current = selectedDriver.difficulty;
    }
  }, [selectedDriver]);

  // Cleanup OVERTAKE timer on unmount or game end
  useEffect(() => {
    if (gameStatus === 'finished' || gameStatus === 'crashed') {
      if (overtakeTimerRef.current) {
        clearTimeout(overtakeTimerRef.current);
        overtakeTimerRef.current = null;
      }
      setOvertakeActive(false);
      setBotFrozen(false);
    }
  }, [gameStatus]);

  // Set the moment the player's final answer lands. The bot's pending lap timer checks it, so the
  // bot cannot finish during Race Day's 600 ms hand-off to finishRace and flip a result already won.
  const playerCrossedLineRef = useRef(false);
  useEffect(() => {
    if (gameStatus === 'countdown' || gameStatus === 'selecting') playerCrossedLineRef.current = false;
  }, [gameStatus]);

  // Rewards settle once per finished session: daily streak, fact mastery, the
  // weekend trophy on Race Day, then any milestone badges. Runs as an effect
  // rather than inside finishRace so lapResults is complete, and re-arms the
  // moment the screen leaves 'finished' (restart, or the next GP phase).
  const rewardsSettledRef = useRef(false);
  const [rewardOutcome, setRewardOutcome] = useState<RewardOutcome | null>(null);
  const [showTrophySplash, setShowTrophySplash] = useState(false);
  useEffect(() => {
    if (gameStatus !== 'finished') {
      rewardsSettledRef.current = false;
      setRewardOutcome(null);
      setShowTrophySplash(false);
      return;
    }
    if (rewardsSettledRef.current) return;
    rewardsSettledRef.current = true;

    const streak = touchDailyStreak();
    const mastery = ingestFactResults(lapResults);

    const isRaceDay = isGrandPrix && grandPrixPhase === 'rw_race';
    let trophy: RewardOutcome['trophy'] = null;
    if (isRaceDay) {
      const tier = weekendTrophyTier({ beatBot: raceMode === 'bot' && !botFinished, pole: grandPrixPolePosition });
      const status = awardWeekendTrophy({
        id: trophyId(gp.season, gp.round, gp.circuitId),
        season: gp.season,
        round: gp.round,
        circuitId: gp.circuitId,
        name: gp.name,
        tier,
        operation: selectedOperation,
        at: Date.now(),
      });
      trophy = { status, tier, name: gp.name };
      if (status !== 'unchanged') setShowTrophySplash(true);
    }

    // Streak, lap and win badges settle inside touchDailyStreak (finishRace has already saved
    // totalLaps and racesWon); mastery, Championship, Daily and Pro badges settle here.
    const wonOnPro = raceMode === 'bot' && !botFinished && currentDifficultyRef.current === 'pro';
    const newBadges = [
      ...streak.badges,
      ...settleMilestones({
        allPurpleRaceDay: isRaceDay && lapResults.length > 0 && lapResults.every((r) => r.sectorColor === 'purple'),
        proWin: wonOnPro,
      }),
    ];
    announceRewards({ badges: newBadges, saved: streak.saved, pitStopEarned: streak.pitStopEarned });

    setRewardOutcome({
      trophy,
      badges: newBadges,
      streak: {
        change: streak.change,
        count: streak.streak.count,
        saved: streak.saved,
        pitStopEarned: streak.pitStopEarned,
        pitStops: streak.streak.pitStops,
      },
      callout: pickCallout(mastery),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus]);

  // Sync raceMode with selectedTab - race mode always uses bot, practice uses solo
  useEffect(() => {
    if (selectedTab === 'race' && !isPracticeMode) {
      setRaceMode('bot');
    } else if (selectedTab === 'practice' || isPracticeMode) {
      setRaceMode('solo');
    }
  }, [selectedTab, isPracticeMode]);

  // Handle mode query parameter from navigation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'practice') {
      setSelectedTab('practice');
      setIsPracticeMode(true);
      // raceMode will be synced by the useEffect above
      setGameStatus('selecting');
      // Auto-select first driver for practice
      if (!selectedDriver) {
        setSelectedDriver(DRIVERS[0]);
      }
    } else if (mode === 'race') {
      setSelectedTab('race');
      setIsPracticeMode(false);
      // raceMode will be synced by the useEffect above
      setGameStatus('selecting');
      // Auto-select first driver for race
      if (!selectedDriver) {
        setSelectedDriver(DRIVERS[0]);
      }
    }
    // Clear the query param to avoid re-triggering
    if (mode) {
      window.history.replaceState({}, '', '/game');
    }
  }, []);

  // Notify App.tsx when entering/leaving race states (hides video & pauses music).
  // Race Day (GP rw_race) also hides the global mute button: its header is hidden and
  // RETIRE sits in the top-right corner where the button would otherwise overlap it.
  useEffect(() => {
    const isRacing = gameStatus === 'countdown' || gameStatus === 'go' || gameStatus === 'racing' || gameStatus === 'finished' || gameStatus === 'crashed';
    const hideSoundToggle = isRacing && isGrandPrix && grandPrixPhase === 'rw_race';
    window.dispatchEvent(new CustomEvent('racingStateChange', { detail: { racing: isRacing, hideSoundToggle } }));
    return () => {
      window.dispatchEvent(new CustomEvent('racingStateChange', { detail: { racing: false, hideSoundToggle: false } }));
    };
  }, [gameStatus, isGrandPrix, grandPrixPhase]);

  // Countdown sequence: 5 lights, then immediately start racing
  useEffect(() => {
    if (gameStatus === 'countdown' && selectedCircuit && selectedDriver && !showQuickRaceIntro) {
      const currentRaceLength = raceLength;

      // Initialize AERO zones: none outside the Grand Prix, so AERO stays off there even from the keyboard
      const zones = getSessionAeroZones(currentRaceLength, {
        powerUpsEnabled,
        practice: isPracticeMode,
        simMode: effectiveSimMode,
      });
      setAeroZones(zones);
      setAeroUsedZones(new Set());
      setAeroAvailable(false);
      setAeroActive(false);

      // GP Practice is Adaptive on Junior and locked Pro on Adult/Pro profile.
      // Daily GP uses deterministic seeded questions (Pro on Adult profile, Medium on Junior).
      const isGpPractice = isGrandPrix && grandPrixPhase === 'rw_practice';
      const isPstAdaptive = isPreSeasonTesting && difficultyMode === 'adaptive';
      const isPstLocked = isPreSeasonTesting && difficultyMode === 'locked';
      const isDynamicPractice = !isProProfile && !isDailyGp && (isGpPractice || isPstAdaptive || isQuickRace);

      const raceDifficulty: Difficulty = isDailyGp
        ? (isProProfile ? 'pro' : 'medium')
        : isProProfile && (isGrandPrix || isQuickRace)
          ? 'pro'
          : (isGrandPrix && grandPrixLockedDifficulty && grandPrixPhase !== 'rw_practice')
            ? grandPrixLockedDifficulty
            : isPstLocked
              ? lockedDifficulty
              : isDynamicPractice
                ? 'beginner'
                : selectedDriver.difficulty;
      currentDifficultyRef.current = raceDifficulty;

      if (isDailyGp) {
        dailyQuestionsRef.current = generateDailyQuestions(todayDate, raceDifficulty);
        dailyQuestionIdxRef.current = 0;
        dynamicDifficultyRef.current = null;
        setDynamicDifficultyDisplay(raceDifficulty);
      } else if (isDynamicPractice) {
        dynamicDifficultyRef.current = initDynamicDifficulty('beginner');
        setDynamicDifficultyDisplay('beginner');
      } else {
        dynamicDifficultyRef.current = null;
        setDynamicDifficultyDisplay(raceDifficulty);
      }

      // Reset pole position used flag for Grand Prix race
      polePositionUsedRef.current = false;

      let lightCount = 0;
      const interval = setInterval(() => {
        if (lightCount >= 5) {
          clearInterval(interval);
          if (soundEnabledRef.current) {
            playBeep(1200, 200);
          }
          resetTeamRadio();
          if (isDailyGp && dailyQuestionsRef.current.length > 0) {
            setQuestion(dailyQuestionsRef.current[0]);
            dailyQuestionIdxRef.current = 1;
          } else {
            setQuestion(generateQuestion(selectedCircuit.id, raceDifficulty, false, 0, undefined, (isGrandPrix || isPreSeasonTesting || isInstantBotRace) ? selectedOperation : undefined));
          }
          questionStartTimeRef.current = Date.now();
          setGameStatus('racing');
          return;
        }
        if (soundEnabledRef.current) {
          playBeep(800, 150);
        }
        lightCount++;
        setCountdownLight(lightCount);
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [gameStatus, selectedCircuit, selectedDriver, effectiveSimMode, difficultyMode, lockedDifficulty, isGrandPrix, isPreSeasonTesting, isQuickRace, isDailyGp, isInstantBotRace, isProProfile, todayDate, grandPrixPhase, grandPrixLockedDifficulty, isPracticeMode, raceLength, selectedOperation, showQuickRaceIntro, powerUpsEnabled]);


  // Timer Logic - only runs during racing and not paused
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameStatus === 'racing' && !isPaused && !showNamePrompt) {
      if (raceStartTimeRef.current === null) {
        raceStartTimeRef.current = Date.now();
      } else if (pauseStartTimeRef.current !== null) {
        // Resuming: move the race and question start times forward by the paused duration
        const now = Date.now();
        const pausedDuration = now - pauseStartTimeRef.current;
        raceStartTimeRef.current = raceStartTimeRef.current + pausedDuration;
        // A question that appeared during the pause (the 600 ms hand-off) starts its clock now
        questionStartTimeRef.current = Math.min(questionStartTimeRef.current + pausedDuration, now);
      }
      // Cleared on every start so a race that ended paused can't shift the next one
      pauseStartTimeRef.current = null;
      interval = setInterval(() => {
        const baseTime = Date.now() - raceStartTimeRef.current!;
        setElapsedTime(baseTime + penaltyTimeRef.current);
      }, 10);
    } else if ((isPaused || showNamePrompt) && raceStartTimeRef.current !== null && pauseStartTimeRef.current === null) {
      // When pausing or showing name prompt, record when, so resuming can take the paused time off the clocks
      pauseStartTimeRef.current = Date.now();
    }
    return () => clearInterval(interval);
  }, [gameStatus, isPaused, showNamePrompt]);

  useEffect(() => () => {
    if (retireLeaveTimerRef.current) clearTimeout(retireLeaveTimerRef.current);
    radioTokenRef.current += 1; // no reveal or chirp after leaving
  }, []);

  // Guard: a race can't run without a circuit, so fall back to setup.
  // Quick Race & Daily GP have no setup screen — keep countdown if the circuit is briefly unset.
  useEffect(() => {
    if (!selectedCircuit && (gameStatus === 'countdown' || gameStatus === 'go' || gameStatus === 'racing' || gameStatus === 'finished' || gameStatus === 'crashed')) {
      if (!isInstantBotRace) setGameStatus('selecting');
    }
  }, [selectedCircuit, gameStatus, isInstantBotRace]);

  // Quick Race & Daily GP: never linger on selecting — push into countdown once circuit+driver are ready.
  useEffect(() => {
    if (isInstantBotRace && gameStatus === 'selecting' && selectedCircuit && selectedDriver) {
      setGameStatus('countdown');
    }
  }, [isInstantBotRace, gameStatus, selectedCircuit, selectedDriver]);

  /**
   * Entering `/game/:mode` initializes the circuit, operation, and phase flags.
   * Quick Race and Daily Grand Prix skip setup and launch straight into countdown.
   */
  useEffect(() => {
    const grandPrix = routeMode === 'grand-prix';
    const quickRace = routeMode === 'quick-race';
    const dailyGp = routeMode === 'daily';
    const seedDriver = DRIVERS.find(d => d.id === (isProProfile ? 'pro' : 'karting'));
    if (seedDriver) {
      setSelectedDriver(seedDriver);
      localStorage.setItem('lastSelectedDriverId', seedDriver.id);
    }
    setIsGrandPrix(grandPrix);
    setIsPreSeasonTesting(!grandPrix && !quickRace && !dailyGp);
    dynamicDifficultyRef.current = null;
    if (dailyGp) {
      setIsPracticeMode(false);
      setRaceMode('bot');
      setSelectedOperation(todayDaily.operation);
      setDifficultyMode('locked');
      setSelectedCircuit(createQuickRaceCircuit(todayDaily.operation, gp, 'Daily Grand Prix'));
      setSelectedTab('race');
      setBotProgress(0);
      setBotLapResults([]);
      sectorBestTimesRef.current = [];
      setGameStatus('countdown');
    } else if (quickRace) {
      setIsPracticeMode(false);
      setRaceMode('bot');
      setSelectedOperation('Addition');
      setDifficultyMode(isProProfile ? 'locked' : 'adaptive');
      setSelectedCircuit(createQuickRaceCircuit('Addition', gp));
      setSelectedTab('race');
      setBotProgress(0);
      setBotLapResults([]);
      sectorBestTimesRef.current = [];
      setGameStatus('countdown');
    } else if (grandPrix) {
      setIsPracticeMode(true);
      setRaceMode('solo');
      setSelectedCircuit(createGrandPrixCircuit(selectedOperation, gp));
      setGrandPrixPhase('rw_practice');
      setGrandPrixLockedDifficulty(isProProfile ? 'pro' : null);
      setGrandPrixPolePosition(false);
      setGrandPrixPracticeCompleted(false);
      setGrandPrixQualifyingCompleted(false);
      setSelectedTab('rw_practice');
      setGameStatus('selecting');
    } else {
      setIsPracticeMode(true);
      setRaceMode('solo');
      setDifficultyMode(loadDifficultyMode());
      setLockedDifficulty(loadLockedDifficulty());
      setSelectedCircuit(createFreePracticeCircuit(selectedOperation, gp));
      setSelectedTab('testing');
      setGameStatus('selecting');
    }
    initAudio();
    // Deliberately keyed on the route, round and active profile only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeMode, gp.round, activeProfile]);

  // Keyboard input for desktop
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameStatus !== 'racing' && gameStatus !== 'go') return;
      if (feedback !== 'idle' || radioHold) return;
      if (isPaused) return;

      if (e.key >= '0' && e.key <= '9') {
        setAnswer(prev => prev + e.key);
      } else if (e.key === 'Backspace') {
        setAnswer(prev => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Clear' || e.key === '-') {
        e.preventDefault();
        handleAero();
      } else if (e.key === '\\' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleOvertake();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameStatus, feedback, radioHold, question, answer, selectedCircuit, progress, mistakes, isPaused, aeroAvailable, aeroActive, overtakeEnergy, overtakeActive, overtakeAvailable, botFinished]);

  const handleDriverSelect = (driver: Driver) => {
    initAudio();
    setSelectedDriver(driver);
    localStorage.setItem('lastSelectedDriverId', driver.id);
    if (isGrandPrix) {
      setSelectedCircuit(createGrandPrixCircuit(selectedOperation, gp));
    } else if (isPreSeasonTesting) {
      setSelectedCircuit(createFreePracticeCircuit(selectedOperation, gp));
    }
    setGameStatus('selecting');
  };

  const formatTime = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    const milliseconds = ms % 1000;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
  };

  const exportTelemetryCSV = () => {
    const lines: string[] = [];
    
    // Header info
    lines.push('F1 MATH RACER - TELEMETRY EXPORT');
    lines.push(`Circuit,${selectedCircuit?.name || 'Unknown'}`);
    lines.push(`Difficulty,${selectedDriver?.name || 'Unknown'}`);
    lines.push(`Total Time,${formatTime(elapsedTime)}`);
    lines.push(`Total Mistakes,${finalMistakes}`);
    lines.push(`Accuracy,${Math.max(0, Math.round(((raceLength - finalMistakes) / raceLength) * 100))}%`);
    lines.push('');
    
    // Lap-by-lap analytics
    lines.push('LAP ANALYTICS');
    lines.push('Lap,Question,Your Answer,Correct Answer,Result,Speed,Response Time (ms),Sector Color');
    lapResults.forEach((lap, index) => {
      lines.push(`${index + 1},${lap.question},${lap.playerAnswer},${lap.correctAnswer},${lap.result},${lap.speed},${lap.responseTime},${lap.sectorColor}`);
    });
    lines.push('');
    
    // Mistake review
    if (mistakeLog.length > 0) {
      lines.push('MISTAKE REVIEW');
      lines.push('Question,Your Answer,Correct Answer');
      mistakeLog.forEach((mistake) => {
        lines.push(`${mistake.question},${mistake.yourAnswer},${mistake.correctAnswer}`);
      });
    }
    
    // Create shareable content
    const csvContent = lines.join('\n');

    // Use Web Share API if available (works on iOS)
    if (navigator.share) {
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const file = new File([blob], `telemetry_${selectedCircuit?.id || 'race'}_${Date.now()}.csv`, { type: 'text/csv' });

      navigator.share({
        title: 'F1 Math Racer - Race Telemetry',
        text: `Race Results: ${selectedCircuit?.name || 'Race'} - ${formatTime(elapsedTime)} - ${Math.max(0, Math.round(((raceLength - finalMistakes) / raceLength) * 100))}% accuracy`,
        files: [file]
      }).catch(() => {
        // If file sharing fails, try without file
        navigator.share({
          title: 'F1 Math Racer - Race Telemetry',
          text: `Race Results: ${selectedCircuit?.name || 'Race'}\nTime: ${formatTime(elapsedTime)}\nAccuracy: ${Math.max(0, Math.round(((raceLength - finalMistakes) / raceLength) * 100))}%\nMistakes: ${finalMistakes}`
        }).catch(() => {});
      });
    } else {
      // Fallback: download CSV
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `telemetry_${selectedCircuit?.id || 'race'}_${Date.now()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  };

  const handleCircuitSelect = (circuit: Circuit) => {
    initAudio();
    setSelectedCircuit(circuit);
  };

  // Setup-card handlers. The card plays the click for every row, so these only apply
  // and persist — do not add a `playCarouselClick` here or it will double up.

  /** Pick a level, exploding the chosen rung back into mode + locked. */
  const chooseLevel = (opt: DifficultyDrumOption) => {
    if (opt.mode === 'adaptive') {
      setDifficultyMode('adaptive');
      saveDifficultyPrefs('adaptive', lockedDifficulty);
    } else {
      setDifficultyMode('locked');
      setLockedDifficulty(opt.locked!);
      saveDifficultyPrefs('locked', opt.locked!);
    }
  };

  /** Pick the maths type: apply, persist, and rebuild the circuit around it. */
  const chooseOperation = (op: string) => {
    setSelectedOperation(op);
    saveSetupOperation(op);
    setSelectedCircuit(isGrandPrix ? createGrandPrixCircuit(op, gp) : createFreePracticeCircuit(op, gp));
  };

  const beginRace = () => {
    if (!selectedCircuit) return;
    if (isPreSeasonTesting && difficultyMode === 'locked') {
      setSelectedDriver(driverForDifficulty(lockedDifficulty));
    }
    setBotProgress(0);
    setBotLapResults([]);
    sectorBestTimesRef.current = []; // Reset sector best times for new race
    // Preview: FORCE_PURPLE_LAP_PREVIEW, or localStorage.setItem('f1-preview-purple-lap','1')
    const previewPurpleLap =
      FORCE_PURPLE_LAP_PREVIEW ||
      (typeof localStorage !== 'undefined' &&
        localStorage.getItem('f1-preview-purple-lap') === '1');
    const freePracticePreview = Boolean(previewPurpleLap && isPracticeMode && !isGrandPrix);
    setPurpleLapLit(freePracticePreview);
    if (freePracticePreview && earnBadge(BADGE_EVERYTHING_IS_PURPLE)) {
      toast({
        title: 'Badge unlocked',
        description: 'All Purple!',
      });
    }
    // Ensure race mode has bot opponent (practice mode uses solo)
    if (!isPracticeMode) {
      setRaceMode('bot');
    } else {
      setRaceMode('solo');
    }
    setLeaderboardNotice(null);
    setLocalBestOutcome(null);
    setGameStatus('countdown');
  };

  // iPad Race Weekend: if the iPad is held portrait, ask for a flip first and hold the
  // lights until it happens; otherwise lock landscape and go straight to the countdown.
  const handleStartRace = () => {
    if (!selectedCircuit) return;
    if (raceWeekendOnIpad && isPortrait()) {
      setAwaitingLandscape(true);
      return;
    }
    if (raceWeekendOnIpad) void lockLandscapeOnIpad();
    beginRace();
  };

  useEffect(() => {
    if (!awaitingLandscape) return;
    const mql = window.matchMedia('(orientation: landscape)');
    const onChange = () => {
      if (!mql.matches) return;
      setAwaitingLandscape(false);
      void lockLandscapeOnIpad();
      beginRace();
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
    // beginRace closes over current setup state; the effect re-subscribes whenever the prompt opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingLandscape]);

  /** Drop the radio and its re-asks, and void a reveal or hold still waiting on a timer. */
  const resetTeamRadio = () => {
    radioTokenRef.current += 1;
    setRevealedAnswer(null);
    setRadioHold(false);
    questionSerialRef.current = 0;
    reaskQueueRef.current = [];
  };

  /** The second miss: the answer goes up as ghost digits and the keys hold. The bot keeps driving. */
  const startTeamRadio = (q: Question) => {
    const token = radioTokenRef.current;
    setRevealedAnswer(String(q.answer));
    setRadioHold(true);
    reaskQueueRef.current = queueReask(reaskQueueRef.current, q, questionSerialRef.current);
    if (soundEnabledRef.current) playRadioChirp();
    setTimeout(() => {
      if (radioTokenRef.current === token) setRadioHold(false);
    }, RADIO_HOLD_MS);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!question || feedback !== 'idle' || radioHold || gameStatus !== 'racing' || !selectedCircuit) return;

    const val = parseInt(answer);
    if (isNaN(val)) return;

    // Calculate response time for all answers
    const responseTime = Date.now() - questionStartTimeRef.current;

    if (val === question.answer) {
      // Override sector color to red if player needed retries on this question
      const hadRetries = questionAttempts > 0;
      setQuestionAttempts(0);
      setCurrentSectorRed(false);
      setFeedback('correct');
      if (soundEnabledRef.current) {
        playCorrectSound();
      }
      
      // Sector timing and coloring
      let speed: 'fast' | 'normal' | 'slow';
      let sectorColor: 'green' | 'purple' | 'yellow' | 'red' = 'green';

      if (isPracticeMode) {
        // Practice mode: bot-time threshold sector coloring
        const botTime = question.botTime;
        if (responseTime < botTime * 0.5) {
          sectorColor = 'purple';
          speed = 'fast';
        } else if (responseTime < botTime) {
          sectorColor = 'green';
          speed = 'fast';
        } else if (responseTime < botTime * 1.5) {
          sectorColor = 'yellow';
          speed = 'normal';
        } else {
          sectorColor = 'yellow';
          speed = 'slow';
        }
        setInPurpleMode(sectorColor === 'purple');
      } else {
        // Race mode: F1-style competitive sector timing
        // - PURPLE = fastest time for this sector (only one driver)
        // - GREEN = correct answer, within 1.5x of best time
        // - YELLOW = correct answer, slower than 1.5x best time

        const sectorIndex = progress; // Current sector index (0-based)
        const currentBest = sectorBestTimesRef.current[sectorIndex];

        // Check if player has the overall fastest time for this sector
        if (!currentBest || responseTime < currentBest.bestTime) {
          // Player has new best time for this sector - gets purple
          sectorColor = 'purple';
          speed = 'fast';

          // If bot previously had purple on this sector, demote to green
          if (currentBest?.holder === 'bot') {
            setBotLapResults(prev => {
              const updated = [...prev];
              if (updated[sectorIndex]?.sectorColor === 'purple') {
                updated[sectorIndex] = { ...updated[sectorIndex], sectorColor: 'green' };
              }
              return updated;
            });
          }

          // Update the sector best times - sync ref immediately to avoid race condition
          const newBestTime = { bestTime: responseTime, holder: 'player' as const };
          sectorBestTimesRef.current = [...sectorBestTimesRef.current];
          sectorBestTimesRef.current[sectorIndex] = newBestTime;
        } else {
          // Player didn't beat the best - check if within threshold
          const threshold = currentBest.bestTime * 1.5;
          if (responseTime <= threshold) {
            // GREEN - within 1.5x of best time
            sectorColor = 'green';
            speed = 'fast';
          } else {
            // YELLOW - slower than 1.5x best time
            sectorColor = 'yellow';
            speed = 'slow';
          }
        }

        // Force red sector if player needed retries (race mode only)
        if (hadRetries && !isPracticeMode) {
          sectorColor = 'red';
        }

        // Purple mode state tracks if currently in a purple streak (for UI effects)
        const newPurpleMode = sectorColor === 'purple';
        setInPurpleMode(newPurpleMode);
      }

      if (isGrandPrix && grandPrixPhase === 'rw_race') {
        setGpRaceFlash(sectorColor);
      }

      // Standard coins (no more DRS zones)
      addCoins(10);
      incrementStreak();
      incrementLaps();
      // OVERTAKE energy harvesting: speed-based, faster answers harvest more energy
      // Only when OVERTAKE is not active and power-ups enabled
      if ((raceMode === 'bot' || isPracticeMode) && !overtakeActive && powerUpsEnabled) {
        const energyGain = calculateEnergyHarvest(
          responseTime,
          currentDifficultyRef.current,
          question.operation || 'Addition'
        );
        setOvertakeEnergy(prev => Math.min(prev + energyGain, 100));
      }

      // Update dynamic difficulty for GP Practice, Free Practice Adaptive, and Quick Race
      const shouldAdaptDifficulty =
        (isGrandPrix && grandPrixPhase === 'rw_practice') ||
        (isPreSeasonTesting && difficultyMode === 'adaptive') ||
        isQuickRace;
      if (shouldAdaptDifficulty && dynamicDifficultyRef.current) {
        const slowerThanBot = responseTime > question.botTime;
        const updated = updateDynamicDifficulty(dynamicDifficultyRef.current, true, responseTime, question.operation || 'Addition', slowerThanBot, 'hard');
        dynamicDifficultyRef.current = updated;
        currentDifficultyRef.current = updated.currentDifficulty;
        setDynamicDifficultyDisplay(updated.currentDifficulty);
      }

      // Calculate progress - double if aero or overtake was active
      const hasBonus = aeroActive || overtakeActive;
      let progressGain = hasBonus ? 2 : 1;
      // Grand Prix pole position advantage: first correct answer = 2 sectors
      if (isGrandPrix && grandPrixPhase === 'rw_race' && grandPrixPolePosition && !polePositionUsedRef.current) {
        progressGain = 2;
        polePositionUsedRef.current = true;
      }
      const newProgress = Math.min(progress + progressGain, raceLength); // Cap at race length

      // Deactivate aero after use (success)
      if (aeroActive) {
        setAeroActive(false);
      }

      setProgress(newProgress);

      // Create the main sector entry
      const mainEntry = {
        result: 'correct' as const,
        speed,
        question: question.display,
        playerAnswer: val,
        correctAnswer: question.answer,
        sectorColor,
        responseTime,
        fact: factKey(question),
        ...(wrongAttemptsRef.current.length > 0 && { wrongAttempts: [...wrongAttemptsRef.current] }),
      };
      wrongAttemptsRef.current = [];

      // When aero/overtake was active and we gained 2 sectors, add a bonus entry
      const actualGain = newProgress - progress; // Handles capping at raceLength
      let bonusSectorColor: 'purple' | 'green' | 'yellow' | 'red' | undefined;
      if (actualGain === 2) {
        // Bonus sector wasn't individually timed, so compute its color properly
        const bonusSectorIndex = progress + 1;
        const bonusBest = sectorBestTimesRef.current[bonusSectorIndex];
        bonusSectorColor = 'green';

        if (isPracticeMode) {
          const botTime = question.botTime;
          if (responseTime < botTime * 0.5) bonusSectorColor = 'purple';
          else if (responseTime < botTime) bonusSectorColor = 'green';
          else bonusSectorColor = 'yellow';
        } else if (!bonusBest || responseTime < bonusBest.bestTime) {
          bonusSectorColor = 'purple';
          // Demote bot's purple on this bonus sector if needed
          if (bonusBest?.holder === 'bot') {
            setBotLapResults(prev => {
              const updated = [...prev];
              if (updated[bonusSectorIndex]?.sectorColor === 'purple') {
                updated[bonusSectorIndex] = { ...updated[bonusSectorIndex], sectorColor: 'green' };
              }
              return updated;
            });
          }
          sectorBestTimesRef.current = [...sectorBestTimesRef.current];
          sectorBestTimesRef.current[bonusSectorIndex] = { bestTime: responseTime, holder: 'player' as const };
        } else {
          const threshold = bonusBest.bestTime * 1.5;
          bonusSectorColor = responseTime <= threshold ? 'green' : 'yellow';
        }

        // Force red if player had retries
        if (hadRetries && !isPracticeMode) {
          bonusSectorColor = 'red';
        }

        setLapResults(prev => [...prev, mainEntry, {
          ...mainEntry,
          sectorColor: bonusSectorColor!,
          isBonus: true,
        }]);
      } else {
        setLapResults(prev => [...prev, mainEntry]);
      }

      // Free Practice: all-purple circuit tour → banner + one-time badge
      const isFreePractice = isPracticeMode && !isGrandPrix;
      if (isFreePractice) {
        const nextResults =
          actualGain === 2 && bonusSectorColor
            ? [...lapResults, mainEntry, { ...mainEntry, sectorColor: bonusSectorColor }]
            : [...lapResults, mainEntry];
        const completedColors = nextResults.slice(progress, newProgress).map((r) => r.sectorColor);
        if (completedColors.some((c) => c !== 'purple')) {
          setPurpleLapLit(false);
        } else {
          const mapLapLength = getMapLapLength(raceLength);
          if (
            newProgress > 0 &&
            newProgress % mapLapLength === 0
          ) {
            const lapSlice = nextResults.slice(newProgress - mapLapLength, newProgress);
            if (
              lapSlice.length === mapLapLength &&
              lapSlice.every((r) => r.sectorColor === 'purple')
            ) {
              setPurpleLapLit(true);
              if (earnBadge(BADGE_EVERYTHING_IS_PURPLE)) {
                toast({
                  title: 'Badge unlocked',
                  description: 'All Purple!',
                });
              }
            }
          }
        }
      }

      if (newProgress >= raceLength) {
        playerCrossedLineRef.current = true;
        if (isPreSeasonTesting) {
          // Free Practice session done. Every finished session saves a local
          // personal best; only full 100-lap sessions post to the global
          // leaderboard — shorter sprints skew the rate-based score.
          const achievedDiff =
            difficultyMode === 'locked'
              ? lockedDifficulty
              : (dynamicDifficultyRef.current?.currentDifficulty || currentDifficultyRef.current || 'beginner');
          const accuracy = Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
          const score = calculatePSTScore(elapsedTime, mistakes, achievedDiff, raceLength);

          const fpSession = fpSessionForLaps(raceLength);
          if (fpSession) {
            commitLocalBest('fp', fpSession, {
              score,
              totalTime: elapsedTime,
              mistakes,
              accuracy,
              difficultyAchieved: achievedDiff,
              laps: raceLength,
              at: Date.now(),
            });
          }

          if (raceLength >= 100) {
            const submission = {
              playerId: state.playerId,
              circuitId: gp.circuitId,
              circuitName: gp.circuitName,
              operation: selectedOperation,
              score,
              totalTime: elapsedTime,
              mistakes,
              accuracy,
              difficultyAchieved: achievedDiff,
            };

            if (!state.playerName) {
              setPendingScoreSubmission(submission);
              setShowNamePrompt(true);
              setNameInput('');
            } else {
              submitFpLeaderboardEntry({
                ...submission,
                playerName: state.playerName,
              }).then(handleWriteResult).catch(handleWriteError);
            }
          }

          finishRace(mistakes);
        } else if (isGrandPrix && grandPrixPhase === 'rw_practice') {
          // Grand Prix practice: lock difficulty and finish (no auto-loop)
          const achievedDifficulty = dynamicDifficultyRef.current?.currentDifficulty || selectedDriver!.difficulty;
          setGrandPrixLockedDifficulty(achievedDifficulty);
          setGrandPrixPracticeCompleted(true);
          {
            const accuracy = Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
            commitLocalBest('gp', 'practice', {
              score: calculatePSTScore(elapsedTime, mistakes, achievedDifficulty, raceLength),
              totalTime: elapsedTime,
              mistakes,
              accuracy,
              difficultyAchieved: achievedDifficulty,
              laps: raceLength,
              at: Date.now(),
            });
          }
          finishRace(mistakes);
        } else if (isGrandPrix && grandPrixPhase === 'rw_qualifying') {
          // Grand Prix qualifying: local best only (pole is decided in finishRace)
          const qualiDifficulty = grandPrixLockedDifficulty || 'beginner';
          const accuracy = Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
          commitLocalBest('gp', 'qualifying', {
            score: calculatePSTScore(elapsedTime, mistakes, qualiDifficulty, raceLength),
            totalTime: elapsedTime,
            mistakes,
            accuracy,
            difficultyAchieved: qualiDifficulty,
            laps: raceLength,
            at: Date.now(),
          });
          finishRace(mistakes);
        } else if (isGrandPrix && grandPrixPhase === 'rw_race') {
          // Grand Prix race: submit to GP leaderboard and finish
          const accuracy = Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
          const gpSubmission = {
            playerId: state.playerId,
            circuitId: gp.circuitId,
            circuitName: gp.circuitName,
            operation: selectedOperation,
            totalTime: elapsedTime,
            mistakes,
            accuracy,
            difficultyAchieved: grandPrixLockedDifficulty || 'beginner',
            polePosition: grandPrixPolePosition,
            score: calculateGPScore(elapsedTime, mistakes, grandPrixLockedDifficulty || 'beginner', raceLength, grandPrixPolePosition),
          };

          commitLocalBest('gp', 'race', {
            score: gpSubmission.score,
            totalTime: elapsedTime,
            mistakes,
            accuracy,
            difficultyAchieved: grandPrixLockedDifficulty || 'beginner',
            laps: raceLength,
            polePosition: grandPrixPolePosition,
            at: Date.now(),
          });

          if (!state.playerName?.trim()) {
            setPendingGPSubmission(gpSubmission);
            setShowNamePrompt(true);
            setNameInput('');
          } else {
            submitGpWeekendEntry({
              ...gpSubmission,
              playerName: state.playerName.trim(),
            }).then(handleWriteResult).catch(handleWriteError);
          }

          setTimeout(() => finishRace(mistakes), 600);
        } else if (isDailyGp) {
          const dailyDiff = currentDifficultyRef.current || (isProProfile ? 'pro' : 'medium');
          const beatBot = botProgress < raceLength;
          const score = calculatePSTScore(elapsedTime, mistakes, dailyDiff, raceLength);
          recordDailyCompletion({
            date: todayDate,
            circuitId: gp.circuitId,
            operation: selectedOperation,
            score,
            timeMs: elapsedTime,
            mistakes,
            beatBot,
            difficulty: dailyDiff,
            at: Date.now(),
          });
          commitLocalBest('qr', 'race', {
            score,
            totalTime: elapsedTime,
            mistakes,
            accuracy: Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100)),
            difficultyAchieved: dailyDiff,
            laps: raceLength,
            beatBot,
            at: Date.now(),
          });
          finishRace(mistakes);
        } else if (isQuickRace) {
          // Quick Race: every finish posts to the Quick Race board (always Addition,
          // one row per player per circuit). Beating the bot is a badge, not a bonus.
          const qrDifficulty = dynamicDifficultyRef.current?.currentDifficulty || currentDifficultyRef.current || 'beginner';
          const accuracy = Math.max(0, Math.round(((raceLength - mistakes) / raceLength) * 100));
          const beatBot = botProgress < raceLength;
          const qrSubmission = {
            playerId: state.playerId,
            circuitId: gp.circuitId,
            circuitName: gp.circuitName,
            operation: selectedOperation,
            score: calculatePSTScore(elapsedTime, mistakes, qrDifficulty, raceLength),
            totalTime: elapsedTime,
            mistakes,
            accuracy,
            difficultyAchieved: qrDifficulty,
            beatBot,
          };
          commitLocalBest('qr', 'race', {
            score: qrSubmission.score,
            totalTime: elapsedTime,
            mistakes,
            accuracy,
            difficultyAchieved: qrDifficulty,
            laps: raceLength,
            beatBot,
            at: Date.now(),
          });
          if (!state.playerName?.trim()) {
            setPendingQuickRaceSubmission(qrSubmission);
            setShowNamePrompt(true);
            setNameInput('');
          } else {
            submitQuickRaceEntry({ ...qrSubmission, playerName: state.playerName.trim() })
              .then(handleWriteResult).catch(handleWriteError);
          }
          finishRace(mistakes);
        } else {
          finishRace(mistakes);
        }
      } else {
        // Capture overtakeActive state before setTimeout to use correct difficulty
        const wasOvertakeActive = overtakeActive;
        if (!isPracticeMode && newProgress === raceLength - 1) {
          setShowFinalLap(true);
        }
        setTimeout(() => {
          setFeedback('idle');
          setGpRaceFlash(null);
          setAnswer("");
          setRevealedAnswer(null);
          // Generate 1.5x harder questions while OVERTAKE is active (boostFactor 0.5)
          const boostFactor = wasOvertakeActive ? 0.5 : 0;
          // A question the radio answered comes back REASK_AFTER questions later, but never in
          // place of the harder question OVERTAKE asks for.
          questionSerialRef.current += 1;
          const reask = takeReask(reaskQueueRef.current, questionSerialRef.current, { harder: wasOvertakeActive, previousDisplay: question?.display });
          reaskQueueRef.current = reask.queue;
          if (!reask.question && isDailyGp && dailyQuestionIdxRef.current < dailyQuestionsRef.current.length) {
            setQuestion(dailyQuestionsRef.current[dailyQuestionIdxRef.current]);
            dailyQuestionIdxRef.current += 1;
          } else {
            setQuestion(reask.question ?? generateQuestion(selectedCircuit.id, currentDifficultyRef.current, false, boostFactor, question?.display, (isGrandPrix || isPreSeasonTesting || isInstantBotRace) ? selectedOperation : undefined));
          }
          questionStartTimeRef.current = Date.now();
        }, 600);
      }
    } else {
      const newMistakes = mistakes + 1;
      setMistakes(newMistakes);
      setFeedback('incorrect');
      if (isGrandPrix && grandPrixPhase === 'rw_race') {
        setGpRaceFlash('red');
      }
      if (soundEnabledRef.current) {
        playIncorrectSound();
      }
      resetStreak();

      // Update dynamic difficulty for GP Practice, Free Practice Adaptive, and Quick Race
      const shouldAdaptDifficultyWrong =
        (isGrandPrix && grandPrixPhase === 'rw_practice') ||
        (isPreSeasonTesting && difficultyMode === 'adaptive') ||
        isQuickRace;
      if (shouldAdaptDifficultyWrong && dynamicDifficultyRef.current) {
        const updated = updateDynamicDifficulty(dynamicDifficultyRef.current, false, responseTime, question.operation || 'Addition', false, 'hard');
        dynamicDifficultyRef.current = updated;
        currentDifficultyRef.current = updated.currentDifficulty;
        setDynamicDifficultyDisplay(updated.currentDifficulty);
      }

      // Check if OVERTAKE was active - deactivate on wrong answer
      if (overtakeActive) {
        setOvertakeActive(false);
        setBotFrozen(false);
        setOvertakeEnergy(0);
        setOvertakeStartTime(null);
        setOvertakeStartEnergy(0);
        if (overtakeTimerRef.current) {
          clearTimeout(overtakeTimerRef.current);
          overtakeTimerRef.current = null;
        }
      }

      // Check if aero was active - deactivate on wrong answer (NO TIME PENALTY, but still counts as mistake)
      const wasAeroActive = aeroActive;
      if (wasAeroActive) {
        setAeroActive(false);
      }

      // Break purple mode on incorrect answer
      setInPurpleMode(false);

      // Log the mistake for review
      setMistakeLog(prev => [...prev, {
        question: question.display,
        yourAnswer: val,
        correctAnswer: question.answer
      }]);
      wrongAttemptsRef.current.push(val);

      // After the red flash the answer clears for the retry. With the Garage's Team Radio switch on,
      // the second miss on this question also brings the radio on, unless the session has moved on.
      const missed = question;
      const revealNow = revealsOnMiss(wrongAttemptsRef.current.length, state.teamRadioEnabled);
      const radioToken = radioTokenRef.current;
      const endMissFlash = () => setTimeout(() => {
        setFeedback('idle');
        setGpRaceFlash(null);
        setAnswer('');
        if (revealNow && radioTokenRef.current === radioToken) startTeamRadio(missed);
      }, 600);

      // If AERO was active, just show "AERO OFF" and skip time penalty
      if (wasAeroActive) {
        setPenaltyMessage({ text: 'AERO OFF', color: 'yellow' });
        setFeedback('incorrect');
        setShowPenalty(true);

        if (!isPracticeMode) {
          // Race mode (standard + realism): per-question retry with AERO OFF
          const newAttempts = questionAttempts + 1;
          setQuestionAttempts(newAttempts);
          setCurrentSectorRed(true);

          if (newAttempts >= 4) {
            setPenaltyMessage({ text: 'YOU CRASHED!', color: 'red' });
            setFinalMistakes(newMistakes);
            setGameStatus('crashed');
            return;
          } else if (newAttempts === 1) {
            setPenaltyMessage({ text: 'AERO OFF - 2 ATTEMPTS LEFT', color: 'yellow' });
          } else if (newAttempts === 2) {
            setPenaltyMessage({ text: 'AERO OFF - 1 ATTEMPT LEFT', color: 'yellow' });
          } else if (newAttempts === 3) {
            setPenaltyMessage({ text: 'AERO OFF - LAST CHANCE!', color: 'red' });
          }

          setTimeout(() => { setShowPenalty(false); }, 1500);
          endMissFlash();
        } else {
          // Practice mode with AERO: just clear and retry
          setTimeout(() => { setShowPenalty(false); }, 1500);
          endMissFlash();
        }
        return; // Skip time penalty logic
      }

      if (isPracticeMode) {
        // Practice mode: show mistake but no penalties or crash
        setPenaltyMessage({ text: 'TRY AGAIN', color: 'yellow' });
        setShowPenalty(true);
        setTimeout(() => setShowPenalty(false), 1500);
        // Clear answer but keep same question
        endMissFlash();
      } else {
        // Race mode (standard + realism): per-question retry
        const newAttempts = questionAttempts + 1;
        setQuestionAttempts(newAttempts);
        setCurrentSectorRed(true);
        setShowPenalty(true);

        if (newAttempts >= 4) {
          // DNF
          setPenaltyMessage({ text: 'YOU CRASHED!', color: 'red' });
          setFinalMistakes(newMistakes);
          setGameStatus('crashed');
          return;
        } else if (newAttempts === 1) {
          setPenaltyMessage({ text: 'WRONG - 2 ATTEMPTS LEFT', color: 'yellow' });
        } else if (newAttempts === 2) {
          setPenaltyMessage({ text: 'WRONG - 1 ATTEMPT LEFT', color: 'yellow' });
        } else if (newAttempts === 3) {
          setPenaltyMessage({ text: 'WRONG - LAST CHANCE!', color: 'red' });
        }

        setTimeout(() => { setShowPenalty(false); }, 1500);
        // Keep same question, clear answer only
        endMissFlash();
      }
    }
  };

  const finishRace = (mistakeCount: number) => {
    setFinalMistakes(mistakeCount);
    setFeedback('idle');
    setGameStatus('finished');
    const beatBot = raceMode === 'bot' && !botFinished;
    if (beatBot) {
       confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
       incrementRacesWon();
       if (selectedDriver?.difficulty === 'hard' && state.soundEnabled) {
         playSimplyLovely();
       }
    }
    // Award position-based career points (only in bot race mode, not practice)
    if (raceMode === 'bot' && !isPracticeMode) {
      let position: number;
      if (beatBot) {
        position = 1;
      } else if (mistakeCount <= 1) {
        position = 2;
      } else {
        position = 1 + mistakeCount;
      }
      addCareerPoints(POSITION_POINTS[position] ?? 0);
    }
    // Update personal best time and record session lap time (only in race mode, not practice)
    if (!isPracticeMode && selectedCircuit) {
      updatePersonalBest(selectedCircuit.id, elapsedTime, selectedDriver?.difficulty);
      recordLapTime(elapsedTime, selectedCircuit.name, selectedDriver?.id);
    }
    // Grand Prix qualifying: determine pole position
    if (isGrandPrix && grandPrixPhase === 'rw_qualifying') {
      setGrandPrixPolePosition(beatBot);
      setGrandPrixQualifyingCompleted(true);
    }
  };

  const getRaceResult = () => {
    let position: number;
    if (raceMode === 'bot' && !botFinished) {
      position = 1;
    } else {
      if (finalMistakes <= 1) {
        position = 2;
      } else {
        position = Math.min(1 + finalMistakes, 20);
      }
    }
    return { position };
  };

  const restartRace = () => {
    setProgress(0);
    setBotProgress(0);
    setLapResults([]);
    setBotLapResults([]);
    setRevealedAttempts(new Set());
    sectorBestTimesRef.current = []; // Reset sector best times
    setMistakes(0);
    setFinalMistakes(0);
    setShowPenalty(false);
    setElapsedTime(0);
    setCountdownLight(0);
    setIsPaused(false);
    setFeedback('idle');
    setAnswer("");
    setQuestion(null);
    setShowFinalLap(false);
    setShowRetireConfirm(false);
    setShowRetireDnf(false);
    if (retireLeaveTimerRef.current) {
      clearTimeout(retireLeaveTimerRef.current);
      retireLeaveTimerRef.current = null;
    }
    setMistakeLog([]);
    setQuestionAttempts(0);
    wrongAttemptsRef.current = [];
    resetTeamRadio();
    setCurrentSectorRed(false);
    resetStreak();
    penaltyTimeRef.current = 0;
    raceStartTimeRef.current = null;
    setPenaltyMessage({ text: '', color: 'red' });
    setInPurpleMode(false);
    setPurpleLapLit(false);
    // Reset OVERTAKE state
    setOvertakeEnergy(0);
    setOvertakeActive(false);
    setOvertakeAvailable(false);
    setOvertakeStartTime(null);
    setOvertakeStartEnergy(0);
    setBotFrozen(false);
    setShowBoostMessage(null);
    if (overtakeTimerRef.current) {
      clearTimeout(overtakeTimerRef.current);
      overtakeTimerRef.current = null;
    }
    // Reset AERO state
    setAeroZones([]);
    setAeroAvailable(false);
    setAeroActive(false);
    setAeroUsedZones(new Set());
    setShowAeroMessage(null);
    // Reset Grand Prix state
    setGrandPrixPhase('rw_practice');
    setGrandPrixLockedDifficulty(null);
    setGrandPrixPolePosition(false);
    polePositionUsedRef.current = false;
    setGrandPrixPracticeCompleted(false);
    setGrandPrixQualifyingCompleted(false);
    dynamicDifficultyRef.current = null;
    setDynamicDifficultyDisplay('beginner');
    setPstSessionLog(false);
    pstStintsRef.current = [];
    setPstCycleCount(0);
    setShowNamePrompt(false);
    setPendingScoreSubmission(null);
    setNameInput('');
    setLeaderboardNotice(null);
    setLocalBestOutcome(null);

    if (isDailyGp) {
      setSelectedOperation(todayDaily.operation);
      setDifficultyMode('locked');
      setSelectedCircuit(createQuickRaceCircuit(todayDaily.operation, gp, 'Daily Grand Prix'));
      setIsPracticeMode(false);
      setRaceMode('bot');
      setSelectedTab('race');
      setGameStatus('countdown');
      return;
    }

    if (isQuickRace) {
      // Same fixed defaults, skip setup — straight back to lights.
      setSelectedOperation('Addition');
      setDifficultyMode(isProProfile ? 'locked' : 'adaptive');
      setSelectedCircuit(createQuickRaceCircuit('Addition', gp));
      setIsPracticeMode(false);
      setRaceMode('bot');
      setSelectedTab('race');
      setGameStatus('countdown');
      return;
    }

    // Back to setup in the same mode.
    setGameStatus('selecting');
    setSelectedCircuit(isGrandPrix ? createGrandPrixCircuit(selectedOperation, gp) : createFreePracticeCircuit(selectedOperation, gp));
    setIsPracticeMode(true);
    setSelectedTab(isGrandPrix ? 'rw_practice' : 'testing');
    setRaceMode('solo');
  };

  /** Leave the session entirely: reset, then back to the Paddock (or the map, for a weekend started there). */
  const quitToPaddock = () => {
    restartRace();
    setLocation(exitHref);
  };

  // Helper to reset race state and go back to selecting screen (for Grand Prix phase transitions)
  const restartToSelectingScreen = () => {
    setProgress(0);
    setBotProgress(0);
    setLapResults([]);
    setBotLapResults([]);
    setRevealedAttempts(new Set());
    sectorBestTimesRef.current = [];
    setPurpleLapLit(false);
    setMistakes(0);
    setFinalMistakes(0);
    setShowPenalty(false);
    setElapsedTime(0);
    setCountdownLight(0);
    setIsPaused(false);
    setFeedback('idle');
    setAnswer("");
    setQuestion(null);
    setShowFinalLap(false);
    setShowRetireConfirm(false);
    setShowRetireDnf(false);
    if (retireLeaveTimerRef.current) {
      clearTimeout(retireLeaveTimerRef.current);
      retireLeaveTimerRef.current = null;
    }
    setMistakeLog([]);
    setQuestionAttempts(0);
    wrongAttemptsRef.current = [];
    resetTeamRadio();
    setCurrentSectorRed(false);
    resetStreak();
    penaltyTimeRef.current = 0;
    raceStartTimeRef.current = null;
    setPenaltyMessage({ text: '', color: 'red' });
    setInPurpleMode(false);
    setOvertakeEnergy(0);
    setOvertakeActive(false);
    setOvertakeAvailable(false);
    setOvertakeStartTime(null);
    setOvertakeStartEnergy(0);
    setBotFrozen(false);
    setShowBoostMessage(null);
    if (overtakeTimerRef.current) {
      clearTimeout(overtakeTimerRef.current);
      overtakeTimerRef.current = null;
    }
    setAeroZones([]);
    setAeroAvailable(false);
    setAeroActive(false);
    setAeroUsedZones(new Set());
    setShowAeroMessage(null);
    setShowAnalytics(false);
    setLocalBestOutcome(null);
    setGameStatus('selecting');
  };

  // Handle OVERTAKE button activation (energy bar based)
  const handleOvertake = () => {
    // If already active, allow deactivation (interrupt)
    if (overtakeActive) {
      if (overtakeTimerRef.current) {
        clearTimeout(overtakeTimerRef.current);
        overtakeTimerRef.current = null;
      }
      setOvertakeActive(false);
      setBotFrozen(false);
      setOvertakeStartTime(null);
      setOvertakeStartEnergy(0);
      return;
    }

    // Can only activate if: has energy, available (latched), not paused
    if (overtakeEnergy <= 0 || !overtakeAvailable || gameStatus !== 'racing' || isPaused) {
      return;
    }

    // Activate OVERTAKE mode — clear availability latch
    setOvertakeAvailable(false);
    setOvertakeActive(true);
    setBotFrozen(true);
    setOvertakeStartTime(Date.now());
    setOvertakeStartEnergy(overtakeEnergy);
    if (soundEnabledRef.current) {
      playOvertakeActivatedSound();
    }

    // Calculate duration based on current energy (5 seconds at 100%)
    const durationMs = (overtakeEnergy / 100) * 5000;
    overtakeRemainingRef.current = durationMs;

    // Set timer to end OVERTAKE when energy depletes
    overtakeTimerRef.current = setTimeout(() => {
      setOvertakeActive(false);
      setBotFrozen(false);
      setOvertakeEnergy(0);
      setOvertakeStartTime(null);
      setOvertakeStartEnergy(0);
      overtakeTimerRef.current = null;
      overtakeRemainingRef.current = 0;
    }, durationMs);
  };

  // Handle AERO button activation (DRS-style zone-based)
  const handleAero = () => {
    // Can only activate if: power-ups on (Grand Prix only), in a zone, not already active, racing.
    // The '-' key reaches this in every mode, so the power-ups check can't be left to the hidden button.
    if (!powerUpsEnabled || !aeroAvailable || aeroActive || gameStatus !== 'racing' || isPaused) {
      return;
    }

    // Mark this zone as used
    const currentZone = getCurrentAeroZone(progress, aeroZones);
    if (currentZone !== undefined) {
      setAeroUsedZones(prev => new Set(Array.from(prev).concat(currentZone)));
    }

    setAeroActive(true);
    if (soundEnabledRef.current) {
      playAeroActivatedSound();
    }

    // Keep the current question - no harder question, just the 2x progress reward
    setAnswer(""); // Clear any partial answer
  };

  // Update AERO availability based on progress and zones
  useEffect(() => {
    if (gameStatus !== 'racing') return;

    // Find current zone (if any) - must be unused
    const currentZone = getCurrentAeroZone(progress, aeroZones);
    const inUnusedZone = currentZone !== undefined && !aeroUsedZones.has(currentZone);

    setAeroAvailable(inUnusedZone);

    // Auto-deactivate AERO when leaving a zone
    if (aeroActive && currentZone === undefined) {
      setAeroActive(false);
    }
  }, [progress, aeroZones, aeroUsedZones, gameStatus, aeroActive]);

  // Cleanup AERO state on game end
  useEffect(() => {
    if (gameStatus === 'finished' || gameStatus === 'crashed') {
      setAeroActive(false);
      setAeroAvailable(false);
    }
  }, [gameStatus]);

  // Real-time OVERTAKE energy drain animation
  useEffect(() => {
    if (!overtakeActive || overtakeStartTime === null || isPaused) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - overtakeStartTime;
      const totalDuration = (overtakeStartEnergy / 100) * 5000;
      const drainPerMs = overtakeStartEnergy / totalDuration;
      const drained = elapsed * drainPerMs;
      const remaining = Math.max(0, overtakeStartEnergy - drained);
      setOvertakeEnergy(Math.round(remaining));
    }, 50);

    return () => clearInterval(interval);
  }, [overtakeActive, overtakeStartTime, overtakeStartEnergy, isPaused]);

  // Pause/resume OVERTAKE depletion timeout
  useEffect(() => {
    if (!overtakeActive) return;

    if (isPaused) {
      // Pause: clear timeout and calculate remaining time
      if (overtakeTimerRef.current) {
        clearTimeout(overtakeTimerRef.current);
        overtakeTimerRef.current = null;
        const elapsed = Date.now() - (overtakeStartTime ?? Date.now());
        const totalDuration = (overtakeStartEnergy / 100) * 5000;
        overtakeRemainingRef.current = Math.max(0, totalDuration - elapsed);
      }
    } else {
      // Resume: restart timeout with remaining time
      if (overtakeRemainingRef.current > 0 && !overtakeTimerRef.current) {
        overtakeTimerRef.current = setTimeout(() => {
          setOvertakeActive(false);
          setBotFrozen(false);
          setOvertakeEnergy(0);
          setOvertakeStartTime(null);
          setOvertakeStartEnergy(0);
          overtakeTimerRef.current = null;
          overtakeRemainingRef.current = 0;
        }, overtakeRemainingRef.current);
        // Adjust start time so drain animation stays in sync
        setOvertakeStartTime(Date.now() - ((overtakeStartEnergy / 100) * 5000 - overtakeRemainingRef.current));
      }
    }
  }, [isPaused, overtakeActive]);

  // Bot simulation during racing - uses setTimeout for per-lap timing
  useEffect(() => {
    if (gameStatus !== 'racing' || raceMode !== 'bot' || isPaused || botFrozen) return;
    if (botProgress >= raceLength) return;

    // Bot speed varies by difficulty - base time per question in ms
    // Higher = slower bot = more time for player
    // Karting (beginner) = slowest bot to give young kids more time
    // Grand Prix: bot uses locked difficulty from practice
    const botDifficulty = (isGrandPrix && grandPrixLockedDifficulty) ? grandPrixLockedDifficulty : selectedDriver?.difficulty;
    const baseSpeed = botDifficulty === 'beginner' ? 4000 :
                      botDifficulty === 'easy' ? 3000 :
                      botDifficulty === 'medium' ? 2500 :
                      botDifficulty === 'pro' ? 4200 : 2000; // hard (F1)

    // Add randomness (±30%) - this represents problem complexity variation
    const randomFactor = 0.7 + Math.random() * 0.6; // 0.7 to 1.3
    const lapTime = baseSpeed * randomFactor;

    const timeout = setTimeout(() => {
      if (playerCrossedLineRef.current) return; // the player finished first; the result stands
      const sectorIndex = botProgress; // Current sector index (0-based)

      // Get the current best time for this sector (use ref to avoid stale closure)
      const currentBest = sectorBestTimesRef.current[sectorIndex];

      let sectorColor: 'purple' | 'green' | 'yellow';

      if (!currentBest || lapTime < currentBest.bestTime) {
        // Bot has new best time for this sector - gets purple
        sectorColor = 'purple';

        // If player previously had purple on this sector, demote to green
        if (currentBest?.holder === 'player') {
          setLapResults(prev => {
            const updated = [...prev];
            if (updated[sectorIndex]?.sectorColor === 'purple') {
              updated[sectorIndex] = { ...updated[sectorIndex], sectorColor: 'green' };
            }
            return updated;
          });
        }

        // Update the sector best times - sync ref immediately to avoid race condition
        const newBestTime = { bestTime: lapTime, holder: 'bot' as const };
        sectorBestTimesRef.current = [...sectorBestTimesRef.current];
        sectorBestTimesRef.current[sectorIndex] = newBestTime;
      } else {
        // Bot didn't beat the best - assign green/yellow based on factor
        sectorColor = randomFactor <= 1.15 ? 'green' : 'yellow';
      }

      setBotProgress(prev => prev + 1);
      setBotLapResults(prev => [...prev, { sectorColor, botTime: lapTime }]);
    }, lapTime);

    return () => clearTimeout(timeout);
  }, [gameStatus, raceMode, isPaused, botFrozen, selectedDriver, raceLength, botProgress]);

  // Deactivate OVERTAKE when bot finishes the race
  useEffect(() => {
    if (botFinished && overtakeActive) {
      if (overtakeTimerRef.current) {
        clearTimeout(overtakeTimerRef.current);
        overtakeTimerRef.current = null;
      }
      setOvertakeActive(false);
      setOvertakeAvailable(false);
      setBotFrozen(false);
      setOvertakeStartTime(null);
      setOvertakeStartEnergy(0);
    }
  }, [botFinished, overtakeActive]);

  // The Grand Prix is open to everyone — the Superlicence is a badge, not a key.
  // This bypass only skips the weekend's phase order (practice → qualifying → race) on the dev server.
  const gpDevBypass = grandPrixDevBypass();

  // Grand Prix is premium. The entitlement is currently granted to everyone
  // (see PurchaseContext), so this gate is inert — it stays wired for when it isn't.
  if (isGrandPrix && !isPremium && !isPurchaseLoading) {
    return <Paywall onBack={() => setLocation(exitHref)} onPurchaseSuccess={() => setGameStatus('selecting')} />;
  }

  // Quick Race & Daily GP never show setup — hold a brief shell while the route effect starts countdown.
  if (gameStatus === 'selecting' && isInstantBotRace) {
    return (
      <GameLayout trackName={selectedCircuit?.name || gp.name} lockViewport hideHeader>
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm uppercase tracking-widest">
          Loading…
        </div>
      </GameLayout>
    );
  }

  // Pre-race setup — the pit-wall card. One screen for both modes; Free Practice and
  // Grand Prix differ only in which rows they contribute.
  if (gameStatus === 'selecting') {
    const GP_PHASES: { id: 'rw_practice' | 'rw_qualifying' | 'rw_race'; label: string; color: string; unlocked: boolean }[] = [
      { id: 'rw_practice', label: 'Practice', color: '#22c55e', unlocked: true },
      { id: 'rw_qualifying', label: 'Qualifying', color: '#f59e0b', unlocked: grandPrixPracticeCompleted || gpDevBypass },
      { id: 'rw_race', label: 'Race', color: '#ef4444', unlocked: grandPrixQualifyingCompleted || gpDevBypass },
    ];

    const rows: SetupRowSpec[] = [
      ...(isGrandPrix
        ? []
        : [{
            id: 'circuit',
            label: 'Circuit',
            options: ALL_WEEKENDS.map((w) => ({ id: w.circuitId, label: w.name })),
            selectedId: gp.circuitId,
            onSelect: (id: string) => {
              const chosen = weekendForCircuitId(id);
              setFpCircuitId(id);
              if (chosen) setSelectedCircuit(createFreePracticeCircuit(selectedOperation, chosen));
            },
          }]),
      operationRow(selectedOperation, chooseOperation),
      // Grand Prix contributes no LEVEL row — it is Adaptive on Junior and locked Pro on Adult/Pro profile.
      ...(isGrandPrix ? [] : [levelRow(difficultyMode, lockedDifficulty, chooseLevel)]),
      // Free Practice chooses its session length; Grand Prix laps stay a readout.
      ...(isGrandPrix
        ? []
        : [{
            id: 'laps',
            label: 'Laps',
            options: FP_LAP_OPTIONS.map((n) => ({ id: String(n), label: String(n) })),
            selectedId: String(fpLaps),
            onSelect: (id: string) => setFpLaps(parseInt(id, 10)),
          }]),
    ];

    const start = selectedTab === 'rw_qualifying'
      ? { label: 'Start qualifying', tone: 'amber' as const }
      : selectedTab === 'rw_race'
        ? { label: 'Start race', tone: 'red' as const }
        : selectedTab === 'rw_practice'
          ? { label: 'Start practice', tone: 'green' as const }
          : { label: 'Go to track', tone: 'green' as const };

    const helpText = isGrandPrix
      ? `Practice (30 questions) always adjusts difficulty as you go. Your difficulty locks at the end of Practice for the rest of the weekend. Beat the bot in Qualifying for Pole Position — a 2-sector head start on Race Day. ${gp.welcomeBlurb}`
      : 'Choose 25, 50 or 100 laps with Adaptive difficulty (or locked to a series) and no penalties. Box at any time to end your current stint — go back on track to start a new one. Every finished session saves a personal best on this device; only full 100-lap sessions post to the global Leaderboard.';

    // Prefer the rotation's own stripped setup art; fall back to the briefing detail map.
    const setupDetailMap =
      gp.setupTrackImage ??
      getGrandPrixHistory(gp.circuitId)?.detailMapImage;

    const phaseTabs = isGrandPrix ? (
      <div className="flex items-center justify-center gap-4 pt-1" data-testid="gp-phase-tabs">
        {GP_PHASES.map((p) => {
          const active = selectedTab === p.id;
          return (
            <button
              key={p.id}
              type="button"
              disabled={!p.unlocked}
              onClick={() => {
                if (!p.unlocked) return;
                setSelectedTab(p.id);
                setGrandPrixPhase(p.id);
                setIsPracticeMode(p.id === 'rw_practice');
                setRaceMode(p.id === 'rw_practice' ? 'solo' : 'bot');
                if (state.soundEnabled) playCarouselClick();
              }}
              className={cn("font-bold uppercase tracking-widest transition-colors outline-none focus:outline-none disabled:cursor-not-allowed", p.unlocked && !active && "web-hover-text")}
              style={{
                fontFamily: 'Oxanium, sans-serif',
                fontSize: '10px',
                color: active ? p.color : 'rgba(255,255,255,0.4)',
                opacity: p.unlocked ? 1 : 0.25,
              }}
              data-testid={`gp-phase-${p.id}`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    ) : undefined;

    return (
      <div className="min-h-[var(--stage-h)] flex flex-col relative overflow-hidden" style={{ backgroundColor: '#000000' }}>
        {awaitingLandscape && (
          <div
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-black text-white px-8 text-center"
            data-testid="flip-to-landscape"
          >
            <RotateCw className="w-16 h-16 text-red-500" />
            <div className="text-3xl font-bold uppercase tracking-widest" style={{ fontFamily: 'Oxanium, sans-serif' }}>
              Turn your iPad
            </div>
            <div className="text-base text-white/60 max-w-sm">
              Race Weekend runs in landscape. Rotate the iPad and the lights will start.
            </div>
            <button
              type="button"
              onClick={() => setAwaitingLandscape(false)}
              className="mt-4 px-6 py-3 rounded-xl bg-white/10 text-white/80 font-bold uppercase tracking-wider web-hover-glass"
              style={{ fontFamily: 'Oxanium, sans-serif' }}
              data-testid="flip-to-landscape-back"
            >
              Back
            </button>
          </div>
        )}
        {/* Background Video */}
        <video autoPlay loop muted playsInline className="absolute inset-0 w-full h-full object-cover opacity-30">
          <source src={chooseTrackVideo} type="video/mp4" />
        </video>

        {/* Header: Back + Logo */}
        <div className="relative z-10 flex items-center justify-center" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 18px)', paddingBottom: '16px' }}>
          <Link href={exitHref}>
            <button
              onClick={() => { if (state.soundEnabled) playCarouselClick(); }}
              className="absolute left-4 top-0 flex items-center justify-center w-10 h-10 text-white/60 hover:text-white transition-colors"
              style={{ marginTop: 'calc(env(safe-area-inset-top) + 18px)' }}
              aria-label={mapWeekend ? 'Back to map' : 'Back to paddock'}
            >
              <ChevronLeft size={24} />
            </button>
          </Link>
          <img src={logoImage} alt="F1 Math Racer" className="h-8 md:h-12 object-contain" />
        </div>

        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-4 overflow-y-auto">
          <RaceSetupCard
            motionKey={`${isGrandPrix ? 'gp' : 'fp'}-${gp.circuitId}-card`}
            testId={`hero-card-${isGrandPrix ? '' : 'pst-'}${gp.circuitId}`}
            header={{
              eyebrow: `Round ${gp.round} · ${isGrandPrix ? 'Grand Prix' : 'Free Practice'}`,
              title: gp.name,
              flagSrc: gp.flagImage,
              phase: phaseTabs,
            }}
            mapImageSrc={setupDetailMap ?? CIRCUIT_MAP_IMAGES[gp.circuitId]?.black ?? gp.trackImage}
            invertMap={!setupDetailMap}
            mapStageClass={gp.mapStageClass}
            rows={rows}
            readouts={isGrandPrix ? [{ label: 'Laps', value: String(raceLength) }] : undefined}
            start={{ ...start, onStart: handleStartRace }}
            onBack={() => setLocation(exitHref)}
            helpText={helpText}
            soundEnabled={state.soundEnabled}
          />

          {(isGrandPrix || isPreSeasonTesting) && (
            <div className="mt-4 flex items-center gap-5">
              <Link href={leaderboardHref}>
                <button
                  className="flex items-center gap-1.5 transition-colors text-xs uppercase tracking-wider text-white/45 hover:text-white cursor-pointer"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  <Trophy className="w-4 h-4" /> Leaderboard
                </button>
              </Link>
              <Link href={`/circuit/${gp.circuitId}?region=${gp.region}`}>
                <button
                  className="flex items-center gap-1.5 transition-colors text-xs uppercase tracking-wider text-white/45 hover:text-white cursor-pointer"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                  data-testid="setup-circuit-guide"
                >
                  <BookOpen className="w-4 h-4" /> Circuit Guide
                </button>
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Countdown screen with F1 starting lights
  if (gameStatus === 'countdown') {
    // First-run Quick Race onboarding: explain the race before the lights.
    if (isQuickRace && showQuickRaceIntro) {
      return (
        <GameLayout trackName={selectedCircuit?.name || ""} lockViewport hideHeader>
          <div className="flex-1 flex flex-col items-center justify-center px-6 overflow-hidden pb-16">
            <div className="w-full max-w-sm bg-black rounded-2xl border-4 border-zinc-800 shadow-2xl p-6 text-center space-y-5">
              <div>
                <div
                  className="text-red-500 text-[10px] font-bold uppercase tracking-[0.3em]"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  Welcome to
                </div>
                <h2
                  className="text-white text-3xl font-bold uppercase tracking-wider mt-1"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  Quick Race
                </h2>
              </div>
              <p className="text-white/80 text-sm leading-relaxed">
                Race {raceLength} laps against the bot — every correct answer is a lap. First across the line wins.
              </p>
              <button
                onClick={() => {
                  try {
                    localStorage.setItem(QUICK_RACE_INTRO_KEY, '1');
                  } catch {
                    /* non-persistent storage: intro just shows again next time */
                  }
                  if (state.soundEnabled) playCarouselClick();
                  setShowQuickRaceIntro(false);
                }}
                className="w-full h-12 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold uppercase tracking-wider transition-colors"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
                data-testid="button-quick-race-intro-go"
              >
                Lights Out
              </button>
            </div>
          </div>
        </GameLayout>
      );
    }

    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport hideHeader>
        <div className="flex-1 flex flex-col items-center justify-center gap-12 overflow-hidden pb-16">

          {/* F1 Starting Lights */}
          <StartLights lit={countdownLight} />

        </div>
      </GameLayout>
    );
  }

  // GO state - lights out, green indicator
  if (gameStatus === 'go') {
    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport hideHeader>
        <div className="flex-1 flex flex-col items-center justify-center gap-8 overflow-hidden pb-16">

          {/* Green GO indicator */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-black rounded-xl p-4 md:p-6 shadow-2xl border-4 border-zinc-800"
          >
            <div className="flex gap-2 md:gap-3 justify-center">
              {[1, 2, 3, 4, 5].map((light) => (
                <div
                  key={light}
                  className="w-10 h-10 md:w-16 md:h-16 rounded-full border-2 md:border-4 bg-green-500 border-green-400 shadow-[0_0_20px_rgba(34,197,94,0.8)] md:shadow-[0_0_30px_rgba(34,197,94,0.8)]"
                />
              ))}
            </div>
          </motion.div>

          <motion.div 
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-6xl font-bold text-green-600"
          >
            GO!
          </motion.div>

          {/* Stopwatch preview in green */}
          <div className="flex items-center gap-2 text-2xl font-mono font-medium text-green-600 bg-green-100 px-6 py-2 rounded-full">
            <Timer className="w-5 h-5" />
            {formatTime(0)}
          </div>

        </div>
      </GameLayout>
    );
  }

  if (gameStatus === 'crashed') {
    if (showCrashDebrief) {
      return (
        <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
          <div className="absolute inset-0 bg-black z-50 flex items-center justify-center p-4">
            <div className="bg-black p-6 w-full max-w-2xl max-h-[calc(var(--stage-h)*0.8)] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold uppercase tracking-wider text-yellow-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>Debrief</h2>
                <button
                  onClick={() => setShowCrashDebrief(false)}
                  className="p-2 hover:bg-secondary rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-3">
                {mistakeLog.map((mistake, index) => (
                  <div key={index} className="rounded-lg p-4">
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-red-600 flex items-center justify-center font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                        {index + 1}
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="text-lg font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>{mistake.question}</div>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-muted-foreground uppercase tracking-wide">Input:</span>
                            <span className="ml-2 font-bold text-red-500" style={{ fontFamily: 'Oxanium, sans-serif' }}>{mistake.yourAnswer}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground uppercase tracking-wide">Solution:</span>
                            <span className="ml-2 font-bold text-green-500" style={{ fontFamily: 'Oxanium, sans-serif' }}>{mistake.correctAnswer}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowCrashDebrief(false)}
                className="w-full mt-6 bg-primary text-primary-foreground h-12 rounded-lg font-medium hover:opacity-90 transition-all uppercase tracking-wider"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              >
                Close Review
              </button>
            </div>
          </div>
        </GameLayout>
      );
    }

    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
        <div className="flex-1 flex flex-col items-center justify-center px-6">
          <div className="text-[7rem] leading-none font-bold text-red-600" style={{ fontFamily: 'Oxanium, sans-serif' }}>DNF</div>
          <div className="mt-8 flex flex-col gap-3 w-full max-w-xs md:max-w-md">
            {isQuickRace ? (
              <button onClick={quitToPaddock} className="w-full bg-green-600 text-white h-12 rounded-lg font-medium hover:bg-green-700 transition-all" data-testid="button-crash-paddock">
                Back to Paddock
              </button>
            ) : mapWeekend ? (
              <button onClick={quitToPaddock} className="w-full bg-green-600 text-white h-12 rounded-lg font-medium hover:bg-green-700 transition-all" data-testid="button-crash-map">
                Back to Map
              </button>
            ) : (
              <Link href="/garage">
                <button className="w-full bg-green-600 text-white h-12 rounded-lg font-medium hover:bg-green-700 transition-all">
                  Back to Garage
                </button>
              </Link>
            )}
            {isQuickRace && (
              <button onClick={restartRace} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken" data-testid="button-crash-race-again">
                <RotateCcw className="w-4 h-4" /> Race Again
              </button>
            )}
            <button onClick={() => setShowCrashDebrief(true)} className="w-full bg-black text-yellow-400 h-12 rounded-lg font-medium hover:bg-black/90 transition-all">
              Debrief
            </button>
          </div>
        </div>
      </GameLayout>
    );
  }

  // Local leaderboard tier rows shared by the Free Practice and Grand Prix finish screens.
  const localBestNote = localBestOutcome ? localTierNote(localBestOutcome.board, localBestOutcome.session) : null;
  const localBestFlash = localBestOutcome?.isNew ? (
    <div className="text-sm font-bold text-green-500 animate-pulse" data-testid="local-best-flash">
      NEW PERSONAL BEST!
    </div>
  ) : null;
  const localBestRows = localBestOutcome ? (
    <>
      <div className="flex justify-between items-center">
        <span className="text-muted-foreground">Score</span>
        <span className="font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }} data-testid="local-best-score">
          {localBestOutcome.entry.score.toLocaleString()} pts
        </span>
      </div>
      <div className="flex justify-between items-center">
        <span className="text-muted-foreground">Personal Best · {sessionLabel(localBestOutcome.board, localBestOutcome.session)}</span>
        <span className={cn("font-bold", localBestOutcome.isNew && "text-green-500")} style={{ fontFamily: 'Oxanium, sans-serif' }} data-testid="local-best-pb">
          {(localBestOutcome.isNew ? localBestOutcome.entry : localBestOutcome.previous!).score.toLocaleString()} pts
        </span>
      </div>
    </>
  ) : null;
  const localBestNoteEl = localBestNote ? (
    <p className="text-xs text-white/50 text-center" data-testid="local-best-note">{localBestNote}</p>
  ) : null;
  // What this session earned (trophy, badges, streak, mastery); shared by every finish screen.
  const rewardStrip = rewardOutcome ? <RewardStrip outcome={rewardOutcome} /> : null;

  // Pre-Season Testing Finish Screen
  if (gameStatus === 'finished' && isPreSeasonTesting) {
    const achievedLabel = DRIVERS.find(d => d.difficulty === (dynamicDifficultyRef.current?.currentDifficulty || dynamicDifficultyDisplay))?.label || 'Karting';
    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
        <div className="flex-1 min-h-0 flex flex-col items-center max-w-xl mx-auto w-full overflow-y-auto p-4">
          <div className="rounded-xl p-6 w-full text-center space-y-6 my-auto">
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Pre-Season Testing</div>
              <div className="text-5xl font-bold tracking-tighter" style={{ fontFamily: 'Oxanium, sans-serif' }}>Testing Complete</div>
              {localBestFlash}
              {rewardStrip}
            </div>
            <div className="py-6 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Achieved Level</span>
                <span className="font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>{achievedLabel}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Total Time</span>
                <span className="font-bold font-mono">{formatTime(elapsedTime)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Questions</span>
                <span className="font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>{progress}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Mistakes</span>
                <span className={cn("font-bold", finalMistakes === 0 ? "text-green-600" : "text-red-600")}>{finalMistakes}</span>
              </div>
              {localBestRows}
              {pstCycleCount > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Cycles Completed</span>
                  <span className="font-bold text-yellow-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>{pstCycleCount}</span>
                </div>
              )}
            </div>
            <div className="grid gap-3">
              <Link href={leaderboardHref}>
                <button className="w-full bg-yellow-400 text-black h-12 rounded-lg font-bold hover:bg-yellow-300 transition-all flex items-center justify-center gap-2 uppercase tracking-wider" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                  View Leaderboard
                </button>
              </Link>
              {leaderboardNotice && (
                <p className="text-xs text-white/50 text-center">{leaderboardNotice}</p>
              )}
              {localBestNoteEl}
              <button onClick={quitToPaddock} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken">
                <Home className="w-4 h-4" /> Back to Paddock
              </button>
            </div>
          </div>
        </div>
        {showNamePrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-[#111] rounded-2xl p-6 w-full max-w-sm mx-4 space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>Enter Your Name</h2>
                <p className="text-sm text-white/50">This will appear on the global leaderboard</p>
              </div>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value.slice(0, 20))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nameInput.trim()) {
                    const trimmed = nameInput.trim();
                    setPlayerName(trimmed);
                    flushPendingSubmissions(trimmed);
                    setShowNamePrompt(false);
                  }
                }}
                autoFocus
                maxLength={20}
                placeholder="Your name..."
                className="w-full px-4 py-3 bg-black border border-[#444] rounded-xl text-white text-center text-lg focus:outline-none focus:border-yellow-400 transition-colors"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              />
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setPendingScoreSubmission(null);
                    setPendingGPSubmission(null);
                    setPendingQuickRaceSubmission(null);
                    setShowNamePrompt(false);
                  }}
                  className="flex-1 py-3 rounded-xl text-sm font-medium text-white/50 bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Skip
                </button>
                <button
                  onClick={() => {
                    if (nameInput.trim()) {
                      const trimmed = nameInput.trim();
                      setPlayerName(trimmed);
                      flushPendingSubmissions(trimmed);
                      setShowNamePrompt(false);
                    }
                  }}
                  disabled={!nameInput.trim()}
                  className="flex-1 py-3 rounded-xl text-sm font-bold text-black bg-yellow-400 hover:bg-yellow-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  Submit
                </button>
              </div>
            </div>
          </div>
        )}
      </GameLayout>
    );
  }

  // Grand Prix Practice Finish Screen
  if (gameStatus === 'finished' && isGrandPrix && grandPrixPhase === 'rw_practice') {
    const difficultyLabel = DRIVERS.find(d => d.difficulty === (grandPrixLockedDifficulty || 'beginner'))?.label || 'Karting';
    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
        <div className="flex-1 min-h-0 flex flex-col items-center max-w-xl mx-auto w-full overflow-y-auto p-4">
          <div className="rounded-xl p-6 w-full text-center space-y-6 my-auto">
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Grand Prix</div>
              <div className="text-5xl font-bold tracking-tighter" style={{ fontFamily: 'Oxanium, sans-serif' }}>Practice Complete</div>
              {localBestFlash}
              {rewardStrip}
            </div>
            <div className="py-6 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Achieved Level</span>
                <span className="font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>{difficultyLabel}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Total Time</span>
                <span className="font-bold font-mono">{formatTime(elapsedTime)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Mistakes</span>
                <span className={cn("font-bold", finalMistakes === 0 ? "text-green-600" : "text-red-600")}>{finalMistakes}</span>
              </div>
              {localBestRows}
            </div>
            <div className="grid gap-3">
              {localBestNoteEl}
              <button
                onClick={() => {
                  restartToSelectingScreen();
                  setSelectedTab('rw_qualifying');
                  setGrandPrixPhase('rw_qualifying');
                  setIsPracticeMode(false);
                  setRaceMode('bot');
                }}
                className="w-full py-4 rounded-xl font-bold text-lg uppercase tracking-wider text-white web-hover-brighten"
                style={{
                  fontFamily: 'Oxanium, sans-serif',
                  backgroundColor: '#f59e0b',
                  animation: 'pulse-amber 2s infinite'
                }}
              >
                Continue to Qualifying
              </button>
              <button onClick={restartRace} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken">
                <RotateCcw className="w-4 h-4" /> Start Over
              </button>
            </div>
          </div>
          <style>{`
            @keyframes pulse-amber {
              0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.7); }
              50% { box-shadow: 0 0 20px 10px rgba(245, 158, 11, 0.3); }
            }
          `}</style>
        </div>
      </GameLayout>
    );
  }

  // Grand Prix Qualifying Finish Screen
  if (gameStatus === 'finished' && isGrandPrix && grandPrixPhase === 'rw_qualifying') {
    const gotPole = grandPrixPolePosition;
    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
        <div className="flex-1 min-h-0 flex flex-col items-center max-w-xl mx-auto w-full overflow-y-auto p-4">
          <div className="rounded-xl p-6 w-full text-center space-y-6 my-auto">
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Qualifying Result</div>
              <div className="text-8xl font-bold tracking-tighter" style={{ fontFamily: 'Oxanium, sans-serif' }}>{gotPole ? 'P1' : 'P2'}</div>
              <div className="text-xl font-medium" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                {gotPole ? 'POLE POSITION' : 'Front Row'}
              </div>
              {localBestFlash}
              {rewardStrip}
            </div>
            <div className="py-6 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Total Time</span>
                <span className="font-bold font-mono">{formatTime(elapsedTime)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Mistakes</span>
                <span className={cn("font-bold", finalMistakes === 0 ? "text-green-600" : "text-red-600")}>{finalMistakes}</span>
              </div>
              {localBestRows}
            </div>
            <div className="grid gap-3">
              {localBestNoteEl}
              <button
                onClick={() => {
                  restartToSelectingScreen();
                  setSelectedTab('rw_race');
                  setGrandPrixPhase('rw_race');
                  setIsPracticeMode(false);
                  setRaceMode('bot');
                }}
                className="w-full py-4 rounded-xl font-bold text-lg uppercase tracking-wider text-white web-hover-brighten"
                style={{
                  fontFamily: 'Oxanium, sans-serif',
                  backgroundColor: '#dc2626',
                  animation: 'pulse-red 2s infinite'
                }}
              >
                Continue to Race
              </button>
              <button onClick={restartRace} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken">
                <RotateCcw className="w-4 h-4" /> Start Over
              </button>
            </div>
          </div>
          <style>{`
            @keyframes pulse-red {
              0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7); }
              50% { box-shadow: 0 0 20px 10px rgba(220, 38, 38, 0.3); }
            }
          `}</style>
        </div>
      </GameLayout>
    );
  }

  if (gameStatus === 'finished') {
    const { position } = getRaceResult();
    const isWinner = position === 1;
    const pbKey = selectedCircuit ? (selectedDriver?.difficulty ? `${selectedCircuit.id}:${selectedDriver.difficulty}` : selectedCircuit.id) : null;
    const previousBest = pbKey ? state.personalBests[pbKey] : null;
    const isNewBest = previousBest ? elapsedTime < previousBest : true;

    return (
      <GameLayout trackName={selectedCircuit?.name || ""} lockViewport>
        {/* Waits for the leaderboard name prompt: leaving for /trophies from above it would drop the pending entry. */}
        {showTrophySplash && !showNamePrompt && rewardOutcome?.trophy && rewardOutcome.trophy.status !== 'unchanged' && (
          <TrophySplash
            tier={rewardOutcome.trophy.tier}
            status={rewardOutcome.trophy.status}
            name={rewardOutcome.trophy.name}
            round={gp.round}
            onClose={() => setShowTrophySplash(false)}
          />
        )}
        <div className="flex-1 flex flex-col items-center justify-start max-w-xl mx-auto w-full overflow-y-auto p-4">
          <div className="rounded-xl p-6 w-full text-center space-y-6">

            <div className="space-y-2">
               <div className="text-sm font-medium text-muted-foreground uppercase tracking-widest">
                 {isDailyGp ? 'Daily Grand Prix Result' : 'Race Result'}
               </div>
               <div className="text-8xl font-bold tracking-tighter">P{position}</div>
               <div className="text-xl font-medium">
                 {isDailyGp ? (isWinner ? "Daily Winner" : "Daily Complete") : (isWinner ? "World Champion" : "Finish Position")}
               </div>
               {isNewBest && !isPracticeMode && !isGrandPrix && !isInstantBotRace && (
                 <div className="text-sm font-bold text-green-500 animate-pulse">
                   NEW PERSONAL BEST!
                 </div>
               )}
               {(isGrandPrix || isInstantBotRace) && localBestFlash}
               {rewardStrip}
            </div>

            <div className="py-6 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Circuit</span>
                <span className="font-bold">{selectedCircuit?.name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Total Time</span>
                <span className="font-bold font-mono">{formatTime(elapsedTime)}</span>
              </div>
              {previousBest && !isNewBest && !isGrandPrix && !isQuickRace && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Personal Best</span>
                  <span className="font-bold font-mono text-green-500">{formatTime(previousBest)}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Mistakes</span>
                <span className={cn("font-bold", finalMistakes === 0 ? "text-green-600" : "text-red-600")}>{finalMistakes}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Accuracy</span>
                <span className="font-bold">{Math.max(0, Math.round(((raceLength - finalMistakes) / raceLength) * 100))}%</span>
              </div>
              {(isGrandPrix || isInstantBotRace) && localBestRows}
            </div>

            <div className="grid gap-3">
              {(isGrandPrix || isQuickRace) && (
                <>
                  <Link href={leaderboardHref}>
                    <button className="w-full bg-yellow-400 text-black h-12 rounded-lg font-bold hover:bg-yellow-300 transition-all flex items-center justify-center gap-2 uppercase tracking-wider" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                      View Leaderboard
                    </button>
                  </Link>
                  {leaderboardNotice && (
                    <p className="text-xs text-white/50 text-center">{leaderboardNotice}</p>
                  )}
                </>
              )}
              <button
                onClick={() => setShowAnalytics(true)}
                className="w-full bg-black hover:bg-black/80 text-yellow-400 h-12 rounded-lg font-medium transition-all flex items-center justify-center gap-2"
                data-testid="button-debrief"
              >
                <BarChart3 className="w-4 h-4" /> Debrief
              </button>
              <button onClick={restartRace} className="w-full bg-green-600 hover:bg-green-700 text-white h-12 rounded-lg font-medium transition-all flex items-center justify-center gap-2" data-testid="button-race-again">
                <RotateCcw className="w-4 h-4" /> Race Again
              </button>
              {isInstantBotRace ? (
                <button onClick={quitToPaddock} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken" data-testid="button-main-menu">
                  <Home className="w-4 h-4" /> Back to Paddock
                </button>
              ) : mapWeekend ? (
                <button onClick={quitToPaddock} className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken" data-testid="button-back-to-map">
                  <MapIcon className="w-4 h-4" /> Back to Map
                </button>
              ) : (
                <Link href="/">
                  <button className="w-full bg-secondary text-secondary-foreground h-12 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center justify-center gap-2 web-hover-darken" data-testid="button-main-menu">
                    <Home className="w-4 h-4" /> Main Menu
                  </button>
                </Link>
              )}
            </div>

          </div>

          {/* Debrief Modal */}
          {showAnalytics && (
            <div className="absolute inset-0 bg-black z-50 flex items-center justify-center p-4">
              <div className="bg-black p-6 w-full max-w-2xl max-h-[calc(var(--stage-h)*0.8)] overflow-y-auto">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold uppercase tracking-wider text-yellow-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>Debrief</h2>
                  <button
                    onClick={() => setShowAnalytics(false)}
                    className="p-2 hover:bg-white/10 rounded-full transition-colors"
                    data-testid="button-close-debrief"
                  >
                    <X className="w-6 h-6 text-white" />
                  </button>
                </div>

                {/* Sector Summary */}
                <div className="grid grid-cols-4 gap-2 md:gap-3 mb-6">
                  <div className="bg-purple-600/20 rounded-lg p-2 md:p-4 text-center">
                    <div className="text-2xl font-bold text-purple-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                      {lapResults.filter(l => l.sectorColor === 'purple').length}
                    </div>
                    <div className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wide">Purple</div>
                  </div>
                  <div className="bg-green-600/20 rounded-lg p-2 md:p-4 text-center">
                    <div className="text-2xl font-bold text-green-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                      {lapResults.filter(l => l.sectorColor === 'green').length}
                    </div>
                    <div className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wide">Green</div>
                  </div>
                  <div className="bg-yellow-600/20 rounded-lg p-2 md:p-4 text-center">
                    <div className="text-2xl font-bold text-yellow-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                      {lapResults.filter(l => l.sectorColor === 'yellow').length}
                    </div>
                    <div className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wide">Yellow</div>
                  </div>
                  <div className="bg-red-600/20 rounded-lg p-2 md:p-4 text-center">
                    <div className="text-2xl font-bold text-red-400" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                      {lapResults.filter(l => l.sectorColor === 'red').length}
                    </div>
                    <div className="text-[10px] md:text-xs text-gray-400 uppercase tracking-wide">Red</div>
                  </div>
                </div>

                {/* Lap-by-lap breakdown */}
                <div className="space-y-2">
                  {lapResults.map((lap, index) => {
                    const hasWrong = lap.wrongAttempts && lap.wrongAttempts.length > 0;
                    const revealed = hasWrong && revealedAttempts.has(String(index));
                    return (
                      <div
                        key={index}
                        className={cn(
                          "flex items-center gap-3 bg-white/5 rounded-lg p-3",
                          hasWrong && "cursor-pointer web-hover-glass"
                        )}
                        onClick={hasWrong ? () => setRevealedAttempts(prev => {
                          const next = new Set(prev);
                          const k = String(index);
                          if (next.has(k)) next.delete(k); else next.add(k);
                          return next;
                        }) : undefined}
                      >
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm text-white",
                          lap.sectorColor === 'purple' && "bg-purple-600",
                          lap.sectorColor === 'green' && "bg-green-600",
                          lap.sectorColor === 'yellow' && "bg-yellow-600",
                          lap.sectorColor === 'red' && "bg-red-600"
                        )} style={{ fontFamily: 'Oxanium, sans-serif' }}>
                          {index + 1}
                        </div>
                        <div className="flex-1">
                          <div className={cn("text-lg font-bold", revealed ? "text-green-500" : "text-white")} style={{ fontFamily: 'Oxanium, sans-serif' }}>
                            {revealed ? `${lap.question} = ${lap.correctAnswer}` : lap.question}
                          </div>
                        </div>
                        <div className="text-right flex items-center gap-3">
                          <span className="text-xs text-gray-400 font-mono">
                            {(lap.responseTime / 1000).toFixed(3)}s
                          </span>
                          {!revealed && (
                            hasWrong
                              ? lap.wrongAttempts!.map((a, i) => (
                                  <span key={i} className="text-red-500 font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>{i > 0 ? ',' : ''}{a}</span>
                                ))
                              : <span className="text-green-500 font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>{lap.playerAnswer}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-3 mt-6">
                  <button
                    onClick={exportTelemetryCSV}
                    className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white h-12 rounded-lg font-medium transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                    style={{ fontFamily: 'Oxanium, sans-serif' }}
                    data-testid="button-share-debrief"
                  >
                    <Share2 className="w-4 h-4" /> Share
                  </button>
                  <button
                    onClick={() => setShowAnalytics(false)}
                    className="flex-1 bg-primary text-primary-foreground h-12 rounded-lg font-medium hover:opacity-90 transition-all uppercase tracking-wider"
                    style={{ fontFamily: 'Oxanium, sans-serif' }}
                    data-testid="button-close-debrief-bottom"
                  >
                    Close Review
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* GP Name Prompt Overlay */}
        {showNamePrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-[#111] rounded-2xl p-6 w-full max-w-sm mx-4 space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>Enter Your Name</h2>
                <p className="text-sm text-white/50">This will appear on the {isQuickRace ? 'Quick Race' : 'Grand Prix'} leaderboard</p>
              </div>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value.slice(0, 20))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nameInput.trim()) {
                    const trimmed = nameInput.trim();
                    setPlayerName(trimmed);
                    flushPendingSubmissions(trimmed);
                    setShowNamePrompt(false);
                  }
                }}
                autoFocus
                maxLength={20}
                placeholder="Your name..."
                className="w-full px-4 py-3 bg-black border border-[#444] rounded-xl text-white text-center text-lg focus:outline-none focus:border-yellow-400 transition-colors"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              />
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setPendingGPSubmission(null);
                    setPendingQuickRaceSubmission(null);
                    setShowNamePrompt(false);
                  }}
                  className="flex-1 py-3 rounded-xl text-sm font-medium text-white/50 bg-white/5 hover:bg-white/10 transition-colors"
                >
                  Skip
                </button>
                <button
                  onClick={() => {
                    if (nameInput.trim()) {
                      const trimmed = nameInput.trim();
                      setPlayerName(trimmed);
                      flushPendingSubmissions(trimmed);
                      setShowNamePrompt(false);
                    }
                  }}
                  disabled={!nameInput.trim()}
                  className="flex-1 py-3 rounded-xl text-sm font-bold text-black bg-yellow-400 hover:bg-yellow-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  Submit
                </button>
              </div>
            </div>
          </div>
        )}
      </GameLayout>
    );
  }

  const isGpRace = isGrandPrix && grandPrixPhase === 'rw_race';

  // Racing phase
  const gridLargeTenCol =
    isGrandPrix && (grandPrixPhase === 'rw_practice' || grandPrixPhase === 'rw_qualifying');
  const gridLayout: 'single' | 'dual' =
    effectiveSimMode || (isPracticeMode && !isGrandPrix) ? 'single' : 'dual';
  const sectorGrid = !isGpRace ? (
    <SectorProgressGrid
      /* Career / Quick Race (dual BOT + player grid, not the GP 10-col grid) gets extra
         room below so the squares sit clear of the keypad. Other HUDs keep mb-1. */
      className={cn(
        "my-0",
        !gridLargeTenCol && gridLayout === 'dual' ? "mb-5" : "mb-1",
        ipadLandscape && "mt-6",
      )}
      largeTenCol={gridLargeTenCol}
      progress={progress}
      raceLength={raceLength}
      sectorResults={lapResults}
      rivalProgress={botProgress}
      rivalSectorResults={botLapResults}
      showRival={raceMode === 'bot' && !isPracticeMode}
      currentSectorRed={currentSectorRed}
      layout={gridLayout}
      labelRight={`${(effectiveSimMode || (isPracticeMode && !isGrandPrix)) ? 'Limits' : 'Warnings'}: ${mistakes}`}
      labelRightClassName={cn(mistakes > 0 && 'text-red-500')}
      rivalLabel="BOT"
    />
  ) : null;

  // Overlays shared by the phone stack and the desktop panes (positioned against their root).
  const raceOverlays = (
    <>
        {isGpRace && (
          <>
            <span
              className={cn(
                "absolute top-3 left-3 z-20 h-9 flex items-center p-2 text-xs font-bold uppercase tracking-widest pointer-events-none",
                gpRaceFlash ? "text-white" : "text-muted-foreground"
              )}
              style={{ fontFamily: 'Oxanium, sans-serif' }}
            >
              LAP {Math.min(progress + 1, raceLength)}/{raceLength}
            </span>
            <button
              onClick={() => {
                setIsPaused(true);
                setShowRetireConfirm(true);
              }}
              className="absolute top-3 right-3 z-20 h-9 flex items-center p-2 text-xs font-bold uppercase tracking-widest text-red-600 web-hover-fade"
              style={{ fontFamily: 'Oxanium, sans-serif' }}
              data-testid="button-retire"
            >
              RETIRE
            </button>
          </>
        )}

        {showRetireConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
            <div className="w-full max-w-xs rounded-xl bg-white p-6 text-center space-y-6">
              <div className="text-xl font-bold" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                Retire from Race?
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowRetireConfirm(false);
                    setIsPaused(false);
                  }}
                  className="flex-1 h-12 rounded-lg font-bold uppercase tracking-widest text-muted-foreground bg-secondary web-hover-darken"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                  data-testid="button-retire-no"
                >
                  No
                </button>
                <button
                  onClick={() => {
                    setShowRetireConfirm(false);
                    setShowRetireDnf(true);
                  }}
                  className="flex-1 h-12 rounded-lg font-bold uppercase tracking-widest text-red-600 web-hover-wash"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                  data-testid="button-retire-yes"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}

        {showRetireDnf && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-red-600">
            <motion.div
              initial={{ opacity: 1 }}
              animate={{ opacity: [1, 0.12, 1, 0.12, 1, 0.12, 1] }}
              transition={{ duration: 1.35, ease: 'linear' }}
              onAnimationComplete={() => {
                if (retireLeaveTimerRef.current) return;
                retireLeaveTimerRef.current = setTimeout(() => {
                  quitToPaddock();
                }, 1200);
              }}
              className="font-bold leading-none text-white text-[clamp(5rem,calc(var(--stage-h)*0.18),8rem)]"
              style={{ fontFamily: 'Oxanium, sans-serif' }}
            >
              DNF
            </motion.div>
          </div>
        )}

        {/* Pause Overlay */}
        {isPaused && !isGpRace && (
          <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center">
            <div className="text-center space-y-6">
              <div className="text-4xl font-bold">PAUSED</div>
              <button
                onClick={() => setIsPaused(false)}
                className="bg-green-600 text-white px-8 py-4 rounded-lg font-bold text-xl hover:bg-green-500 transition-all flex items-center gap-2 mx-auto"
                data-testid="button-resume"
              >
                <Play className="w-6 h-6" />
                Resume
              </button>
              <button
                onClick={quitToPaddock}
                className="bg-secondary text-secondary-foreground px-6 py-2 rounded-lg font-medium hover:bg-secondary/80 transition-all flex items-center gap-2 mx-auto"
                data-testid="button-quit-race"
              >
                <Home className="w-4 h-4" />
                Quit Race
              </button>
            </div>
          </div>
        )}

        {/* PST Session Log Overlay */}
        {pstSessionLog && (
          <div className="fixed inset-0 bg-black z-[100] flex flex-col overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div className="px-4 py-3 border-b border-white/10 flex-shrink-0">
              <div className="text-sm font-medium text-muted-foreground uppercase tracking-widest" style={{ fontFamily: 'Oxanium, sans-serif' }}>Session Log</div>
              <div className="text-xs text-muted-foreground mt-0.5">{lapResults.length} questions answered</div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {/* Stint summaries */}
              {pstStintsRef.current.length > 0 && (
                <div className="space-y-2 pb-3 border-b border-white/10">
                  {pstStintsRef.current.map((stint, si) => {
                    const stintLaps = lapResults.slice(stint.startIndex, stint.endIndex);
                    const correct = stintLaps.filter(l => !l.wrongAttempts || l.wrongAttempts.length === 0).length;
                    const prevTime = si > 0 ? pstStintsRef.current[si - 1].time : 0;
                    const stintTime = stint.time - prevTime;
                    return (
                      <div key={si} className="bg-white/5 rounded-lg px-3 py-2">
                        <div className="text-xs font-bold text-white uppercase tracking-wider" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                          Stint {si + 1}
                        </div>
                        <div className="flex gap-4 mt-1 text-xs text-gray-400">
                          <span>{stintLaps.length} questions</span>
                          <span className="text-green-400">{correct} correct</span>
                          <span className="font-mono">{formatTime(stintTime)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Lap-by-lap list */}
              {lapResults.length === 0 ? (
                <div className="text-muted-foreground text-sm text-center py-8">No answers yet</div>
              ) : (
                <div className="space-y-1">
                  {lapResults.map((lap, index) => {
                    const hasWrong = lap.wrongAttempts && lap.wrongAttempts.length > 0;
                    return (
                      <div key={index} className="flex items-center gap-3 py-1.5 border-b border-white/5 text-sm">
                        <span className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0",
                          lap.sectorColor === 'purple' && "bg-purple-600",
                          lap.sectorColor === 'green' && "bg-green-600",
                          lap.sectorColor === 'yellow' && "bg-yellow-600",
                          lap.sectorColor === 'red' && "bg-red-600"
                        )}>
                          {index + 1}
                        </span>
                        <span className="font-bold text-white flex-1" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                          {lap.question} = {lap.correctAnswer}
                        </span>
                        <span className="text-xs text-gray-400 font-mono">
                          {(lap.responseTime / 1000).toFixed(1)}s
                        </span>
                        {hasWrong && (
                          <span className="text-xs text-red-400">
                            {lap.wrongAttempts!.map((a, i) => (i > 0 ? ',' : '') + a)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-white/10 flex-shrink-0 grid grid-cols-2 gap-3">
              <button
                onClick={() => setPstSessionLog(false)}
                className="h-12 bg-green-600 hover:bg-green-700 text-white rounded-lg font-bold uppercase tracking-wider transition-colors"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              >
                Back to Track
              </button>
              <Link href="/">
                <button
                  className="w-full h-12 bg-secondary text-secondary-foreground rounded-lg font-bold uppercase tracking-wider hover:bg-secondary/80 transition-colors"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  End Session
                </button>
              </Link>
            </div>
          </div>
        )}
    </>
  );

  // Desktop and laptop browsers: two-pane HUD fed the same state as the phone stack below.
  const desktopSectorGrid = !isGpRace ? (
    <SectorProgressGrid
      className="my-0 max-w-none"
      cellMax={22}
      largeTenCol={gridLargeTenCol}
      progress={progress}
      raceLength={raceLength}
      sectorResults={lapResults}
      rivalProgress={botProgress}
      rivalSectorResults={botLapResults}
      showRival={raceMode === 'bot' && !isPracticeMode}
      currentSectorRed={currentSectorRed}
      layout={gridLayout}
      labelRight={`${(effectiveSimMode || (isPracticeMode && !isGrandPrix)) ? 'Limits' : 'Warnings'}: ${mistakes}`}
      labelRightClassName={cn(mistakes > 0 && 'text-red-500')}
      rivalLabel="BOT"
    />
  ) : null;
  const desktopBadge = (isPreSeasonTesting || isGpRace) ? null
    : isGrandPrix && grandPrixPhase === 'rw_practice' ? <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded">PRACTICE</span>
    : isGrandPrix && grandPrixPhase === 'rw_qualifying' ? <span className="text-xs text-white px-2 py-0.5 rounded" style={{ backgroundColor: '#f59e0b' }}>QUALIFYING</span>
    : isDailyGp ? <span className="text-xs bg-amber-500 text-black font-bold px-2 py-0.5 rounded">DAILY GP</span>
    : isQuickRace ? <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">QUICK RACE</span>
    : isPracticeMode ? <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded">PRACTICE</span>
    : <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">RACE</span>;
  const desktopLevelLabel = DRIVERS.find(d => d.difficulty === dynamicDifficultyDisplay)?.label || 'Karting';
  const desktopSubline = isPreSeasonTesting ? (
    <span style={{ color: purpleLapLit && !showPenalty ? '#9333ea' : (LOCKED_LEVEL_COLORS[dynamicDifficultyDisplay] ?? '#22c55e') }}>
      {purpleLapLit && !showPenalty ? 'ALL PURPLE' : desktopLevelLabel}
    </span>
  ) : (isGrandPrix && grandPrixPhase === 'rw_practice') ? (
    <span style={{ color: LOCKED_LEVEL_COLORS[dynamicDifficultyDisplay] ?? '#22c55e' }}>{desktopLevelLabel}</span>
  ) : undefined;
  const handleStripKey = (key: KeyStripKey) => {
    if (isPaused || inputLocked) return;
    if (key === 'Enter') {
      if (answer) handleSubmit();
      return;
    }
    playKeypadClick();
    setAnswer(prev => (key === 'Backspace' ? prev.slice(0, -1) : prev + key));
  };
  // Team radio: typed digits over the revealed answer's ghost digits, between flashes only.
  const radioDigits = revealedAnswer !== null && feedback === 'idle' ? ghostDigits(answer, revealedAnswer) : null;


  return (
    <GameLayout trackName={selectedCircuit?.name || ""} lockViewport hideGarageButton wideContent={isDesktop} hideHeader={isGpRace} shellStyle={isGpRace ? {
        backgroundColor: gpRaceFlash ? GP_RACE_FLASH[gpRaceFlash] : '#ffffff',
        transition: 'background-color 80ms linear',
      } : undefined} headerRight={(isPracticeMode && !isGrandPrix) ? (
        <button
          onClick={() => {
            const lastEnd = pstStintsRef.current.length > 0
              ? pstStintsRef.current[pstStintsRef.current.length - 1].endIndex
              : 0;
            pstStintsRef.current.push({ startIndex: lastEnd, endIndex: lapResults.length, time: elapsedTime });
            setPstSessionLog(true);
          }}
          className="px-5 py-1.5 bg-black text-white text-sm font-bold rounded-lg border-2 border-white hover:bg-gray-800 transition-colors uppercase tracking-wider"
          style={{ fontFamily: 'Oxanium, sans-serif' }}
          data-testid="button-box-header"
        >
          BOX
        </button>
      ) : undefined}>
      {isDesktop ? (
        <DesktopRaceScreen
          flashWhite={isGpRace && !!gpRaceFlash}
          topInset={isGpRace}
          topLeft={desktopBadge ? (
            <div className="flex flex-col items-start gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">{desktopBadge}</div>
              {isInstantBotRace && (
                <TelemetryBattleStrip
                  playerProgress={progress}
                  botProgress={botProgress}
                  raceLength={raceLength}
                  circuitName={gp.name}
                  overtakeActive={overtakeActive}
                  aeroActive={aeroActive}
                  isPro={currentDifficultyRef.current === 'pro'}
                  className="w-[240px]"
                />
              )}
            </div>
          ) : null}
          topRight={
            <div className="flex items-center gap-4">
              <HudClock
                clock={formatTime(elapsedTime)}
                clockClassName={cn(isGpRace && gpRaceFlash && "text-white")}
                subline={desktopSubline}
                align="end"
              />
              {!isPracticeMode && !isGpRace && <HudPauseButton onPause={() => setIsPaused(true)} />}
            </div>
          }
          center={
            <QuestionPane
              questionDisplay={question?.display ?? ''}
              answerDisplay={answer || (selectedCircuit?.type === 'Variables' ? "X=" : "0")}
              feedback={feedback}
              radio={radioDigits}
              penaltyFlash={showFiveSecPenalty ? '+5s' : null}
              flashWhite={isGpRace && !!gpRaceFlash}
              between={desktopSectorGrid}
              status={{
                showFinalLap,
                onFinalLapDone: () => setShowFinalLap(false),
              }}
            />
          }
          bottomCenter={
            <KeyStrip
              onKey={handleStripKey}
              pressedKey={keyEcho.key} pressSeq={keyEcho.seq}
              disabled={isPaused || inputLocked}
              submitDisabled={!answer}
            />
          }
          bottomRight={powerUpsEnabled ? (
            <div className="flex flex-col items-end gap-2 w-[clamp(240px,calc(var(--stage-w)*0.22),360px)]">
              <HudMessages boost={showBoostMessage} aero={showAeroMessage} botFrozen={botFrozen} />
              <PowerUpControls
                enabled
                pressedKey={keyEcho.key} pressSeq={keyEcho.seq}
                aero={{
                  available: aeroAvailable,
                  active: aeroActive,
                  disabled: !aeroAvailable || aeroActive || isPaused,
                  onActivate: handleAero,
                }}
                overtake={{
                  available: overtakeAvailable,
                  active: overtakeActive,
                  energy: overtakeEnergy,
                  disabled: (overtakeEnergy <= 0 && !overtakeActive) || isPaused || (!isPracticeMode && botFinished),
                  onActivate: handleOvertake,
                }}
              />
            </div>
          ) : null}
        >
          {raceOverlays}
        </DesktopRaceScreen>
      ) : (
      <RacingScreen>
        {raceOverlays}

        <RacingScreenLeft>
        {/* Mode badge and controls — Free Practice skips the green pill to keep HUD lighter */}
        {!isPreSeasonTesting && !isGpRace && (
          <div className="flex justify-between items-center text-sm text-muted-foreground font-medium px-4 py-1 shrink-0">
            <div className="flex items-center gap-2">
              {isGrandPrix && grandPrixPhase === 'rw_practice' ? (
                <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded">PRACTICE</span>
              ) : isGrandPrix && grandPrixPhase === 'rw_qualifying' ? (
                <span className="text-xs text-white px-2 py-0.5 rounded" style={{ backgroundColor: '#f59e0b' }}>QUALIFYING</span>
              ) : isGrandPrix && grandPrixPhase === 'rw_race' ? (
                <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">RACE DAY</span>
              ) : isDailyGp ? (
                <span className="text-xs bg-amber-500 text-black font-bold px-2 py-0.5 rounded">DAILY GP</span>
              ) : isQuickRace ? (
                <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">QUICK RACE</span>
              ) : isPracticeMode ? (
                <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded">PRACTICE</span>
              ) : (
                <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded">RACE</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {!isPracticeMode && (
                <button
                  onClick={() => setIsPaused(true)}
                  className="p-1 hover:bg-secondary rounded transition-colors"
                  data-testid="button-pause"
                >
                  <Pause className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Non-race phases size the numbers from this column's own height (cqh) so they never spill onto the grid. */}
        <RacingScreenColumn className={isGpRace ? "justify-center pt-12" : "[container-type:size]"}>
          {!isGpRace && <div className="h-[15%] shrink min-h-0" aria-hidden />}
          {!isGpRace && (
          <div className="flex items-center gap-2 font-mono font-medium text-primary text-[clamp(1.25rem,2.6dvh,1.75rem)]">
            <Timer className="w-5 h-5 sm:w-6 sm:h-6" />
            {formatTime(elapsedTime)}
          </div>
          )}
          
          {/* Dynamic difficulty indicator for Grand Prix practice (PST shows it above keypad instead) */}
          {(isGrandPrix && grandPrixPhase === 'rw_practice') && (
            <div className="text-xs uppercase tracking-wider font-bold mt-1" style={{ fontFamily: 'Oxanium, sans-serif', color: LOCKED_LEVEL_COLORS[dynamicDifficultyDisplay] ?? '#22c55e' }}>
              {DRIVERS.find(d => d.difficulty === dynamicDifficultyDisplay)?.label || 'Karting'}
            </div>
          )}

          {/* Expression and Answer with Penalty Overlay */}
          <PhoneQuestionPane
            questionDisplay={question?.display}
            answerDisplay={answer || (selectedCircuit?.type === 'Variables' ? "X=" : "0")}
            feedback={feedback}
            radio={radioDigits}
            penaltyFlash={showFiveSecPenalty ? '+5s' : null}
            showFinalLap={showFinalLap}
            onFinalLapDone={() => setShowFinalLap(false)}
            raceDay={isGpRace}
            flashWhite={isGpRace && !!gpRaceFlash}
          />
          {ipadLandscape && sectorGrid}
        </RacingScreenColumn>

        </RacingScreenLeft>
        {/* Large Keypad with integrated Power-ups row */}
        <RacingScreenRight>
          {isGpRace && (
            <div
              className={cn(
                "flex items-center gap-2 font-mono font-medium mb-6",
                "text-[clamp(1.4rem,3.64dvh,2.275rem)]",
                gpRaceFlash ? "text-white" : "text-primary"
              )}
            >
              <Timer className="w-5 h-5 sm:w-6 sm:h-6" />
              {formatTime(elapsedTime)}
            </div>
          )}
          {/* Portrait / phone: grid sits directly above the keypad. iPad landscape moves it to the left pane. */}
          {!ipadLandscape && sectorGrid}

          {/* Status Messages - floating above keypad */}
          {powerUpsEnabled && (showBoostMessage || showAeroMessage) && (
            <div className="flex justify-center mb-2 h-6 w-full max-w-md md:max-w-xl">
              <div className="flex gap-2 items-center">
                <AnimatePresence>
                  {showBoostMessage && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      className={cn(
                        "text-sm font-bold px-3 py-1 rounded-full",
                        botFrozen ? "bg-green-500 text-white" : "bg-yellow-500 text-black"
                      )}
                    >
                      {showBoostMessage}
                    </motion.div>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {showAeroMessage && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      className={cn(
                        "text-sm font-bold px-3 py-1 rounded-full",
                        showAeroMessage.includes('BOOST') ? "bg-blue-500 text-white" :
                        showAeroMessage.includes('FAIL') ? "bg-red-500 text-white" :
                        showAeroMessage.includes('ACTIVE') ? "bg-blue-400 text-white" :
                        "bg-cyan-500 text-black"
                      )}
                    >
                      {showAeroMessage}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {isPreSeasonTesting && (
            <div
              className="text-xs uppercase tracking-wider text-center mb-1 font-bold"
              style={{
                fontFamily: 'Oxanium, sans-serif',
                color:
                  purpleLapLit && !showPenalty
                    ? '#9333ea'
                    : (LOCKED_LEVEL_COLORS[dynamicDifficultyDisplay] ?? '#22c55e'),
              }}
            >
              {purpleLapLit && !showPenalty
                ? 'ALL PURPLE'
                : (DRIVERS.find(d => d.difficulty === dynamicDifficultyDisplay)?.label || 'Karting')}
            </div>
          )}

          <RaceKeypad
            onDigit={(d) => setAnswer(prev => prev + d)}
            onDelete={() => setAnswer(prev => prev.slice(0, -1))}
            onSubmit={() => handleSubmit()}
            disabled={isPaused}
            locked={inputLocked}
            canSubmit={!!answer}
            // Power-ups row - integrated as extended keypad row
            topRow={powerUpsEnabled && (
              <>
                {/* AERO Button - above 7 */}
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    if (!(!aeroAvailable || aeroActive || isPaused)) {
                      handleAero();
                    }
                  }}
                  disabled={!aeroAvailable || aeroActive || isPaused}
                  className={cn(
                    "h-[56px] sm:h-[72px] md:h-[84px] lg:h-[100px] rounded-xl font-bold text-lg sm:text-xl lg:text-2xl transition-all active:scale-95 touch-manipulation select-none",
                    aeroActive
                      ? "bg-green-600 text-white shadow-[0_0_20px_rgba(34,197,94,0.7)] animate-pulse"
                      : aeroAvailable && !isPaused
                        ? "bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)] ring-2 ring-yellow-400 animate-pulse"
                        : "bg-secondary text-secondary-foreground cursor-not-allowed"
                  )}
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                  data-testid="button-aero"
                >
                  {aeroActive ? 'ON' : 'AERO'}
                </button>

                {/* Energy Bar - above 8 */}
                <div className="h-[56px] sm:h-[72px] md:h-[84px] lg:h-[100px] rounded-xl bg-secondary overflow-hidden relative">
                  <motion.div
                    className={cn(
                      "absolute inset-y-0 left-0 rounded-xl transition-all",
                      overtakeActive ? "bg-green-400" : "bg-green-500"
                    )}
                    animate={{
                      width: `${overtakeEnergy}%`,
                      opacity: overtakeActive ? [1, 0.7, 1] : 1
                    }}
                    transition={{
                      width: { duration: 0.1 },
                      opacity: overtakeActive ? { repeat: Infinity, duration: 0.5 } : { duration: 0 }
                    }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] sm:text-xs lg:text-sm font-bold text-black z-10">
                    {overtakeEnergy}%
                  </span>
                </div>

                {/* OT Button - above 9 */}
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    if (!((overtakeEnergy <= 0 && !overtakeActive) || isPaused || (!isPracticeMode && botFinished))) {
                      handleOvertake();
                    }
                  }}
                  disabled={(overtakeEnergy <= 0 && !overtakeActive) || isPaused || (!isPracticeMode && botFinished)}
                  className={cn(
                    "h-[56px] sm:h-[72px] md:h-[84px] lg:h-[100px] rounded-xl font-bold text-lg sm:text-xl lg:text-2xl transition-all active:scale-95 touch-manipulation select-none",
                    overtakeActive
                      ? "bg-green-600 text-white shadow-[0_0_20px_rgba(34,197,94,0.7)] animate-pulse"
                      : overtakeAvailable && !isPaused
                        ? "bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.5)]"
                        : "bg-secondary text-secondary-foreground cursor-not-allowed"
                  )}
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                  data-testid="button-overtake"
                >
                  {overtakeActive ? 'ON' : 'OT'}
                </button>
              </>
            )}
          />
        </RacingScreenRight>

      </RacingScreen>
      )}

      {/* Name Prompt Overlay */}
      {showNamePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="bg-[#111] rounded-2xl p-6 w-full max-w-sm mx-4 space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'Oxanium, sans-serif' }}>Enter Your Name</h2>
              <p className="text-sm text-white/50">This will appear on the global leaderboard</p>
            </div>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value.slice(0, 20))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && nameInput.trim()) {
                  const trimmed = nameInput.trim();
                  setPlayerName(trimmed);
                  flushPendingSubmissions(trimmed);
                  setShowNamePrompt(false);
                }
              }}
              autoFocus
              maxLength={20}
              placeholder="Your name..."
              className="w-full px-4 py-3 bg-black border border-[#444] rounded-xl text-white text-center text-lg focus:outline-none focus:border-yellow-400 transition-colors"
              style={{ fontFamily: 'Oxanium, sans-serif' }}
            />
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setPendingScoreSubmission(null);
                  setPendingGPSubmission(null);
                  setPendingQuickRaceSubmission(null);
                  setShowNamePrompt(false);
                }}
                className="flex-1 py-3 rounded-xl text-sm font-medium text-white/50 bg-white/5 hover:bg-white/10 transition-colors"
              >
                Skip
              </button>
              <button
                onClick={() => {
                  if (nameInput.trim()) {
                    const trimmed = nameInput.trim();
                    setPlayerName(trimmed);
                    flushPendingSubmissions(trimmed);
                    setShowNamePrompt(false);
                  }
                }}
                disabled={!nameInput.trim()}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-black bg-yellow-400 hover:bg-yellow-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                style={{ fontFamily: 'Oxanium, sans-serif' }}
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

    </GameLayout>
  );
}
