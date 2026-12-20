import { useGameState } from "@/lib/gameLogic";
import { DRIVER_PROFILES, PROFILE_LIST, type ProfileId } from "@/lib/driverProfiles";
import { playCarouselClick } from "@/lib/uiSound";
import { cn } from "@/lib/utils";

/**
 * One-tap Driver Profile Switcher (`Junior` vs `Pro Adult`).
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
      className={cn(
        "inline-flex items-center rounded-full border border-white/15 bg-white/[0.07] p-0.5 backdrop-blur-md",
        compact ? "gap-0.5" : "gap-1 p-1",
      )}
      role="tablist"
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
            role="tab"
            aria-selected={active}
            onClick={() => handleSelect(profile.id)}
            className={cn(
              "rounded-full font-bold uppercase tracking-[0.16em] transition-all cursor-pointer",
              compact ? "px-3 py-1 text-[10px]" : "px-4 py-1.5 text-xs",
              active
                ? "text-white shadow-sm"
                : "text-white/50 hover:text-white/85",
            )}
            style={
              active
                ? {
                    backgroundColor: profile.accentColor,
                    color: profile.id === 'pro' ? '#141216' : '#ffffff',
                  }
                : undefined
            }
            data-testid={`driver-profile-${profile.id}`}
          >
            {profile.id === 'pro' ? 'Pro · Adult' : DRIVER_PROFILES.junior.defaultLabel}
          </button>
        );
      })}
    </div>
  );
}
