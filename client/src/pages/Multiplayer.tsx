import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { LogOut } from "lucide-react";
import { StartLightsScreen } from "@/components/race/StartLights";
import { DnfReport } from "@/components/finish/DnfReport";
import { RaceScreen } from "@/components/race/RaceScreen";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { announceRewards } from "@/lib/announceRewards";
import { ConfirmLeaveRace, ConnectionLost, HostSetup, JoinRace, MultiplayerEntrance, MultiplayerLobby, MultiplayerResults } from "@/components/multiplayer/MultiplayerScreens";
import { DNF_TIME, ROOM_TIMEOUT_MS, type MultiplayerResult, type MultiplayerSetup } from "@shared/multiplayer";
import {
  useGameState, generateQuestion, type Question, CIRCUITS, DRIVERS, type Driver, getRaceLength,
  calculateEnergyHarvest, getAeroZones, getCurrentAeroZone, getHarderDifficulty, POSITION_POINTS,
  type Difficulty, loadDifficultyMode, loadLockedDifficulty, newPlayerId, parseDifficulty,
} from "@/lib/gameLogic";
import { CIRCUIT_MENU_ART, MENU_CIRCUITS } from "@/lib/circuitMenuArt";
import { featuredWeekend } from "@/lib/grandPrixWeekends";
import confetti from "canvas-confetti";

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  return audioContext;
};

const playBeep = (frequency: number = 800, duration: number = 150) => {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = 'square';

    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration / 1000);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration / 1000);
  } catch (e) {
    // Silent fail
  }
};

type GameStatus = "lobby" | "waiting" | "editing" | "classified" | "countdown" | "racing" | "finished";

const KARTING_DRIVER = DRIVERS.find(d => d.id === 'karting') ?? DRIVERS[0];

export default function Multiplayer() {
  const { state, addCoins, addCareerPoints, touchDailyStreak } = useGameState();
  const [, setLocation] = useLocation();
  
  // Lobby state
  const [mode, setMode] = useState<"menu" | "create" | "join">("menu");
  const [playerName, setPlayerName] = useState(() => state.playerName.slice(0, 20));
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Room state
  const [isHost, setIsHost] = useState(false);
  const [opponentName, setOpponentName] = useState("");
  const [roomReady, setRoomReady] = useState(false);
  const [connectionLost, setConnectionLost] = useState(false);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [opponentDnf, setOpponentDnf] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  
  // Game state
  const [gameStatus, setGameStatus] = useState<GameStatus>("lobby");
  const isDesktop = useLayoutMode() === 'desktop';
  const [initialSetup] = useState<MultiplayerSetup>(() => {
    const circuitId = featuredWeekend().circuitId;
    const circuit = MENU_CIRCUITS.find(c => c.id === circuitId) ?? MENU_CIRCUITS[0];
    return {
      circuitId: circuit.id, operation: "Addition", powerUpsEnabled: false,
      difficultyMode: loadDifficultyMode(), lockedDifficulty: loadLockedDifficulty(),
      raceLength: getRaceLength(circuit.id, state.simMode),
    };
  });
  const [setup, setSetup] = useState(initialSetup);
  const { operation: selectedOperation, difficultyMode, powerUpsEnabled, raceLength } = setup;
  const selectedCircuit = CIRCUITS.find(c => c.id === setup.circuitId) ?? MENU_CIRCUITS[0];

  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(KARTING_DRIVER);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<"idle" | "correct" | "incorrect">("idle");
  const [progress, setProgress] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [opponentProgress, setOpponentProgress] = useState(0);
  const [opponentMistakes, setOpponentMistakes] = useState(0);
  const [opponentSectorColors, setOpponentSectorColors] = useState<string[]>([]);
  const [countdownValue, setCountdownValue] = useState(5);
  const [elapsedTime, setElapsedTime] = useState(0);
  const sectorBestTimesRef = useRef<Array<{ bestTime: number; holder: 'host' | 'guest' } | null>>([]);
  const [questionAttempts, setQuestionAttempts] = useState(0);
  const [lapResults, setLapResults] = useState<Array<{
    result: 'correct' | 'incorrect';
    speed: 'fast' | 'normal' | 'slow';
    sectorColor: 'green' | 'purple' | 'yellow' | 'red';
    responseTime: number;
    isBonus?: boolean;
  }>>([]);
  const [raceResult, setRaceResult] = useState<MultiplayerResult | null>(null);

  // Server-authoritative dynamic difficulty display (HUD only, no client bank)
  const [dynamicDifficultyDisplay, setDynamicDifficultyDisplay] = useState<Difficulty>('beginner');
  const [guestReady, setGuestReady] = useState(false);
  const difficultyLabel = DRIVERS.find(d => d.difficulty === dynamicDifficultyDisplay)?.label ?? "Karting";


  // Power-ups state
  const [overtakeEnergy, setOvertakeEnergy] = useState(0);
  const [overtakeActive, setOvertakeActive] = useState(false);
  const [overtakeEndTime, setOvertakeEndTime] = useState<number | null>(null);
  const [overtakeStartEnergy, setOvertakeStartEnergy] = useState(0);
  const [aeroZones, setAeroZones] = useState<number[]>([]);
  const [aeroUsedZones, setAeroUsedZones] = useState<Set<number>>(new Set());
  const [aeroActive, setAeroActive] = useState(false);
  const [opponentEnergy, setOpponentEnergy] = useState(0);
  const [overtakeQuestion, setOvertakeQuestion] = useState<Question | null>(null);

  // UI feedback states (matching single-player)
  const [showPenaltyText, setShowPenaltyText] = useState<string | null>(null);
  const [showBoostMessage, setShowBoostMessage] = useState<string | null>(null);
  const [showAeroMessage, setShowAeroMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const connectionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const roomRequest = useRef<AbortController | null>(null);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  // LAN guests may load over plain HTTP, where randomUUID is unavailable.
  const [playerId] = useState(newPlayerId);
  const raceStartTimeRef = useRef<number | null>(null);
  const questionStartTimeRef = useRef<number>(Date.now());
  const isHostRef = useRef<boolean>(false);
  const penaltyTimeRef = useRef<number>(0);
  const soundEnabledRef = useRef(state.soundEnabled);
  const prevCountdownRef = useRef<number | null>(null);

  // Safe setTimeout that auto-cleans on unmount
  const safeTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const racing = !connectionLost && (gameStatus === "racing" || gameStatus === "countdown");
  const canLeaveRace = racing && (gameStatus === "countdown" || progress < raceLength);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("racingStateChange", { detail: { racing, hideSoundToggle: confirmingLeave } }));
    return () => {
      if (racing) window.dispatchEvent(new CustomEvent("racingStateChange", { detail: { racing: false } }));
    };
  }, [racing, confirmingLeave]);

  useEffect(() => {
    if (!canLeaveRace) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      event.preventDefault();
      setConfirmingLeave(open => !open);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canLeaveRace]);

  const closeConnection = useCallback(() => {
    roomRequest.current?.abort();
    clearTimeout(connectionTimer.current);
    timersRef.current.forEach(clearTimeout);
    timersRef.current.clear();
    const socket = wsRef.current;
    wsRef.current = null;
    socket?.close();
  }, []);
  useEffect(() => closeConnection, [closeConnection]);

  // Keep soundEnabledRef in sync
  useEffect(() => {
    soundEnabledRef.current = state.soundEnabled;
  }, [state.soundEnabled]);

  // Play beeps as countdown lights illuminate
  useEffect(() => {
    if (gameStatus === "countdown") {
      // countdownValue counts down 5→1, each decrease means a new light turns on
      if (prevCountdownRef.current !== null && countdownValue < prevCountdownRef.current) {
        if (soundEnabledRef.current) {
          playBeep(800, 150);
        }
      }
      prevCountdownRef.current = countdownValue;
    } else {
      prevCountdownRef.current = null;
    }
  }, [countdownValue, gameStatus]);

  // Ref to always hold the latest WS message handler (avoids stale closures)
  const handleMessageRef = useRef<(message: any) => void>(() => {});

  // WebSocket connection
  const connectWebSocket = useCallback((code: string, name: string, hostSetup?: MultiplayerSetup) => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    const lost = () => {
      if (wsRef.current !== ws) return;
      closeConnection();
      setBusy(false);
      setConnectionLost(true);
      setConfirmingLeave(false);
      setOvertakeActive(false);
      setRoomReady(false);
      setGuestReady(false);
    };
    const watchConnection = () => {
      clearTimeout(connectionTimer.current);
      connectionTimer.current = setTimeout(lost, ROOM_TIMEOUT_MS);
    };
    watchConnection();
    ws.onclose = lost;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      setConnectionLost(false);
      ws.send(JSON.stringify({
        type: "join_room",
        heartbeat: true,
        roomCode: code,
        playerId,
        isHost: Boolean(hostSetup),
        playerName: name,
        setup: hostSetup,
      }));
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      try {
        const message = JSON.parse(event.data);
        watchConnection();
        if (message.type === "ping") {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "pong" }));
          return;
        }
        handleMessageRef.current(message);
      } catch (e) {
        // Malformed message from server
      }
    };
  }, [playerId, closeConnection]);

  const syncSetup = (message: Partial<MultiplayerSetup> & { guestReady?: boolean }) => {
    setSetup(prev => ({
      circuitId: message.circuitId ?? prev.circuitId,
      operation: message.operation ?? prev.operation,
      raceLength: message.raceLength ?? prev.raceLength,
      powerUpsEnabled: message.powerUpsEnabled ?? prev.powerUpsEnabled,
      difficultyMode: message.difficultyMode ?? prev.difficultyMode,
      lockedDifficulty: parseDifficulty(message.lockedDifficulty) ?? prev.lockedDifficulty,
    }));
    if (typeof message.guestReady === "boolean") setGuestReady(message.guestReady);
  };

  const handleWebSocketMessage = (message: any) => {
    switch (message.type) {
      case "joined":
        syncSetup(message);
        break;
      case "room_ready":
        syncSetup(message);
        setRoomReady(true);
        setOpponentDisconnected(false);
        setOpponentDnf(false);
        setOpponentName(isHostRef.current ? message.guestName : message.hostName);
        break;
      case "difficulty_settings":
        syncSetup(message);
        break;
      case "setup_updated":
      case "rematch_ready":
        // The other driver can set up the next race while we are still reading results.
        if (message.type === "setup_updated" && gameStatus === "finished") break;
        syncSetup(message);
        setBusy(false);
        setError("");
        setRaceResult(null);
        setGameStatus("waiting");
        break;
      case "error":
        setBusy(false);
        setError(message.message);
        break;
      case "player_disconnected":
        setBusy(false);
        setRoomReady(false);
        setGuestReady(false);
        setOpponentDisconnected(true);
        setOpponentDnf(message.dnf === true);
        setGameStatus(prev => prev === "editing" ? "waiting" : prev);
        break;
      case "countdown_start":
        setBusy(false);
        setOpponentDnf(false);
        setError("");
        syncSetup(message);
        if (message.driverId) {
          setSelectedDriver(DRIVERS.find(d => d.id === message.driverId) || DRIVERS[0]);
        }

        if (message.aeroZones) {
          setAeroZones(message.aeroZones);
        }
        // Server-authoritative difficulty for the new race
        if (message.difficulty) {
          setDynamicDifficultyDisplay(message.difficulty as Difficulty);
        }
        // Sync questions so both players answer the same set - accept either
        // legacy full arrays or server-minted indexed patches.
        if (message.questions) {
          if (message.questions.length && message.questions[0]?.index !== undefined) {
            const next: Question[] = [];
            for (const q of message.questions) {
              next[q.index] = { display: q.display, answer: q.answer, botTime: 0 };
            }
            setQuestions(next);
          } else {
            setQuestions(message.questions.map((q: any) => ({
              display: q.display,
              answer: q.answer,
              botTime: 0,
            })));
          }
        }
        setCurrentQuestionIndex(0);
        setGameStatus("countdown");
        setCountdownValue(5);
        break;
      case "countdown":
        setCountdownValue(message.count);
        break;
      case "difficulty_sync":
        if (message.difficulty) {
          setDynamicDifficultyDisplay(message.difficulty as Difficulty);
        }
        break;
      case "questions_patch":
        if (Array.isArray(message.questions)) {
          setQuestions(prev => {
            const next = prev.slice();
            for (const q of message.questions) {
              if (typeof q.index === 'number') {
                next[q.index] = { display: q.display, answer: q.answer, botTime: 0 };
              }
            }
            return next;
          });
        }
        break;
      case "race_start":
        if (soundEnabledRef.current) {
          playBeep(1200, 200);
        }
        setGameStatus("racing");
        setElapsedTime(0);
        setAnswer("");
        setFeedback("idle");
        raceStartTimeRef.current = Date.now();
        questionStartTimeRef.current = Date.now();
        penaltyTimeRef.current = 0;
        // Reset lap results and sector tracking for new race
        setLapResults([]);
        sectorBestTimesRef.current = [];
        setQuestionAttempts(0);
        setProgress(0);
        setMistakes(0);
        setOpponentProgress(0);
        setOpponentMistakes(0);
        setOpponentSectorColors([]);
        setCurrentQuestionIndex(0);
        // Reset power-ups state
        setOvertakeEnergy(0);
        setOvertakeActive(false);
        setOvertakeEndTime(null);
        setOvertakeStartEnergy(0);
        setOvertakeQuestion(null);
        setAeroUsedZones(new Set());
        setAeroActive(false);
        setOpponentEnergy(0);
        setShowBoostMessage(null);
        setShowAeroMessage(null);
        setShowPenaltyText(null);
        break;
      case "opponent_progress":
        // Use ref to avoid stale closure issue
        if (isHostRef.current) {
          setOpponentProgress(message.guestProgress);
          setOpponentMistakes(message.guestMistakes);
          if (message.guestSectorColors) setOpponentSectorColors(message.guestSectorColors);
        } else {
          setOpponentProgress(message.hostProgress);
          setOpponentMistakes(message.hostMistakes);
          if (message.hostSectorColors) setOpponentSectorColors(message.hostSectorColors);
        }
        // Update sector best times and demote purple sectors if opponent now holds them
        if (message.sectorBestTimes) {
          const newBestTimes = message.sectorBestTimes;
          sectorBestTimesRef.current = newBestTimes;

          const myRole = isHostRef.current ? 'host' : 'guest';
          setLapResults(prev => {
            let changed = false;
            const updated = prev.map((entry, i) => {
              if (entry.sectorColor === 'purple' && newBestTimes[i]?.holder && newBestTimes[i].holder !== myRole) {
                changed = true;
                return { ...entry, sectorColor: 'green' as const };
              }
              return entry;
            });
            return changed ? updated : prev;
          });
        }
        break;
      case "player_finished":
        if (message.playerId === playerId && message.finishTime !== DNF_TIME) {
          setConfirmingLeave(false);
          setGameStatus("classified");
        } else if (message.playerId !== playerId && message.finishTime === DNF_TIME) {
          setOpponentDnf(true);
        }
        break;
      case "race_complete":
        setConfirmingLeave(false);
        setRaceResult(message);
        setGameStatus("finished");
        if ((isHostRef.current ? message.hostFinishTime : message.guestFinishTime) === DNF_TIME) break;
        announceRewards(touchDailyStreak());
        if (message.winnerId === playerId) {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
          addCoins(100);
          addCareerPoints(POSITION_POINTS[1]);
        } else {
          addCareerPoints(POSITION_POINTS[2]);
        }
        break;
      // Power-ups events
      case "power_ups_toggled":
        setSetup(prev => ({ ...prev, powerUpsEnabled: message.enabled }));
        if (typeof message.guestReady === "boolean") {
          setGuestReady(message.guestReady);
        }
        break;
      case "energy_sync":
        if (isHostRef.current) {
          setOvertakeEnergy(message.hostEnergy);
          setOpponentEnergy(message.guestEnergy);
        } else {
          setOvertakeEnergy(message.guestEnergy);
          setOpponentEnergy(message.hostEnergy);
        }
        break;
      case "overtake_activated":
        setOvertakeActive(true);
        setOvertakeStartEnergy(message.energy);
        setOvertakeEndTime(Date.now() + message.duration);
        setShowBoostMessage("2X BOOST ACTIVE");
        safeTimeout(() => setShowBoostMessage(null), 2000);
        break;
      case "opponent_overtake_activated":
        // Opponent activated overtake - no effect on us, just informational
        break;
      case "overtake_ended":
        // Only handle if it's for this player
        if (message.player === (isHostRef.current ? "host" : "guest")) {
          setOvertakeActive(false);
          setOvertakeEndTime(null);
          setOvertakeStartEnergy(0);
          setOvertakeQuestion(null);
          setOvertakeEnergy(message.remainingEnergy || 0);
          setShowBoostMessage(null);
        }
        break;
      case "aero_activated":
        setAeroActive(true);
        setAeroUsedZones(prev => {
          const newSet = new Set(Array.from(prev));
          newSet.add(message.zone);
          return newSet;
        });
        setShowAeroMessage("AERO ACTIVE");
        safeTimeout(() => setShowAeroMessage(null), 2000);
        break;
    }
  };
  
  // Keep WS message handler ref in sync to avoid stale closures
  useEffect(() => {
    handleMessageRef.current = handleWebSocketMessage;
  });

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameStatus === "racing" && !connectionLost) {
      interval = setInterval(() => {
        if (raceStartTimeRef.current) {
          setElapsedTime(Date.now() - raceStartTimeRef.current + penaltyTimeRef.current);
        }
      }, 10);
    }
    return () => clearInterval(interval);
  }, [gameStatus, connectionLost]);

  // OVERTAKE energy drain effect - drains energy over time while active
  useEffect(() => {
    if (!racing || !overtakeActive || !overtakeEndTime || overtakeStartEnergy <= 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const remaining = Math.max(0, overtakeEndTime - now);
      const totalDuration = Math.round((overtakeStartEnergy / 100) * 5000);
      const remainingEnergy = Math.round((remaining / totalDuration) * overtakeStartEnergy);

      setOvertakeEnergy(remainingEnergy);

      // Auto-deactivate when energy depletes
      if (remaining <= 0) {
        clearInterval(interval);
        setOvertakeActive(false);
        setOvertakeEndTime(null);
        setOvertakeStartEnergy(0);
        setOvertakeEnergy(0);
        setOvertakeQuestion(null);
        // Notify server of timeout deactivation
        if (wsRef.current) {
          wsRef.current.send(JSON.stringify({
            type: "deactivate_overtake",
            roomCode,
            reason: "timeout",
            remainingEnergy: 0
          }));
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, [racing, overtakeActive, overtakeEndTime, overtakeStartEnergy, roomCode]);

  // Generate harder question when OVERTAKE becomes active
  useEffect(() => {
    if (overtakeActive && selectedCircuit && selectedDriver) {
      // Generate a harder question for the current position
      const harderDifficulty = getHarderDifficulty(dynamicDifficultyDisplay);
      const harderQ = generateQuestion(selectedCircuit.id, harderDifficulty, false, 0, undefined, selectedOperation);
      setOvertakeQuestion(harderQ);
    } else {
      setOvertakeQuestion(null);
    }
  }, [overtakeActive, selectedCircuit, selectedDriver, selectedOperation, dynamicDifficultyDisplay]);
  
  const enterRoom = async (request: { setup: MultiplayerSetup } | { code: string }) => {
    const name = playerName.trim();
    if (busy || !name) return;
    const hosting = "setup" in request;
    const controller = new AbortController();
    roomRequest.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(hosting ? "/api/rooms" : "/api/rooms/" + request.code + "/join", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hosting ? {
          hostId: playerId, hostName: name, circuitId: request.setup.circuitId,
          driverId: KARTING_DRIVER.id, raceLength: request.setup.raceLength,
        } : { guestId: playerId, guestName: name }),
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(data.error || "Room unavailable. Try again.");
        return;
      }
      const code = hosting ? data.roomCode : request.code;
      setRoomCode(code);
      setIsHost(hosting);
      isHostRef.current = hosting;
      if (hosting) setSetup(request.setup);
      else setOpponentName(data.room.hostName);
      connectWebSocket(code, name, hosting ? request.setup : undefined);
      setGameStatus("waiting");
    } catch {
      if (controller.signal.aborted) return;
      setError(hosting ? "Could not create a room. Try again." : "Could not join the room. Try again.");
    } finally {
      roomRequest.current = null;
      setBusy(false);
    }
  };

  const sendRoomAction = (type: string, payload: Record<string, unknown> = {}) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      setError("Connection lost. Leave the room and try again.");
      setBusy(false);
      return;
    }
    setError("");
    setBusy(true);
    wsRef.current.send(JSON.stringify({ type, roomCode, ...payload }));
  };

  const startRace = async () => {
    if (busy || !roomReady || !isHost || !guestReady) return;
    const socket = wsRef.current;
    setBusy(true);
    setError("");
    const settings = { ...setup, driverId: KARTING_DRIVER.id, weather: "dry" };
    try {
      const response = await fetch("/api/rooms/" + roomCode + "/update", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (socket !== wsRef.current) return;
      if (!response.ok) throw new Error();
      sendRoomAction("start_countdown", {
        ...settings, aeroZones: powerUpsEnabled ? getAeroZones(raceLength, state.simMode) : [],
      });
    } catch {
      if (socket !== wsRef.current) return;
      setError("Could not start the race. Try again.");
      setBusy(false);
    }
  };

  const setGuestReadyState = (ready: boolean) => {
    if (!roomReady || isHost || wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: "set_guest_ready", roomCode, ready }));
  };

  const activateOvertake = () => {
    if (confirmingLeave || wsRef.current?.readyState !== WebSocket.OPEN || !powerUpsEnabled) return;

    // If already active, deactivate manually (preserves remaining energy)
    if (overtakeActive) {
      wsRef.current.send(JSON.stringify({
        type: "deactivate_overtake",
        roomCode,
        reason: "manual",
        remainingEnergy: overtakeEnergy
      }));
      setOvertakeActive(false);
      setOvertakeEndTime(null);
      setOvertakeStartEnergy(0);
      setOvertakeQuestion(null);
      // Energy is preserved - don't reset it
      return;
    }

    // Activate - need energy and within range
    if (overtakeEnergy <= 0) return;

    // Check if within range of opponent (behind and within 2 sectors)
    const behindOrEqual = progress <= opponentProgress;
    const withinRange = Math.abs(opponentProgress - progress) <= 2;
    if (!behindOrEqual || !withinRange) return;

    wsRef.current.send(JSON.stringify({
      type: "activate_overtake",
      roomCode
    }));
  };

  const activateAero = () => {
    if (confirmingLeave || wsRef.current?.readyState !== WebSocket.OPEN || !powerUpsEnabled || aeroActive) return;

    const currentZone = getCurrentAeroZone(progress, aeroZones);
    if (currentZone === undefined || aeroUsedZones.has(currentZone)) return;

    wsRef.current.send(JSON.stringify({
      type: "activate_aero",
      roomCode,
      zone: currentZone
    }));
  };

  // Check if AERO is available at current position
  const isAeroAvailable = powerUpsEnabled &&
    !aeroActive &&
    getCurrentAeroZone(progress, aeroZones) !== undefined &&
    !aeroUsedZones.has(getCurrentAeroZone(progress, aeroZones) || -1);

  // Check if OVERTAKE can be activated
  const canActivateOvertake = powerUpsEnabled &&
    overtakeEnergy > 0 &&
    !overtakeActive &&
    progress <= opponentProgress &&
    Math.abs(opponentProgress - progress) <= 2;
  
  const handleSubmit = () => {
    if (confirmingLeave || feedback !== "idle" || gameStatus !== "racing" || wsRef.current?.readyState !== WebSocket.OPEN) return;

    const val = parseInt(answer);
    if (isNaN(val)) return;

    // Use harder overtake question when active, otherwise use regular question
    const currentQuestion = overtakeActive && overtakeQuestion
      ? overtakeQuestion
      : questions[currentQuestionIndex];
    if (!currentQuestion) return;

    // Calculate response time
    const responseTime = Date.now() - questionStartTimeRef.current;

    if (val === currentQuestion.answer) {
      setFeedback("correct");

      // F1-style competitive sector timing
      const sectorIndex = progress;
      const currentBest = sectorBestTimesRef.current[sectorIndex];

      let sectorColor: 'green' | 'purple' | 'yellow' | 'red';
      let speed: 'fast' | 'normal' | 'slow';

      if (!currentBest || responseTime < currentBest.bestTime) {
        sectorColor = 'purple';
        speed = 'fast';
      } else {
        const threshold = currentBest.bestTime * 1.5;
        if (responseTime <= threshold) {
          sectorColor = 'green';
          speed = 'fast';
        } else {
          sectorColor = 'yellow';
          speed = 'slow';
        }
      }

      // Red override: if player had retries on this question (realism mode)
      if (questionAttempts > 0 && state.simMode) {
        sectorColor = 'red';
      }

      // Update local sector best times optimistically
      if (!currentBest || responseTime < currentBest.bestTime) {
        const myRole = isHostRef.current ? 'host' : 'guest';
        const newBestTimes = [...sectorBestTimesRef.current];
        newBestTimes[sectorIndex] = { bestTime: responseTime, holder: myRole as 'host' | 'guest' };
        sectorBestTimesRef.current = newBestTimes;
      }

      // Calculate progress increment (2x if AERO active OR OVERTAKE active)
      const hasBonus = aeroActive || overtakeActive;
      const progressIncrement = hasBonus ? 2 : 1;
      const newProgress = Math.min(progress + progressIncrement, raceLength);
      const actualGain = newProgress - progress;

      // Push two lap result entries when bonus gives a 2-sector jump
      const lapEntry = { result: 'correct' as const, speed, sectorColor, responseTime };
      if (hasBonus && actualGain === 2) {
        setLapResults(prev => [...prev, lapEntry, { ...lapEntry, isBonus: true }]);
      } else {
        setLapResults(prev => [...prev, lapEntry]);
      }

      // Harvest energy if power-ups enabled and NOT using overtake
      if (powerUpsEnabled && !overtakeActive) {
        const energyGain = calculateEnergyHarvest(responseTime, dynamicDifficultyDisplay, selectedOperation);
        const newEnergy = Math.min(100, overtakeEnergy + energyGain);
        setOvertakeEnergy(newEnergy);

        // Send energy update to server
        if (wsRef.current) {
          wsRef.current.send(JSON.stringify({
            type: "energy_update",
            roomCode,
            energy: newEnergy
          }));
        }
      }

      setProgress(newProgress);

      // Reset AERO active state after using
      if (aeroActive) {
        setAeroActive(false);
      }

      // Send progress update with responseTime for sector best time tracking
      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({
          type: "progress_update",
          roomCode,
          progress: newProgress,
          mistakes,
          // A boost on the last lap only advances one. The server checks the exact increment.
          aeroBonus: aeroActive && actualGain === 2,
          overtakeBonus: overtakeActive && actualGain === 2,
          sectorColor,
          responseTime,
          correct: true
        }));
      }

      if (newProgress >= raceLength) {
        // Race finished
        const finishTime = Date.now() - (raceStartTimeRef.current || 0);
        if (wsRef.current) {
          wsRef.current.send(JSON.stringify({
            type: "race_finished",
            roomCode,
            finishTime,
            mistakes,
            finalProgress: newProgress
          }));
        }
      } else {
        safeTimeout(() => {
          setFeedback("idle");
          setAnswer("");
          setCurrentQuestionIndex(prev => prev + 1);
          questionStartTimeRef.current = Date.now();
          setQuestionAttempts(0);
          // Generate new harder question if overtake still active
          if (overtakeActive && selectedCircuit && selectedDriver) {
            const harderDifficulty = getHarderDifficulty(dynamicDifficultyDisplay);
            const harderQ = generateQuestion(selectedCircuit.id, harderDifficulty, false, 0, undefined, selectedOperation);
            setOvertakeQuestion(harderQ);
          }
        }, 400);
      }
    } else {
      setFeedback("incorrect");
      const newMistakes = mistakes + 1;
      setMistakes(newMistakes);

      // Track retries for red sector override in realism mode
      setQuestionAttempts(prev => prev + 1);

      // Reset AERO active state on wrong answer
      if (aeroActive) {
        setAeroActive(false);
      }

      // Deactivate overtake on wrong answer - depletes ALL energy
      if (overtakeActive && wsRef.current) {
        wsRef.current.send(JSON.stringify({
          type: "deactivate_overtake",
          roomCode,
          reason: "wrong_answer",
          remainingEnergy: 0
        }));
        setOvertakeActive(false);
        setOvertakeEndTime(null);
        setOvertakeStartEnergy(0);
        setOvertakeEnergy(0);
        setOvertakeQuestion(null);
      }

      if (state.simMode) {
        // Realism mode: must answer correctly before continuing
        // Don't advance progress or lapResults, just count the mistake
        // Penalties: 1-2 warnings, 3 black & white flag, then cycling +5/+10 penalties
        // DNF threshold: mistakes > 50% of total laps
        const dnfThreshold = Math.floor(raceLength * 0.5);

        if (newMistakes <= 3) {
          // Warnings only - no time penalty for first 3 mistakes
        } else if (newMistakes <= dnfThreshold) {
          // Cycling +5/+10 penalties (4=+5, 5=+10, 6=+5, 7=+10, etc.)
          const cyclePosition = (newMistakes - 4) % 2; // 0 for +5, 1 for +10
          const penalty = cyclePosition === 0 ? 5000 : 10000;
          penaltyTimeRef.current += penalty;
          // Show penalty flash with actual value
          setShowPenaltyText(`+${penalty / 1000}s`);
          safeTimeout(() => setShowPenaltyText(null), 1000);
        }

        // Check for crash when mistakes exceed 50% of laps
        if (newMistakes > dnfThreshold) {
          // Notify server/opponent of crash
          if (wsRef.current) {
            wsRef.current.send(JSON.stringify({
              type: "race_finished",
              roomCode,
              finishTime: DNF_TIME,
              mistakes: newMistakes,
              finalProgress: progress,
              crashed: true
            }));
          }
          // Immediately transition to finished state locally
          setGameStatus("finished");
          setFeedback("idle");
          // Result will be updated when opponent finishes or via race_complete message
          return;
        }
        
        // Send mistake update only (progress unchanged) - use dedicated message type
        if (wsRef.current) {
          wsRef.current.send(JSON.stringify({
            type: "mistake_update",
            roomCode,
            mistakes: newMistakes,
            responseTime
          }));
        }
        
        // Clear answer but keep same question - don't reset questionStartTimeRef
        safeTimeout(() => {
          setFeedback("idle");
          setAnswer("");
        }, 600);
      } else {
        // Standard mode: advance progress on incorrect
        setLapResults(prev => [...prev, { result: 'incorrect', speed: 'normal', sectorColor: 'red', responseTime }]);
        
        const newProgress = progress + 1;
        setProgress(newProgress);
        
        // Send progress update
        if (wsRef.current) {
          wsRef.current.send(JSON.stringify({
            type: "progress_update",
            roomCode,
            progress: newProgress,
            mistakes: newMistakes,
            sectorColor: 'red',
            responseTime,
            correct: false
          }));
        }
        
        if (newProgress >= raceLength) {
          const finishTime = Date.now() - (raceStartTimeRef.current || 0);
          if (wsRef.current) {
            wsRef.current.send(JSON.stringify({
              type: "race_finished",
              roomCode,
              finishTime,
              mistakes: newMistakes,
              finalProgress: newProgress
            }));
          }
        } else {
          safeTimeout(() => {
            setFeedback("idle");
            setAnswer("");
            setCurrentQuestionIndex(prev => prev + 1);
            questionStartTimeRef.current = Date.now();
            setQuestionAttempts(0);
          }, 600);
        }
      }
    }
  };

  const leaveRoom = () => {
    closeConnection();
    setConfirmingLeave(false);
    setOvertakeActive(false);
    setConnectionLost(false);
    setOpponentDisconnected(false);
    setOpponentDnf(false);
    setOpponentName("");
    setRoomCode("");
    setSetup(initialSetup);
    setRoomReady(false);
    setGuestReady(false);
    setRaceResult(null);
    setBusy(false);
    setError("");
    setMode("menu");
    setGameStatus("lobby");
  };
  const roomError = connectionLost ? "Connection lost. Leave the room and try again."
    : opponentDisconnected ? "Your rival left the room." : error;
  const backFromSetup = () => {
    if (busy) return;
    setError("");
    setMode("menu");
    setGameStatus(gameStatus === "editing" ? "waiting" : "lobby");
  };

  // A completed classification stays readable even if the room then closes.
  if (connectionLost && !raceResult) {
    return <ConnectionLost onLeave={leaveRoom} onPaddock={() => setLocation("/hub")} />;
  }

  if (gameStatus === "editing" || (gameStatus === "lobby" && mode === "create")) {
    const editing = gameStatus === "editing";
    return (
      <HostSetup initial={setup} editing={editing} simMode={state.simMode} soundEnabled={state.soundEnabled}
        busy={busy} error={error}
        onSave={next => editing ? sendRoomAction("set_race_setup", { setup: next }) : enterRoom({ setup: next })}
        onBack={backFromSetup} />
    );
  }

  if (gameStatus === "lobby") {
    if (mode === "join") {
      return <JoinRace onJoin={code => enterRoom({ code })} onBack={backFromSetup} busy={busy} error={error} />;
    }
    return <MultiplayerEntrance name={playerName} onName={setPlayerName} onChoose={setMode} onBack={() => setLocation("/hub")} />;
  }

  if (gameStatus === "waiting") {
    return (
      <MultiplayerLobby host={isHost} name={playerName.trim()} opponent={opponentName}
        code={roomCode} circuit={selectedCircuit} setup={setup} connected={roomReady} ready={guestReady}
        onReady={setGuestReadyState} onStart={startRace} onBack={leaveRoom} busy={busy || connectionLost || opponentDisconnected}
        error={roomError} onEdit={() => { setError(""); setGameStatus("editing"); }} />
    );
  }

  const leaveButton = canLeaveRace && (
    <button type="button" aria-label="Leave race" title="Leave race" data-testid="button-leave-race"
      className="flex items-center justify-center gap-2 h-11 min-w-11 rounded-xl font-bold text-sm uppercase web-hover-glass sm:px-3"
      disabled={confirmingLeave} onClick={() => setConfirmingLeave(true)}
      onKeyDown={event => { if (event.key === "Enter") event.stopPropagation(); }}>
      <LogOut size={19} aria-hidden /><span className="hidden sm:inline">Leave</span>
    </button>
  );
  const leaveDialog = confirmingLeave && (
    <ConfirmLeaveRace onStay={() => setConfirmingLeave(false)} onLeave={leaveRoom} />
  );

  // The server clock keeps running through the decision, including lights out.
  if (gameStatus === "countdown") {
    // countdownValue goes 5→1, so lights on = 6 - countdownValue
    const lightsOn = 6 - countdownValue;
    return <>
      <StartLightsScreen lit={lightsOn} />
      <div className="fixed top-[calc(env(safe-area-inset-top)+6px)] left-[calc(env(safe-area-inset-left)+12px)] text-white">
        {leaveButton}
      </div>
      {leaveDialog}
    </>;
  }
  
  // Racing
  if (gameStatus === "racing") {
    // Use harder overtake question when active, otherwise use regular question
    const currentQuestion = overtakeActive && overtakeQuestion
      ? overtakeQuestion
      : questions[currentQuestionIndex];

    return (
      <RaceScreen
        soundEnabled={state.soundEnabled}
        mode="multiplayer"
        desktop={isDesktop}
        circuit={selectedCircuit?.name ?? ""}
        elapsedTime={elapsedTime}
        headerAction={leaveButton}
        question={currentQuestion?.display ?? "..."}
        answer={answer}
        setAnswer={setAnswer}
        onSubmit={handleSubmit}
        disabled={confirmingLeave || !currentQuestion || progress >= raceLength}
        feedback={feedback}
        raceLength={raceLength}
        player={lapResults}
        currentSectorRed={state.simMode && questionAttempts > 0 && feedback !== "correct"}
        mistakes={mistakes}
        penalty={showPenaltyText}
        level={difficultyLabel}
        lockedLevel={difficultyMode === "locked"}
        duel={{
          playerName: playerName.trim() || "You",
          opponentName: opponentName || "Opponent",
          progress: opponentProgress,
          mistakes: opponentMistakes,
          colors: opponentSectorColors,
          advanceOnMiss: !state.simMode,
          status: opponentDisconnected ? "Opponent left" : opponentDnf ? "Opponent DNF" : undefined,
          opponentDnf,
        }}
        powerUps={powerUpsEnabled ? {
          aero: {
            active: aeroActive,
            disabled: !isAeroAvailable || aeroActive,
            onActivate: activateAero,
            message: showAeroMessage,
          },
          overtake: {
            active: overtakeActive,
            energy: overtakeEnergy,
            disabled: !overtakeActive && !canActivateOvertake,
            onActivate: activateOvertake,
            message: showBoostMessage,
          },
        } : undefined}
      >
        {leaveDialog}
      </RaceScreen>
    );
  }

  // The final standings still come from the server after a local DNF.
  if (gameStatus === "finished" && !raceResult) {
    return <DnfReport kind="waiting" circuitName={selectedCircuit.name}
      flagSrc={CIRCUIT_MENU_ART[selectedCircuit.id]?.flag} onExit={() => setLocation("/hub")} />;
  }

  if (gameStatus === "classified" || gameStatus === "finished") {
    return (
      <MultiplayerResults result={raceResult} playerId={playerId} host={isHost}
        opponent={opponentName} circuit={selectedCircuit.name} operation={selectedOperation} level={difficultyLabel}
        error={roomError} busy={busy} onAgain={() => sendRoomAction("race_again")} onBack={leaveRoom} />
    );
  }

  return null;
}
