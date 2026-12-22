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
      className={compact
        ? "inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-white/[0.07] p-0.5 backdrop-blur-md"
        : "flex gap-1 rounded-[13px] bg-[#1b2536] p-1"}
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
              "font-bold uppercase transition-colors cursor-pointer",
              compact
                ? "rounded-full min-h-9 px-4 text-[11px] tracking-[0.16em]"
                : "rounded-[10px] min-h-11 flex-1 text-sm tracking-wide",
              !active && "text-white/70 web-hover-text",
              active && (compact ? "shadow-sm" : "bg-school-yellow text-school-ink"),
            )}
            style={
              compact && active
                ? {
                    backgroundColor: profile.accentColor,
                    color: profile.id === 'pro' ? '#141216' : '#ffffff',
                  }
                : undefined
            }
            data-testid={`driver-profile-${profile.id}`}
          >
            {profile.defaultLabel}
          </button>
        );
      })}
    </div>
  );
}
