import { useEffect, type KeyboardEvent } from "react";
import { useLocation } from "wouter";
import { RaceNotice } from "./RaceNotice";
import { TrophyCupSvg } from "./TrophyArtwork";
import confetti from "canvas-confetti";
import type { TrophyTier, TrophyUpgrade } from "@/lib/trophies";
import { TIER_COLORS } from "@/components/RewardStrip";
import { useStrayTapGuard } from "@/hooks/use-stray-tap-guard";
import { heldPress } from "@/lib/raceReport";

interface TrophySplashProps {
  tier: TrophyTier;
  status: Exclude<TrophyUpgrade['status'], 'unchanged'>;
  /** Circuit name as shown on the card, e.g. 'BAKU'. */
  name: string;
  round: number;
  /** Called when the player chooses to see the race result instead. */
  onClose: () => void;
}

const TIER_BLURB: Record<TrophyTier, string> = {
  bronze: 'You finished the Grand Prix.',
  silver: 'You beat the bot on Race Day.',
  gold: 'You took pole position and won the race.',
};

/** A held Enter or Space auto-repeats onto the focused button; only a fresh press counts. */
const ignoreHeldPress = (event: KeyboardEvent<HTMLButtonElement>) => {
  if (heldPress(event.key, event.repeat)) event.preventDefault();
};

/**
 * Celebration shown from the Race Day finish screen when the weekend trophy is
 * new or upgraded. Same visual language as SuperlicenceSplash. It can open on the
 * tap that skips the finish moment, so its buttons ignore clicks for the report's
 * buttonGuardMs; "See race result" takes focus, so Enter continues on desktop.
 */
export function TrophySplash({ tier, status, name, round, onClose }: TrophySplashProps) {
  const [, setLocation] = useLocation();
  const color = TIER_COLORS[tier];
  const armed = useStrayTapGuard();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const burst = (x: number, angle: number) =>
      confetti({
        particleCount: 90,
        spread: 65,
        startVelocity: 48,
        angle,
        origin: { x, y: 0.75 },
        colors: [color, "#ffffff", "#e10600"],
        zIndex: 90,
      });
    burst(0.15, 60);
    burst(0.85, 120);
    const again = window.setTimeout(() => {
      burst(0.3, 75);
      burst(0.7, 105);
    }, 500);
    return () => window.clearTimeout(again);
  }, [color]);

  return (
    <RaceNotice variant="award" testId="trophy-splash" label={<>Round {round} · {name}</>}
      title={<><TrophyCupSvg tier={tier} showcase /><span style={{ color }}>{tier}</span></>}
      actions={<>
        <button type="button" className="notice-primary" data-testid="trophy-go-cabinet"
          onClick={() => { if (armed()) setLocation("/trophies"); }} onKeyDown={ignoreHeldPress}>
          Open the cabinet
        </button>
        <button type="button" className="notice-secondary" data-testid="trophy-secondary" autoFocus
          onClick={() => { if (armed()) onClose(); }} onKeyDown={ignoreHeldPress}>
          See race result
        </button>
      </>}>
      <div className="mt-2 font-bold uppercase tracking-wide">
        {status === 'upgraded' ? 'Trophy upgraded' : 'Trophy earned'}
      </div>
      <p>{TIER_BLURB[tier]}</p>
    </RaceNotice>
  );
}
