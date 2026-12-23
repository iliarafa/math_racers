import type { ReactElement, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Trophy } from 'lucide-react';
import { StartFlag } from '@/components/StartFlag';
import { cn } from '@/lib/utils';
import { playCarouselClick } from '@/lib/uiSound';
import logoImage from '@assets/logo-white.svg';
import './RaceSetupCard.css';
import type { SetupRowSpec } from './SetupRow';

export type { SetupOption, SetupRowSpec } from './SetupRow';

const TONE_COLORS = {
  green: '#16a34a',
  amber: '#f59e0b',
  red: '#dc2626',
} as const;

export interface RaceSetupCardProps {
  screen?: { backLabel: string; backTestId?: string; video?: string } & (
    { backHref: string } | { onBack: () => void }
  );
  motionKey: string;
  testId: string;
  header: {
    eyebrow?: string;
    title: string;
    flagSrc?: string;
    phase?: ReactNode;
  };
  mapImageSrc?: string;
  mapStageClass?: string;
  invertMap?: boolean;
  rows: SetupRowSpec[];
  readouts?: { label: string; value: string }[];
  start: { label: string; laps?: number; tone?: keyof typeof TONE_COLORS; onStart: () => void; disabled?: boolean; testId?: string };
  onBack?: () => void;
  leaderboardHref?: string;
  helpText?: string;
  soundEnabled?: boolean;
  children?: ReactNode;
}

function SetupSheet({ trigger, title, testId, children }: {
  trigger: ReactElement;
  title: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="setup-overlay" />
        <Dialog.Content className="setup-sheet" data-testid={testId} aria-describedby={undefined}>
          <Dialog.Title>{title}</Dialog.Title>
          <div className="setup-options">{children}</div>
          <Dialog.Close className="setup-dismiss web-hover-brighten">Back to setup</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SetupChoice({ spec, click, useSheet }: { spec: SetupRowSpec; click: () => void; useSheet: boolean }) {
  const selected = spec.options.find(option => option.id === spec.selectedId) ?? spec.options[0];
  const label = <span className="setup-label">{spec.label}</span>;

  if (spec.id === 'laps' || spec.id === 'chase-cam' || spec.id === 'power-ups') {
    return (
      <div className="setup-field" role="group" aria-label={spec.label} data-testid={`setup-row-${spec.id}`}>
        {label}
        <div className="flex gap-1 ml-auto">
          {spec.options.map(option => (
            <button key={option.id} type="button" aria-pressed={spec.selectedId === option.id}
              onClick={() => { click(); spec.onSelect(option.id); }}
              className="h-11 w-12 rounded-[10px] font-bold uppercase">
              {option.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const interactive = spec.options.length > 1;
  const field = (
    <>
      {label}
      <span className="ml-auto flex items-center gap-2 font-bold uppercase" data-testid={`setup-value-${spec.id}`}>
        {selected?.label}
        {interactive && <ChevronDown size={18} aria-hidden />}
      </span>
    </>
  );

  if (useSheet && interactive) {
    return (
      <SetupSheet title={spec.label} trigger={
        <button type="button" className="setup-field" onClick={click} data-testid={`setup-row-${spec.id}`}>
          {field}
        </button>
      }>
        {spec.options.map(option => (
          <Dialog.Close key={option.id} type="button" aria-pressed={spec.selectedId === option.id}
            onClick={() => { click(); spec.onSelect(option.id); }}>
            {option.thumb && <img src={option.thumb} style={option.thumbStyle} alt="" className="h-11 w-12 object-contain" />}
            {option.label}
            {spec.selectedId === option.id && <Check size={18} aria-hidden />}
          </Dialog.Close>
        ))}
      </SetupSheet>
    );
  }

  return (
    <div className="setup-field relative focus-within:ring-2 focus-within:ring-white/80">
      {field}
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
  screen,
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

  const flag = header.flagSrc && <img src={header.flagSrc} alt="" className="h-5 w-[30px] object-cover rounded" />;
  const setup = (
    <motion.div
      key={motionKey}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
      className={cn('circuit-setup text-white select-none', screen ? 'pole-setup'
        : 'embedded-setup rounded-[20px] backdrop-blur-xl bg-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.3)]')}
      data-testid={testId}
    >
      <div className="setup-circuit min-w-0">
        <div className="setup-eyebrow relative flex items-center min-h-8 mb-1">
          <span className={cn('setup-label', !screen && 'pr-7')}>{screen && flag}{header.eyebrow}</span>
          {helpText && (
            <SetupSheet title={header.eyebrow ?? header.title} testId="setup-help-sheet" trigger={
              <button type="button" onClick={click} className="setup-help" aria-label="How this mode works" data-testid="setup-help">
                <CircleHelp size={20} />
              </button>
            }>
              <p>{helpText}</p>
            </SetupSheet>
          )}
        </div>
        <div className="flex items-center justify-center gap-2" aria-live="polite">
          {!screen && flag}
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
        {rows.filter(row => row.id !== 'track').map(spec => (
          <SetupChoice key={spec.id} spec={spec} click={click} useSheet={!!screen} />
        ))}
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
          style={{ backgroundColor: start.disabled ? '#999999' : start.tone && TONE_COLORS[start.tone] }}
          data-testid={start.testId ?? "button-start-race"}
        >
          {screen ? <StartFlag /> : (
            <span aria-hidden className="w-6 h-4 -skew-x-12" style={{ background: 'repeating-conic-gradient(white 0 25%, transparent 0 50%) 0 0 / 8px 8px' }} />
          )}
          <span>
            {start.label}
            {start.laps !== undefined && <span data-testid="setup-readout-laps"> · {start.laps} laps</span>}
          </span>
        </motion.button>
      </div>
      {(onBack || leaderboardHref) && (
        <div className="setup-footer flex justify-around items-center text-xs font-semibold uppercase tracking-wider text-white/80">
          {onBack && (
            <button type="button" onClick={() => { click(); onBack(); }}
              className="flex items-center justify-center gap-1 min-h-11 px-2 uppercase hover:text-white"
              data-testid="button-back-menu">
              <ChevronLeft size={16} /> Back
            </button>
          )}
          {leaderboardHref && (
            <Link href={leaderboardHref} onClick={click} className="flex items-center justify-center gap-1.5 min-h-11 px-2 hover:text-white">
              <Trophy size={16} /> Leaderboard
            </Link>
          )}
        </div>
      )}
    </motion.div>
  );

  if (!screen) return <div className="flex flex-col items-center w-full my-auto shrink-0">{setup}</div>;

  return (
    <div className="setup-screen">
      {screen.video && (
        <div className="menu-backdrop absolute inset-0" aria-hidden="true">
          <video autoPlay loop muted playsInline>
            <source src={screen.video} type="video/mp4" />
          </video>
        </div>
      )}
      <header>
        {'onBack' in screen ? (
          <button type="button" onClick={() => { click(); screen.onBack(); }} aria-label={screen.backLabel} data-testid={screen.backTestId}>
            <ChevronLeft size={22} />
          </button>
        ) : (
          <Link href={screen.backHref} onClick={click} aria-label={screen.backLabel} data-testid={screen.backTestId}>
            <ChevronLeft size={22} />
          </Link>
        )}
        <img src={logoImage} alt="Math Racer" />
      </header>
      <main>{setup}</main>
    </div>
  );
}
