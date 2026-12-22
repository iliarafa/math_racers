import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";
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
import schoolBgImage from "@assets/driving-school-bg.jpg";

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

/** Sector station on the school track rail: done ✓ / current number / upcoming dashed. */
function TrackNode({ state, num }: { state: 'done' | 'current' | 'upcoming'; num: number }) {
  const base: React.CSSProperties = {
    width: 32,
    height: 32,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'Oxanium, sans-serif',
    fontSize: '0.85rem',
    fontWeight: 'bold',
  };
  if (state === 'done') {
    return <div style={{ ...base, backgroundColor: '#a855f7', color: '#ffffff' }}>✓</div>;
  }
  if (state === 'current') {
    return <div style={{ ...base, backgroundColor: '#ffcc00', color: '#141216' }}>{num}</div>;
  }
  return (
    <div
      style={{
        ...base,
        backgroundColor: 'rgba(0,0,0,0.35)',
        border: '2px dashed rgba(255,255,255,0.35)',
        color: 'rgba(255,255,255,0.5)',
      }}
    >
      {num}
    </div>
  );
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
    view === 'season' ? `${CURRENT_SEASON} Season` : view === 'school' ? 'Driving School' : 'Paddock';

  // Driving School drops the background video (App.tsx PersistentVideo listens).
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: view === 'school' } }));
    return () => {
      window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: false } }));
    };
  }, [view]);

  // Licence path: flashcards → reaction → lane racer. It gates nothing — the Grand Prix is
  // open to everyone — it just draws the school rail and earns the Superlicence badge.
  const licence = getLicenceStatus(activeProfile);
  const licenceSteps = [licence.flashcards, licence.reaction, licence.laneRacer];
  const currentStep = licenceSteps.findIndex((done) => !done);

  // The Superlicence is a badge now, not a key. Settle it here rather than in the splash:
  // anyone who graduated before this change has already had their one-time splash, so the
  // splash alone would skip every existing graduate. Idempotent — applyBadge is a no-op once held.
  useEffect(() => {
    if (licence.complete) settleMilestones({ superlicence: true });
  }, [activeProfile, licence.complete]);

  return (
    <div className="h-[var(--stage-h)] flex flex-col relative overflow-hidden bg-gradient-to-b from-black/65 via-black/50 to-black/75" style={{ fontFamily: 'Oxanium, sans-serif' }}>
      {licence.complete && <LicenceCelebration key={activeProfile} />}

      {/* Driving School backdrop: hand-drawn kerb art over black (video is hidden on this view) */}
      {view === 'school' && (
        <div className="absolute inset-0 z-0 bg-black">
          <img
            src={schoolBgImage}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover opacity-55"
          />
        </div>
      )}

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
        {view === 'school' && (
          <p
            className="mt-1.5 text-center text-[9px] uppercase tracking-[0.16em] text-white/45 whitespace-nowrap"
            style={{ fontFamily: 'Oxanium, sans-serif', fontWeight: 300 }}
            data-testid="school-caption"
          >
            Complete to earn your superlicence
          </p>
        )}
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

          {view === 'school' && (
            <div className="relative">
              {/* Track rail: ribbon + dashed centerline, from sector 1 down to the finish flag */}
              <div
                style={{
                  position: 'absolute',
                  left: 14,
                  top: 24,
                  bottom: 16,
                  width: 12,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  borderRadius: 6,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: 19,
                  top: 24,
                  bottom: 16,
                  width: 0,
                  borderLeft: '2px dashed rgba(255,255,255,0.35)',
                }}
              />

              {(
                [
                  { href: '/driving-school', title: 'FLASHCARDS', goal: '10 STAGES', testId: 'link-flashcards' },
                  { href: '/reaction', title: 'REACTION TEST', goal: `UNDER ${(REACTION_LICENCE_MS / 1000).toFixed(2)}S`, testId: 'link-reaction-test' },
                  { href: '/lane-racer', title: 'LANE RACER', goal: 'BEAT THE INSTRUCTOR', testId: 'link-lane-racer' },
                ] as const
              ).map((row, i) => {
                const nodeState = licenceSteps[i] ? 'done' : i === currentStep ? 'current' : 'upcoming';
                return (
                  <div key={row.href} className="relative flex items-center gap-3 mb-4">
                    <div className="w-10 flex justify-center shrink-0 z-[1]">
                      <TrackNode state={nodeState} num={i + 1} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <HubCard
                        href={row.href}
                        title={row.title}
                        subtitle={`SECTOR ${i + 1} · ${row.goal}`}
                        testId={row.testId}
                        soundEnabled={state.soundEnabled}
                        style={nodeState === 'current' ? { border: '1px solid #ffcc00' } : undefined}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Finish line */}
              <div className="relative flex items-center gap-3">
                <div className="w-10 flex justify-center shrink-0 z-[1]">
                  <div
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 6,
                      background: 'repeating-conic-gradient(#ffffff 0% 25%, #141216 0% 50%) 0 0 / 13px 13px',
                    }}
                  />
                </div>
                <span
                  className="text-xs uppercase tracking-[0.14em]"
                  style={{
                    fontFamily: 'Oxanium, sans-serif',
                    color: licence.complete ? '#19c37d' : 'rgba(255,255,255,0.5)',
                    fontWeight: licence.complete ? 'bold' : 'normal',
                  }}
                  data-testid="school-finish-label"
                >
                  {licence.complete ? 'School completed' : 'Finish line'}
                </span>
              </div>
            </div>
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
