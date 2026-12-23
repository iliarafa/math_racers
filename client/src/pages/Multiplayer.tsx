import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { LogOut } from "lucide-react";
import { StartLightsScreen } from "@/components/race/StartLights";
import { DnfReport } from "@/components/finish/DnfReport";
import { RaceScreen } from "@/components/race/RaceScreen";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { announceRewards } from "@/lib/announceRewards";
import { RivalSearch, ConfirmLeaveRace, ConnectionLost, HostSetup, JoinRace, MultiplayerEntrance, MultiplayerLobby, MultiplayerResults } from "@/components/multiplayer/MultiplayerScreens";
import { DNF_TIME, type MultiplayerEvent, type MultiplayerSetup, type RaceState, type RoomState } from "@shared/multiplayer";
import { RACE_LENGTH } from "@shared/raceRules";
import { useMultiplayer } from "@/hooks/use-multiplayer";
import { matchRating, recordMatch } from "@/lib/multiplayerOnline";
import {
  useGameState, CIRCUITS, DRIVERS, getRaceLength, POSITION_POINTS, loadDifficultyMode, loadLockedDifficulty,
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

type Feedback = { question: string; answer: string; correct: boolean; penalty: number };
type LiveRace = RaceState & { received: number };

export default function Multiplayer() {
  const { state, addCoins, addCareerPoints, touchDailyStreak } = useGameState();
  const [, navigate] = useLocation();
  const desktop = useLayoutMode() === "desktop";
  const [mode, setMode] = useState<"menu" | "create" | "join" | "editing">("menu");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [race, setRace] = useState<LiveRace | null>(null);
  const [lit, setLit] = useState(0);
  const [now, setNow] = useState(0);
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");
  const feedbackTimer = useRef<number | undefined>(undefined);
  const submission = useRef({ question: "", answer: "" });
  const settled = useRef(false);
  const [initial] = useState<MultiplayerSetup>(() => {
    const circuit = MENU_CIRCUITS.find(c => c.id === featuredWeekend().circuitId) ?? MENU_CIRCUITS[0];
    return {
      circuitId: circuit.id, operation: "Addition", powerUpsEnabled: false,
      difficultyMode: loadDifficultyMode(), lockedDifficulty: loadLockedDifficulty(),
      raceLength: getRaceLength(circuit.id, state.simMode),
    };
  });

  const resetRace = useCallback(() => {
    clearTimeout(feedbackTimer.current);
    setRace(null);
    setLit(0);
    setSubmitted(false);
    setFeedback(null);
    setConfirming(false);
    setAnswer("");
    settled.current = false;
  }, []);

  function receive(event: MultiplayerEvent) {
    if (event.type === "error") {
      setMessage(event.message);
    } else if (event.type === "room") {
      setRoom(event);
      setMessage("");
      if (event.rivalLeft || event.active || mode !== "editing") setMode("menu");
      if (!event.active) resetRace();
    } else if (event.type === "lights") {
      if (event.lit === 1) resetRace();
      else if (state.soundEnabled) playBeep();
      setLit(event.lit);
    } else if (event.type === "race") {
      const received = performance.now();
      if (lit && state.soundEnabled) playBeep(1200, 200);
      setLit(0);
      setNow(received);
      setRace({ ...event, received });
      if (event.grade || event.acknowledged) setSubmitted(false);
      if (event.grade) {
        // Two socket frames can arrive in one render. Keep the graded pair
        // together even when the rival's update advances the live question.
        setFeedback({ ...submission.current, ...event.grade });
        clearTimeout(feedbackTimer.current);
        feedbackTimer.current = window.setTimeout(() => {
          setFeedback(null);
          setAnswer("");
        }, event.grade.correct ? 400 : 600);
      } else if (race?.question?.id !== event.question?.id && !feedback) setAnswer("");
      if (event.mine.finish !== null) setConfirming(false);
      if (event.result && !settled.current && room) {
        settled.current = true;
        if (event.mine.finish === DNF_TIME) return;
        const won = event.result.winnerId === room.seat;
        if (!room.code && event.rival.finish !== DNF_TIME) recordMatch(state.factStats, won);
        announceRewards(touchDailyStreak());
        if (won) {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
          addCoins(100);
        }
        addCareerPoints(POSITION_POINTS[won ? 1 : 2]);
      }
    }
  }
  const link = useMultiplayer(receive);
  const disconnected = link.lost || !!(room && link.error);
  const driving = !disconnected && (!!lit || race?.mine.finish === null);
  const leave = () => {
    link.close();
    resetRace();
    setMessage("");
    setRoom(null);
    setMode("menu");
  };

  useEffect(() => {
    if (!driving) return;
    window.dispatchEvent(new CustomEvent("racingStateChange", { detail: { racing: true, hideSoundToggle: confirming } }));
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) {
        event.preventDefault();
        setConfirming(open => !open);
      }
    };
    window.addEventListener("keydown", escape);
    const clock = window.setInterval(() => setNow(performance.now()), 32);
    return () => {
      clearInterval(clock);
      window.removeEventListener("keydown", escape);
      window.dispatchEvent(new CustomEvent("racingStateChange", { detail: { racing: false } }));
    };
  }, [driving, confirming]);
  useEffect(() => () => clearTimeout(feedbackTimer.current), []);

  const setup = room?.setup ?? initial;
  const circuit = CIRCUITS.find(c => c.id === setup.circuitId) ?? MENU_CIRCUITS[0];
  const roomError = disconnected ? "Connection lost. Leave the room and try again."
    : room?.rivalLeft ? "Your rival left the room." : message;

  if (disconnected && !race?.result) {
    return <ConnectionLost onLeave={leave} onPaddock={() => navigate("/hub")} />;
  }
  if (link.searching) return <RivalSearch onCancel={leave} />;
  if (mode === "editing" || mode === "create") {
    const editing = mode === "editing";
    return <HostSetup initial={setup} editing={editing} simMode={state.simMode} soundEnabled={state.soundEnabled}
      busy={link.busy} error={link.error || message}
      onSave={next => {
        if (!editing) return link.enter({ kind: "host", setup: next });
        link.send({ type: "setup", setup: next });
        setMode("menu");
      }}
      onBack={editing ? () => setMode("menu") : leave} />;
  }
  if (mode === "join") {
    return <JoinRace onJoin={code => link.enter({ kind: "join", code })} onBack={leave}
      busy={link.busy} error={link.error} />;
  }
  if (!room) {
    return <MultiplayerEntrance onBack={() => navigate("/hub")} service={link.service}
      onRetry={link.retry} error={link.error} onChoose={choice => {
        link.setError("");
        if (choice === "find") return link.enter({ kind: "find", skill: Math.round(matchRating(state.factStats)) });
        setMode(choice);
      }} />;
  }

  const leaveButton = (
    <button type="button" aria-label="Leave race" title="Leave race" data-testid="button-leave-race"
      className="flex items-center justify-center gap-2 h-11 min-w-11 rounded-xl font-bold text-sm uppercase web-hover-glass sm:px-3"
      disabled={confirming} onClick={() => setConfirming(true)}
      onKeyDown={event => { if (event.key === "Enter") event.stopPropagation(); }}>
      <LogOut size={19} aria-hidden /><span className="hidden sm:inline">Leave</span>
    </button>
  );
  const leaveDialog = confirming && <ConfirmLeaveRace onStay={() => setConfirming(false)} onLeave={leave} />;
  if (lit) {
    return <>
      <StartLightsScreen lit={lit} />
      <div className="fixed top-[calc(env(safe-area-inset-top)+6px)] left-[calc(env(safe-area-inset-left)+12px)] text-white">
        {leaveButton}
      </div>
      {leaveDialog}
    </>;
  }
  const host = room.seat === "host";
  if (!race) {
    if (!room.code) return <RivalSearch onCancel={leave} />;
    return <MultiplayerLobby host={host} name={room.name} opponent={room.rival}
      code={room.code} circuit={circuit} setup={setup} connected={!!room.rival && !room.rivalLeft} ready={room.ready}
      onReady={ready => link.send({ type: "ready", ready })} onStart={() => link.send({ type: "start" })}
      onBack={leave} busy={room.rivalLeft} error={roomError} onEdit={() => setMode("editing")} />;
  }

  const { mine, rival, question } = race;
  const level = DRIVERS.find(d => d.difficulty === race.level)?.label ?? "Karting";
  if (mine.finish !== null) {
    if (!race.result && mine.finish === DNF_TIME) {
      return <DnfReport kind="waiting" circuitName={circuit.name}
        flagSrc={CIRCUIT_MENU_ART[circuit.id]?.flag} onExit={() => navigate("/hub")} />;
    }
    return <MultiplayerResults autoStartRematch={!room.code} result={race.result} playerId={room.seat} host={host}
      opponent={room.rival} circuit={circuit.name} operation={setup.operation} level={level}
      error={roomError} busy={room.again} onAgain={() => link.send({ type: "again" })} onBack={leave} />;
  }

  const delta = Math.max(0, now - race.received);
  const boost = Math.max(0, race.boostMs - delta);
  const gap = rival.sectors.length - mine.sectors.length;
  const blocked = confirming || submitted || !!feedback;
  const submit = () => {
    if (!question || !answer || blocked) return;
    submission.current = { question: question.display, answer };
    setSubmitted(true);
    link.send({ type: "answer", id: question.id, value: Number(answer) });
  };
  return (
    <RaceScreen
      soundEnabled={state.soundEnabled} mode="multiplayer" desktop={desktop} circuit={circuit.name} circuitId={circuit.id}
      elapsedTime={Math.floor(race.elapsed + delta)} headerAction={leaveButton}
      question={feedback?.question ?? question?.display ?? ""} answer={feedback?.answer ?? answer}
      setAnswer={value => setAnswer(prev => (typeof value === "function" ? value(prev) : value).slice(0, 9))}
      onSubmit={submit} disabled={confirming || !question} locked={submitted}
      feedback={!feedback ? "idle" : feedback.correct ? "correct" : "incorrect"}
      raceLength={setup.raceLength} player={mine.sectors} currentSectorRed={race.retry}
      mistakes={mine.mistakes} penalty={feedback?.penalty ? "+" + feedback.penalty / 1000 + "s" : null}
      level={level} lockedLevel={setup.difficultyMode === "locked"}
      duel={{
        playerName: room.name, opponentName: room.rival, progress: rival.sectors.length,
        mistakes: rival.mistakes, colors: rival.sectors.map(s => s.sectorColor),
        advanceOnMiss: setup.raceLength === RACE_LENGTH,
        status: room.rivalLeft ? "Opponent left" : rival.finish === DNF_TIME ? "Opponent DNF" : undefined,
        opponentDnf: rival.finish === DNF_TIME,
      }}
      powerUps={setup.powerUpsEnabled ? {
        aero: {
          active: race.aero === "active", disabled: blocked || race.aero !== "available",
          onActivate: () => link.send({ type: "aero" }),
        },
        overtake: {
          active: boost > 0, energy: race.boostMs ? Math.ceil(boost / 50) : race.energy,
          disabled: blocked || (!boost && (!race.energy || gap < 0 || gap > 2)),
          onActivate: () => link.send({ type: "overtake" }),
        },
      } : undefined}>
      {leaveDialog}
    </RaceScreen>
  );
}
