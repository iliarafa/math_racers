import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import logo from "@assets/logo-white.svg";
import track from "@assets/driving-school-bg.jpg";
import "./school.css";

interface SchoolProps {
  children: ReactNode;
  solidBackground?: boolean;
  onBack?: () => void;
  backLabel?: string;
}

export function SchoolLayout({ children, solidBackground, onBack, backLabel = "Back to Driving School" }: SchoolProps) {
  return (
    <div className="school flex flex-col relative h-[var(--stage-h)] overflow-hidden text-white"
      style={{ backgroundImage: solidBackground ? "none" : `linear-gradient(#080d17aa, #0b101bf5 60%, #0b101b), url(${track})` }}>
      <header className="relative flex justify-center items-center shrink-0 h-16 [@media(max-height:480px)]:h-11">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label={backLabel} className="absolute left-2 size-11 grid place-items-center" data-testid="button-hub-back">
            <ChevronLeft />
          </button>
        ) : (
          <Link href="/hub?school=1" aria-label={backLabel} className="absolute left-2 size-11 grid place-items-center">
            <ChevronLeft />
          </Link>
        )}
        <Link href="/"><img src={logo} alt="Math Racer" className="h-8 md:h-10 [@media(max-height:480px)]:h-6" /></Link>
      </header>
      {children}
    </div>
  );
}

export function SchoolProgress({ steps, active }: { steps: boolean[]; active?: boolean }) {
  return (
    <div aria-hidden="true" className="flex gap-1 -skew-x-12 mx-0.5">
      {steps.map((done, i) => (
        <span key={i} className={`flex-1 h-1.5 rounded-[1px] ${done ? active ? "bg-school-yellow" : "bg-flash-green" : "bg-white/20"}`} />
      ))}
    </div>
  );
}
