import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from "react";
import { Link } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { Pause, Play, RotateCcw, Wrench } from "lucide-react";
import { RaceNotice } from "@/components/RaceNotice";
import { StartLightsScreen } from "@/components/race/StartLights";
import { SchoolLayout } from "@/components/SchoolLayout";
import { LANE_RACER_NAME } from "@/lib/modeNames";
import {
  useGameState,
  generateQuestion,
  generateWrongAnswers,
  RACE_LENGTH,
  SIM_LAP_COUNTS,
  calculateLaneRacerScore,
  estimateRivalRaceTimeMs,
  rivalProgress,
  rivalPosition,
  DRIVERS,
  initDynamicDifficulty,
  updateDynamicDifficulty,
  createDifficultyPrefs,
} from "@/lib/gameLogic";
import type { Difficulty, DynamicDifficultyState, DifficultyMode, DifficultyDrumOption } from "@/lib/gameLogic";
import { profileKey } from "@/lib/driverProfiles";
import { RaceSetupCard, type SetupRowSpec } from "@/components/setup/RaceSetupCard";
import { operationRow, levelRow } from "@/components/setup/setupRows";
import { hasLaneRacerWin, saveLaneRacerWin, shouldCelebrateSuperlicence } from "@/lib/drivingSchoolLicence";
import { announceRewards } from "@/lib/announceRewards";
import { SuperlicenceSplash } from "@/components/SuperlicenceSplash";
import { LaneKeyHints } from "@/components/desktop/LaneKeyHints";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { useKeyEcho } from "@/hooks/use-key-echo";
import { LaneRacerEngine } from "@/lib/laneRacerEngine";
import type { LaneRacerEngineRef } from "@/lib/laneRacerController3d";
import { paceDifficultyForSpeed } from "@/lib/laneRacerHud";
import { formatRaceTime } from "@/lib/raceReport";
import { circuitSetting } from "@/components/lane-racer/atmosphere";
import { TEAMS, TEAM_SVGS, type TeamId } from "@/lib/carSvgs";
import { featuredWeekend } from "@/lib/grandPrixWeekends";
import { CIRCUIT_MENU_ART, MENU_CIRCUITS } from "@/lib/circuitMenuArt";
import "./LaneRacer.css";

const LaneRacerCanvas3D = lazy(() =>
  import("@/components/lane-racer/LaneRacerCanvas3D").then(m => ({ default: m.LaneRacerCanvas3D })),
);

function preloadLaneRacer3D() {
  void import("@/components/lane-racer/LaneRacerCanvas3D");
}

type GameStatus = 'setup' | 'countdown' | 'racing' | 'finished';
type RendererMode = '2d' | '3d';

const RENDERER_STORAGE_KEY = 'laneRacerRenderer';

/** Lane Racer keeps its own level namespace — picking here must not move Free Practice's. */
const laneRacerDifficultyPrefs = createDifficultyPrefs(
  'laneRacerDifficultyMode',
  'laneRacerLockedDifficulty',
);

const OPERATION_OPTIONS: { label: string; type: string }[] = [
  { label: '+', type: 'Addition' },
  { label: '−', type: 'Subtraction' },
  { label: '×', type: 'Multiplication' },
  { label: '÷', type: 'Division' },
  { label: 'f(x)', type: 'Variables' },
];

// Precompute blob URLs for team car previews (module-level, created once)
const TEAM_PREVIEW_URLS: Record<string, string> = {};
for (const team of TEAMS) {
  TEAM_PREVIEW_URLS[team.id] = URL.createObjectURL(new Blob([TEAM_SVGS[team.id]], { type: 'image/svg+xml' }));
}

// Every 2026 circuit, in calendar order — see circuitMenuArt.ts.
const CIRCUIT_OPTIONS = MENU_CIRCUITS.map(c => ({
  id: c.id,
  name: c.name,
  type: c.type,
}));

/** The track drum starts on the featured circuit (the track of the day between seasons), read per visit. */
function defaultCircuitIndex(): number {
  const featuredId = featuredWeekend().circuitId;
  const i = CIRCUIT_OPTIONS.findIndex((c) => c.id === featuredId);
  return i >= 0 ? i : 0;
}

let audioCtx: AudioContext | null = null;
function getAudioCtx() {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

function playBeep(freq: number, duration: number, volume = 0.15) {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.value = volume;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {}
}

export default function LaneRacer() {
  const { state, touchDailyStreak } = useGameState();
  const fromSchool = useHistoryState<{ from?: string } | null>()?.from === 'school';
  const exitHref = fromSchool ? '/hub?school=1' : '/hub';
  const [gameStatus, setGameStatus] = useState<GameStatus>('setup');
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const paused = pausedAt !== null;
  const driving = gameStatus === 'racing' && !paused;
  // Desktop and laptop browsers: steering key legend over the canvas.
  const isDesktop = useLayoutMode() === 'desktop';
  const keyEcho = useKeyEcho(isDesktop && driving);
  const [initialCircuitIndex] = useState(defaultCircuitIndex);
  const [selectedCircuit, setSelectedCircuit] = useState(CIRCUIT_OPTIONS[initialCircuitIndex]);
  const [currentCircuitIndex, setCurrentCircuitIndex] = useState(initialCircuitIndex);
  const dynamicDifficultyRef = useRef<DynamicDifficultyState | null>(null);
  const currentDifficultyRef = useRef<Difficulty>('beginner');
  const questionStartTimeRef = useRef<number>(Date.now());
  /** Pace applied to engine/rival; Adaptive updates on next question spawn. */
  const appliedPaceDifficultyRef = useRef<Difficulty>('beginner');
  const pendingPaceDifficultyRef = useRef<Difficulty>('beginner');
  const [dynamicDifficultyDisplay, setDynamicDifficultyDisplay] = useState<Difficulty>('beginner');
  const [appliedPaceDifficulty, setAppliedPaceDifficulty] = useState<Difficulty>('beginner');
  const [difficultyMode, setDifficultyMode] = useState<DifficultyMode>(() => laneRacerDifficultyPrefs.loadMode());
  const [lockedDifficulty, setLockedDifficulty] = useState<Difficulty>(() => laneRacerDifficultyPrefs.loadLocked());
  const [currentOpIndex, setCurrentOpIndex] = useState(0);
  const selectedOperation = OPERATION_OPTIONS[currentOpIndex].type;

  /** Pick a level. Lane Racer keeps its own namespace — see `laneRacerDifficultyPrefs`. */
  const chooseLevel = (opt: DifficultyDrumOption) => {
    if (opt.mode === 'adaptive') {
      setDifficultyMode('adaptive');
      laneRacerDifficultyPrefs.save('adaptive', lockedDifficulty);
    } else {
      setDifficultyMode('locked');
      setLockedDifficulty(opt.locked!);
      laneRacerDifficultyPrefs.save('locked', opt.locked!);
    }
  };
  const [currentTeamIndex, setCurrentTeamIndex] = useState(() => {
    const saved = localStorage.getItem(profileKey('lastSelectedTeam'));
    const idx = TEAMS.findIndex(t => t.id === saved);
    return idx >= 0 ? idx : 0;
  });
  const [selectedTeam, setSelectedTeam] = useState<TeamId>(() => {
    const saved = localStorage.getItem(profileKey('lastSelectedTeam'));
    return (saved && TEAMS.some(t => t.id === saved) ? saved : 'mercedes') as TeamId;
  });
  const [questionDisplay, setQuestionDisplay] = useState('');
  const [questionNum, setQuestionNum] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const correctCount = useMemo(() => answers.filter(Boolean).length, [answers]);
  const [lightsOn, setLightsOn] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [raceLength, setRaceLength] = useState(RACE_LENGTH);
  const [renderMode, setRenderMode] = useState<RendererMode>(() => {
    const saved = localStorage.getItem(profileKey(RENDERER_STORAGE_KEY));
    return saved === '3d' ? '3d' : '2d';
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<LaneRacerEngineRef | null>(null);
  const pauseButtonRef = useRef<HTMLButtonElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef(0);
  const prevDisplayRef = useRef<string | undefined>(undefined);

  const difficultyLabel =
    DRIVERS.find(d => d.difficulty === dynamicDifficultyDisplay)?.label || 'Karting';
  const difficultyColor =
    dynamicDifficultyDisplay === 'hard' ? '#ef4444'
      : dynamicDifficultyDisplay === 'medium' ? '#38bdf8'
        : dynamicDifficultyDisplay === 'easy' ? '#e5e5e5'
          : '#22c55e';

  const spawnQuestion = useCallback(() => {
    // Adaptive: apply pending series pace on this spawn boundary (not mid-token).
    const pendingPace = pendingPaceDifficultyRef.current;
    if (pendingPace !== appliedPaceDifficultyRef.current) {
      appliedPaceDifficultyRef.current = pendingPace;
      setAppliedPaceDifficulty(pendingPace);
      engineRef.current?.setPaceDifficulty(pendingPace);
    }
    const difficulty = currentDifficultyRef.current;
    const q = generateQuestion(selectedCircuit.id, difficulty, false, 0, prevDisplayRef.current, selectedOperation);
    prevDisplayRef.current = q.display;
    const wrong = generateWrongAnswers(q.answer, 2);
    setQuestionDisplay(q.display);
    setQuestionNum(prev => prev + 1);
    questionStartTimeRef.current = Date.now();
    engineRef.current?.spawnTokens(q.answer, wrong);
  }, [selectedCircuit.id, selectedOperation]);

  const applyDynamicDifficulty = useCallback((correct: boolean) => {
    if (difficultyMode !== 'adaptive' || !dynamicDifficultyRef.current) return;
    const responseTime = Date.now() - questionStartTimeRef.current;
    const updated = updateDynamicDifficulty(
      dynamicDifficultyRef.current,
      correct,
      responseTime,
      selectedOperation,
      false,
      'hard',
    );
    dynamicDifficultyRef.current = updated;
    currentDifficultyRef.current = updated.currentDifficulty;
    setDynamicDifficultyDisplay(updated.currentDifficulty);
    // Queue pace for next question — do not retarget in-flight tokens.
    pendingPaceDifficultyRef.current = paceDifficultyForSpeed(updated.currentDifficulty);
  }, [difficultyMode, selectedOperation]);

  const handleCorrect = useCallback(() => {
    applyDynamicDifficulty(true);
    setAnswers(prev => [...prev, true]);
    if (state.soundEnabled) playBeep(880, 0.1);
  }, [applyDynamicDifficulty, state.soundEnabled]);

  const handleWrong = useCallback(() => {
    applyDynamicDifficulty(false);
    setAnswers(prev => [...prev, false]);
    if (state.soundEnabled) playBeep(220, 0.2);
  }, [applyDynamicDifficulty, state.soundEnabled]);

  const handleFinished = useCallback(() => {
    setTotalTime(Date.now() - startTimeRef.current);
    setGameStatus('finished');
  }, []);

  // Start the game
  const startGame = () => {
    if (difficultyMode === 'locked') {
      dynamicDifficultyRef.current = null;
      currentDifficultyRef.current = lockedDifficulty;
      setDynamicDifficultyDisplay(lockedDifficulty);
      const pace = paceDifficultyForSpeed(lockedDifficulty);
      appliedPaceDifficultyRef.current = pace;
      pendingPaceDifficultyRef.current = pace;
      setAppliedPaceDifficulty(pace);
    } else {
      dynamicDifficultyRef.current = initDynamicDifficulty('beginner');
      currentDifficultyRef.current = 'beginner';
      setDynamicDifficultyDisplay('beginner');
      appliedPaceDifficultyRef.current = 'beginner';
      pendingPaceDifficultyRef.current = 'beginner';
      setAppliedPaceDifficulty('beginner');
    }
    const length = SIM_LAP_COUNTS[selectedCircuit.id] || RACE_LENGTH;
    setRaceLength(length);
    setGameStatus('countdown');
    setLightsOn(0);
    setElapsedMs(0);
    setQuestionNum(0);
    setAnswers([]);
    setQuestionDisplay('');
    prevDisplayRef.current = undefined;
  };

  // F1 starting lights sequence
  useEffect(() => {
    if (gameStatus !== 'countdown') return;
    const timeouts: NodeJS.Timeout[] = [];
    // Light up one by one at 1s intervals
    for (let i = 0; i < 5; i++) {
      timeouts.push(setTimeout(() => {
        setLightsOn(i + 1);
        if (state.soundEnabled) playBeep(800, 0.15, 0.3);
      }, 1000 + i * 1000));
    }
    // Lights out + GO after random delay (0.2-1.5s after last light)
    const lightsOutDelay = 6000 + 200 + Math.random() * 1300;
    timeouts.push(setTimeout(() => {
      setLightsOn(0);
      if (state.soundEnabled) playBeep(1200, 0.2, 0.3);
      timeouts.push(setTimeout(() => setGameStatus('racing'), 300));
    }, lightsOutDelay));
    return () => timeouts.forEach(clearTimeout);
  }, [gameStatus, state.soundEnabled]);

  // Notify App.tsx when entering/leaving race states (hides video & pauses music)
  useEffect(() => {
    const isRacing = gameStatus === 'countdown' || gameStatus === 'racing' || gameStatus === 'finished';
    window.dispatchEvent(new CustomEvent('racingStateChange', {
      detail: { racing: isRacing, hideSoundToggle: gameStatus === 'racing' },
    }));
    return () => {
      window.dispatchEvent(new CustomEvent('racingStateChange', { detail: { racing: false } }));
    };
  }, [gameStatus]);

  const selectRenderMode = (mode: RendererMode) => {
    setRenderMode(mode);
    localStorage.setItem(profileKey(RENDERER_STORAGE_KEY), mode);
    if (mode === '3d') preloadLaneRacer3D();
  };

  // Warm the 3D chunk when the saved preference is already 3D
  useEffect(() => {
    if (renderMode === '3d') preloadLaneRacer3D();
  }, [renderMode]);

  const engineCallbacks = useMemo(() => ({
    onCorrect: handleCorrect,
    onWrong: handleWrong,
    onMiss: handleWrong,
    onFinished: handleFinished,
  }), [handleCorrect, handleWrong, handleFinished]);

  // Applied series pace (Adaptive follows live level on next-question boundary; Pro→F1 speeds).
  const paceDifficulty = appliedPaceDifficulty;

  // Initialize 2D canvas engine when racing in classic mode.
  // Do NOT depend on paceDifficulty — Adaptive level changes apply via
  // setPaceDifficulty in spawnQuestion. Including pace here remounted the
  // engine mid-race and double-spawned the next question (flash of Q1→Q2).
  useEffect(() => {
    if (gameStatus !== 'racing' || renderMode !== '2d' || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const wrapper = canvasWrapperRef.current;

    if (!wrapper) return;
    const engine = new LaneRacerEngine(canvas, engineCallbacks, raceLength, selectedTeam, appliedPaceDifficultyRef.current);
    engineRef.current = engine;
    const resize = () => engine.resize(wrapper.clientWidth, wrapper.clientHeight);
    resize();

    const measureSafeBottom = () => {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom);';
      document.body.appendChild(probe);
      const inset = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
      document.body.removeChild(probe);
      engine.setSafeBottomInset(inset + 28);
    };
    measureSafeBottom();
    engine.start();

    window.addEventListener('resize', measureSafeBottom);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(wrapper);
    return () => {
      engine.destroy();
      engineRef.current = null;
      window.removeEventListener('resize', measureSafeBottom);
      resizeObserver.disconnect();
    };
  }, [gameStatus, renderMode, raceLength, selectedTeam, engineCallbacks]);

  // Keep the active engine mounted, including any question already on the road.
  const pause = useCallback(() => {
    engineRef.current?.pause();
    const now = Date.now();
    setPausedAt(previous => previous ?? now);
  }, []);

  const resume = useCallback(() => {
    if (pausedAt === null) return;
    const stoppedMs = Date.now() - pausedAt;
    startTimeRef.current += stoppedMs;
    questionStartTimeRef.current += stoppedMs;
    setPausedAt(null);
    engineRef.current?.resume();
    // Wait until React has removed inert from the header.
    requestAnimationFrame(() => pauseButtonRef.current?.focus({ preventScroll: true }));
  }, [pausedAt]);

  // Returning from another app must not restart a race before the player is ready.
  useEffect(() => {
    if (gameStatus !== 'racing') return;
    startTimeRef.current = Date.now();
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [gameStatus, pause]);

  // Spawn questions when engine needs them
  useEffect(() => {
    if (!driving) return;
    const interval = setInterval(() => {
      if (engineRef.current?.needsTokens() && !engineRef.current.isFinished()) {
        spawnQuestion();
      }
    }, 100);
    return () => clearInterval(interval);
  }, [driving, spawnQuestion]);

  // Keyboard controls
  useEffect(() => {
    if (gameStatus !== 'racing') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!e.repeat) paused ? resume() : pause();
        return;
      }
      if (paused) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engineRef.current?.moveLeft();
        if (state.soundEnabled) playBeep(600, 0.03, 0.05);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engineRef.current?.moveRight();
        if (state.soundEnabled) playBeep(600, 0.03, 0.05);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [gameStatus, paused, pause, resume, state.soundEnabled]);

  // Touch controls
  useEffect(() => {
    if (!driving) return;
    const wrapper = canvasWrapperRef.current;
    if (!wrapper) return;

    let startX: number | null = null;
    const handleTouchStart = (e: TouchEvent) => {
      startX = e.touches[0].clientX;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 30) {
        if (dx < 0) engineRef.current?.moveLeft();
        else engineRef.current?.moveRight();
        if (state.soundEnabled) playBeep(600, 0.03, 0.05);
      }
    };

    wrapper.addEventListener('touchstart', handleTouchStart, { passive: true });
    wrapper.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      wrapper.removeEventListener('touchstart', handleTouchStart);
      wrapper.removeEventListener('touchend', handleTouchEnd);
    };
  }, [driving, state.soundEnabled]);

  // Stop the clock and rival while the pause menu is open.
  useEffect(() => {
    if (!driving) return;
    const interval = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 16);
    return () => clearInterval(interval);
  }, [driving]);

  const rivalTargetMs = useMemo(
    () => estimateRivalRaceTimeMs(raceLength, paceDifficulty, selectedOperation),
    [raceLength, paceDifficulty, selectedOperation],
  );

  // A completed race counts toward the daily streak, win or not; once per finish.
  const streakCountedRef = useRef(false);
  useEffect(() => {
    if (gameStatus !== 'finished') {
      streakCountedRef.current = false;
      return;
    }
    if (streakCountedRef.current) return;
    streakCountedRef.current = true;
    if (raceLength > 0 && questionNum >= raceLength) announceRewards(touchDailyStreak());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus, raceLength, questionNum]);

  // Licence path: a completed full race finished ahead of the rival counts as the P1 win.
  const [licenceWin, setLicenceWin] = useState<null | 'new' | 'repeat'>(null);
  const [showSuperlicenceSplash, setShowSuperlicenceSplash] = useState(false);
  useEffect(() => {
    if (gameStatus !== 'finished') {
      setLicenceWin(null);
      return;
    }
    if (licenceWin !== null) return;
    const completed = raceLength > 0 && questionNum >= raceLength;
    if (completed && totalTime < rivalTargetMs) {
      const already = hasLaneRacerWin();
      saveLaneRacerWin();
      setLicenceWin(already ? 'repeat' : 'new');
      // If this win completed Driving School, the Superlicence splash leads the result.
      if (shouldCelebrateSuperlicence()) setShowSuperlicenceSplash(true);
    }
  }, [gameStatus, licenceWin, raceLength, questionNum, totalTime, rivalTargetMs]);
  const playerProgress = raceLength > 0 ? Math.min(1, questionNum / raceLength) : 0;
  const rivalProg = rivalProgress(elapsedMs, rivalTargetMs);
  const position = rivalPosition(playerProgress, rivalProg);
  // Rival marker car — a livery distinct from the player's selected team
  const rivalTeamId = (TEAMS.find((t) => t.id !== selectedTeam)?.id ?? 'ferrari') as TeamId;
  // Progress line color: green when ahead of the rival marker, yellow when behind
  const progressColor = position === 1 ? '#19c37d' : '#ffcc00';

  // Setup
  if (gameStatus === 'setup') {
    // TRACK row only when there is a real choice. While the picker is locked to the
    // current GP (LOCK_MENU_TO_CURRENT_GP) the hero band already names and draws the
    // circuit, so a single-option row would just repeat it.
    const trackRow: SetupRowSpec[] = CIRCUIT_OPTIONS.length > 1
      ? [{
          id: 'track',
          label: 'Track',
          // Text-only: the hero band shows the circuit silhouette and updates as you cycle.
          options: CIRCUIT_OPTIONS.map((c) => ({ id: c.id, label: c.name })),
          selectedId: selectedCircuit.id,
          onSelect: (id) => {
            const i = CIRCUIT_OPTIONS.findIndex((c) => c.id === id);
            if (i >= 0) {
              setCurrentCircuitIndex(i);
              setSelectedCircuit(CIRCUIT_OPTIONS[i]);
            }
          },
        }]
      : [];
    const rows: SetupRowSpec[] = [
      ...trackRow,
      {
        id: 'team',
        label: 'Team',
        options: TEAMS.map((t) => ({
          id: t.id,
          label: t.name,
          thumb: TEAM_PREVIEW_URLS[t.id],
          thumbStyle: { transform: 'rotate(90deg)' },
        })),
        selectedId: selectedTeam,
        onSelect: (id) => {
          const i = TEAMS.findIndex((t) => t.id === id);
          if (i < 0) return;
          setCurrentTeamIndex(i);
          setSelectedTeam(TEAMS[i].id);
          localStorage.setItem(profileKey('lastSelectedTeam'), TEAMS[i].id);
        },
      },
      operationRow(selectedOperation, (op) => {
        const i = OPERATION_OPTIONS.findIndex((o) => o.type === op);
        if (i >= 0) setCurrentOpIndex(i);
      }),
      levelRow(difficultyMode, lockedDifficulty, chooseLevel),
      {
        id: 'chase-cam',
        label: 'Chase cam',
        options: [
          { id: '2d', label: 'Off' },
          { id: '3d', label: 'On' },
        ],
        selectedId: renderMode,
        onSelect: (id) => selectRenderMode(id as RendererMode),
      },
    ];

    return (
      <RaceSetupCard
        screen={{ backHref: exitHref, backLabel: fromSchool ? 'Back to Driving School' : 'Back to paddock', backTestId: 'lr-setup-back' }}
        motionKey="lr-setup-card"
        testId="lr-setup"
        header={{ eyebrow: LANE_RACER_NAME, title: selectedCircuit.name, flagSrc: CIRCUIT_MENU_ART[selectedCircuit.id]?.flag }}
        mapImageSrc={CIRCUIT_MENU_ART[selectedCircuit.id]?.image}
        invertMap={CIRCUIT_MENU_ART[selectedCircuit.id]?.invert ?? true}
        rows={rows}
        start={{ label: 'Start', startsRace: true, onStart: startGame }}
        soundEnabled={state.soundEnabled}
      />
    );
  }

  // Countdown + racing share one fullscreen shell so the 3D canvas (and HUD
  // layout) are primed under the lights — no remount fight at lights-out.
  if (gameStatus === 'countdown' || gameStatus === 'racing') {
    const isRacing = gameStatus === 'racing';
    const setting = circuitSetting(selectedCircuit.id);
    return (
      <div className="simulator">
        <header className="simulator-hud" inert={!driving}>
          <div className="simulator-count">
            <span data-testid="simulator-count">Q {isRacing ? questionNum : 0}/{raceLength}</span>
            <span className="text-green-400">✓ {isRacing ? correctCount : 0}</span>
          </div>
          <span className="simulator-clock" data-testid="hud-clock">{formatRaceTime(elapsedMs)}</span>
          {isRacing && (
            <button type="button" ref={pauseButtonRef} aria-label="Pause" aria-keyshortcuts="Escape"
              className="simulator-pause grid size-11 place-items-center rounded-xl web-hover-glass" data-testid="button-pause" onClick={pause}>
              <Pause size={22} />
            </button>
          )}
          <div className="simulator-level" style={{ color: difficultyColor }}>{difficultyLabel}</div>
          <div className="simulator-question">
            <strong data-testid="simulator-question" style={{ fontSize: `min(44px, ${150 / Math.max(questionDisplay.length, 1)}cqw)` }}>
              {isRacing ? questionDisplay : '\u00A0'}
            </strong>
          </div>
          <div className="simulator-progress">
            <div className="simulator-bar">
              <div style={{ width: `${playerProgress * 100}%`, backgroundColor: progressColor, color: progressColor }} />
              <img src={TEAM_PREVIEW_URLS[rivalTeamId]} alt="rival" style={{ left: `${rivalProg * 100}%` }} />
              <img src={TEAM_PREVIEW_URLS[selectedTeam]} alt="you" style={{ left: `${playerProgress * 100}%` }} />
            </div>
            <span>P{isRacing ? position : 1}</span>
          </div>
        </header>

        <div ref={canvasWrapperRef} className="relative flex-1 min-h-0 overflow-hidden touch-none" data-testid="simulator-road" inert={!driving}>
          {renderMode === '3d' ? (
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center" style={{ backgroundColor: setting.sky.fog }}>
                  <span className="text-white/60 text-sm uppercase tracking-widest" style={{ fontFamily: 'Oxanium, sans-serif' }}>
                    Loading 3D…
                  </span>
                </div>
              }
            >
              <LaneRacerCanvas3D
                ref={engineRef}
                callbacks={engineCallbacks}
                totalQuestions={raceLength}
                teamId={selectedTeam}
                setting={setting}
                difficulty={paceDifficulty}
                paused={!driving}
              />
            </Suspense>
          ) : (
            isRacing ? (
              <canvas
                ref={canvasRef}
                style={{ imageRendering: 'pixelated', display: 'block', margin: '0 auto' }}
              />
            ) : null
          )}
          {isDesktop && isRacing && <LaneKeyHints pressedKey={keyEcho.key} pressSeq={keyEcho.seq} />}
        </div>

        {paused && (
          <RaceNotice variant="panel" title="Paused"
            label={<><img src={CIRCUIT_MENU_ART[selectedCircuit.id]?.flag} alt="" />{selectedCircuit.name}</>}
            actions={<>
              <button type="button" autoFocus onClick={resume} className="notice-primary" data-testid="button-resume">
                <Play size={20} /> Resume
              </button>
              <Link href={exitHref} replace className="notice-secondary notice-danger" data-testid="button-quit-race">
                Exit race
              </Link>
            </>} />
        )}
        {gameStatus === 'countdown' && (
          <div className="absolute inset-0 z-[60]">
            <StartLightsScreen lit={lightsOn} />
          </div>
        )}
      </div>
    );
  }

  // Finished screen
  if (gameStatus === 'finished') {
    const accuracy = questionNum > 0 ? Math.round((correctCount / questionNum) * 100) : 0;
    const seconds = Math.floor(totalTime / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    const timeStr = `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
    const mistakes = raceLength - correctCount;
    const achieved =
      difficultyMode === 'locked'
        ? lockedDifficulty
        : (dynamicDifficultyRef.current?.currentDifficulty ?? dynamicDifficultyDisplay);
    const score = calculateLaneRacerScore(totalTime, correctCount, raceLength, achieved);
    const rating = accuracy === 100 ? 'Perfect Race' : accuracy >= 80 ? 'Podium Finish' : accuracy >= 50 ? 'Points Finish' : 'Did Not Score';
    return (
      <SchoolLayout solidBackground>
        {showSuperlicenceSplash && (
          <SuperlicenceSplash secondaryLabel="See race result" onClose={() => setShowSuperlicenceSplash(false)} />
        )}
        <main className="flex-1 overflow-y-auto px-4 tabular-nums">
          <div className="lane-result mx-auto max-w-lg py-4">
            <div className="lane-heading">
              <p className="school-label text-race-label mb-1">Driving School / Sector 03</p>
              <div className="flex items-baseline justify-between gap-2">
                <h1 className="school-title">{LANE_RACER_NAME}</h1>
                <span className="school-label text-white/80">{selectedCircuit.name}</span>
              </div>
            </div>

            <section className="rounded-2xl bg-school-panel p-5 sm:p-6 text-center" aria-label="Race result">
              <p className="school-label text-white/75">Race result · Accuracy</p>
              <h2 className="text-6xl sm:text-7xl font-bold -skew-x-12 tracking-tight my-2">{accuracy}%</h2>
              <p className="font-bold uppercase tracking-wide">{rating}</p>
              <div className="flex gap-[2px] -skew-x-12 mt-5 mb-3" aria-hidden="true" data-testid="lane-racer-answers">
                {answers.map((correct, i) => (
                  <span key={i} className={`h-4 flex-1 rounded-[1px] ${correct ? 'bg-flash-green' : 'bg-flash-red'}`} />
                ))}
              </div>
              <div className="school-label flex justify-between gap-2">
                <span className="text-flash-green">{correctCount} / {raceLength} correct</span>
                <span className={mistakes ? 'text-flash-red' : 'text-white/80'}>{mistakes} {mistakes === 1 ? 'mistake' : 'mistakes'}</span>
              </div>
            </section>

            <div className="text-center">
              <dl className="grid grid-cols-2 divide-x divide-white/15">
                <div>
                  <dt className="school-label text-white/70">Total time</dt>
                  <dd className="font-bold text-2xl">{timeStr}</dd>
                </div>
                <div>
                  <dt className="school-label text-white/70">Score</dt>
                  <dd className="font-bold text-2xl text-white">{score.toLocaleString()}</dd>
                </div>
              </dl>
              {licenceWin && (
                <p className="school-label text-flash-green mt-3" data-testid="lane-racer-p1">P1 · Beat the instructor</p>
              )}
              {licenceWin === 'new' && (
                <p className="school-label text-flash-purple" data-testid="lane-racer-licence-note">Sector 03 passed</p>
              )}
              <button
                onClick={() => setGameStatus('setup')}
                className="mt-5 w-full bg-race-action text-school-ink h-14 rounded-xl font-bold uppercase tracking-wide flex items-center justify-center gap-2 active:scale-[.98] web-hover-darken"
              >
                <RotateCcw size={20} /> Race Again
              </button>
              <div className="flex items-center justify-evenly text-sm font-bold text-white/85">
                <Link href="/hub" className="p-3">Paddock</Link>
                <Link href="/garage" className="flex items-center gap-2 p-3"><Wrench size={15} /> Garage</Link>
              </div>
            </div>
          </div>
        </main>
      </SchoolLayout>
    );
  }

  return null;
}
