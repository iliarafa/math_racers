import { cn } from "@/lib/utils";
import type { Badge } from "@/lib/trophies";
import { BadgeEmblemSvg } from "@/components/TrophyArtwork";

/** One badge in the Racer Log and Trophies badge rows; motorsport crest with clear goal label when locked. */
export function BadgeTile({ badge, earned }: { badge: Badge; earned: boolean }) {
  const accentBorder =
    !earned
      ? 'border-white/8 bg-white/[0.03]'
      : badge.id === 'pro-win'
        ? 'border-amber-500/45 bg-amber-500/12'
        : badge.id === 'season-champion'
          ? 'border-[#e5b949]/50 bg-[#e5b949]/12'
          : badge.id === 'regional-cup'
            ? 'border-sky-400/45 bg-sky-400/10'
            : badge.id === 'daily-5'
              ? 'border-emerald-500/45 bg-emerald-500/10'
              : 'border-purple-500/50 bg-purple-600/15';

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 min-w-[7.5rem] transition-colors',
        accentBorder,
      )}
      style={{ fontFamily: 'Oxanium, sans-serif' }}
      title={badge.blurb}
      data-testid={`badge-${badge.id}`}
    >
      <BadgeEmblemSvg id={badge.id} glyph={badge.glyph} earned={earned} />
      <span
        className={cn(
          'text-[10px] font-bold uppercase tracking-wider text-center leading-tight',
          earned ? 'text-white' : 'text-white/35',
        )}
      >
        {badge.label}
      </span>
    </div>
  );
}
