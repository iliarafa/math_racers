import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import { ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Trophy, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { playCarouselClick } from '@/lib/uiSound';
import './RaceSetupCard.css';
import type { SetupRowSpec } from './SetupRow';

export type { SetupOption, SetupRowSpec } from './SetupRow';

const TONE_COLORS = {
  green: '#16a34a',
  amber: '#f59e0b',
  red: '#dc2626',
} as const;

export interface RaceSetupCardProps {
  /** Distinguishes surfaces for animation identity. */
  motionKey: string;
  testId: string;
  header: {
    /** Small tracked line above the title, e.g. `ROUND 11`. */
    eyebrow?: string;
    title: string;
    flagSrc?: string;
    /** Phase tabs or any other header control. Progression state, not a setting. */
    phase?: React.ReactNode;
  };
  /** Circuit silhouette for the hero band. Omit to drop the band entirely. */
  mapImageSrc?: string;
  /** Tailwind height classes for the hero band; per-circuit art needs different room. */
  mapStageClass?: string;
  /** Black line art needs inverting on a dark card. */
  invertMap?: boolean;
  rows: SetupRowSpec[];
  /** Values that are shown but not chosen, e.g. LAPS 100. */
  readouts?: { label: string; value: string }[];
  start: { label: string; tone: keyof typeof TONE_COLORS; onStart: () => void; disabled?: boolean };
  onBack?: () => void;
  leaderboardHref?: string;
  /** Mode rules, reachable from the "?" — not shown before every race. */
  helpText?: string;
  soundEnabled?: boolean;
  /** Extra content below the rows, e.g. Multiplayer's room code. */
  children?: React.ReactNode;
}

function SetupChoice({ spec, click }: { spec: SetupRowSpec; click: () => void }) {
  const selected = spec.options.find(option => option.id === spec.selectedId) ?? spec.options[0];
  const label = <span className="setup-label">{spec.label}</span>;

  if (spec.id === 'laps' || spec.id === 'chase-cam') {
    return (
      <div className="setup-field" role="group" aria-label={spec.label} data-testid={`setup-row-${spec.id}`}>
        {label}
        <div className="flex gap-1 ml-auto">
          {spec.options.map(option => (
            <button key={option.id} type="button" aria-pressed={spec.selectedId === option.id}
              onClick={() => { click(); spec.onSelect(option.id); }}
              className="h-11 w-12 sm:w-16 rounded-lg font-bold uppercase hover:bg-white/10 aria-pressed:bg-white/20 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-white/75">
              {option.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const interactive = spec.options.length > 1;
  return (
    <div className="setup-field relative focus-within:ring-2 focus-within:ring-white/80">
      {label}
      <div className="ml-auto flex items-center gap-2 font-bold uppercase" data-testid={`setup-value-${spec.id}`}>
        {selected?.thumb
          ? <img src={selected.thumb} alt={selected.label} style={selected.thumbStyle} className="h-11 w-12 object-contain" />
          : selected?.label}
        {interactive && <ChevronDown size={18} aria-hidden />}
      </div>
      {interactive && (
        <select aria-label={spec.label} value={spec.selectedId} data-testid={`setup-row-${spec.id}`}
          onChange={event => { click(); spec.onSelect(event.target.value); }}
          className="absolute inset-0 w-full h-full cursor-pointer opacity-0 text-base text-black bg-white">
          {spec.options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      )}
    </div>
  );
}

export function RaceSetupCard({
  motionKey,
  testId,
  header,
  mapImageSrc,
  mapStageClass,
  invertMap = true,
  rows,
  readouts,
  start,
  onBack,
  leaderboardHref,
  helpText,
  soundEnabled = true,
  children,
}: RaceSetupCardProps) {
  const [helpOpen, setHelpOpen] = useState(false);

  const click = () => {
    if (soundEnabled) playCarouselClick();
  };

  const track = rows.find(row => row.id === 'track');
  const canChangeTrack = track && track.options.length > 1;
  const changeTrack = (direction: number) => {
    if (!canChangeTrack) return;
    const index = track.options.findIndex(option => option.id === track.selectedId);
    const count = track.options.length;
    click();
    track.onSelect(track.options[(index + direction + count) % count].id);
  };

  return (
    <div className="flex flex-col items-center w-full my-auto shrink-0">
      <motion.div
        key={motionKey}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="circuit-setup text-white rounded-[20px] select-none backdrop-blur-xl bg-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.3)]"
        data-testid={testId}
      >
        <div className="setup-circuit min-w-0">
          <div className="relative flex items-center min-h-8 mb-1">
            <span className="setup-label pr-7">{header.eyebrow}</span>
            {helpText && (
              <button type="button" onClick={() => { click(); setHelpOpen(true); }}
                className="absolute -right-2 size-11 grid place-items-center text-white/80 hover:text-white"
                aria-label="How this mode works" data-testid="setup-help">
                <CircleHelp size={20} />
              </button>
            )}
          </div>
          <div className="flex items-center justify-center gap-2" aria-live="polite">
            {header.flagSrc && <img src={header.flagSrc} alt="" className="h-5 w-[30px] object-cover rounded" />}
            <h2 className="text-[clamp(20px,6vw,28px)] font-bold uppercase leading-tight">{header.title}</h2>
          </div>
          <div className={cn('setup-map flex items-center justify-center gap-1 my-2', mapStageClass)}>
            {canChangeTrack && (
              <button type="button" aria-label="Previous circuit" className="setup-arrow" onClick={() => changeTrack(-1)}>
                <ChevronLeft />
              </button>
            )}
            {mapImageSrc && (
              <img src={mapImageSrc} alt={`${header.title} circuit`} className="h-full min-w-0 flex-1 object-contain"
                style={invertMap ? { filter: 'invert(1)' } : undefined} />
            )}
            {canChangeTrack && (
              <button type="button" aria-label="Next circuit" className="setup-arrow" onClick={() => changeTrack(1)}>
                <ChevronRight />
              </button>
            )}
          </div>
        </div>

        <div className="setup-controls min-w-0 flex flex-col gap-2">
          {header.phase}
          {rows.filter(row => row.id !== 'track').map(spec => <SetupChoice key={spec.id} spec={spec} click={click} />)}
          {readouts?.map(r => (
            <div key={r.label} className="setup-field" data-testid={`setup-readout-${r.label.toLowerCase()}`}>
              <span className="setup-label">{r.label}</span>
              <span className="font-bold uppercase text-white/85">{r.value}</span>
            </div>
          ))}
          {children}
          <motion.button
            type="button"
            disabled={start.disabled}
            whileTap={!start.disabled ? { scale: 0.98 } : undefined}
            onClick={() => { click(); start.onStart(); }}
            className="setup-start flex items-center justify-center gap-3 mt-2 min-h-[54px] rounded-xl font-bold text-base md:text-lg uppercase tracking-wider web-hover-brighten disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ backgroundColor: start.disabled ? '#999999' : TONE_COLORS[start.tone] }}
            data-testid="button-start-race"
          >
            <span aria-hidden className="w-6 h-4 -skew-x-12" style={{ background: 'repeating-conic-gradient(white 0 25%, transparent 0 50%) 0 0 / 8px 8px' }} />
            {start.label}
          </motion.button>
        </div>
        <div className="setup-footer flex justify-around items-center text-xs font-semibold uppercase tracking-wider text-white/80">
          {onBack && (
            <button type="button" onClick={() => { click(); onBack(); }}
              className="flex items-center justify-center gap-1 min-h-11 px-2 uppercase hover:text-white"
              data-testid="button-back-menu">
              <ChevronLeft size={16} /> Back
            </button>
          )}
          {leaderboardHref && (
            <Link href={leaderboardHref} className="flex items-center justify-center gap-1.5 min-h-11 px-2 hover:text-white">
              <Trophy size={16} /> Leaderboard
            </Link>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {helpOpen && helpText && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6"
            style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}
            onClick={() => setHelpOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="w-full max-w-sm max-h-full overflow-y-auto rounded-[20px] p-6 backdrop-blur-xl"
              style={{
                backgroundColor: 'rgba(30,30,32,0.96)',
              }}
              onClick={(e) => e.stopPropagation()}
              data-testid="setup-help-sheet"
            >
              <div className="flex items-center justify-between mb-3">
                <h3
                  className="text-base font-bold uppercase tracking-wider text-white"
                  style={{ fontFamily: 'Oxanium, sans-serif' }}
                >
                  {header.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="text-white/50 hover:text-white transition-colors"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <p
                className="text-white/70"
                style={{ fontFamily: 'Oxanium, sans-serif', fontSize: '0.8rem', lineHeight: 1.6 }}
              >
                {helpText}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
