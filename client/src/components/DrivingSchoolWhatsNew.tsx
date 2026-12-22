import { useEffect, useState } from "react";
import { RaceNotice } from "./RaceNotice";
import { LANE_RACER_NAME } from "@/lib/modeNames";
import { REACTION_LICENCE_MS, getLicenceStatus } from "@/lib/drivingSchoolLicence";
import { createPortal } from "react-dom";
import { playCarouselClick } from "@/lib/uiSound";

export const DRIVING_SCHOOL_WHATS_NEW_KEY = "drivingSchoolWhatsNew.v1";

function shouldForceShow(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("whatsnew") === "1";
  } catch {
    return false;
  }
}

function hasSeenNotice(): boolean {
  try {
    return localStorage.getItem(DRIVING_SCHOOL_WHATS_NEW_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(DRIVING_SCHOOL_WHATS_NEW_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function DrivingSchoolWhatsNew({
  soundEnabled,
  onOpenSchool,
}: {
  soundEnabled: boolean;
  onOpenSchool: () => void;
}) {
  const [open, setOpen] = useState(() =>
    shouldForceShow() || (!hasSeenNotice() && !getLicenceStatus().complete),
  );

  useEffect(() => {
    if (shouldForceShow()) setOpen(true);
  }, []);

  if (!open) return null;

  const dismiss = () => {
    if (soundEnabled) playCarouselClick();
    markSeen();
    setOpen(false);
  };

  return createPortal(
    <RaceNotice variant="panel" testId="driving-school-whats-new" label="Driving School"
      title="Superlicence" actions={<>
        <button type="button" className="notice-primary" data-testid="button-whats-new-school"
          onClick={() => { dismiss(); onOpenSchool(); }}>
          Open Driving School
        </button>
        <button type="button" className="notice-secondary" data-testid="button-whats-new-dismiss" onClick={dismiss}>
          Got it
        </button>
      </>}>
      <p>Complete three sectors to earn your badge. You can race at any time.</p>
      <dl className="mt-5 grid gap-3 text-left text-[clamp(13px,4.5cqw,16px)]">
        {[
          ["Flashcards", "Clear all 10 stages"],
          ["Reaction Test", "Under " + (REACTION_LICENCE_MS / 1000).toFixed(2) + "s"],
          [LANE_RACER_NAME, "Beat the instructor"],
        ].map(([name, goal]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-2">
            <dt className="font-bold">{name}</dt>
            <dd className="text-[#c5cede]">{goal}</dd>
          </div>
        ))}
      </dl>
    </RaceNotice>,
    document.body,
  );
}
