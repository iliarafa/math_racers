import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useGameState } from "@/lib/gameLogic";
import { BookOpen, ChevronLeft, ChevronRight, Flag, Headset, ListOrdered, Route, Trophy, Volume2, VolumeX } from "lucide-react";
import { DriverSwitcher } from "@/components/DriverSwitcher";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { usePurchase } from "@/hooks/use-purchase";
import { useMenuBack } from "@/hooks/use-menu-back";
import { isNativePlatform } from "@/lib/purchases";
import garageSound from "@/assets/garsound.m4a";
import garageBackground from "@assets/garage_background.mp4";

import "./Garage.css";

const destinations = [
  { href: "/trophies", label: "Trophies", icon: Trophy, testId: "button-trophies" },
  { href: "/racer-log", label: "Racer Log", icon: BookOpen, testId: "button-racer-log" },
  { href: "/leaderboard", label: "Leaderboard", icon: ListOrdered, testId: "button-leaderboard" },
  { href: "/regulations", label: "Regulations", icon: Flag, testId: "button-regulations" },
  { href: "/strategy", label: "Strategy", icon: Route, testId: "button-strategy-guide" },
];

const radioHint = "Shows the answer after a second miss, or on a red flashcard";

export default function Garage() {
  const { backLabel, onBack } = useMenuBack();
  const { state, activeProfile, toggleSound, toggleTeamRadio, resetAllData } = useGameState();
  const { defaultLabel: profileLabel, tagline } = DRIVER_PROFILES[activeProfile];
  const SoundIcon = state.soundEnabled ? Volume2 : VolumeX;
  const { restore } = usePurchase();
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(garageSound);
    audio.loop = true;
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (state.soundEnabled) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [state.soundEnabled]);

  const handleRetireCar = () => {
    if (confirm(`Are you sure you want to reset ALL progress for the ${profileLabel} profile?`)) {
      resetAllData();
    }
  };

  return (
    <div className="garage">
      <video className="garage-video" autoPlay loop muted playsInline aria-hidden="true">
        <source src={garageBackground} type="video/mp4" />
      </video>

      <div className="garage-scroll">
        <main className="garage-content menu-frame">
          <header>
            <div className="relative flex h-11 items-center justify-center mb-4">
              <button type="button" onClick={onBack} aria-label={backLabel} data-testid="button-back"
                className="absolute -left-3 size-11 grid place-items-center text-[#c3cede] web-hover-text">
                <ChevronLeft size={23} aria-hidden />
              </button>
              <h1 className="text-3xl font-extrabold uppercase tracking-wide">Garage</h1>
            </div>
            <DriverSwitcher />
            <p className="text-center text-xs text-[#c3cede] mt-2">{tagline}</p>
          </header>

          <nav aria-label="Garage">
            {destinations.map(({ href, label, icon: Icon, testId }) => (
              <Link key={href} href={href} state={{ from: "garage" }} data-testid={testId}
                className="garage-row rounded-xl web-hover-glass active:bg-white/10">
                <Icon size={20} className="text-white" aria-hidden />
                <span className="flex-1">{label}</span>
                {href === "/trophies" && state.unseenRewards.length > 0 && (
                  <span className="text-xs uppercase tracking-wide text-[#56edb3]" data-testid="trophies-new-count">
                    {state.unseenRewards.length} new
                  </span>
                )}
                <ChevronRight size={17} className="text-[#c3cede]" aria-hidden />
              </Link>
            ))}
          </nav>

          <div className="rounded-2xl bg-[#1b2536] px-4">
            <button type="button" role="switch" aria-checked={state.soundEnabled} onClick={toggleSound}
              className="garage-row" data-testid="button-sound">
              <SoundIcon size={20} className="text-[#c3cede]" aria-hidden />
              Sound
              <span className="garage-switch" aria-hidden />
            </button>
            <button type="button" role="switch" aria-checked={state.teamRadioEnabled} onClick={toggleTeamRadio}
              className="garage-row border-t border-white/15" data-testid="button-team-radio"
              aria-describedby="team-radio-hint" title={radioHint}>
              <Headset size={20} className="text-[#c3cede]" aria-hidden />
              Team Radio
              <span className="garage-switch" aria-hidden />
            </button>
            <span id="team-radio-hint" className="sr-only">{radioHint}</span>
          </div>

          <footer className="text-center text-xs text-[#c3cede]">
            <div className="flex justify-center items-center gap-3">
              <button type="button" onClick={handleRetireCar} className="min-h-11 web-hover-text" data-testid="button-retire">
                Reset {profileLabel} progress
              </button>
              <span aria-hidden>·</span>
              <span data-testid="app-version">v{__APP_VERSION__}</span>
            </div>
            {isNativePlatform() && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    setRestoreMessage(null);
                    const success = await restore();
                    setRestoreMessage(success ? 'Purchases restored!' : 'No purchases found.');
                    setTimeout(() => setRestoreMessage(null), 3000);
                  }}
                  className="min-h-11"
                >
                  Restore Purchases
                </button>
                {restoreMessage && <p role="status">{restoreMessage}</p>}
              </>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}
