import { memo, type ReactNode } from "react";
import { Pause } from "lucide-react";
import type { GhostDigits } from "@/lib/answerReveal";
import type { SectorColor } from "@/lib/raceReport";
import { cn } from "@/lib/utils";
import { RadioDigits } from "./RadioDigits";

type Sectors = readonly { sectorColor: SectorColor }[];

interface QuickRaceScreenProps {
  desktop: boolean;
  circuit: string;
  clock: string;
  onPause: () => void;
  question: string;
  answer: string;
  feedback: "idle" | "correct" | "incorrect";
  radio: GhostDigits | null;
  raceLength: number;
  player: Sectors;
  bot: Sectors;
  currentSectorRed: boolean;
  mistakes: number;
  keypad: ReactNode;
  children: ReactNode;
}

const sectorColors: Record<SectorColor, string> = {
  purple: "bg-flash-purple",
  green: "bg-flash-green",
  yellow: "bg-yellow-500",
  red: "bg-flash-red",
};

// Leave the 40 cells alone on clock ticks. A bot can still take a purple sector back.
const SectorRow = memo(function SectorRow({ label, results, length, missed = false }: {
  label: "You" | "Bot";
  results: Sectors;
  length: number;
  missed?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 sm:gap-4" role="img" aria-label={`${label}: ${results.length} of ${length} laps completed`}>
      <span className={cn("w-8 sm:w-10 text-[11px] sm:text-sm tracking-widest", label === "Bot" && "text-flash-ink/65")}>
        {label}
      </span>
      <div className="flex-1 flex gap-0.5 sm:gap-1 -skew-x-12" aria-hidden="true">
        {Array.from({ length }, (_, i) => {
          const current = i === results.length && label === "You";
          return (
            <span
              key={i}
              className={cn(
                "flex-1 h-[clamp(12px,calc(var(--stage-h)*0.022),24px)] rounded-[2px] sm:rounded-sm",
                results[i] ? sectorColors[results[i].sectorColor]
                  : current && missed ? "bg-flash-red"
                  : current ? "inset-ring-2 inset-ring-flash-ink/60" : "bg-flash-ink/10",
              )}
            />
          );
        })}
      </div>
    </div>
  );
});

export function QuickRaceScreen({
  desktop, circuit, clock, onPause, question, answer, feedback, radio,
  raceLength, player, bot, currentSectorRed, mistakes, keypad, children,
}: QuickRaceScreenProps) {
  // The result arrives before the next equation. Keep the lap label with the
  // equation through its answer flash, including the finish flag hand-off.
  const lap = player.length + (feedback === "correct" ? 0 : 1);
  const closing = lap >= raceLength - 2;
  const finalLap = lap === raceLength;
  const purple = feedback === "correct" && player[player.length - 1]?.sectorColor === "purple";

  return (
    <div className="relative flex-1 min-h-0 flex flex-col px-4 pb-[clamp(12px,calc(var(--stage-h)*0.03),36px)] select-none font-bold tabular-nums" data-testid="quick-race-screen">
      {children}
      <header className={cn(
        "flex items-center w-full mx-auto shrink-0 h-14 sm:h-16 gap-2 sm:gap-4",
        desktop ? "max-w-[53rem]" : "portrait:max-w-md sm:portrait:max-w-xl",
      )}>
        <h1 className="flex items-center gap-2 sm:gap-4 uppercase whitespace-nowrap text-[10px] min-[360px]:text-xs sm:text-base tracking-wide">
          <span className="-skew-x-12">Quick Race</span>
          <span className="h-[1em] w-1 -skew-x-12 bg-red-500" aria-hidden="true" />
          <span className="text-flash-ink/65">{circuit}</span>
        </h1>
        <span data-testid="hud-clock" className="ml-auto font-mono text-xs min-[360px]:text-sm sm:text-xl">{clock}</span>
        <button
          type="button"
          aria-label="Pause"
          onClick={onPause}
          className="grid place-items-center size-11 -mr-3 shrink-0 rounded-xl web-hover-glass"
          data-testid="button-pause"
        >
          <Pause className="size-5 sm:size-6" />
        </button>
      </header>

      <div className={cn(
        "flex flex-1 min-h-0 w-full mx-auto flex-col gap-4",
        desktop ? "max-w-[53rem] gap-6" : "portrait:max-w-md sm:portrait:max-w-xl landscape:flex-row landscape:gap-6",
      )}>
        <div className="min-h-0 min-w-0 flex-1 flex flex-col">
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center [container-type:size]" data-testid="question-pane">
            <div
              className="text-[min(12rem,36cqh,21cqw)] leading-none whitespace-nowrap tracking-tight"
              data-testid={desktop ? "desktop-question" : "display-question"}
            >
              {question}
            </div>
            <div
              className={cn(
                "mt-[min(2.5rem,8cqh)] min-w-[2em] h-[1.14em] text-center text-[min(8rem,26cqh,16cqw)] leading-none border-b-[0.055em]",
                radio ? "flashcard-radio text-radio border-current"
                  : feedback === "incorrect" ? "text-flash-red border-current"
                  : purple ? "text-flash-purple border-current"
                  : feedback === "correct" ? "text-flash-green border-current" : "border-flash-ink/35",
              )}
              data-testid="display-answer"
            >
              {radio ? <RadioDigits {...radio} /> : answer}
            </div>
          </div>

          <div className="shrink-0 flex flex-col gap-1.5 sm:gap-2 uppercase px-0.5" data-testid="sector-progress-grid">
            <div className="flex items-center justify-between h-7 sm:h-8 text-xs sm:text-sm tracking-widest">
              <span role="status" className={cn(
                finalLap ? "bg-red-600 text-white -skew-x-12 px-3 py-1 text-sm sm:text-base"
                  : closing ? "text-flash-red" : "text-flash-ink/70",
              )}>
                {finalLap ? "Final lap" : `Lap ${lap} / ${raceLength}`}
              </span>
              {mistakes > 0 && <span className="text-flash-red">Warnings: {mistakes}</span>}
            </div>
            <SectorRow label="You" results={player} length={raceLength} missed={currentSectorRed} />
            <SectorRow label="Bot" results={bot} length={raceLength} />
          </div>
        </div>
        <div className={cn("shrink-0", !desktop && "landscape:w-[46%] landscape:self-center")}>
          {keypad}
        </div>
      </div>
    </div>
  );
}
