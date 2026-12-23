import { useEffect, useEffectEvent, useId, useRef } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Home, Map as MapIcon, RotateCcw } from "lucide-react";
import { ActionButton, type FinishAction } from "./RaceReport";
import { useStrayTapGuard } from "@/hooks/use-stray-tap-guard";
import { dnfDebrief, finishModeLabel, type FinishMode, type MissedAnswer } from "@/lib/raceReport";

type DnfProps = { circuitName: string; flagSrc?: string } & (
  | { kind: "waiting"; onExit: () => void }
  | { kind: "retired"; lap: number; raceLength: number; destination: "Map" | "Paddock"; onExit: () => void }
  | {
      kind: "crashed"; mode: FinishMode; lap: number; raceLength: number;
      mistakes: readonly MissedAnswer[]; exit: FinishAction; onRetry?: () => void;
    }
);

/** Keep the original retirement delay without depending on a flashing animation to finish. */
const RETIRE_RETURN_MS = 2550;

function primaryAction(props: DnfProps): FinishAction | undefined {
  if (props.kind === "retired") return;
  if (props.kind === "waiting") {
    return { id: "menu", label: "Back to Menu", icon: Home, primary: true, onSelect: props.onExit, testId: "button-crash-menu" };
  }
  if (!props.onRetry) return { ...props.exit, primary: true };
  return {
    id: "race-again", label: "Race Again", icon: RotateCcw, primary: true,
    startsRace: props.mode === "daily", onSelect: props.onRetry, testId: "button-crash-race-again",
  };
}

export function DnfReport(props: DnfProps) {
  const armed = useStrayTapGuard();
  const [, setLocation] = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const questionList = useRef<HTMLOListElement>(null);
  const title = useId();
  const leave = useEffectEvent(() => {
    if (props.kind === "retired") props.onExit();
  });
  useEffect(() => {
    if (props.kind !== "retired") return;
    const timer = window.setTimeout(leave, RETIRE_RETURN_MS);
    return () => window.clearTimeout(timer);
  }, [props.kind]);

  const mode = props.kind === "waiting" ? "Multiplayer" : props.kind === "retired" ? finishModeLabel("race-day")
    : props.mode === "daily" ? "Track of the Day" : finishModeLabel(props.mode);
  const track = (
    <header className="report-track">
      {props.flagSrc && <img src={props.flagSrc} alt="" />}
      {props.circuitName} · {mode}
    </header>
  );
  const questions = props.kind === "crashed" ? dnfDebrief(props.mistakes) : [];
  const primary = primaryAction(props);

  // Only a fresh Enter outside a focused control can take the primary action.
  useEffect(() => {
    if (!primary) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.defaultPrevented || event.target !== document.body) return;
      if (dialog.current?.open || !armed()) return;
      event.preventDefault();
      if (primary.href) setLocation(primary.href);
      else primary.onSelect?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [primary, armed, setLocation]);

  const openDebrief = () => {
    if (!armed()) return;
    dialog.current?.showModal();
    questionList.current?.scrollTo(0, 0);
  };

  return (
    <main className="fixed inset-0 z-40 bg-school-navy text-white select-none touch-manipulation"
      style={{ fontFamily: "Oxanium, sans-serif" }} data-testid="dnf-report" data-reason={props.kind}>
      <div className="sector-report">
        <div className="report-layout">
          {track}
          <h1 className="report-position report-dnf" aria-label="Did not finish">DNF</h1>
          <p className="report-summary" role="status">
            {props.kind === "waiting" ? "Waiting for opponent to finish…" :
              <>Lap {props.lap} of {props.raceLength} · {props.kind === "retired" ? "Retired" : "Out of attempts"}</>}
          </p>
          <div className="report-actions">
            {props.kind === "retired" && (
              <div className="flex items-center justify-center gap-2 font-semibold text-[#c5cede]">
                {props.destination === "Map" ? <MapIcon size={18} /> : <Home size={18} />}
                Returning to {props.destination}…
              </div>
            )}
            {primary && <ActionButton action={primary} armed={armed} />}
            <div className="report-links">
              {questions.length > 0 && (
                <button type="button" className="report-disclosure" aria-haspopup="dialog" data-testid="button-crash-debrief"
                  onClick={openDebrief}>
                  Debrief
                </button>
              )}
              {props.kind === "crashed" && props.onRetry && <ActionButton action={props.exit} armed={armed} />}
            </div>
          </div>
        </div>
      </div>
      {questions.length > 0 && (
        <dialog ref={dialog} className="dnf-debrief" aria-labelledby={title}>
          <div className="report-layout">
            {track}
            <h2 id={title}>Debrief</h2>
            <ol className="dnf-questions" ref={questionList}>
              {questions.map(({ lap, question, correctAnswer, attempts }, index) => (
                <li key={index}>
                  <div className="report-label">{index === 0 && "Last question · "}Lap {lap}</div>
                  <div className="dnf-equation">
                    {question}{question.includes("=")
                      ? <strong className="block">x = {correctAnswer}</strong>
                      : <> = <strong>{correctAnswer}</strong></>}
                  </div>
                  <p>{attempts.length === 1 ? "Your answer" : "Your answers"} &nbsp;{attempts.join(" · ")}</p>
                </li>
              ))}
            </ol>
            <div className="report-actions">
              <button type="button" className="report-action bg-race-action text-school-ink web-hover-darken"
                onClick={() => dialog.current?.close()}>
                <ArrowLeft size={21} /> Back to result
              </button>
            </div>
          </div>
        </dialog>
      )}
    </main>
  );
}
