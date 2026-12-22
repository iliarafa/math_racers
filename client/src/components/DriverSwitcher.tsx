import { useGameState } from "@/lib/gameLogic";
import { PROFILE_LIST, type ProfileId } from "@/lib/driverProfiles";
import { playCarouselClick } from "@/lib/uiSound";
import { cn } from "@/lib/utils";

/**
 * One-tap Driver Profile Switcher (`Junior` vs `Pro`).
 * Each profile has its own isolated GameState, trophies, streak, fact stats and difficulty defaults.
 */
export function DriverSwitcher({ compact = false }: { compact?: boolean }) {
  const { state, activeProfile, switchProfile } = useGameState();

  const handleSelect = (id: ProfileId) => {
    if (id === activeProfile) return;
    if (state.soundEnabled) playCarouselClick();
    switchProfile(id);
  };

  return (
    <div
      className={cn("flex rounded-[13px] bg-[#1b2536]", compact ? "gap-0.5 p-[3px]" : "gap-1 p-1")}
      role="group"
      aria-label="Driver profile"
      data-testid="driver-switcher"
      style={{ fontFamily: 'Oxanium, sans-serif' }}
    >
      {PROFILE_LIST.map((profile) => {
        const active = profile.id === activeProfile;
        return (
          <button
            key={profile.id}
            type="button"
            aria-pressed={active}
            onClick={() => handleSelect(profile.id)}
            className={cn(
              "rounded-[10px] min-h-11 font-bold uppercase tracking-wide transition-colors cursor-pointer",
              compact ? "min-w-[clamp(46px,15vw,60px)] px-2 text-xs" : "flex-1 text-sm",
              active ? "bg-school-yellow text-school-ink" : "text-white/70 web-hover-text",
            )}
            data-testid={`driver-profile-${profile.id}`}
          >
            {profile.defaultLabel}
          </button>
        );
      })}
    </div>
  );
}
