import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Flag, GraduationCap, Map as MapIcon, Timer, Trophy, Wrench, Zap, createLucideIcon, type LucideIcon } from "lucide-react";
import { LANE_RACER_NAME } from "@/lib/modeNames";
import { useGameState, RACE_LENGTH } from "@/lib/gameLogic";
import { playCarouselClick } from "@/lib/uiSound";
import { useFeaturedWeekend } from "@/hooks/use-featured-weekend";
import { CURRENT_ROUND, CURRENT_SEASON } from "@/lib/seasonCalendar";
import { weekendForRound } from "@/lib/grandPrixWeekends";
import { dailyChallengeForDate } from "@/lib/dailyChallenge";
import { localDayString } from "@/lib/dailyStreak";
import { computeChampionship } from "@/lib/championship";
import { getLicenceStatus, REACTION_LICENCE_MS, shouldCelebrateSuperlicence } from "@/lib/drivingSchoolLicence";
import { SuperlicenceSplash } from "@/components/SuperlicenceSplash";
import { DrivingSchoolWhatsNew } from "@/components/DrivingSchoolWhatsNew";
import { DriverSwitcher } from "@/components/DriverSwitcher";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import logoWhiteImage from "@assets/logo-white.svg";
import { SchoolLayout, SchoolProgress } from "@/components/SchoolLayout";
import { DRIVING_SCHOOL_STAGES, loadHighestClearedStage } from "@/lib/drivingSchool";

import "./Hub.css";

interface HubRowProps {
  href?: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  testId: string;
  soundEnabled: boolean;
  onClick?: () => void;
}

function HubRow({ href, icon: Icon, title, subtitle, badge, testId, soundEnabled, onClick }: HubRowProps) {
  const props = {
    onClick: () => {
      if (soundEnabled) playCarouselClick();
      onClick?.();
    },
    className: "paddock-row rounded-xl web-hover-glass active:bg-white/10",
    'data-testid': testId,
  };
  const content = (
    <>
      <Icon size={21} className="text-school-yellow shrink-0" aria-hidden />
      <span className="flex-1">
        {title}
        {subtitle && <span className="block text-xs font-semibold text-[#c3cede] mt-1">{subtitle}</span>}
      </span>
      {badge && <span className="paddock-badge">{badge}</span>}
      <ChevronRight size={18} className="text-[#c3cede] shrink-0" aria-hidden />
    </>
  );
  return href
    ? <Link href={href} {...props}>{content}</Link>
    : <button type="button" {...props}>{content}</button>;
}

type HubView = 'paddock' | 'season' | 'school';

const Cockpit = createLucideIcon('Cockpit', [
  ['rect', { x: '2', y: '4', width: '20', height: '14', rx: '2.5', key: 'screen' }],
  ['path', { d: 'm6 18 4-10m8 10L14 8M12 11v1m0 3v2m-4 4h8', key: 'track' }],
]);
const laneRacer = { href: '/lane-racer', title: LANE_RACER_NAME, testId: 'link-lane-racer' };

// The splash marks itself seen on mount. Keep it open until dismissed, and
// re-check eligibility when the player switches drivers without leaving the Hub.
function LicenceCelebration() {
  const [open, setOpen] = useState(shouldCelebrateSuperlicence);
  return open ? <SuperlicenceSplash onClose={() => setOpen(false)} /> : null;
}

export default function Hub() {
  const { state, activeProfile, settleMilestones, toggleSound } = useGameState();
  // The hook re-renders the Hub at local midnight and on wake. During a season
  // the featured track may stay fixed for a week, but the Daily still rotates.
  const featured = useFeaturedWeekend();
  const offSeason = CURRENT_ROUND === null;
  const daily = dailyChallengeForDate(localDayString());
  const dailyWeekend = weekendForRound(daily.round);
  const dailyBest = state.dailyCompletions[daily.date];
  const championship = useMemo(
    () => computeChampionship(state.trophies, state.playerName, CURRENT_SEASON),
    [state.trophies, state.playerName],
  );
  const [view, setView] = useState<HubView>(() => {
    try {
      return new URLSearchParams(window.location.search).get('school') === '1' ? 'school' : 'paddock';
    } catch {
      return 'paddock';
    }
  });

  const seasonProgress = `${championship.racedRounds} / ${championship.totalRounds}`;

  // Driving School drops the background video (App.tsx PersistentVideo listens).
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: view === 'school' } }));
    return () => {
      window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: false } }));
    };
  }, [view]);

  // Licence path: flashcards → reaction → lane racer. It gates nothing — the Grand Prix is
  // open to everyone — it shows sector progress and earns the Superlicence badge.
  const licence = getLicenceStatus(activeProfile);
  const licenceSteps = [licence.flashcards, licence.reaction, licence.laneRacer];
  const currentStep = licenceSteps.findIndex((done) => !done);

  // The Superlicence is a badge now, not a key. Settle it here rather than in the splash:
  // anyone who graduated before this change has already had their one-time splash, so the
  // splash alone would skip every existing graduate. Idempotent — applyBadge is a no-op once held.
  useEffect(() => {
    if (licence.complete) settleMilestones({ superlicence: true });
  }, [activeProfile, licence.complete]);

  if (view === 'school') {
    const cleared = loadHighestClearedStage(activeProfile);
    const sectors = [
      { href: '/driving-school', title: 'Flashcards', goal: `${cleared} of ${DRIVING_SCHOOL_STAGES.length} stages cleared`, testId: 'link-flashcards' },
      { href: '/reaction', title: 'Reaction Test', goal: `Launch in under ${(REACTION_LICENCE_MS / 1000).toFixed(2)}s`, testId: 'link-reaction-test' },
      { ...laneRacer, goal: 'Beat the instructor' },
    ];
    return (
      <SchoolLayout backLabel="Back to paddock" onBack={() => {
        if (state.soundEnabled) playCarouselClick();
        setView('paddock');
      }}>
        <MenuSoundButton enabled={state.soundEnabled} onToggle={toggleSound} />
        {licence.complete && <LicenceCelebration key={activeProfile} />}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-lg mx-auto px-5 pt-5 pb-8 sm:pt-9">
            <h1 className="school-title mb-4">Driving School</h1>
            <div className="school-label flex justify-between mb-2" data-testid="school-caption">
              <span>Superlicence</span><span>{licenceSteps.filter(Boolean).length} / {sectors.length} passed</span>
            </div>
            <SchoolProgress steps={licenceSteps} />
            <div className="grid gap-3 mt-6">
              {sectors.map((row, i) => {
                const next = i === currentStep;
                const passed = licenceSteps[i];
                return (
                  <Link key={row.href} href={row.href} data-testid={row.testId}
                    onClick={() => { if (state.soundEnabled) playCarouselClick(); }}
                    aria-current={next ? "step" : undefined}
                    className={`flex items-center gap-3 sm:gap-5 px-4 py-4 sm:py-5 rounded-xl active:scale-[.98] web-hover-brighten ${next ? "bg-school-yellow text-school-ink" : "bg-school-panel"}`}>
                    {passed ? <Check className="size-7 text-flash-green" /> : <span className="text-2xl font-bold italic opacity-70">0{i+1}</span>}
                    <span className="flex-1">
                      <span className="block text-lg sm:text-xl font-bold uppercase">{row.title}</span>
                      <span className="block text-sm opacity-85">{passed ? "Passed · Replay" : row.goal}</span>
                    </span>
                    {next ? <ArrowRight /> : <ChevronRight />}
                  </Link>
                );
              })}
            </div>
            <div className="flex items-center gap-3 mt-7 school-label text-white/85" data-testid="school-finish-label">
              <span className="w-8 h-6 shrink-0 -skew-x-12" style={{ background: "repeating-conic-gradient(white 0 25%, #20232a 0 50%) 0 0 / 12px 12px" }} />
              {licence.complete ? 'Superlicence earned' : 'Pass all 3 to earn your licence'}
            </div>
          </div>
        </main>
      </SchoolLayout>
    );
  }

  return (
    <div className="paddock">
      {licence.complete && <LicenceCelebration key={activeProfile} />}

      <div className="paddock-scroll">
        <main className="paddock-content menu-frame" aria-label="Paddock">
          <header className="flex items-center gap-2">
            <Link href="/" className="mr-auto flex min-h-11 items-center web-hover-fade">
              <img src={logoWhiteImage} alt="Math Racer" className="w-[clamp(82px,27vw,106px)]" />
            </Link>
            <DriverSwitcher compact />
            <MenuSoundButton enabled={state.soundEnabled} onToggle={toggleSound} inline />
          </header>

          {view === 'paddock' ? (
            <>
              <section className="paddock-daily" aria-labelledby="daily-title">
                <Link href="/game/daily" data-testid="link-daily-gp"
                  onClick={() => { if (state.soundEnabled) playCarouselClick(); }}
                  className="group block w-full rounded-[14px]">
                  <div className="paddock-label">
                    {dailyWeekend && <img src={dailyWeekend.flagImage} alt={`${daily.country} flag`} className="w-[22px] h-[15px] object-cover rounded-[3px]" />}
                    Track of the day
                  </div>
                  <h1 id="daily-title" style={{ fontSize: `min(51px, ${Math.min(14.3, 148 / daily.name.length)}cqw)` }}>
                    {daily.name}
                  </h1>
                  <p className="paddock-meta">{daily.operation} · {daily.laps} laps · {activeProfile === 'pro' ? 'Pro' : 'F2'}</p>
                  {dailyBest && <p className="paddock-best">Best · {dailyBest.score.toLocaleString()} pts</p>}
                  <span className="paddock-start group-active:scale-[.98] group-hover:brightness-105">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 21V4h16v12H4" />
                      <path fill="currentColor" stroke="none" d="M4 4h4v4H4zm8 0h4v4h-4zM8 8h4v4H8zm8 0h4v4h-4zM4 12h4v4H4zm8 0h4v4h-4z" />
                    </svg>
                    {dailyBest ? 'Race again' : 'Start race'}
                  </span>
                </Link>
              </section>

              <nav aria-label="Paddock destinations">
                <HubRow {...laneRacer} icon={Cockpit} soundEnabled={state.soundEnabled} />
                <HubRow icon={MapIcon} title={`${CURRENT_SEASON} Season`} badge={seasonProgress}
                  testId="link-season" soundEnabled={state.soundEnabled} onClick={() => setView('season')} />
                <HubRow icon={GraduationCap} title="Driving School"
                  badge={licence.complete && <><Check size={19} aria-hidden /><span className="sr-only">Completed</span></>}
                  testId="link-driving-school" soundEnabled={state.soundEnabled} onClick={() => setView('school')} />
                <HubRow href="/garage" icon={Wrench} title="Garage"
                  badge={state.unseenRewards.length > 0 && `${state.unseenRewards.length} new`}
                  testId="link-garage" soundEnabled={state.soundEnabled} />
              </nav>
            </>
          ) : (
            <>
              <div className="paddock-season">
                <button type="button" className="grid place-items-center shrink-0 size-11 -ml-3 text-[#c3cede] web-hover-text"
                  aria-label="Back to paddock" data-testid="button-hub-back"
                  onClick={() => {
                    if (state.soundEnabled) playCarouselClick();
                    setView('paddock');
                  }}>
                  <ChevronLeft size={24} />
                </button>
                <h1 className="flex-1 font-extrabold uppercase">{CURRENT_SEASON} Season</h1>
                <span className="paddock-badge">{seasonProgress}</span>
              </div>
              <nav aria-label="Season">
                {!offSeason && (
                  <HubRow href="/game/grand-prix" icon={Flag} title="Grand Prix"
                    subtitle={`This week · Round ${featured.round} · ${featured.name}`}
                    testId="link-grand-prix" soundEnabled={state.soundEnabled} />
                )}
                <HubRow href="/map" icon={MapIcon} title="Season Map" subtitle="Pick a Grand Prix weekend"
                  testId="link-map" soundEnabled={state.soundEnabled} />
                <HubRow href="/championship" icon={Trophy} title="Championship"
                  subtitle={championship.racedRounds === 0
                    ? `Drivers’ standings · ${championship.regionalCups.length} regional cups`
                    : `P${championship.playerPosition} · ${championship.playerPoints} pts · ${championship.cupsWon}/${championship.regionalCups.length} cups`}
                  testId="link-championship" soundEnabled={state.soundEnabled} />
                <HubRow href="/game/quick-race" icon={Zap} title="Quick Race" testId="link-quick-race"
                  subtitle={`${featured.name} · Addition · ${RACE_LENGTH} laps`} soundEnabled={state.soundEnabled} />
                <HubRow href="/game/free-practice" icon={Timer} title="Free Practice"
                  subtitle={`${featured.name} · 25, 50 or 100 laps`} testId="link-free-practice" soundEnabled={state.soundEnabled} />
              </nav>
            </>
          )}
        </main>
      </div>

      {view === "paddock" && (
        <DrivingSchoolWhatsNew
          key={activeProfile}
          soundEnabled={state.soundEnabled}
          onOpenSchool={() => setView("school")}
        />
      )}
    </div>
  );
}
