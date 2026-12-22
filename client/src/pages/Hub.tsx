import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Check, ChevronLeft, ChevronRight } from "lucide-react";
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
import logoWhiteImage from "@assets/logo-white.svg";
import { SchoolLayout, SchoolProgress } from "@/components/SchoolLayout";
import { DRIVING_SCHOOL_STAGES, loadHighestClearedStage } from "@/lib/drivingSchool";

const primaryCardStyle = { borderLeft: '3px solid #e10600', paddingLeft: 13 };

interface HubCardProps {
  href?: string;
  title: string;
  subtitle: string;
  badge?: { label: string; color: string; subtle?: boolean };
  testId: string;
  soundEnabled: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

function HubCard({ href, title, subtitle, badge, testId, soundEnabled, onClick, style }: HubCardProps) {
  const props = {
    onClick: () => {
      if (soundEnabled) playCarouselClick();
      onClick?.();
    },
    className: "block w-full rounded-xl bg-white/[0.12] backdrop-blur-md px-4 py-3.5 max-[350px]:py-2.5 text-left text-white cursor-pointer transition-transform active:scale-[0.98] web-hover-glass",
    'data-testid': testId,
    style,
  };
  const content = (
    <>
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-lg md:text-[1.35rem] font-bold leading-tight">{title}</span>
        {badge && (
          <span
            className={`text-[11px] font-bold tracking-wider uppercase ${badge.subtle ? '' : 'rounded-md border px-2 py-0.5'}`}
            style={{ color: badge.color, borderColor: badge.color }}
          >
            {badge.label}
          </span>
        )}
      </span>
      <span className="block mt-1 text-xs tracking-wider uppercase text-white/70">{subtitle}</span>
    </>
  );
  return href
    ? <Link href={href} {...props}>{content}</Link>
    : <button type="button" {...props}>{content}</button>;
}

type HubView = 'paddock' | 'season' | 'school';

// The splash marks itself seen on mount. Keep it open until dismissed, and
// re-check eligibility when the player switches drivers without leaving the Hub.
function LicenceCelebration() {
  const [open, setOpen] = useState(shouldCelebrateSuperlicence);
  return open ? <SuperlicenceSplash onClose={() => setOpen(false)} /> : null;
}

export default function Hub() {
  const { state, activeProfile, settleMilestones } = useGameState();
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

  const title =
    view === 'season' ? `${CURRENT_SEASON} Season` : 'Paddock';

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
      { href: '/lane-racer', title: 'Lane Racer', goal: 'Beat the instructor', testId: 'link-lane-racer' },
    ];
    return (
      <SchoolLayout backLabel="Back to paddock" onBack={() => {
        if (state.soundEnabled) playCarouselClick();
        setView('paddock');
      }}>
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
    <div className="h-[var(--stage-h)] flex flex-col relative overflow-hidden bg-gradient-to-b from-black/65 via-black/50 to-black/75" style={{ fontFamily: 'Oxanium, sans-serif' }}>
      {licence.complete && <LicenceCelebration key={activeProfile} />}

      {/* Logo */}
      <div className="flex justify-center relative z-10" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 18px)', paddingBottom: '14px' }}>
        <Link href="/">
          <img
            src={logoWhiteImage}
            alt="F1 Math Racer"
            className="h-8 md:h-11 object-contain cursor-pointer web-hover-fade transition-opacity"
          />
        </Link>
      </div>

      {/* Title + back on drill-ins */}
      <div className="relative z-10 mt-1 md:mt-3 mb-5 flex flex-col justify-center items-center gap-2">
        {view !== 'paddock' && (
          <button
            type="button"
            onClick={() => {
              if (state.soundEnabled) playCarouselClick();
              setView('paddock');
            }}
            className="absolute left-2 md:left-4 top-0 flex items-center justify-center w-10 h-10 text-white/60 web-hover-text transition-colors"
            aria-label="Back to paddock"
            data-testid="button-hub-back"
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <h2 className="text-xl sm:text-2xl md:text-3xl font-semibold uppercase tracking-wider text-white">
          {title}
        </h2>
        {view === 'paddock' && <DriverSwitcher compact />}
      </div>

      {/* Modes */}
      <div key={view} className="relative z-10 flex flex-col items-center px-4 sm:px-6 overflow-y-auto flex-1" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="flex flex-col shrink-0 w-full max-w-sm md:max-w-lg gap-3 menu-frame">

          {view === 'paddock' && (
            <>
              <Link
                href="/game/daily"
                onClick={() => { if (state.soundEnabled) playCarouselClick(); }}
                data-testid="link-daily-gp"
                className="web-hover-brighten flex items-center gap-3 rounded-[14px] px-4 py-3.5 text-white shadow-lg"
                style={{
                  // Keep the text legible over the white bands of the flag.
                  background: `linear-gradient(90deg, #080810b3 0%, #08081099 65%, #08081073 100%), ${dailyWeekend?.gradient ?? '#980900'}`,
                }}
              >
                {dailyWeekend && (
                  <img
                    src={dailyWeekend.flagImage}
                    alt={`${daily.country} flag`}
                    className="w-8 h-6 rounded-sm object-cover shrink-0 ring-1 ring-white/30"
                  />
                )}
                <div className="flex-1 min-w-0 uppercase">
                  <div className="text-[10px] tracking-[0.14em] font-bold">
                    Track of the day · {daily.name}
                  </div>
                  <div className="mt-0.5 text-lg md:text-[1.35rem] font-bold leading-tight">
                    Daily Grand Prix
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs font-semibold tracking-wide">
                    <span>{daily.operation} · {daily.laps} laps · {activeProfile === 'pro' ? 'Pro' : 'F2'}</span>
                    {dailyBest && <span>Best: {dailyBest.score.toLocaleString()} pts</span>}
                  </div>
                </div>
              </Link>

              <HubCard
                href="/game/quick-race"
                title="RACE NOW"
                subtitle={`${offSeason ? '' : 'THIS WEEK · '}${featured.name} · ADDITION · ${RACE_LENGTH} LAPS`}
                testId="link-quick-race"
                soundEnabled={state.soundEnabled}
                style={primaryCardStyle}
              />

              <HubCard
                title={`${CURRENT_SEASON} SEASON`}
                subtitle="GP MAP · CHAMPIONSHIP · PRACTICE"
                badge={{
                  label: `${championship.racedRounds}/${championship.totalRounds}`,
                  color: 'rgba(255,255,255,0.7)',
                  subtle: true,
                }}
                testId="link-season"
                soundEnabled={state.soundEnabled}
                onClick={() => setView('season')}
              />

              <HubCard
                title="DRIVING SCHOOL"
                subtitle="FLASHCARDS · REACTION · LANE RACER"
                badge={licence.complete ? { label: 'completed', color: '#19c37d' } : undefined}
                testId="link-driving-school"
                soundEnabled={state.soundEnabled}
                onClick={() => setView('school')}
              />

              <HubCard
                href="/garage"
                title="GARAGE"
                subtitle="TROPHIES · LEADERBOARD · SETTINGS"
                testId="link-garage"
                soundEnabled={state.soundEnabled}
                badge={state.unseenRewards.length > 0 ? { label: `${state.unseenRewards.length} new`, color: '#ffcc00' } : undefined}
              />
            </>
          )}

          {view === 'season' && (
            <>
              {!offSeason && (
                <HubCard
                  href="/game/grand-prix"
                  title="GRAND PRIX"
                  subtitle={`THIS WEEK · ROUND ${featured.round} · ${featured.name}`}
                  testId="link-grand-prix"
                  soundEnabled={state.soundEnabled}
                />
              )}
              <HubCard
                href="/map"
                title="SEASON MAP"
                subtitle="PICK A GRAND PRIX WEEKEND"
                testId="link-map"
                soundEnabled={state.soundEnabled}
                style={primaryCardStyle}
              />

              <HubCard
                href="/championship"
                title="CHAMPIONSHIP"
                subtitle={championship.racedRounds === 0
                  ? `DRIVERS’ STANDINGS · ${championship.regionalCups.length} REGIONAL CUPS`
                  : `P${championship.playerPosition} · ${championship.playerPoints} PTS · ${championship.cupsWon}/${championship.regionalCups.length} CUPS`}
                testId="link-championship"
                soundEnabled={state.soundEnabled}
              />

              <HubCard
                href="/game/free-practice"
                title="FREE PRACTICE"
                subtitle={`${featured.name} · 25, 50 OR 100 LAPS`}
                testId="link-free-practice"
                soundEnabled={state.soundEnabled}
              />
            </>
          )}

        </div>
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
