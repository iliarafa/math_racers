import { cn } from "@/lib/utils";
import type { Badge } from "@/lib/trophies";
import { badgeAccent, BadgeEmblemSvg } from "@/components/TrophyArtwork";

/** One badge in the Racer Log and Trophies badge rows; motorsport crest with clear goal label when locked. */
export function BadgeTile({ badge, earned }: { badge: Badge; earned: boolean }) {
  const accent = badgeAccent(badge.id);

  return (
    <div
      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 min-w-[7.5rem]"
      style={{
        fontFamily: 'Oxanium, sans-serif',
        borderColor: earned ? `${accent}80` : undefined,
        backgroundColor: earned ? `${accent}1f` : undefined,
      }}
      title={badge.blurb}
      data-testid={`badge-${badge.id}`}
    >
      <BadgeEmblemSvg id={badge.id} glyph={badge.glyph} earned={earned} />
      <span
        className={cn(
          'text-[10px] font-bold uppercase tracking-wider text-center leading-tight',
          earned ? 'text-white' : 'text-white/55',
        )}
      >
        {badge.label}
        <span className="sr-only"> · {earned ? 'Earned' : 'Locked'} · {badge.blurb}</span>
      </span>
    </div>
  );
}
