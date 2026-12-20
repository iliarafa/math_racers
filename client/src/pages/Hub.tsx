import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { useGameState, RACE_LENGTH } from "@/lib/gameLogic";
import { playCarouselClick } from "@/lib/uiSound";
import { CURRENT_SEASON } from "@/lib/seasonCalendar";
import { weekendForCircuitId } from "@/lib/grandPrixWeekends";
import { dailyChallengeForDate } from "@/lib/dailyChallenge";
import { localDayString } from "@/lib/dailyStreak";
import { computeChampionship } from "@/lib/championship";
import { getLicenceStatus, REACTION_LICENCE_MS, shouldCelebrateSuperlicence } from "@/lib/drivingSchoolLicence";
import { SuperlicenceSplash } from "@/components/SuperlicenceSplash";
import { DrivingSchoolWhatsNew } from "@/components/DrivingSchoolWhatsNew";
import { DriverSwitcher } from "@/components/DriverSwitcher";
import logoImage from "@assets/1Asset_3@2x_1767902844976.png";
import logoWhiteImage from "@assets/logo-white.svg";
import schoolBgImage from "@assets/driving-school-bg.jpg";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;

const hubCardStyle: React.CSSProperties = {
  backgroundColor: 'rgba(255,255,255,0.12)',
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
  borderRadius: '12px',
  padding: '16px 20px',
  width: '100%',
  textAlign: 'left' as const,
  cursor: 'pointer',
  transition: 'all 0.2s ease',
};

/** Glass card with a red leading edge — clear instant-play CTA without visual noise. */
const quickRaceCardStyle: React.CSSProperties = {
  ...hubCardStyle,
  borderLeft: '3px solid #e10600',
  paddingLeft: '17px',
};

const hubTitleStyle: React.CSSProperties = {
  ...OXANIUM,
  fontSize: window.innerWidth >= 768 ? '1.35rem' : '1.15rem',
  fontWeight: 'bold',
  color: '#FFFFFF',
};

const hubSubStyle: React.CSSProperties = {
  ...OXANIUM,
  fontSize: '0.75rem',
  color: 'rgba(255,255,255,0.65)',
  textTransform: 'uppercase' as const,
  letterSpacing: '0.08em',
  marginTop: '4px',
};

interface HubCardProps {
  href?: string;
  title: string;
  subtitle: string;
  /** Quiet right-aligned label or status pill. */
  badge?: { label: string; color: string; subtle?: boolean };
  testId: string;
  soundEnabled: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  titleStyle?: React.CSSProperties;
}

function HubCard({
  href,
  title,
  subtitle,
  badge,
  testId,
  soundEnabled,
  onClick,
  style,
  titleStyle,
}: HubCardProps) {
  const handleClick = () => {
    if (soundEnabled) playCarouselClick();
    onClick?.();
  };

  const button = (
    <motion.button
      onClick={handleClick}
      whileTap={{ scale: 0.98 }}
      className="web-hover-glass"
      style={{ ...hubCardStyle, ...style }}
      data-testid={testId}
      type="button"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="block" style={{ ...hubTitleStyle, ...titleStyle }}>{title}</span>
        {badge && (
          <span
            style={{
              ...OXANIUM,
              fontSize: '0.68rem',
              fontWeight: 'bold',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: badge.color,
              border: badge.subtle ? undefined : `1px solid ${badge.color}`,
              borderRadius: '6px',
              padding: badge.subtle ? undefined : '2px 8px',
              whiteSpace: 'nowrap',
            }}
          >
            {badge.label}
          </span>
        )}
      </span>
      <span className="block" style={hubSubStyle}>{subtitle}</span>
    </motion.button>
  );

  if (href) {
    return <Link href={href}>{button}</Link>;
  }
  return button;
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
    ...OXANIUM,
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

/**
 * The Paddock — calm, scannable mode menu (v1.4 Complete 2026 Season).
 *
 * Paddock: Daily Grand Prix (flag-gradient hero), Race Now (instant CTA),
 *          2026 Season (drill-in), Driving School (drill-in), Garage.
 * 2026 Season: Season Map, Championship Standings, Free Practice.
 * Driving School: Flashcards, Reaction Test, Lane Racer.
 */
export default function Hub() {
  const { state, activeProfile, settleMilestones } = useGameState();
  const [view, setView] = useState<HubView>(() => {
    try {
      return new URLSearchParams(window.location.search).get('school') === '1' ? 'school' : 'paddock';
    } catch {
      return 'paddock';
    }
  });

  const title =
    view === 'season'
      ? `${CURRENT_SEASON} Season`
      : view === 'school'
        ? 'Driving School'
        : 'Paddock';

  const [showSplash, setShowSplash] = useState(() => shouldCelebrateSuperlicence());

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: view === 'school' } }));
    return () => {
      window.dispatchEvent(new CustomEvent('hubSchoolViewChange', { detail: { school: false } }));
    };
  }, [view]);

  const licence = getLicenceStatus();
  const licenceSteps = [licence.flashcards, licence.reaction, licence.laneRacer];
  const currentStep = licenceSteps.findIndex((done) => !done);

  useEffect(() => {
    if (licence.complete) settleMilestones({ superlicence: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [licence.complete]);

  const today = localDayString();
  const daily = useMemo(() => dailyChallengeForDate(today), [today]);
  const dailyWeekend = useMemo(() => weekendForCircuitId(daily.circuitId), [daily.circuitId]);
  const dailyDone = state.dailyCompletions[today];

  const championship = useMemo(
    () => computeChampionship(state.trophies, state.playerName, CURRENT_SEASON),
    [state.trophies, state.playerName],
  );

  const dailyTextColor = dailyWeekend?.bannerTextColor ?? '#ffffff';
  const dailyTextShadow = dailyTextColor === '#1a1a1a' ? undefined : '0 1px 2px rgba(0,0,0,0.35)';

  return (
    <div className="h-[var(--stage-h)] flex flex-col relative overflow-hidden">
      {showSplash && <SuperlicenceSplash onClose={() => setShowSplash(false)} />}

      {/* Driving School backdrop */}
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
      <div
        className="flex justify-center relative z-10"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 18px)', paddingBottom: '14px' }}
      >
        <Link href="/">
          <img
            src={view === 'school' ? logoWhiteImage : logoImage}
            alt="F1 Math Racer"
            className="h-8 md:h-11 object-contain cursor-pointer hover:opacity-70 transition-opacity"
          />
        </Link>
      </div>

      {/* Title + back on drill-ins + Driver Switcher */}
      <div className="relative z-10 mt-1 md:mt-4 mb-5 md:mb-6 flex flex-col justify-center items-center gap-3 px-4">
        {view !== 'paddock' && (
          <button
            type="button"
            onClick={() => {
              if (state.soundEnabled) playCarouselClick();
              setView('paddock');
            }}
            className="absolute left-4 top-0 flex items-center justify-center w-10 h-10 text-white/60 hover:text-white transition-colors"
            aria-label="Back to paddock"
            data-testid="button-hub-back"
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <h2
          className="text-2xl md:text-3xl font-semibold uppercase tracking-wider text-white"
          style={OXANIUM}
        >
          {title}
        </h2>
        {view === 'paddock' && <DriverSwitcher compact />}
        {view === 'school' && (
          <p
            className="text-center text-[9px] uppercase tracking-[0.16em] text-white/45 whitespace-nowrap"
            style={{ ...OXANIUM, fontWeight: 300 }}
            data-testid="school-caption"
          >
            Complete to earn your superlicence
          </p>
        )}
      </div>

      {/* Modes */}
      <div
        className="relative z-10 flex flex-col items-center px-6 overflow-y-auto flex-1"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}
      >
        <div className="flex flex-col w-full max-w-sm md:max-w-lg gap-3.5 menu-frame">
          {view === 'paddock' && (
            <>
              {/* Hero banner: Daily Grand Prix styled with the host country's flag gradient */}
              <Link
                href="/game/daily"
                onClick={() => { if (state.soundEnabled) playCarouselClick(); }}
                data-testid="link-daily-gp"
                className="web-hover-brighten"
                style={{
                  background: dailyWeekend?.gradient ?? 'linear-gradient(90deg, #e10600 0%, #8a0400 100%)',
                  borderRadius: '14px',
                  padding: '15px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '13px',
                  color: dailyTextColor,
                  boxShadow: '0 6px 24px rgba(0,0,0,0.28)',
                  textDecoration: 'none',
                }}
              >
                {dailyWeekend && (
                  <img
                    src={dailyWeekend.flagImage}
                    alt={`${daily.country} flag`}
                    style={{
                      width: 32,
                      height: 23,
                      borderRadius: 3,
                      objectFit: 'cover',
                      flexShrink: 0,
                      boxShadow: '0 0 0 0.5px rgba(255,255,255,0.35)',
                    }}
                  />
                )}
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    lineHeight: 1.15,
                    ...OXANIUM,
                    textShadow: dailyTextShadow,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ fontSize: '9px', letterSpacing: '0.28em', fontWeight: 800, opacity: 0.85 }}>
                      DAILY GRAND PRIX
                    </span>
                    {dailyDone && (
                      <span style={{ fontSize: '9px', letterSpacing: '0.16em', fontWeight: 800, opacity: 0.9 }}>
                        DONE · {dailyDone.score.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '19px', fontWeight: 900, letterSpacing: '0.06em', marginTop: '2px' }}>
                    {daily.name}
                  </div>
                  <div style={{ fontSize: '10px', letterSpacing: '0.14em', fontWeight: 700, opacity: 0.82, marginTop: '3px', textTransform: 'uppercase' }}>
                    {daily.operation} · {daily.laps} Laps{activeProfile === 'pro' ? ' · Pro' : ''}
                  </div>
                </div>
              </Link>

              <HubCard
                href="/game/quick-race"
                title="RACE NOW"
                subtitle={`${RACE_LENGTH} LAPS · INSTANT RACE`}
                testId="link-quick-race"
                soundEnabled={state.soundEnabled}
                style={quickRaceCardStyle}
                titleStyle={{ color: '#e10600' }}
              />

              <HubCard
                title={`${CURRENT_SEASON} SEASON`}
                subtitle="MAP · STANDINGS · PRACTICE"
                badge={{
                  label: `${championship.racedRounds}/${championship.totalRounds}`,
                  color: 'rgba(255,255,255,0.55)',
                  subtle: true,
                }}
                testId="link-season"
                soundEnabled={state.soundEnabled}
                onClick={() => setView('season')}
              />

              <HubCard
                title="DRIVING SCHOOL"
                subtitle="FLASHCARDS · REACTION · ARCADE"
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
              <HubCard
                href="/map"
                title="SEASON MAP"
                subtitle="ALL 23 CIRCUITS · GRAND PRIX WEEKENDS"
                testId="link-map"
                soundEnabled={state.soundEnabled}
                style={quickRaceCardStyle}
              />

              <HubCard
                href="/championship"
                title="CHAMPIONSHIP"
                subtitle={
                  championship.racedRounds === 0
                    ? 'DRIVERS’ STANDINGS · 4 REGIONAL CUPS'
                    : `P${championship.playerPosition} · ${championship.playerPoints} PTS · ${championship.cupsWon}/4 CUPS`
                }
                badge={{
                  label: `${championship.racedRounds}/${championship.totalRounds}`,
                  color: 'rgba(255,255,255,0.6)',
                  subtle: true,
                }}
                testId="link-championship"
                soundEnabled={state.soundEnabled}
              />

              <HubCard
                href="/game/free-practice"
                title="FREE PRACTICE"
                subtitle="PICK ANY CIRCUIT · 25, 50 OR 100 LAPS"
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
                    ...OXANIUM,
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
          soundEnabled={state.soundEnabled}
          onOpenSchool={() => setView("school")}
        />
      )}
    </div>
  );
}
