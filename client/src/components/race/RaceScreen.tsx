import type { ReactNode } from "react";
import { Pause } from "lucide-react";
import { FOCUS_SHELL, GameLayout } from "@/components/layout/GameLayout";
import type { GhostDigits } from "@/lib/answerReveal";
import { displayedLap, type Feedback, type RaceMode } from "@/lib/raceHud";
import { finishModeLabel, formatRaceTime, type SectorColor } from "@/lib/raceReport";
import { cn } from "@/lib/utils";
import { RadioDigits } from "./RadioDigits";
import { RaceKeypad, type RaceKeypadProps } from "./RaceKeypad";
import { LapLabel, SectorProgressGrid, type ProgressProps } from "./SectorProgressGrid";
import { RaceRoute } from "./RaceRoute";
import { isIpad } from "@/lib/orientationLock";
import "./RaceScreen.css";

const accent: Record<RaceMode, string> = {
  "quick-race": "bg-red-500",
  daily: "bg-yellow-400",
  "free-practice": "bg-sky-500",
  "gp-practice": "bg-green-500",
  qualifying: "bg-amber-500",
  "race-day": "bg-red-500",
  multiplayer: "bg-flash-purple",
};

const raceFlash: Record<SectorColor, string> = {
  purple: "#a855f7",
  green: "#22c55e",
  yellow: "#eab308",
  red: "#ef4444",
};

interface RaceScreenProps extends ProgressProps, RaceKeypadProps {
  circuit: string;
  circuitId: string;
  elapsedTime: number;
  onMenu?: () => void;
  headerAction?: ReactNode;
  question: string;
  feedback: Feedback;
  radio?: GhostDigits | null;
  flash?: SectorColor | null;
  children?: ReactNode;
}

export function RaceScreen({
  desktop, soundEnabled, circuit, circuitId, elapsedTime, onMenu, headerAction, question, answer, feedback, radio, flash,
  disabled, locked, setAnswer, onSubmit, powerUps, children, ...progress
}: RaceScreenProps) {
  const { mode, raceLength, player, duel } = progress;
  const raceDay = mode === "race-day";
  const phone = !desktop && !isIpad();
  const rival = duel?.progress ?? (mode === "quick-race" || mode === "daily" ? progress.bot?.length : undefined);
  const box = mode === "free-practice";
  const stackTitle = duel || mode === "daily";
  const title = mode === "multiplayer" ? "Multiplayer" : finishModeLabel(mode);
  const { lap, purple } = displayedLap(player, feedback, duel?.advanceOnMiss);
  // Leave enough width for Pro equations, e.g. "12(x + 13) = 240".
  const equationWidth = Math.min(raceDay ? 24 : 21, 165 / Math.max(question.length, 1));

  return (
    <GameLayout lockViewport wideContent={desktop} hideHeader shellStyle={raceDay ? {
      ...FOCUS_SHELL,
      backgroundColor: flash ? raceFlash[flash] : FOCUS_SHELL.backgroundColor,
      transition: "background-color 80ms linear",
    } : FOCUS_SHELL}>
      <div className={cn("relative flex-1 min-h-0 flex flex-col px-4 pb-[clamp(12px,calc(var(--stage-h)*0.03),36px)] select-none font-bold tabular-nums",
        phone && "race-phone")}
        data-testid={`${mode}-screen`}>
        {children}
        <header className={cn(
          "flex items-center w-full mx-auto shrink-0 h-14 sm:h-16 gap-2 sm:gap-4",
          desktop ? "max-w-[53rem]" : "portrait:max-w-md sm:portrait:max-w-xl",
          duel && "pr-12 min-[1000px]:pr-0",
          flash && "text-white",
        )}>
          {raceDay ? (
            <div className="text-xs sm:text-base"><LapLabel lap={lap} length={raceLength} flashing={!!flash} /></div>
          ) : (
            <h1 className={cn(
              "min-w-0 flex items-center gap-2 sm:gap-4 uppercase whitespace-nowrap text-[10px] min-[360px]:text-xs sm:text-base tracking-wide",
              stackTitle && "max-[480px]:flex-col max-[480px]:items-start max-[480px]:gap-0",
            )}>
              {duel?.status ? <span role="alert" className="text-flash-red">{duel.status}</span> : (
                <>
                  <span className="-skew-x-12">{title}</span>
                  <span className={cn("shrink-0 h-[1em] w-1 -skew-x-12", accent[mode], stackTitle && "max-[480px]:hidden")} aria-hidden="true" />
                  <span className="max-w-full truncate text-flash-ink/65">{circuit}</span>
                </>
              )}
            </h1>
          )}
          <span data-testid="hud-clock" className="ml-auto font-mono text-xs min-[360px]:text-sm sm:text-xl">{formatRaceTime(elapsedTime)}</span>
          {headerAction}
          {onMenu && (
            <button type="button" disabled={disabled} onClick={onMenu}
              aria-label={raceDay ? "Retire" : box ? "Box" : "Pause"}
              className={cn(
                "grid place-items-center h-11 min-w-11 shrink-0 rounded-xl web-hover-glass text-xs sm:text-sm tracking-widest",
                raceDay ? !flash && "text-flash-red" : box ? "text-flash-ink bg-flash-ink/10 sm:px-3" : "-mr-3",
              )}
              data-testid={raceDay ? "button-retire" : box ? "button-box-header" : "button-pause"}
            >
              {raceDay ? "RETIRE" : box ? "BOX" : <Pause className="size-5 sm:size-6" />}
            </button>
          )}
        </header>

        <div className={cn(
          "race-content flex flex-1 min-h-0 w-full mx-auto flex-col gap-4",
          desktop ? "max-w-[53rem] gap-6" : "portrait:max-w-md sm:portrait:max-w-xl landscape:flex-row landscape:gap-6",
        )}>
          <div className="race-column min-h-0 min-w-0 flex-1 flex flex-col">
            <div className={cn("race-question flex-1 min-h-0 flex flex-col items-center justify-center [container-type:size]", flash && "text-white")} data-testid="question-pane">
              <div className="leading-none whitespace-nowrap tracking-tight"
                style={{ fontSize: `min(${raceDay ? "14rem,40cqh" : "12rem,36cqh"},${equationWidth}cqw)` }}
                data-testid={desktop ? "desktop-question" : "display-question"}>
                {question}
              </div>
              <div className={cn(
                "mt-[min(2.5rem,8cqh)] min-w-[2em] max-w-full overflow-hidden text-nowrap h-[1.14em] text-center text-[min(8rem,26cqh,16cqw)] leading-none border-b-[0.055em]",
                flash ? "border-current"
                  : radio ? "flashcard-radio text-radio border-current"
                  : feedback === "incorrect" ? "text-flash-red border-current"
                  : purple ? "text-flash-purple border-current"
                  : feedback === "correct" ? "text-flash-green border-current" : "border-flash-ink/35",
              )} data-testid="display-answer">
                {radio ? <RadioDigits {...radio} /> : answer}
              </div>
            </div>
            <div className="race-track">
              {phone && <RaceRoute circuitId={circuitId} completed={player.length} rival={rival} laps={raceLength} />}
              {!raceDay && <SectorProgressGrid {...progress} lap={lap} />}
            </div>
          </div>
          <div className={cn("race-keys shrink-0", !desktop && "landscape:w-[46%] landscape:self-center")}>
            <RaceKeypad desktop={desktop} soundEnabled={soundEnabled} answer={answer} setAnswer={setAnswer} onSubmit={onSubmit}
              disabled={disabled} locked={locked || feedback !== "idle"} powerUps={powerUps} />
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
