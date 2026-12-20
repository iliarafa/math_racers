import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useGameState } from "@/lib/gameLogic";
import { TrendingUp, Volume2, VolumeX, Flag, Trophy, ClipboardList, RotateCcw, ChevronLeft, Award, Radio } from "lucide-react";
import { DriverSwitcher } from "@/components/DriverSwitcher";
import { DRIVER_PROFILES } from "@/lib/driverProfiles";
import { usePurchase } from "@/hooks/use-purchase";
import { isNativePlatform } from "@/lib/purchases";
import garageSound from "@/assets/garsound.m4a";
import garageBackground from "@assets/garage_background.mp4";

export default function Garage() {
  const { state, activeProfile, toggleSound, toggleTeamRadio, resetAllData } = useGameState();
  const profileLabel = activeProfile === 'pro' ? 'Pro · Adult' : DRIVER_PROFILES.junior.defaultLabel;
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
    <div className="h-[var(--stage-h)] flex flex-col relative overflow-hidden" style={{ backgroundColor: '#000000', fontFamily: 'Oxanium, sans-serif' }}>
      {/* Background Video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 w-full h-full object-cover opacity-30 scale-150"
      >
        <source src={garageBackground} type="video/mp4" />
      </video>

      {/* Header */}
      <div className="flex items-center px-4 relative z-10" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: '8px' }}>
        <Link href="/hub">
          <button className="flex items-center justify-center w-10 h-10 text-white/60 hover:text-white transition-colors">
            <ChevronLeft size={24} />
          </button>
        </Link>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-6 md:px-10 relative z-10" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="max-w-2xl md:max-w-4xl mx-auto menu-frame">

          <h1 className="text-4xl md:text-5xl font-bold tracking-widest uppercase text-white mb-5 text-center">Garage</h1>

          <div className="flex flex-col gap-6">

            {/* Driver Profile Switcher */}
            <div className="rounded-xl border border-white/10 bg-white/[0.07] backdrop-blur-sm p-4 flex flex-col items-center gap-2.5 text-center">
              <span className="text-[10px] uppercase tracking-[0.24em] text-white/45">Driver Profile</span>
              <DriverSwitcher />
              <span className="text-xs text-white/55">
                {DRIVER_PROFILES[activeProfile].tagline} · separate trophies, streaks &amp; mastery
              </span>
            </div>

            {/* Navigation grid */}
            <div className="grid grid-cols-3 gap-2">
              <div
                onClick={toggleSound}
                className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass"
                data-testid="button-sound"
              >
                {state.soundEnabled ? (
                  <Volume2 className="w-10 h-10 text-green-500" />
                ) : (
                  <VolumeX className="w-10 h-10 text-white" />
                )}
                <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Sound</span>
              </div>
              <Link href="/trophies">
                <div className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass relative" data-testid="button-trophies">
                  <Award className="w-10 h-10 text-[#ffcc00]" />
                  <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Trophies</span>
                  {state.unseenRewards.length > 0 && (
                    <span
                      className="absolute top-2 right-2 rounded-full bg-[#ffcc00] text-black text-[10px] font-bold px-1.5 py-0.5"
                      data-testid="trophies-new-count"
                    >
                      {state.unseenRewards.length}
                    </span>
                  )}
                </div>
              </Link>
              <Link href="/racer-log">
                <div className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass" data-testid="button-racer-log">
                  <ClipboardList className="w-10 h-10 text-white" />
                  <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Racer Log</span>
                </div>
              </Link>
              <Link href="/leaderboard">
                <div className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass" data-testid="button-leaderboard">
                  <Trophy className="w-10 h-10 text-white" />
                  <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Leaderboard</span>
                </div>
              </Link>
              <Link href="/regulations">
                <div className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass" data-testid="button-regulations">
                  <Flag className="w-10 h-10 text-white" />
                  <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Regulations</span>
                </div>
              </Link>
              <Link href="/strategy">
                <div className="rounded-xl bg-white/10 backdrop-blur-sm p-4 flex flex-col items-center gap-3 cursor-pointer active:scale-[0.97] transition-all web-hover-glass" data-testid="button-strategy-guide">
                  <TrendingUp className="w-10 h-10 text-white" />
                  <span className="text-xs uppercase tracking-widest text-white/70 text-center leading-tight">Strategy</span>
                </div>
              </Link>
              {/* Team radio switch (lib/answerReveal.ts): a full row under the tiles */}
              <button
                type="button"
                role="switch"
                aria-checked={state.teamRadioEnabled}
                aria-label="Team Radio"
                aria-describedby="team-radio-hint"
                onClick={toggleTeamRadio}
                className="col-span-3 rounded-xl bg-white/10 backdrop-blur-sm p-4 flex items-center gap-3 text-left cursor-pointer active:scale-[0.97] transition-all web-hover-glass"
                data-testid="button-team-radio"
              >
                <Radio className={`w-8 h-8 shrink-0 ${state.teamRadioEnabled ? 'text-radio' : 'text-white/40'}`} />
                <span className="flex-1 flex flex-col gap-1">
                  <span className="text-xs uppercase tracking-widest text-white/70 leading-tight">Team Radio</span>
                  <span id="team-radio-hint" className="text-xs text-white/50 leading-snug">Shows the answer after a second miss, or on a red flashcard</span>
                </span>
                {/* Fixed width, so the line beside it doesn't re-wrap between On and Off */}
                <span className={`w-10 shrink-0 text-right text-xs uppercase tracking-widest ${state.teamRadioEnabled ? 'text-white' : 'text-white/40'}`}>
                  {state.teamRadioEnabled ? 'On' : 'Off'}
                </span>
              </button>
            </div>

            {/* Reset lives under the grid as plain text so a stray tap on a tile can't wipe progress. */}
            <button
              type="button"
              onClick={handleRetireCar}
              className="self-center flex items-center gap-2 text-xs text-white/40 hover:text-white/60 transition-colors uppercase tracking-widest"
              data-testid="button-retire"
            >
              <RotateCcw className="w-4 h-4" /> Reset {profileLabel} progress
            </button>

            {isNativePlatform() && (
              <div className="flex flex-col items-center gap-3">
                <button
                  onClick={async () => {
                    setRestoreMessage(null);
                    const success = await restore();
                    setRestoreMessage(success ? 'Purchases restored!' : 'No purchases found.');
                    setTimeout(() => setRestoreMessage(null), 3000);
                  }}
                  className="text-xs text-white/40 hover:text-white/60 transition-colors uppercase tracking-widest"
                >
                  Restore Purchases
                </button>
                {restoreMessage && (
                  <span className="text-xs text-gray-500">{restoreMessage}</span>
                )}
              </div>
            )}

            <p className="text-center text-[10px] uppercase tracking-widest text-white/25" data-testid="app-version">
              Math Racer v{__APP_VERSION__}
            </p>

          </div>

        </div>
      </div>
    </div>
  );
}
