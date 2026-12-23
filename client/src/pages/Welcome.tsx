import { Link } from "wouter";
import { CirclePlay } from "lucide-react";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { StartFlag } from "@/components/StartFlag";
import { useGameState } from "@/lib/gameLogic";
import { CURRENT_SEASON } from "@/lib/seasonCalendar";
import { playCarouselClick } from "@/lib/uiSound";
import heroImage from "@assets/hero_tight_post.png";
import logoWhiteImage from "@assets/logo-white.svg";
import "./Welcome.css";

export default function Welcome() {
  const { state, toggleSound } = useGameState();
  function click() {
    if (state.soundEnabled) playCarouselClick();
  }

  return (
    <main className="welcome bg-school-navy text-white text-center select-none">
      <div className="welcome-panel">
        <header className="flex items-center justify-between shrink-0">
          <p className="welcome-label flex items-center gap-2.5">
            <span className="flex gap-[3px] -skew-x-[20deg]" aria-hidden>
              <span className="h-3 w-[5px] bg-[#fb2735] opacity-30" />
              <span className="h-3 w-[5px] bg-[#fb2735] opacity-65" />
              <span className="h-3 w-[5px] bg-[#fb2735]" />
            </span>
            {CURRENT_SEASON} Season
          </p>
          <MenuSoundButton inline enabled={state.soundEnabled} onToggle={toggleSound} />
        </header>

        <div className="welcome-hero">
          <h1><img src={logoWhiteImage} alt="Math Racer" data-testid="img-logo" /></h1>
          <img src={heroImage} alt="" className="welcome-car" data-testid="img-hero" />
          <p>Solve the maths. Win the race.</p>
        </div>
        <footer className="welcome-actions">
          <Link href="/hub" onClick={click} className="welcome-primary web-hover-darken active:scale-[.985]" data-testid="button-start">
            <StartFlag /> Enter Paddock
          </Link>
          <Link href="/first-lap" onClick={click} className="welcome-secondary web-hover-text" data-testid="link-first-lap">
            <CirclePlay size={16} aria-hidden /> Try a lap
          </Link>
        </footer>
      </div>
    </main>
  );
}
