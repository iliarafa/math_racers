import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, Trophy as TrophyIcon } from "lucide-react";
import { useMenuBack } from "@/hooks/use-menu-back";
import { GameLayout } from "@/components/layout/GameLayout";
import { MenuSoundButton } from "@/components/MenuSoundButton";
import { TIER_COLORS } from "@/components/RewardStrip";
import { computeRegionalCups, trophyChampionshipPoints } from "@/lib/championship";
import { useGameState } from "@/lib/gameLogic";
import { FINE_POINTER_MEDIA_QUERY } from "@/lib/layoutMode";
import { playCarouselClick } from "@/lib/uiSound";
import { TROPHY_CODES, seasonSlots, type Trophy } from "@/lib/trophies";
import {
  CURRENT_ROUND,
  CURRENT_SEASON,
  MAP_REGIONS,
  SEASON_CALENDAR,
  WORLD_BOUNDS,
  formatRaceDate,
  isRoundOpen,
  parseMapRegion,
  regionSpec,
  roundsInRegion,
  type CalendarRound,
  type MapRegion,
} from "@/lib/seasonCalendar";
import { boundsBox, fitViewBoxInset, leaderLine, project, spreadPins, viewBoxString, type MapPoint, type ViewBox } from "@/lib/worldMap";
import { cn } from "@/lib/utils";
import worldMapUrl from "@/assets/world_map.svg";

const OXANIUM = { fontFamily: 'Oxanium, sans-serif' } as const;
const NAVY = 'var(--color-school-navy)';
const CURRENT_COLOR = 'var(--color-race-red)';
const OPEN = '#73c6fa';
const MINT = '#56edb3';

/** On short landscape screens the controls sit either side of the map, leaving room above the pins. */
const INSET = { top: 84, bottom: 64 };
const LANDSCAPE_INSET = { top: 12, bottom: 60 };
/** Pin footprint (centre to centre, px) that `spreadPins` keeps apart. */
const PIN_SPACING = 64;
/** A round pin's circle (px, border included) and the dot that marks a nudged pin's true spot. */
const PIN_SIZE = 40;
const PIN_WIDTH = 60;
const LEADER_DOT = 3;
const BUBBLE = { max: 72, min: 48, perWidth: 0.13, gap: 28 };
const GLIDE = { duration: 0.7, ease: [0.4, 0, 0.2, 1] as const };

/** Both overlays stay in map coordinates so they follow the viewBox during a glide. */
function mapPoint(lng: number, lat: number) {
  const { x, y } = project(lng, lat);
  return `${x},${y}`;
}
const GRID = [
  ...[-30, 0, 30, 60].map((lat) => `M${mapPoint(-170, lat)} L${mapPoint(170, lat)}`),
  ...[-120, -60, 0, 60, 120].map((lng) => `M${mapPoint(lng, -55)} L${mapPoint(lng, 68)}`),
].join(' ');
const TOUR = SEASON_CALENDAR.map(({ lng, lat }) => mapPoint(lng, lat)).join(' ');

type LandPaths = { land: string; borders: string };

let landRequest: Promise<LandPaths> | null = null;

/** The outline is a plain asset (kept out of the JS bundle); its two paths are drawn inline so strokes stay hairline at any zoom. */
function loadLand(): Promise<LandPaths> {
  landRequest ??= fetch(worldMapUrl)
    .then((res) => res.text())
    .then((text) => {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      return {
        land: doc.getElementById('land')?.getAttribute('d') ?? '',
        borders: doc.getElementById('borders')?.getAttribute('d') ?? '',
      };
    })
    .catch((err) => {
      landRequest = null;
      throw err;
    });
  return landRequest;
}

function useElementSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function titleCase(name: string): string {
  return name.toLowerCase().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function toPx(point: MapPoint, vb: ViewBox, size: { w: number; h: number }): MapPoint {
  return { x: ((point.x - vb.x) / vb.w) * size.w, y: ((point.y - vb.y) / vb.h) * size.h };
}

function centreOf(rows: readonly CalendarRound[]): MapPoint {
  const pts = rows.map((r) => project(r.lng, r.lat));
  return {
    x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length,
    y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length,
  };
}

type PinState = 'current' | 'raced' | 'open' | 'upcoming';

function pinState(row: CalendarRound, trophy: Trophy | undefined): PinState {
  if (!isRoundOpen(row.round)) return 'upcoming';
  if (row.round === CURRENT_ROUND) return 'current';
  return trophy ? 'raced' : 'open';
}

function describe(row: CalendarRound, trophy: Trophy | undefined): string {
  const head = `Round ${row.round} · ${titleCase(row.name)}`;
  if (!isRoundOpen(row.round)) return `${head} · opens race week${row.raceDate ? ` · ${formatRaceDate(row.raceDate)}` : ''}`;
  const medal = trophy
    ? `${trophy.tier} trophy · ${trophyChampionshipPoints(trophy.tier)} pts`
    : row.round === CURRENT_ROUND ? 'this week' : 'not raced yet';
  return `${head} · ${row.circuitName} · ${medal}`;
}

/**
 * The Season Map: the 2026 calendar on a world map. The world view shows a bubble per region;
 * clicking one glides into it, where each round is a pin. An open pin starts that round's Grand
 * Prix weekend (`/game/grand-prix?round=N`); a pin not rotated to yet just says when it opens.
 * The region lives in the URL (`?region=`), so the weekend's exits land back where the kid was.
 */
export default function SeasonMap() {
  const { state, toggleSound } = useGameState();
  const [, setLocation] = useLocation();
  const region = parseMapRegion(useSearch());
  const { from, onBack, backLabel } = useMenuBack();
  const reduceMotion = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(stageRef);
  const shortMap = size.h < 360 && size.w >= 480;
  const inset = shortMap ? LANDSCAPE_INSET : INSET;

  const [paths, setPaths] = useState<LandPaths | null>(null);
  useEffect(() => {
    let alive = true;
    loadLand().then((p) => { if (alive) setPaths(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // The glide runs only when the region changes; a resize snaps.
  const [settledRegion, setSettledRegion] = useState<MapRegion | null>(region);
  const zooming = region !== settledRegion;

  const [hovered, setHovered] = useState<string | null>(null);
  const showHover = (label: string) => {
    if (document.documentElement.hasAttribute('data-web') && window.matchMedia(FINE_POINTER_MEDIA_QUERY).matches) {
      setHovered(label);
    }
  };
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const click = () => { if (state.soundEnabled) playCarouselClick(); };
  const goRegion = (next: MapRegion | null) => {
    setHovered(null);
    setNotice(null);
    setLocation(next ? `/map?region=${next}` : '/map', { replace: true, state: { from } });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && region) goRegion(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region]);

  const slots = seasonSlots(state.trophies, CURRENT_SEASON);
  const cups = useMemo(() => computeRegionalCups(state.trophies), [state.trophies]);
  const trophyFor = (round: number) => slots[round - 1]?.trophy;
  const openCount = SEASON_CALENDAR.filter((r) => isRoundOpen(r.round)).length;
  const racedCount = SEASON_CALENDAR.filter((r) => isRoundOpen(r.round) && trophyFor(r.round)).length;

  const vb = useMemo(() => {
    const box = boundsBox(region ? regionSpec(region).bounds : WORLD_BOUNDS);
    const w = size.w || 16;
    const h = size.h || 9;
    return fitViewBoxInset(box, w, h, inset, region ? 0.06 : 0.01);
  }, [region, size.w, size.h, inset]);
  const vbKey = viewBoxString(vb);

  const pins = useMemo(() => {
    if (!region || !size.w) return [];
    const rows = roundsInRegion(region);
    const truePx = rows.map((r) => toPx(project(r.lng, r.lat), vb, size));
    const placed = spreadPins(truePx, PIN_SPACING);
    // Keep the full button, including its label and focus ring, inside the map.
    const edge = PIN_WIDTH / 2 + 2;
    for (const pin of placed) {
      pin.x = Math.max(edge, Math.min(size.w - edge, pin.x));
      pin.y = Math.max(pin.y, PIN_SIZE / 2 + 4);
    }
    return rows.map((row, i) => ({ row, at: truePx[i], pin: placed[i] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  const bubbleSize = shortMap ? 52 : Math.round(Math.min(BUBBLE.max, Math.max(BUBBLE.min, size.w * BUBBLE.perWidth)));
  const compactBubbles = bubbleSize < BUBBLE.max;

  const bubbles = useMemo(() => {
    if (region || !size.w) return [];
    const centres = MAP_REGIONS.map((spec) => toPx(centreOf(roundsInRegion(spec.id)), vb, size));
    const placed = spreadPins(centres, bubbleSize + BUBBLE.gap);
    // Leave the longest label on screen without extending the hit area over a neighbouring bubble.
    const edge = compactBubbles ? 46 : 60;
    return MAP_REGIONS.map((spec, i) => ({
      spec,
      left: Math.max(edge, Math.min(size.w - edge, placed[i].x)) - bubbleSize / 2,
      top: placed[i].y - bubbleSize / 2,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  const venueDots = useMemo(() => {
    if (region || !size.w) return [];
    return SEASON_CALENDAR.map((row) => ({ row, at: toPx(project(row.lng, row.lat), vb, size) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  const regionRows = region ? roundsInRegion(region) : [];
  const regionOpen = regionRows.filter((r) => isRoundOpen(r.round));
  const regionRaced = regionOpen.filter((r) => trophyFor(r.round));

  const status = notice
    ?? hovered
    ?? (region
      ? `${regionRaced.length} of ${regionOpen.length} raced · pick a round`
      : `${racedCount} of ${openCount} raced · pick a region`);

  return (
    <GameLayout hideGarageButton lockViewport darkBackground wideContent onBack={onBack} backLabel={backLabel} shellStyle={{ backgroundColor: NAVY }}
      headerRight={<MenuSoundButton inline enabled={state.soundEnabled} onToggle={toggleSound} />}>
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 overflow-hidden"
        // Break out of <main>'s width cap so the map always fills the window.
        style={{
          width: 'calc(var(--stage-w) - env(safe-area-inset-left) - env(safe-area-inset-right))',
          marginLeft: 'calc(50% - (var(--stage-w) - env(safe-area-inset-left) - env(safe-area-inset-right)) / 2)',
          background: 'radial-gradient(ellipse at center, #112946, var(--color-school-navy) 78%)',
        }}
        data-testid="season-map"
      >
        <motion.svg
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="xMidYMid meet"
          initial={false}
          animate={{ viewBox: vbKey }}
          transition={zooming && !reduceMotion ? GLIDE : { duration: 0 }}
          onAnimationComplete={() => setSettledRegion(region)}
          aria-hidden="true"
        >
          <path d={GRID} stroke="#6bb4f028" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
          {paths && (
            <>
              <path d={paths.land} fill="#1d4162" stroke="#5089af" strokeWidth={0.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <path d={paths.borders} fill="none" stroke="#37668b" strokeWidth={0.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
          {!region && (
            <polyline points={TOUR} fill="none" stroke={CURRENT_COLOR} strokeOpacity={0.58} strokeWidth={1.2} strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          )}
        </motion.svg>

        <div className="absolute inset-x-0 top-0 h-24 pointer-events-none bg-gradient-to-b from-school-navy/80 to-transparent" />

        {/* World view: trophy-coloured dots along the season tour. */}
        {!region && !zooming && (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            {venueDots.map(({ row, at }) => {
              const trophy = trophyFor(row.round);
              const s = pinState(row, trophy);
              const tier = trophy ? TIER_COLORS[trophy.tier] : undefined;
              return (
                <span
                  key={row.round}
                  className="absolute rounded-full"
                  style={{
                    left: at.x - 3.5,
                    top: at.y - 3.5,
                    width: 7,
                    height: 7,
                    backgroundColor: s === 'current' ? CURRENT_COLOR : s === 'upcoming' ? '#7892ad' : tier ?? OPEN,
                    boxShadow: tier ? `0 0 8px ${tier}` : undefined,
                  }}
                />
              );
            })}
          </div>
        )}

        {!region && !zooming && bubbles.map(({ spec, left, top }, i) => {
          const rows = roundsInRegion(spec.id);
          const hasCurrent = rows.some((r) => r.round === CURRENT_ROUND);
          const { racedRounds, totalRounds, cupTier } = cups.find((cup) => cup.region === spec.id)!;
          const cupColor = cupTier ? TIER_COLORS[cupTier] : undefined;
          const label = `${spec.label} · ${racedRounds}/${totalRounds} raced${cupTier ? ` · ${cupTier} cup` : ''}`;
          return (
            <motion.button
              key={spec.id}
              type="button"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, delay: reduceMotion ? 0 : i * 0.05 }}
              className={cn(
                "absolute flex flex-col items-center outline-none rounded-xl focus-visible:ring-2 focus-visible:ring-white web-hover-brighten",
                compactBubbles ? 'gap-1' : 'gap-1.5',
              )}
              style={{ left, top, width: bubbleSize, ...OXANIUM }}
              onClick={() => { click(); goRegion(spec.id); }}
              onMouseEnter={() => showHover(label)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(label)}
              onBlur={() => setHovered(null)}
              aria-label={`Zoom into ${label}`}
              data-testid={`map-region-${spec.id}`}
            >
              <span
                className={cn("relative flex flex-col items-center justify-center rounded-full font-bold text-white", compactBubbles ? 'text-base' : 'text-xl')}
                style={{
                  width: bubbleSize,
                  height: bubbleSize,
                  backgroundColor: NAVY,
                  border: `2px solid ${hasCurrent ? CURRENT_COLOR : cupColor ?? OPEN}`,
                  boxShadow: cupColor ? `0 4px 20px ${cupColor}44` : '0 4px 18px #03071299',
                }}
              >
                {hasCurrent && !reduceMotion && (
                  <span className="absolute inset-[-2px] rounded-full animate-ping" style={{ border: `2px solid ${CURRENT_COLOR}`, opacity: 0.6 }} />
                )}
                <span className="leading-none" style={{ color: racedRounds ? MINT : undefined }}>{racedRounds}/{totalRounds}</span>
                <span className="text-[9px] uppercase tracking-wider mt-0.5 text-[#b6c3d6]" style={{ color: cupColor }}>
                  {cupTier ?? 'raced'}
                </span>
              </span>
              <span
                className={cn("whitespace-nowrap font-bold uppercase text-white", compactBubbles ? 'text-[10px] tracking-wider' : 'text-xs tracking-widest')}
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
              >
                {spec.label}
              </span>
            </motion.button>
          );
        })}

        {/* Connect displaced pins to their true location when it lies outside the pin. */}
        {region && !zooming && size.w > 0 && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
            {pins.map(({ row, at, pin }) => {
              const line = leaderLine(at, pin, PIN_SIZE / 2, LEADER_DOT);
              return line && (
                <g key={row.round}>
                  <line x1={line.to.x} y1={line.to.y} x2={line.from.x} y2={line.from.y} stroke={OPEN} strokeWidth={1} />
                  <circle cx={line.to.x} cy={line.to.y} r={LEADER_DOT} fill={OPEN} />
                </g>
              );
            })}
          </svg>
        )}

        {region && !zooming && pins.map(({ row, pin }, i) => {
          const trophy = trophyFor(row.round);
          const s = pinState(row, trophy);
          const tier = trophy ? TIER_COLORS[trophy.tier] : undefined;
          const label = describe(row, trophy);
          const circle: CSSProperties =
            s === 'current'
              ? { backgroundColor: CURRENT_COLOR, border: `2px solid ${tier ?? NAVY}`, color: NAVY }
              : s === 'raced'
                ? { backgroundColor: NAVY, border: `3px solid ${tier}`, color: tier }
                : s === 'open'
                  ? { backgroundColor: NAVY, border: `2px solid ${OPEN}`, color: '#fff' }
                  : { backgroundColor: '#15243b', border: '2px dashed #7892ad', color: '#b6c3d6' };
          return (
            <motion.button
              key={row.round}
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: reduceMotion ? 0 : i * 0.03 }}
              className={cn(
                "absolute flex flex-col items-center gap-1 outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-white",
                s === 'upcoming' ? 'cursor-default' : 'web-hover-brighten',
              )}
              style={{ left: pin.x - PIN_WIDTH / 2, top: pin.y - PIN_SIZE / 2, width: PIN_WIDTH, ...OXANIUM }}
              onClick={() => {
                click();
                if (s === 'upcoming') {
                  setNotice(`${titleCase(row.name)} opens race week${row.raceDate ? ` · ${formatRaceDate(row.raceDate)}` : ''}`);
                  return;
                }
                setLocation(`/game/grand-prix?round=${row.round}`, { state: { from: "map" } });
              }}
              onMouseEnter={() => showHover(label)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(label)}
              onBlur={() => setHovered(null)}
              aria-label={s === 'upcoming' ? label : `Start ${label}`}
              data-testid={`map-pin-${row.round}`}
              data-state={s}
            >
              <span
                className="relative flex items-center justify-center rounded-full text-sm font-bold"
                style={{ width: PIN_SIZE, height: PIN_SIZE, boxShadow: '0 3px 12px rgba(0,0,0,0.5)', ...circle }}
              >
                {s === 'current' && !reduceMotion && (
                  <span className="absolute inset-[-2px] rounded-full animate-ping" style={{ border: `2px solid ${CURRENT_COLOR}`, opacity: 0.55 }} />
                )}
                <span className="relative">{row.round}</span>
              </span>
              <span
                className={cn("text-[10px] font-bold uppercase tracking-widest leading-none", s === 'upcoming' ? 'text-white/45' : 'text-white')}
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
              >
                {s === 'upcoming' && row.raceDate ? formatRaceDate(row.raceDate) : TROPHY_CODES[row.circuitId] ?? row.name.slice(0, 3)}
              </span>
            </motion.button>
          );
        })}

        {/* Title, and the way back out of a region. */}
        <div className="absolute left-4 top-3 md:left-8 md:top-5 z-10 flex flex-col items-start gap-2" style={OXANIUM}>
          {region ? (
            <>
              <button
                type="button"
                onClick={() => { click(); goRegion(null); }}
                className="flex items-center gap-1 pl-1.5 pr-3 h-10 rounded-xl bg-school-panel text-xs font-bold uppercase tracking-widest text-white web-hover-brighten"
                data-testid="map-world"
              >
                <ChevronLeft className="w-4 h-4" /> World
              </button>
              <h1 className="text-2xl md:text-3xl font-bold tracking-wider text-white uppercase leading-none">
                {regionSpec(region).label}
              </h1>
            </>
          ) : (
            <h1 className="flex items-center h-10 text-xl min-[360px]:text-2xl md:text-3xl font-bold tracking-wider text-white leading-none">
              {CURRENT_SEASON} SEASON
            </h1>
          )}
        </div>

        <Link
          href="/championship" state={{ from: "map" }}
          onClick={click}
          className="absolute right-4 top-3 md:right-8 md:top-5 z-10 flex h-10 items-center gap-1.5 rounded-xl bg-race-action px-3 text-xs font-bold uppercase tracking-wide text-school-ink web-hover-darken"
          style={OXANIUM}
          data-testid="map-championship-link"
        >
          <TrophyIcon className="w-3.5 h-3.5" /> Standings
        </Link>

        {/* Key to the pins (desktop has the room). */}
        <div className="hidden md:flex absolute right-44 top-8 z-10 items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-[#b6c3d6]" style={{ ...OXANIUM, display: shortMap ? 'none' : undefined }} aria-hidden="true">
          {(['gold', 'silver', 'bronze'] as const).map((tier) => (
            <span key={tier} className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ border: `2px solid ${TIER_COLORS[tier]}` }} />
              {tier}
            </span>
          ))}
          {/* Between seasons no pin is this week's and every round is open, so these two keys hide. */}
          {CURRENT_ROUND !== null && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-race-red" />
              This week
            </span>
          )}
          {openCount < SEASON_CALENDAR.length && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-dashed border-[#7892ad]" />
              Coming up
            </span>
          )}
        </div>

        {/* Status line: what the pointer is on, or the season so far. */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-center px-4 text-center text-xs md:text-sm font-semibold uppercase tracking-wide text-[#c5cede] bg-gradient-to-t from-school-navy to-transparent"
          style={{ ...OXANIUM, height: shortMap ? 32 : inset.bottom }}
          role="status"
          data-testid="map-status"
        >
          {status}
        </div>
      </div>
    </GameLayout>
  );
}
