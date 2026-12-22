import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Delete, Lock } from "lucide-react";
import { SchoolLayout, SchoolProgress } from "@/components/SchoolLayout";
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

const TOUCH_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'Backspace', '0', 'Enter'] as const;

function FlashcardHeading({ cleared }: { cleared: number }) {
  return (
    <div className="shrink-0 pb-4">
      <p className="school-label text-school-yellow mb-1">Driving School / Sector 01</p>
      <h1 className="school-title mb-3">Flashcards</h1>
      <div className="school-label flex justify-between mb-2">
        <span>Stages</span><span>{cleared} / {DRIVING_SCHOOL_STAGES.length} cleared</span>
      </div>
      <SchoolProgress steps={DRIVING_SCHOOL_STAGES.map(s => s.id <= cleared)} />
    </div>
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
    const primaryAction = "flex items-center justify-center gap-3 w-full h-14 rounded-xl bg-school-yellow text-school-ink font-bold uppercase tracking-wider active:scale-[0.98] web-hover-brighten";

    return (
      <SchoolLayout solidBackground>
        <main className="flex-1 overflow-y-auto px-5 tabular-nums">
          <div className="mx-auto w-full max-w-lg [container-type:inline-size] pt-4 pb-6">
            <FlashcardHeading cleared={highestCleared} />
            <div className="bg-school-panel rounded-2xl px-5 py-7 my-4 text-center">
              <p className="text-[clamp(11px,3.6cqw,15px)] font-bold uppercase tracking-widest text-flash-ink/70">
                Stage {String(stage.id).padStart(2, '0')} · {stage.title}
              </p>
              <h2 className="mt-4 -skew-x-12 text-[15cqw] font-bold leading-none uppercase tracking-tight text-flash-green" data-testid="flashcard-result">
                {perfect ? 'Perfect' : 'Cleared'}
              </h2>
              {!nextStage && <p className="mt-2 font-semibold">All {DRIVING_SCHOOL_STAGES.length} stages cleared</p>}
              <div className="mt-7 flex gap-[0.8cqw] -skew-x-12" aria-hidden="true" data-testid="flashcard-grades">
                {deck.map(card => (
                  <span key={card.id} className={cn("flex-1 h-[5cqw] rounded-sm", card.color === 'purple' ? "bg-flash-purple" : "bg-flash-green")} />
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold uppercase">
                <span className="text-flash-purple">{purpleCount} purple</span>
                {!perfect && <span className="text-flash-green">{CARDS_PER_STAGE - purpleCount} green</span>}
                <span className="ml-auto text-flash-ink/70">{lap} {lap === 1 ? 'lap' : 'laps'}</span>
              </div>
            </div>

            <div className="grid gap-2 w-full">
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
        </main>
      </SchoolLayout>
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
      <SchoolLayout solidBackground backLabel="Back to stages" onBack={() => {
        setScreen('stages');
        setStage(null);
      }}>
        <div className="flex flex-1 min-h-0 flex-col px-4 pb-[clamp(8px,calc(var(--stage-h)*0.03),36px)] font-bold tabular-nums select-none" data-testid="driving-school-pane">
          <div className="w-full max-w-[53rem] mx-auto grid gap-2 shrink-0">
            <div className="school-label flex justify-between">
              <h1 className="text-school-yellow">Stage {String(stage.id).padStart(2, '0')}</h1>
              <span data-testid="flashcard-counter">Card {queuePos + 1} / {queue.length}</span>
            </div>
            <SchoolProgress active steps={queue.map((_, i) => i < queuePos)} />
          </div>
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
                    grading || showRadio ? "border-current" : "border-school-yellow",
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
              isDesktop ? "max-w-[53rem]" : "max-w-md sm:max-w-xl landscape:w-[46%] landscape:gap-1 landscape:[&>div]:gap-1",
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
                          submit ? "bg-flash-green text-school-ink disabled:bg-school-panel disabled:text-flash-ink/40 web-hover-brighten" : "bg-school-panel web-hover-brighten",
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
      </SchoolLayout>
    );
  }

  // Stage select
  return (
    <SchoolLayout>
      <main className="flex-1 min-h-0 flex flex-col items-center px-4 pt-4 pb-5 [@media(max-height:480px)]:py-1">
        <section className="w-full max-w-lg min-h-0 flex flex-col tabular-nums">
          <FlashcardHeading cleared={highestCleared} />
          <p className="mb-3 text-sm text-white/85">
            {CARDS_PER_STAGE} cards · {PURPLE_MAJORITY}+ purple · No reds
          </p>
          <div className="min-h-0 overflow-y-auto space-y-2">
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
                    "flex items-center gap-3 sm:gap-5 px-3 sm:px-4 w-full min-h-[clamp(52px,calc(var(--stage-h)*0.075),68px)] text-left font-semibold rounded-xl focus-visible:outline-offset-[-3px]",
                    current ? "bg-school-yellow text-school-ink web-hover-brighten"
                      : cleared ? "bg-school-panel web-hover-brighten" : "bg-school-panel text-white/65 cursor-not-allowed",
                    unlocked && "active:scale-[0.99]",
                  )}
                  data-testid={`stage-${s.id}`}
                >
                  <span className={cn("text-lg sm:text-xl italic font-bold", !current && "text-flash-ink/50")}>
                    {String(s.id).padStart(2, '0')}
                  </span>
                  <span className={cn("flex-1 text-[15px] sm:text-lg", current && "font-bold")}>{s.title}</span>
                  {current ? <ArrowRight className="size-5" />
                    : cleared ? <Check className="size-5 text-flash-green" />
                    : <Lock className="size-4 mx-0.5 text-flash-ink/50" />}
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </SchoolLayout>
  );
}
