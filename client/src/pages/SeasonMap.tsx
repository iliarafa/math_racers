import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, ChevronLeft, Flag, Gauge, Trophy as TrophyIcon, X } from "lucide-react";
import { GameLayout } from "@/components/layout/GameLayout";
import { TIER_COLORS } from "@/components/RewardStrip";
import { TrophyCupSvg } from "@/components/TrophyArtwork";
import { useGameState } from "@/lib/gameLogic";
import { playCarouselClick } from "@/lib/uiSound";
import { TROPHY_CODES, seasonSlots, type Trophy } from "@/lib/trophies";
import { trophyChampionshipPoints } from "@/lib/championship";
import { weekendForRound } from "@/lib/grandPrixWeekends";
import {
  CURRENT_SEASON,
  MAP_REGIONS,
  SEASON_CALENDAR,
  WORLD_BOUNDS,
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

/** Screen strips the title and the status line cover; regions fit between them. */
const INSET = { top: 84, bottom: 64 };
/** Pin footprint (centre to centre, px) that `spreadPins` keeps apart. */
const PIN_SPACING = 64;
const PIN_SIZE = 40;
const LEADER_DOT = 3;
const BUBBLE = { max: 72, min: 52, perWidth: 0.13, gap: 28, labelBox: 120, edge: 8 };
const GLIDE = { duration: 0.7, ease: [0.4, 0, 0.2, 1] as const };

type LandPaths = { land: string; borders: string };

let landRequest: Promise<LandPaths> | null = null;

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

function describe(row: CalendarRound, trophy: Trophy | undefined): string {
  const head = `Round ${row.round} · ${titleCase(row.name)}`;
  const medal = trophy ? `${trophy.tier} trophy · ${trophyChampionshipPoints(trophy.tier)} pts` : 'not raced yet';
  return `${head} · ${row.circuitName} · ${medal}`;
}

/**
 * The Season Map (v1.4 Complete Season): all 23 rounds of the 2026 calendar on a world map
 * with a season tour path, region zoom, and an interactive circuit preview card to launch
 * a Grand Prix weekend, Free Practice, or the Circuit Guide.
 */
export default function SeasonMap() {
  const { state } = useGameState();
  const [, setLocation] = useLocation();
  const region = parseMapRegion(useSearch());
  const reduceMotion = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(stageRef);

  const [paths, setPaths] = useState<LandPaths | null>(null);
  useEffect(() => {
    let alive = true;
    loadLand().then((p) => { if (alive) setPaths(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const [settledRegion, setSettledRegion] = useState<MapRegion | null>(region);
  const zooming = region !== settledRegion;

  const [hovered, setHovered] = useState<string | null>(null);
  const [selectedRound, setSelectedRound] = useState<CalendarRound | null>(null);

  const click = () => { if (state.soundEnabled) playCarouselClick(); };
  const goRegion = (next: MapRegion | null) => {
    setHovered(null);
    setSelectedRound(null);
    setLocation(next ? `/map?region=${next}` : '/map', { replace: true });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedRound) setSelectedRound(null);
        else if (region) goRegion(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, selectedRound]);

  const slots = seasonSlots(state.trophies, CURRENT_SEASON);
  const trophyFor = (round: number) => slots[round - 1]?.trophy;
  const totalCount = SEASON_CALENDAR.length;
  const racedCount = SEASON_CALENDAR.filter((r) => trophyFor(r.round)).length;

  const vb = useMemo(() => {
    const box = boundsBox(region ? regionSpec(region).bounds : WORLD_BOUNDS);
    const w = size.w || 16;
    const h = size.h || 9;
    return fitViewBoxInset(box, w, h, INSET, region ? 0.06 : 0.01);
  }, [region, size.w, size.h]);
  const vbKey = viewBoxString(vb);

  const pins = useMemo(() => {
    if (!region || !size.w) return [];
    const rows = roundsInRegion(region);
    const truePx = rows.map((r) => toPx(project(r.lng, r.lat), vb, size));
    const placed = spreadPins(truePx, PIN_SPACING);
    return rows.map((row, i) => ({ row, at: truePx[i], pin: placed[i] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  const bubbleSize = Math.round(Math.min(BUBBLE.max, Math.max(BUBBLE.min, size.w * BUBBLE.perWidth)));
  const compactBubbles = bubbleSize < BUBBLE.max;

  const bubbles = useMemo(() => {
    if (region || !size.w) return [];
    const centres = MAP_REGIONS.map((spec) => toPx(centreOf(roundsInRegion(spec.id)), vb, size));
    const placed = spreadPins(centres, bubbleSize + BUBBLE.gap);
    const maxLeft = size.w - BUBBLE.labelBox - BUBBLE.edge;
    return MAP_REGIONS.map((spec, i) => ({
      spec,
      left: Math.max(BUBBLE.edge, Math.min(maxLeft, placed[i].x - BUBBLE.labelBox / 2)),
      top: placed[i].y - bubbleSize / 2,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  const venueDots = useMemo(() => {
    if (region || !size.w) return [];
    return SEASON_CALENDAR.map((row) => ({ row, at: toPx(project(row.lng, row.lat), vb, size) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, vbKey, size.w, size.h]);

  /** Faint season flight path in world coordinates linking Rounds 1 → 23. */
  const tourPathD = useMemo(() => {
    if (SEASON_CALENDAR.length === 0) return '';
    return SEASON_CALENDAR.map((row, i) => {
      const pt = project(row.lng, row.lat);
      return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    }).join(' ');
  }, []);

  const regionRows = region ? roundsInRegion(region) : [];
  const regionRaced = regionRows.filter((r) => trophyFor(r.round));

  const status = hovered
    ?? (region
      ? `${regionRaced.length} of ${regionRows.length} rounds raced here · tap a circuit to preview or race`
      : `${racedCount} of ${totalCount} rounds raced · pick a region to explore`);

  const selectedWeekend = selectedRound ? weekendForRound(selectedRound.round) : undefined;
  const selectedTrophy = selectedRound ? trophyFor(selectedRound.round) : undefined;

  return (
    <GameLayout hideGarageButton lockViewport darkBackground wideContent backHref="/hub">
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 overflow-hidden"
        style={{ width: 'var(--stage-w)', marginLeft: 'calc(50% - var(--stage-w) / 2)' }}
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
          {/* Subtle world telemetry graticule */}
          <g stroke="rgba(255,255,255,0.045)" strokeWidth={0.5} vectorEffect="non-scaling-stroke">
            {[-30, 0, 30, 60].map((lat) => {
              const p1 = project(-170, lat);
              const p2 = project(170, lat);
              return <line key={`lat-${lat}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />;
            })}
            {[-120, -60, 0, 60, 120].map((lng) => {
              const p1 = project(lng, -55);
              const p2 = project(lng, 68);
              return <line key={`lng-${lng}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />;
            })}
          </g>

          {paths && (
            <>
              <path d={paths.land} fill="rgba(255,255,255,0.075)" stroke="rgba(255,255,255,0.30)" strokeWidth={0.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <path d={paths.borders} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={0.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}

          {/* Subtle 2026 season tour path linking rounds in calendar order */}
          {!region && tourPathD && (
            <path
              d={tourPathD}
              fill="none"
              stroke="rgba(225,6,0,0.28)"
              strokeWidth={1.1}
              strokeDasharray="4 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </motion.svg>

        {/* World view: a dot per venue colored by trophy tier */}
        {!region && !zooming && (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            {venueDots.map(({ row, at }) => {
              const t = trophyFor(row.round);
              return (
                <span
                  key={row.round}
                  className="absolute rounded-full"
                  style={{
                    left: at.x - 3.5,
                    top: at.y - 3.5,
                    width: 7,
                    height: 7,
                    backgroundColor: t ? TIER_COLORS[t.tier] : 'rgba(255,255,255,0.72)',
                    boxShadow: t ? `0 0 8px ${TIER_COLORS[t.tier]}` : undefined,
                  }}
                />
              );
            })}
          </div>
        )}

        {!region && !zooming && bubbles.map(({ spec, left, top }, i) => {
          const rows = roundsInRegion(spec.id);
          const raced = rows.filter((r) => trophyFor(r.round)).length;
          const allDone = raced === rows.length && rows.length > 0;
          const label = `${spec.label} · ${raced}/${rows.length} raced`;
          return (
            <motion.button
              key={spec.id}
              type="button"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25, delay: reduceMotion ? 0 : i * 0.05 }}
              className={cn(
                "absolute flex flex-col items-center outline-none rounded-xl focus-visible:ring-2 focus-visible:ring-white web-hover-brighten cursor-pointer",
                compactBubbles ? 'gap-1' : 'gap-1.5',
              )}
              style={{ left, top, width: BUBBLE.labelBox, ...OXANIUM }}
              onClick={() => { click(); goRegion(spec.id); }}
              onMouseEnter={() => setHovered(label)}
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
                  backgroundColor: 'rgba(18,18,22,0.88)',
                  border: `2px solid ${allDone ? TIER_COLORS.gold : 'rgba(255,255,255,0.8)'}`,
                  boxShadow: allDone ? `0 4px 20px ${TIER_COLORS.gold}44` : '0 4px 18px rgba(0,0,0,0.45)',
                }}
              >
                <span className="leading-none">{rows.length}</span>
                {raced > 0 && (
                  <span className="text-[9px] uppercase tracking-wider mt-0.5" style={{ color: allDone ? TIER_COLORS.gold : 'rgba(255,255,255,0.55)' }}>
                    {raced} won
                  </span>
                )}
              </span>
              <span
                className={cn("font-bold uppercase text-white", compactBubbles ? 'text-[10px] tracking-wider' : 'text-xs tracking-widest')}
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
              >
                {spec.label}
              </span>
            </motion.button>
          );
        })}

        {/* Region view: leader lines from a nudged pin's rim back to its true spot. */}
        {region && !zooming && size.w > 0 && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
            {pins.map(({ row, at, pin }) => {
              const line = leaderLine(at, pin, PIN_SIZE / 2, LEADER_DOT);
              return line && (
                <g key={row.round}>
                  <line x1={line.to.x} y1={line.to.y} x2={line.from.x} y2={line.from.y} stroke="rgba(255,255,255,0.45)" strokeWidth={1} />
                  <circle cx={line.to.x} cy={line.to.y} r={LEADER_DOT} fill="rgba(255,255,255,0.85)" />
                </g>
              );
            })}
          </svg>
        )}

        {region && !zooming && pins.map(({ row, pin }, i) => {
          const trophy = trophyFor(row.round);
          const tier = trophy ? TIER_COLORS[trophy.tier] : undefined;
          const isSelected = selectedRound?.round === row.round;
          const label = describe(row, trophy);
          const circle: CSSProperties = isSelected
            ? { backgroundColor: '#e10600', border: `2px solid #ffffff`, color: '#ffffff' }
            : trophy
              ? { backgroundColor: `${tier}33`, border: `3px solid ${tier}`, color: '#ffffff' }
              : { backgroundColor: 'rgba(18,18,22,0.88)', border: '2px solid rgba(255,255,255,0.85)', color: '#ffffff' };

          return (
            <motion.button
              key={row.round}
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: reduceMotion ? 0 : i * 0.03 }}
              className="absolute flex flex-col items-center gap-1 outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-white web-hover-brighten cursor-pointer"
              style={{ left: pin.x - 30, top: pin.y - 20, width: 60, ...OXANIUM }}
              onClick={() => {
                click();
                setSelectedRound(row);
              }}
              onMouseEnter={() => setHovered(label)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(label)}
              onBlur={() => setHovered(null)}
              aria-label={`Select ${label}`}
              data-testid={`map-pin-${row.round}`}
              data-state={trophy ? 'raced' : 'open'}
            >
              <span
                className="relative flex items-center justify-center rounded-full text-sm font-bold"
                style={{ width: PIN_SIZE, height: PIN_SIZE, boxShadow: '0 3px 12px rgba(0,0,0,0.5)', ...circle }}
              >
                <span className="relative">{row.round}</span>
              </span>
              <span
                className="text-[10px] font-bold uppercase tracking-widest leading-none text-white"
                style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
              >
                {TROPHY_CODES[row.circuitId] ?? row.name.slice(0, 3)}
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
                className="flex items-center gap-1 pl-1.5 pr-3 h-8 rounded-full bg-white/10 text-xs font-bold uppercase tracking-widest text-white/80 web-hover-glass cursor-pointer"
                data-testid="map-world"
              >
                <ChevronLeft className="w-4 h-4" /> World
              </button>
              <h1 className="text-2xl md:text-3xl font-bold tracking-wider text-white uppercase leading-none">
                {regionSpec(region).label}
              </h1>
            </>
          ) : (
            <h1 className="text-2xl md:text-3xl font-bold tracking-wider text-white leading-none">
              {CURRENT_SEASON} SEASON
            </h1>
          )}
        </div>

        {/* Right header: Championship quick-link + trophy key */}
        <div className="absolute right-4 top-3 md:right-8 md:top-5 z-10 flex items-center gap-4" style={OXANIUM}>
          <div className="hidden md:flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest text-white/50" aria-hidden="true">
            {(['gold', 'silver', 'bronze'] as const).map((tier) => (
              <span key={tier} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full" style={{ border: `2px solid ${TIER_COLORS[tier]}` }} />
                {tier}
              </span>
            ))}
          </div>
          <Link
            href="/championship"
            onClick={click}
            className="flex items-center gap-1.5 rounded-full border border-[#e5b949]/40 bg-[#e5b949]/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#e5b949] web-hover-brighten"
            data-testid="map-championship-link"
          >
            <TrophyIcon className="w-3.5 h-3.5" /> Standings
          </Link>
        </div>

        {/* Interactive Circuit Preview Drawer when a pin is tapped */}
        <AnimatePresence>
          {selectedRound && selectedWeekend && (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-x-4 bottom-4 md:left-1/2 md:-translate-x-1/2 md:w-[460px] z-20 rounded-2xl border border-white/15 bg-zinc-950/95 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.75)] backdrop-blur-xl"
              style={OXANIUM}
              data-testid="map-circuit-preview"
            >
              <div
                className="absolute inset-x-0 top-0 h-1 rounded-t-2xl"
                style={{ background: selectedWeekend.gradient }}
              />
              <button
                type="button"
                onClick={() => setSelectedRound(null)}
                className="absolute right-3 top-3 w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-4 pr-6">
                {selectedWeekend.setupTrackImage && (
                  <img
                    src={selectedWeekend.setupTrackImage}
                    alt={`${selectedRound.name} circuit`}
                    className="w-20 h-16 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold uppercase tracking-[0.24em] text-white/45">
                    Round {selectedRound.round} · {selectedWeekend.simLapCount} Laps
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <img
                      src={selectedWeekend.flagImage}
                      alt={`${selectedRound.country} flag`}
                      className="w-6 h-4 rounded-[2px] object-cover shrink-0"
                    />
                    <span className="text-lg font-bold uppercase tracking-wider text-white truncate">
                      {selectedRound.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-white/55 truncate mt-0.5">
                    {selectedRound.circuitName}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
                    {selectedTrophy ? (
                      <span className="inline-flex items-center gap-1" style={{ color: TIER_COLORS[selectedTrophy.tier] }}>
                        <TrophyCupSvg tier={selectedTrophy.tier} className="w-4 h-4" />
                        {selectedTrophy.tier} · {trophyChampionshipPoints(selectedTrophy.tier)} pts
                      </span>
                    ) : (
                      <span className="text-white/40">Not raced yet</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    click();
                    setLocation(`/game/grand-prix?round=${selectedRound.round}`);
                  }}
                  className="col-span-3 sm:col-span-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#e10600] py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-white web-hover-brighten cursor-pointer"
                  data-testid="preview-start-gp"
                >
                  <Flag className="w-3.5 h-3.5" /> Grand Prix
                </button>
                <button
                  type="button"
                  onClick={() => {
                    click();
                    setLocation(`/game/free-practice?circuit=${selectedRound.circuitId}`);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-white web-hover-glass cursor-pointer"
                  data-testid="preview-start-fp"
                >
                  <Gauge className="w-3.5 h-3.5" /> Practice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    click();
                    setLocation(`/circuit/${selectedRound.circuitId}?region=${selectedRound.region}`);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-white/80 web-hover-glass cursor-pointer"
                  data-testid="preview-circuit-guide"
                >
                  <BookOpen className="w-3.5 h-3.5" /> Guide
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status line (hidden when preview card is open) */}
        {!selectedRound && (
          <div
            className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center px-4 text-center text-xs md:text-sm uppercase tracking-widest text-white/70"
            style={{ ...OXANIUM, height: INSET.bottom }}
            role="status"
            data-testid="map-status"
          >
            {status}
          </div>
        )}
      </div>
    </GameLayout>
  );
}
