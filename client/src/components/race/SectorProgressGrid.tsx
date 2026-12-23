import { memo } from "react";
import { LockKeyhole } from "lucide-react";
import { livePositions, type RaceMode, type Sector } from "@/lib/raceHud";
import type { SectorColor } from "@/lib/raceReport";
import { cn } from "@/lib/utils";

export interface Duel {
  playerName: string;
  opponentName: string;
  progress: number;
  mistakes: number;
  colors: readonly string[];
  advanceOnMiss: boolean;
  status?: string;
  opponentDnf?: boolean;
}

export interface ProgressProps {
  mode: RaceMode;
  raceLength: number;
  player: readonly Sector[];
  bot?: readonly Sector[];
  duel?: Duel;
  currentSectorRed: boolean;
  mistakes: number;
  level?: string;
  lockedLevel?: boolean;
  penalty?: string | null;
}

const sectorColors: Record<SectorColor, string> = {
  purple: "bg-flash-purple",
  green: "bg-flash-green",
  yellow: "bg-yellow-500",
  red: "bg-flash-red",
};

export function LapLabel({ lap, length, flashing }: { lap: number; length: number; flashing?: boolean }) {
  const final = lap === length;
  return (
    <span role="status" className={cn(
      "whitespace-nowrap uppercase tracking-widest",
      final ? "bg-red-600 text-white -skew-x-12 px-3 py-1 text-sm sm:text-base"
        : flashing ? "text-white" : lap >= length - 2 ? "text-flash-red" : "text-flash-ink/70",
    )}>
      {final ? "Final lap" : `Lap ${lap} / ${length}`}
    </span>
  );
}

// Rows rerender when a rival takes a purple sector, but not on clock ticks.
const SectorRow = memo(function SectorRow({ name, position, colors, completed, length, columns, rival, missed }: {
  name?: string;
  position?: string;
  colors: readonly Sector[] | readonly string[];
  completed: number;
  length: number;
  columns: number;
  rival?: boolean;
  missed?: boolean;
}) {
  const compact = length > columns;
  const dense = columns >= 50;
  return (
    <div className="sector-row flex items-center gap-2 sm:gap-4" role="img"
      aria-label={`${name ?? "You"}${position ? ` ${position}` : ""}: ${completed} of ${length} laps completed`}>
      {name && (
        <span className={cn("flex gap-1 text-[11px] sm:text-sm tracking-wide", position ? "w-[32%] max-w-48" : "w-8 sm:w-10", rival && "text-flash-ink/65")}>
          {position && <span className={cn("w-7 shrink-0", position === "DNF" ? "text-flash-red" : "text-flash-purple")}>{position}</span>}
          <span title={name} className="truncate">{name}</span>
        </span>
      )}
      <div className={cn("flex-1 grid", dense ? "gap-px" : "gap-0.5 sm:gap-1")}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length }, (_, i) => {
          const entry = colors[i];
          const color = typeof entry === "string" ? entry : entry?.sectorColor;
          const current = i === completed && !rival;
          return (
            <span key={i} className={cn(
              "-skew-x-12", dense ? "rounded-[1px]" : "rounded-[2px] sm:rounded-sm",
              compact ? "h-[clamp(7px,calc(var(--stage-h)*0.015),16px)]" : "h-[clamp(12px,calc(var(--stage-h)*0.022),24px)]",
              i < completed ? (sectorColors[color as SectorColor] ?? sectorColors.yellow)
                : current && missed ? "bg-flash-red"
                : current ? "inset-ring-2 inset-ring-flash-ink/60" : "bg-flash-ink/10",
            )} />
          );
        })}
      </div>
    </div>
  );
});

export function SectorProgressGrid({
  mode, lap, raceLength, player, bot, duel, currentSectorRed, mistakes, level, lockedLevel, penalty,
}: ProgressProps & { lap: number }) {
  const positions = duel && (duel.opponentDnf ? ["P1", "DNF"] : livePositions(player.length, mistakes, duel.progress, duel.mistakes));
  const versusBot = mode === "daily" || mode === "quick-race";
  const columns = mode === "free-practice" ? raceLength : versusBot || duel ? Math.min(raceLength, 20) : 10;
  return (
    <div className="shrink-0 flex flex-col gap-1.5 sm:gap-2 uppercase px-0.5" data-testid="sector-progress-grid">
      <div className="sector-caption flex items-center justify-between h-7 sm:h-8 text-[10px] min-[360px]:text-xs sm:text-sm tracking-wide">
        <LapLabel lap={lap} length={raceLength} />
        {level && !penalty && (
          <span className={cn("flex items-center gap-1", level === "ALL PURPLE" && "text-flash-purple")} data-testid="race-level">
            {lockedLevel && <LockKeyhole className="size-3" aria-label="Locked" />}
            {level}
          </span>
        )}
        {mistakes > 0 && (
          <span className="text-flash-red whitespace-nowrap" role="status">
            {penalty ? `${penalty} · ` : ""}{versusBot ? "Warnings" : "Limits"}: {mistakes}
          </span>
        )}
      </div>
      <SectorRow name={duel?.playerName ?? (versusBot ? "You" : undefined)} position={positions?.[0]}
        colors={player} completed={player.length} length={raceLength} columns={columns} missed={currentSectorRed} />
      {versusBot && bot && (
        <SectorRow name="Bot" colors={bot} completed={bot.length} length={raceLength} columns={columns} rival />
      )}
      {duel && (
        <SectorRow name={duel.opponentName} position={positions?.[1]} colors={duel.colors}
          completed={duel.progress} length={raceLength} columns={columns} rival />
      )}
    </div>
  );
}
