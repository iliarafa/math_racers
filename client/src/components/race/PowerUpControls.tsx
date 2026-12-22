import { cn } from "@/lib/utils";
import type { KeyEcho } from "@/lib/keyStrip";

interface PowerControl {
  active: boolean;
  disabled: boolean;
  onActivate: () => void;
  message?: string | null;
}

export interface PowerUps {
  aero: PowerControl;
  overtake: PowerControl & { energy: number };
}

export function PowerUpControls({ powerUps, echo }: { powerUps: PowerUps; echo?: KeyEcho }) {
  const { overtake } = powerUps;
  const control = (key: keyof PowerUps) => {
    const { disabled, active, onActivate, message } = powerUps[key];
    const aero = key === "aero";
    const lit = echo?.key === key;
    return (
      <button
        type="button"
        data-testid={`button-${key}`}
        aria-label={aero ? "Active Aero" : "Overtake"}
        aria-pressed={active}
        disabled={disabled}
        onPointerDown={e => {
          e.preventDefault();
          if (!disabled) onActivate();
        }}
        onClick={e => { if (e.detail === 0 && !disabled) onActivate(); }}
        className={cn(
          "rounded-xl flex items-center justify-center gap-2 touch-manipulation active:scale-95 transition-colors",
          active ? "bg-green-600 text-white"
            : disabled ? "bg-flash-ink/10 text-flash-ink/50"
            : aero ? "bg-blue-600 text-white" : "bg-flash-green text-flash-page",
        )}
      >
        <span className={cn(message && "text-xs")}>
          {message || (active ? "ON" : aero ? "AERO" : echo ? "OVERTAKE" : "OT")}
        </span>
        {echo && (
          <kbd key={lit ? echo.seq : "idle"} className={cn(
            "grid place-items-center size-6 border border-current/40 rounded text-sm",
            lit && "key-flash",
          )}>{aero ? "−" : "+"}</kbd>
        )}
      </button>
    );
  };
  return (
    <div className="grid grid-cols-3 gap-2 h-[clamp(44px,calc(var(--stage-h)*0.06),56px)] text-sm sm:text-base" data-testid="power-up-controls">
      {control("aero")}
      <div className="relative grid place-items-center overflow-hidden rounded-xl bg-flash-ink/10 text-flash-ink">
        <div className="absolute inset-y-0 left-0 bg-flash-green/30 transition-[width] duration-100"
          style={{ width: `${overtake.energy}%` }} />
        <span className="relative">{overtake.energy}%</span>
      </div>
      {control("overtake")}
    </div>
  );
}
