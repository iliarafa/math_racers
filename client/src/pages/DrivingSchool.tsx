import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronLeft, Delete, Lock } from "lucide-react";
import { Link } from "wouter";
import { GameLayout } from "@/components/layout/GameLayout";
import { KeyStrip } from "@/components/desktop/KeyStrip";
import { RadioDigits } from "@/components/race/RadioDigits";
import { useLayoutMode } from "@/hooks/use-layout-mode";
import { useKeyEcho } from "@/hooks/use-key-echo";
import type { KeyStripKey } from "@/lib/keyStrip";
import { cn } from "@/lib/utils";
import { getAudioContext, playCarouselClick } from "@/lib/uiSound";
import { playRadioChirp } from "@/lib/raceSounds";
import { ghostDigits } from "@/lib/answerReveal";
import { useGameState } from "@/lib/gameLogic";
import { announceRewards } from "@/lib/announceRewards";
import {
  DRIVING_SCHOOL_STAGES,
  CARDS_PER_STAGE,
  PURPLE_MAJORITY,
  buildStageDeck,
  gradeFlashcard,
  isStageCleared,
  isStageUnlocked,
  loadHighestClearedStage,
  saveHighestClearedStage,
  type CardColor,
  type DrivingSchoolStage,
  type FlashcardItem,
} from "@/lib/drivingSchool";

type Screen = 'stages' | 'session' | 'cleared';

const FOCUS_SHELL = {
  backgroundColor: 'var(--color-flash-page)',
  color: 'var(--color-flash-ink)',
  colorScheme: 'light dark',
};
const TOUCH_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'Backspace', '0', 'Enter'] as const;

function BackToPaddock() {
  return (
    <Link href="/hub" aria-label="Back to Paddock" className="absolute top-2.5 left-2 size-11 grid place-items-center rounded-lg text-flash-ink/70 web-hover-glass">
      <ChevronLeft />
    </Link>
  );
}

/** One distinct F1-flavored sound per grade: purple = DRS chirp, green = ding, red = penalty buzzer. */
function playGradeSound(color: Exclude<CardColor, 'pending'>) {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    if (color === 'purple') {
      // Rising sweep with a blip on top — fastest-lap reward.
      const sweep = ctx.createOscillator();
      const sweepGain = ctx.createGain();
      sweep.connect(sweepGain);
      sweepGain.connect(ctx.destination);
      sweep.type = 'sine';
      sweep.frequency.setValueAtTime(600, now);
      sweep.frequency.exponentialRampToValueAtTime(1200, now + 0.18);
      sweepGain.gain.setValueAtTime(0.0001, now);
      sweepGain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
      sweepGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      sweep.start(now);
      sweep.stop(now + 0.2);

      const blip = ctx.createOscillator();
      const blipGain = ctx.createGain();
      blip.connect(blipGain);
      blipGain.connect(ctx.destination);
      blip.type = 'sine';
      blip.frequency.value = 1319;
      blipGain.gain.setValueAtTime(0.0001, now);
      blipGain.gain.setValueAtTime(0.1, now + 0.18);
      blipGain.gain.exponentialRampToValueAtTime(0.01, now + 0.34);
      blip.start(now + 0.18);
      blip.stop(now + 0.34);
    } else if (color === 'green') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      // Two detuned low squares — stewards' buzzer.
      for (const freq of [196, 208]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    }
  } catch {
    /* ignore */
  }
}

export default function DrivingSchool() {
  const { state, touchDailyStreak } = useGameState();
  const [highestCleared, setHighestCleared] = useState(() => loadHighestClearedStage());
  const [screen, setScreen] = useState<Screen>('stages');
  const currentStageRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (screen === 'stages') currentStageRef.current?.scrollIntoView({ block: 'nearest' });
  }, [screen, highestCleared]);

  // The exercise is shared; desktop uses a single row of keys instead of the touch pad.
  const isDesktop = useLayoutMode() === 'desktop';
  const keyEcho = useKeyEcho(isDesktop && screen === 'session');
  const [stage, setStage] = useState<DrivingSchoolStage | null>(null);
  const [deck, setDeck] = useState<FlashcardItem[]>([]);
  const [queue, setQueue] = useState<number[]>([]);
  const [queuePos, setQueuePos] = useState(0);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'incorrect'>('idle');
  // Team radio (switched in the Garage): a red card shows its answer, and the kid types it to move on.
  const [revealed, setRevealed] = useState(false);
  const [lap, setLap] = useState(1);
  const questionStartRef = useRef(Date.now());

  const currentIndex = queue[queuePos];
  const current = currentIndex !== undefined ? deck[currentIndex] : null;
  const purpleCount = deck.filter((c) => c.color === 'purple').length;

  // `lap` too: a card re-drilled alone keeps its index, and its clock must still restart.
  useEffect(() => {
    if (screen === 'session' && current) {
      questionStartRef.current = Date.now();
      setAnswer('');
      setFeedback('idle');
      setRevealed(false);
    }
  }, [screen, currentIndex, current?.id, lap]);

  const startStage = (s: DrivingSchoolStage) => {
    if (!isStageUnlocked(s.id, highestCleared)) return;
    if (state.soundEnabled) playCarouselClick();
    const nextDeck = buildStageDeck(s);
    setStage(s);
    setDeck(nextDeck);
    setQueue(nextDeck.map((_, i) => i));
    setQueuePos(0);
    setLap(1);
    setScreen('session');
  };

  const advanceAfterGrade = (nextDeck: FlashcardItem[]) => {
    const nextPos = queuePos + 1;
    if (nextPos < queue.length) {
      setDeck(nextDeck);
      setQueuePos(nextPos);
      return;
    }
    // End of pass — clear on a purple majority with no reds, else re-drill non-purple
    if (isStageCleared(nextDeck)) {
      setDeck(nextDeck);
      announceRewards(touchDailyStreak()); // a cleared stage counts as today's session
      if (stage) {
        saveHighestClearedStage(stage.id);
        setHighestCleared(loadHighestClearedStage());
      }
      setScreen('cleared');
      return;
    }

    const redo = nextDeck
      .map((card, i) => ({ card, i }))
      .filter(({ card }) => card.color !== 'purple')
      .map(({ i }) => i);

    setDeck(nextDeck);
    setQueue(redo);
    setQueuePos(0);
    setLap((l) => l + 1);
  };

  const submitAnswer = () => {
    if (!current || !stage || feedback !== 'idle') return;
    const val = parseInt(answer, 10);
    if (Number.isNaN(val)) return;

    // Copying a red card's answer: the card stays red. The right answer moves on, a wrong one retries.
    if (revealed) {
      const copied = val === current.question.answer;
      setFeedback(copied ? 'correct' : 'incorrect');
      if (!copied && state.soundEnabled) playGradeSound('red');
      window.setTimeout(() => {
        setFeedback('idle');
        setAnswer('');
        if (copied) {
          setRevealed(false);
          advanceAfterGrade(deck);
        }
      }, 550);
      return;
    }

    const responseTime = Date.now() - questionStartRef.current;
    const correct = val === current.question.answer;
    const color = gradeFlashcard(correct, responseTime, current.question.botTime);
    if (state.soundEnabled) playGradeSound(color);

    const nextDeck = deck.map((card, i) =>
      i === currentIndex ? { ...card, color } : card,
    );
    setFeedback(correct ? 'correct' : 'incorrect');
    setDeck(nextDeck);

    window.setTimeout(() => {
      setFeedback('idle');
      setAnswer('');
      if (color === 'red' && state.teamRadioEnabled) {
        setRevealed(true);
        if (state.soundEnabled) playRadioChirp();
        return;
      }
      advanceAfterGrade(nextDeck);
    }, 550);
  };

  // Keyboard for desktop
  useEffect(() => {
    if (screen !== 'session' || feedback !== 'idle') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        setAnswer((a) => a + e.key);
      } else if (e.key === 'Backspace') {
        setAnswer((a) => a.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submitAnswer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Intentionally re-bind when the active card / feedback changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, feedback, revealed, currentIndex, answer, deck, queue, queuePos, stage]);

  if (screen === 'cleared' && stage) {
    const nextStage = DRIVING_SCHOOL_STAGES.find(s => s.id === stage.id + 1);
    const perfect = purpleCount === CARDS_PER_STAGE;
    const primaryAction = "flex items-center justify-center gap-3 w-full h-14 rounded-xl bg-flash-purple text-flash-page font-bold uppercase tracking-wider active:scale-[0.98] web-hover-brighten";

    return (
      <GameLayout lockViewport hideHeader shellStyle={FOCUS_SHELL}>
        <div className="relative flex-1 min-h-0 flex flex-col overflow-y-auto px-5 text-center tabular-nums">
          <BackToPaddock />
          <div className="m-auto w-full max-w-[min(32rem,var(--stage-h))] [container-type:inline-size] pt-14 pb-6 [@media(max-height:480px)]:py-3 flex flex-col items-center gap-[clamp(16px,calc(var(--stage-h)*0.05),48px)]">
            <div>
              <p className="text-[clamp(11px,3.6cqw,15px)] font-bold uppercase tracking-widest text-flash-ink/70">
                Stage {String(stage.id).padStart(2, '0')} · {stage.title}
              </p>
              <h1 className="mt-3 -skew-x-12 text-[20cqw] font-bold leading-none uppercase tracking-tight text-flash-purple" data-testid="flashcard-result">
                {perfect ? 'Perfect' : 'Cleared'}
              </h1>
              {!nextStage && <p className="mt-2 font-semibold">All {DRIVING_SCHOOL_STAGES.length} stages cleared</p>}
            </div>

            <div className="w-full">
              <div className="flex gap-[0.8cqw] -skew-x-12" aria-hidden="true" data-testid="flashcard-grades">
                {deck.map(card => (
                  <span key={card.id} className={cn("flex-1 h-[5cqw] rounded-sm", card.color === 'purple' ? "bg-flash-purple" : "bg-flash-green")} />
                ))}
              </div>
              <div className="mt-3 flex items-center gap-4 text-xs sm:text-sm font-bold uppercase tracking-wider">
                <span className="text-flash-purple">{purpleCount} purple</span>
                {!perfect && <span className="text-flash-green">{CARDS_PER_STAGE - purpleCount} green</span>}
                <span className="ml-auto text-flash-ink/70">{lap} {lap === 1 ? 'lap' : 'laps'}</span>
              </div>
            </div>

            <div className="grid gap-2 w-full max-w-sm">
              {nextStage && (
                <button
                  type="button"
                  onClick={() => startStage(nextStage)}
                  className={primaryAction}
                  data-testid="button-next-stage"
                >
                  Next stage <ArrowRight size={20} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setScreen('stages');
                  setStage(null);
                }}
                className={nextStage ? "h-12 rounded-xl text-flash-ink/75 font-semibold web-hover-glass" : primaryAction}
                data-testid="button-back-stages"
              >
                Back to stages
              </button>
            </div>
          </div>
        </div>
      </GameLayout>
    );
  }

  if (screen === 'session' && stage && current) {
    const grading = feedback !== 'idle';
    const showRadio = revealed && !grading;
    // Typing a revealed answer confirms the copy, but never upgrades the red card.
    const fast = feedback === 'correct' && !revealed && current.color === 'purple';
    const message = showRadio ? 'Team Radio'
      : feedback === 'incorrect' ? (state.teamRadioEnabled ? 'Try again' : 'Next lap')
      : fast ? 'Fast'
      : feedback === 'correct' ? 'Correct' : '';
    const handleKey = (key: KeyStripKey) => {
      if (grading) return;
      if (key === 'Enter') {
        if (answer) submitAnswer();
        return;
      }
      setAnswer((a) => (key === 'Backspace' ? a.slice(0, -1) : a + key));
    };

    return (
      <GameLayout lockViewport hideHeader shellStyle={FOCUS_SHELL}>
        <div className="flex flex-1 min-h-0 flex-col px-4 pb-[clamp(12px,calc(var(--stage-h)*0.03),36px)] font-bold tabular-nums select-none" data-testid="driving-school-pane">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center h-16 shrink-0 text-xs sm:text-sm text-flash-ink/70 tracking-widest uppercase">
            <button
              type="button"
              aria-label="Back to stages"
              onClick={() => {
                setScreen('stages');
                setStage(null);
              }}
              className="-ml-2 size-11 grid place-items-center rounded-lg web-hover-glass"
            >
              <ChevronLeft />
            </button>
            <h1>Stage {String(stage.id).padStart(2, '0')}</h1>
            <span className="justify-self-end mr-12" data-testid="flashcard-counter">
              <span className="sr-only">Card </span>{queuePos + 1} / {queue.length}
            </span>
          </header>

          <div className={cn("flex flex-1 min-h-0 flex-col", !isDesktop && "landscape:flex-row landscape:gap-6")}>
            <div className="flex-1 min-h-0 min-w-0 flex flex-col items-center justify-center [container-type:size]" data-testid="flashcard-card">
              <div className="whitespace-nowrap text-[min(11rem,31cqh,21cqw)] leading-none tracking-tight" data-testid="flashcard-question">
                {current.question.display}
              </div>
              <div className={cn(
                "mt-[min(3rem,8cqh)] flex flex-col items-center",
                showRadio ? "flashcard-radio text-radio" : fast ? "text-flash-purple"
                  : feedback === 'correct' ? "text-flash-green"
                  : feedback === 'incorrect' ? "text-flash-red" : undefined,
              )}>
                <div
                  className={cn(
                    "min-w-[2em] h-[1.14em] text-center text-[min(8rem,23cqh,16cqw)] leading-none border-b-[0.055em]",
                    grading || showRadio ? "border-current" : "border-flash-ink/35",
                  )}
                  data-testid="flashcard-answer"
                >
                  {showRadio ? <RadioDigits {...ghostDigits(answer, String(current.question.answer))} /> : answer}
                </div>
                <div role="status" className="flex items-center gap-1.5 h-6 mt-[min(1rem,3cqh)] text-xs sm:text-sm uppercase tracking-[0.16em]">
                  {feedback === 'correct' && <Check className="size-4" />}
                  {message}
                </div>
              </div>
            </div>

            <div className={cn(
              "w-full mx-auto shrink-0 flex flex-col justify-center gap-3",
              isDesktop ? "max-w-[53rem]" : "max-w-md sm:max-w-xl landscape:w-[46%]",
            )}>
              <div className="flex items-center justify-between text-xs sm:text-sm uppercase tracking-widest">
                <span className="text-flash-ink/70" data-testid="flashcard-lap">Lap {lap}</span>
                <span className="flex items-center gap-1.5 text-flash-purple" data-testid="flashcard-purple-count">
                  {purpleCount >= PURPLE_MAJORITY && <Check className="size-4" />}
                  {purpleCount}{purpleCount < PURPLE_MAJORITY && ` / ${PURPLE_MAJORITY}`} purple
                </span>
              </div>
              {isDesktop ? (
                <KeyStrip
                  appearance="focus"
                  onKey={handleKey}
                  pressedKey={keyEcho.key} pressSeq={keyEcho.seq}
                  disabled={grading}
                  submitDisabled={!answer}
                />
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {TOUCH_KEYS.map(key => {
                    const submit = key === 'Enter';
                    const erase = key === 'Backspace';
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-label={submit ? 'Check answer' : erase ? 'Delete digit' : key}
                        disabled={grading || (submit && !answer)}
                        onPointerDown={e => {
                          e.preventDefault();
                          handleKey(key);
                        }}
                        className={cn(
                          "h-[clamp(44px,8.5dvh,80px)] grid place-items-center rounded-xl text-2xl sm:text-3xl active:scale-95 touch-manipulation",
                          submit ? "bg-green-600 text-white disabled:bg-flash-ink/10 disabled:text-flash-ink/40 web-hover-brighten" : "bg-flash-ink/10 web-hover-glass",
                        )}
                        data-testid={`ds-keypad-${submit ? 'submit' : erase ? 'delete' : key}`}
                      >
                        {submit ? <Check className="size-7" /> : erase ? <Delete /> : key}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </GameLayout>
    );
  }

  // Stage select
  return (
    <GameLayout lockViewport hideHeader shellStyle={FOCUS_SHELL}>
      <div className="relative flex-1 min-h-0 flex flex-col items-center px-4 pt-14 pb-5">
        <BackToPaddock />
        <section className="my-auto w-full max-w-[32rem] min-h-0 flex flex-col tabular-nums">
          <div className="shrink-0 px-3 sm:px-4 pb-5">
            <div className="flex items-baseline justify-between gap-2 uppercase font-bold">
              <h1 className="-skew-x-12 text-2xl min-[360px]:text-3xl sm:text-4xl leading-none">Flashcards</h1>
              <span className="text-xs sm:text-sm tracking-wide text-flash-purple">
                {highestCleared}/{DRIVING_SCHOOL_STAGES.length} cleared
              </span>
            </div>
            <p className="mt-2 text-sm font-medium text-flash-ink/80">
              {CARDS_PER_STAGE} cards · {PURPLE_MAJORITY}+ purple · No reds
            </p>
          </div>
          <div className="min-h-0 overflow-y-auto">
            {DRIVING_SCHOOL_STAGES.map(s => {
              const unlocked = isStageUnlocked(s.id, highestCleared);
              const cleared = highestCleared >= s.id;
              const current = unlocked && !cleared;
              return (
                <button
                  key={s.id}
                  ref={current ? currentStageRef : undefined}
                  type="button"
                  disabled={!unlocked}
                  aria-current={current ? 'step' : undefined}
                  aria-label={`${s.subtitle}: ${s.title}. ${current ? 'Start' : cleared ? 'Cleared, replay' : 'Locked'}`}
                  onClick={() => startStage(s)}
                  className={cn(
                    "flex items-center gap-3 sm:gap-5 px-3 sm:px-4 w-full min-h-[clamp(46px,calc(var(--stage-h)*0.069),64px)] text-left font-semibold rounded-xl focus-visible:outline-offset-[-3px]",
                    current ? "bg-flash-purple text-flash-page web-hover-brighten"
                      : cleared ? "web-hover-glass" : "text-flash-ink/65 cursor-not-allowed",
                    unlocked && "active:scale-[0.99]",
                  )}
                  data-testid={`stage-${s.id}`}
                >
                  <span className={cn("text-sm sm:text-base font-bold", !current && "text-flash-ink/50")}>
                    {String(s.id).padStart(2, '0')}
                  </span>
                  <span className={cn("flex-1 text-[15px] sm:text-lg", current && "font-bold")}>{s.title}</span>
                  {current ? <ArrowRight className="size-5" />
                    : cleared ? <Check className="size-5 text-flash-purple" />
                    : <Lock className="size-4 mx-0.5 text-flash-ink/50" />}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </GameLayout>
  );
}
