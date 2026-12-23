import { useEffect, useEffectEvent, type Dispatch, type SetStateAction } from "react";
import { Check, Delete } from "lucide-react";
import { KeyStrip } from "@/components/desktop/KeyStrip";
import { useKeyEcho } from "@/hooks/use-key-echo";
import { keyForEvent, powerKeyForEvent, type KeyStripKey } from "@/lib/keyStrip";
import { cn } from "@/lib/utils";
import { playKeypadClick } from "@/lib/raceSounds";
import { PowerUpControls, type PowerUps } from "./PowerUpControls";

export interface RaceKeypadProps {
  desktop: boolean;
  soundEnabled: boolean;
  answer: string;
  setAnswer: Dispatch<SetStateAction<string>>;
  onSubmit: () => void;
  /** Menu, flag or other overlay has control. */
  disabled?: boolean;
  /** Grading or Team Radio hold: leave the keys visible but ignore input. */
  locked?: boolean;
  powerUps?: PowerUps;
}

const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "Backspace", "0", "Enter"] as const;

export function RaceKeypad({ desktop, soundEnabled, answer, setAnswer, onSubmit, disabled, locked, powerUps }: RaceKeypadProps) {
  const echo = useKeyEcho(desktop && !disabled);
  const live = !disabled && !locked;
  const handleKey = (key: KeyStripKey, physical = false) => {
    if (!live) return;
    if (key === "Enter") {
      if (answer) onSubmit();
      return;
    }
    if (!physical && soundEnabled) playKeypadClick();
    setAnswer(prev => key === "Backspace" ? prev.slice(0, -1) : prev + key);
  };

  // The key echo can rerender this component during the very same keydown.
  // Keep one listener mounted, reading the latest controls and answer.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!live) return;
    const key = keyForEvent(event.key);
    const power = powerKeyForEvent(event.key);
    if (key) {
      event.preventDefault();
      handleKey(key, true);
    } else if (power && powerUps) {
      event.preventDefault();
      if (!powerUps[power].disabled) powerUps[power].onActivate();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="flex flex-col gap-2" inert={disabled}>
      {powerUps && <PowerUpControls powerUps={powerUps} echo={desktop ? echo : undefined} />}
      {desktop ? (
        <KeyStrip onKey={handleKey} pressedKey={echo.key} pressSeq={echo.seq}
          disabled={!live} submitDisabled={!answer} />
      ) : (
        <div className={cn("race-number-pad grid grid-cols-3 gap-2", powerUps && "with-power-ups")}>
          {keys.map(key => {
            const submit = key === "Enter";
            const remove = key === "Backspace";
            return (
              <button
                key={key}
                type="button"
                aria-label={key}
                disabled={disabled || (submit && (!live || !answer))}
                onPointerDown={submit ? undefined : event => {
                  event.preventDefault();
                  handleKey(key);
                }}
                onClick={event => { if (submit || event.detail === 0) handleKey(key); }}
                className={cn(
                  "grid place-items-center rounded-xl font-bold text-2xl sm:text-3xl h-[clamp(44px,8dvh,80px)] transition-colors active:scale-95 touch-manipulation",
                  submit ? "race-submit bg-green-600 text-white disabled:bg-flash-ink/10 disabled:text-flash-ink/40 web-hover-brighten"
                    : "bg-flash-ink/10 text-flash-ink web-hover-glass",
                )}
                data-testid={`keypad-${submit ? "submit" : remove ? "delete" : key}`}
              >
                {submit ? <Check className="size-6 sm:size-8" /> : remove ? <Delete className="size-6 sm:size-8" /> : key}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
