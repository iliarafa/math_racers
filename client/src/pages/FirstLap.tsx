import { useEffect, useState } from "react";
import { ChevronLeft, Play, RotateCcw } from "lucide-react";
import { Link } from "wouter";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { RaceNotice } from "@/components/RaceNotice";
import { StartFlag } from "@/components/StartFlag";
import { RaceScreen } from "@/components/race/RaceScreen";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { featuredWeekend } from "@/lib/grandPrixWeekends";
import { useStrayTapGuard } from "@/hooks/use-stray-tap-guard";
import { ghostDigits, RADIO_HOLD_MS, revealsOnMiss } from "@/lib/answerReveal";
import {
  answerFirstLap, FIRST_LAP_TARGET, firstLapFinished, firstLapQuestion, startFirstLap, type DemoLap,
} from "@/lib/firstLap";
import { useGameState } from "@/lib/gameLogic";
import { playCorrectSound, playIncorrectSound, playRadioChirp } from "@/lib/raceSounds";

export default function FirstLap() {
  const desktop = useLayoutMode() === "desktop";
  const [demoTrack] = useState(() => featuredWeekend().circuitId);
  const { state: { soundEnabled, teamRadioEnabled }, toggleSound } = useGameState();
  const [lap, setLap] = useState(() => startFirstLap());
  const [graded, setGraded] = useState<DemoLap | null>(null);
  const [answer, setAnswer] = useState("");
  const [paused, setPaused] = useState(false);
  const [radioHold, setRadioHold] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const finished = firstLapFinished(lap);
  const canReplay = useStrayTapGuard(finished);
  const question = firstLapQuestion(lap);
  const progress = graded ?? lap;
  const feedback = !graded ? "idle" : graded.attempts ? "incorrect" : "correct";
  const showRadio = !graded && revealsOnMiss(lap.attempts, teamRadioEnabled);

  // The clock is for practice only. New players can take all the time they need.
  useEffect(() => {
    if (paused || finished) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - last;
      last = now;
      setElapsed(time => time + delta);
    }, 50);
    return () => window.clearInterval(timer);
  }, [paused, finished]);

  // As in Quick Race, show the updated sectors while grading the old equation.
  useEffect(() => {
    if (!graded || paused) return;
    const timer = window.setTimeout(() => {
      setLap(graded);
      setGraded(null);
      setAnswer("");
      if (!firstLapFinished(graded) && revealsOnMiss(graded.attempts, teamRadioEnabled)) {
        setRadioHold(true);
        if (soundEnabled) playRadioChirp();
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [graded, paused, soundEnabled, teamRadioEnabled]);

  useEffect(() => {
    if (!radioHold || paused) return;
    const timer = window.setTimeout(() => setRadioHold(false), RADIO_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [radioHold, paused]);

  function submit() {
    if (paused || graded || radioHold) return;
    const next = answerFirstLap(lap, answer);
    if (next === lap) return;
    setGraded(next);
    if (soundEnabled) {
      if (next.attempts) playIncorrectSound();
      else playCorrectSound();
    }
  }

  function replay() {
    if (!canReplay()) return;
    setElapsed(0);
    setLap(startFirstLap(lap));
  }

  const controls = (
    <>
      <Link href="/" replace aria-label="Back to Welcome"
        className="fixed z-50 left-3 top-[calc(env(safe-area-inset-top)+10px)] grid size-11 place-items-center text-[#c3cede] web-hover-text">
        <ChevronLeft size={20} aria-hidden />
      </Link>
      <MenuSoundButton enabled={soundEnabled} onToggle={toggleSound} color="text-[#c3cede]" />
    </>
  );

  if (finished) {
    const won = lap.player.length === FIRST_LAP_TARGET;
    return (
      <>
        {controls}
        <RaceNotice label="First Lap · Demo" title={won ? "You win!" : "Bot wins"} actions={<>
          <Link href="/hub" replace className="notice-primary" data-testid="button-start">
            <StartFlag /> Enter Paddock
          </Link>
          <button type="button" className="notice-secondary notice-go web-hover-brighten" onClick={replay}>
            <RotateCcw size={18} aria-hidden /> Race again
          </button>
        </>}>
          <p>You {lap.player.length} – {lap.bot.length} Bot</p>
          {!won && <p>Last answer · {question.display} = {question.answer}</p>}
        </RaceNotice>
      </>
    );
  }

  const firstAnswer = !progress.player.length && !progress.bot.length;
  return (
    <RaceScreen
      mode="quick-race"
      circuit="First Lap · Demo"
      circuitId={demoTrack}
      desktop={desktop}
      soundEnabled={soundEnabled}
      elapsedTime={elapsed}
      onMenu={() => setPaused(true)}
      disabled={paused}
      locked={radioHold}
      question={question.display}
      answer={answer}
      setAnswer={setAnswer}
      onSubmit={submit}
      feedback={feedback}
      radio={showRadio ? ghostDigits(answer, String(question.answer)) : null}
      raceLength={FIRST_LAP_TARGET}
      player={progress.player}
      bot={progress.bot}
      mistakes={progress.bot.length}
      currentSectorRed={progress.attempts > 0}
      level={firstAnswer ? (desktop ? "Type answer · Press Enter" : "Type answer · Tap ✓") : undefined}
    >
      {paused && (
        <>
          {controls}
          <RaceNotice variant="panel" label="First Lap · Demo" title="Paused" actions={<>
            <button type="button" onClick={() => setPaused(false)} className="notice-primary" data-testid="button-resume">
              <Play size={20} aria-hidden /> Resume
            </button>
            <Link href="/hub" replace className="notice-secondary">Skip to Paddock</Link>
          </>}>
            <p>Three correct answers win. Each miss moves the bot.</p>
          </RaceNotice>
        </>
      )}
    </RaceScreen>
  );
}
