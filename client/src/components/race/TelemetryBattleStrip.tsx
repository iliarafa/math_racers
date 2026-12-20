import { cn } from "@/lib/utils";

interface TelemetryBattleStripProps {
  playerProgress: number;
  botProgress: number;
  raceLength: number;
  circuitName: string;
  overtakeActive?: boolean;
  aeroActive?: boolean;
  isPro?: boolean;
  className?: string;
}

/**
 * Compact F1 broadcast telemetry strip showing real-time battle position (P1 / P2),
 * sector gap to rival, and active power-up state along a track-progress rail.
 */
export function TelemetryBattleStrip({
  playerProgress,
  botProgress,
  raceLength,
  circuitName,
  overtakeActive = false,
  aeroActive = false,
  isPro = false,
  className,
}: TelemetryBattleStripProps) {
  const safeLen = Math.max(1, raceLength);
  const playerPct = Math.min(100, Math.max(0, (playerProgress / safeLen) * 100));
  const botPct = Math.min(100, Math.max(0, (botProgress / safeLen) * 100));
  const diff = playerProgress - botProgress;
  const ahead = diff >= 0;
  const gapLabel =
    diff === 0
      ? 'LEVEL'
      : diff > 0
        ? `+${diff} ${diff === 1 ? 'LAP' : 'LAPS'}`
        : `${diff} ${Math.abs(diff) === 1 ? 'LAP' : 'LAPS'}`;

  return (
    <div
      className={cn(
        "w-full rounded-xl border border-zinc-200/90 bg-zinc-950/95 px-3 py-2 text-white shadow-sm",
        overtakeActive && "border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.3)]",
        aeroActive && !overtakeActive && "border-sky-400/80 shadow-[0_0_16px_rgba(56,189,248,0.3)]",
        className,
      )}
      style={{ fontFamily: 'Oxanium, sans-serif' }}
      data-testid="telemetry-battle-strip"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.16em]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={cn(
              "inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[9px] font-bold",
              ahead ? "bg-emerald-500 text-black" : "bg-red-600 text-white",
            )}
          >
            {ahead ? 'P1' : 'P2'}
          </span>
          <span className="truncate text-white/75">{circuitName}</span>
          {isPro && (
            <span className="rounded bg-amber-500/20 border border-amber-400/50 px-1.5 py-0.5 text-[8px] text-amber-300">
              PRO
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {overtakeActive && (
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[8px] text-black tracking-wider">
              OVERTAKE
            </span>
          )}
          {aeroActive && (
            <span className="rounded bg-sky-400 px-1.5 py-0.5 text-[8px] text-black tracking-wider">
              AERO
            </span>
          )}
          <span className={cn("font-mono text-[10px]", ahead ? "text-emerald-400" : "text-red-400")}>
            {gapLabel}
          </span>
        </div>
      </div>

      {/* Dual progress rail: Bot (zinc/red dot) + Player (white/red telemetry dot) */}
      <div className="relative mt-2 h-2 rounded-full bg-white/10 overflow-visible">
        {/* Track fill behind player */}
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
          style={{
            width: `${playerPct}%`,
            background: overtakeActive
              ? 'linear-gradient(90deg, #f59e0b 0%, #fde047 100%)'
              : aeroActive
                ? 'linear-gradient(90deg, #0284c7 0%, #38bdf8 100%)'
                : 'linear-gradient(90deg, #e10600 0%, #ff4d4d 100%)',
          }}
        />
        {/* Checkered finish pip */}
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-3 rounded-full bg-white/60" />
        {/* Rival marker */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-white/80 bg-zinc-500 transition-all duration-300"
          style={{ left: `${botPct}%` }}
          title="Rival"
        />
        {/* Player marker */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-white bg-[#e10600] shadow-[0_0_8px_rgba(225,6,0,0.9)] transition-all duration-300"
          style={{ left: `${playerPct}%` }}
          title="You"
        />
      </div>
    </div>
  );
}
