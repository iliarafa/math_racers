import { useEffect } from "react";
import { useLocation } from "wouter";
import { RaceNotice } from "./RaceNotice";
import { BadgeEmblemSvg } from "./TrophyArtwork";
import { BADGE_SUPERLICENCE } from "@/lib/trophies";
import confetti from "canvas-confetti";
import { markSuperlicenceCelebrated } from "@/lib/drivingSchoolLicence";

interface SuperlicenceSplashProps {
  /** Called when the player chooses to stay (secondary button). The splash marks itself seen. */
  onClose: () => void;
  /** Secondary button label — "Back to Paddock" on the Hub, "See race result" on Lane Racer. */
  secondaryLabel?: string;
}

/**
 * One-time celebration shown the moment Driving School is complete. The Superlicence unlocks
 * nothing — every mode is already open — it is the school's trophy, and it lands as a badge in
 * the cabinet. Shown from the Lane Racer result (the licence path's last sector) and, as a
 * fallback for out-of-order completion, on the next Hub visit. `markSuperlicenceCelebrated`
 * keeps it to once.
 */
export function SuperlicenceSplash({ onClose, secondaryLabel = "Back to Paddock" }: SuperlicenceSplashProps) {
  const [, setLocation] = useLocation();

  useEffect(() => {
    markSuperlicenceCelebrated();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const burst = (x: number, angle: number) =>
      confetti({
        particleCount: 90,
        spread: 65,
        startVelocity: 48,
        angle,
        origin: { x, y: 0.75 },
        colors: ["#ffcc00", "#ffffff", "#e10600", "#a855f7"],
        zIndex: 90,
      });
    burst(0.15, 60);
    burst(0.85, 120);
    const again = window.setTimeout(() => {
      burst(0.3, 75);
      burst(0.7, 105);
    }, 500);
    return () => window.clearTimeout(again);
  }, []);

  return (
    <RaceNotice variant="award" testId="superlicence-splash"
      label="Driving School · Graduated"
      title={<><BadgeEmblemSvg id={BADGE_SUPERLICENCE} glyph="SL" earned />Superlicence</>}
      actions={<>
        <button type="button" onClick={() => setLocation("/trophies")} className="notice-primary" data-testid="superlicence-go-trophies">
          View Superlicence
        </button>
        <button type="button" onClick={onClose} className="notice-secondary" data-testid="superlicence-secondary">
          {secondaryLabel}
        </button>
      </>}>
      <p>You cleared all three sectors. Your Superlicence is in the trophy cabinet.</p>
    </RaceNotice>
  );
}
