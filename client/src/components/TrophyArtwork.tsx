import { useId } from "react";
import type { TrophyTier } from "@/lib/trophies";

const CUP_PALETTE: Record<TrophyTier, { light: string; mid: string; dark: string; rim: string; base: string }> = {
  gold: {
    light: '#fff0a8',
    mid: '#e5b949',
    dark: '#8f6514',
    rim: '#ffe484',
    base: '#3b2b0a',
  },
  silver: {
    light: '#ffffff',
    mid: '#c8cfd8',
    dark: '#697380',
    rim: '#e8edf3',
    base: '#2b313a',
  },
  bronze: {
    light: '#f3b98a',
    mid: '#cd7f32',
    dark: '#6e3b10',
    rim: '#e49f66',
    base: '#351c08',
  },
};

/** Sculpted metallic championship cup SVG for bronze / silver / gold trophies. */
export function TrophyCupSvg({
  tier,
  className = "w-8 h-8",
  showcase = false,
}: {
  tier: TrophyTier;
  className?: string;
  showcase?: boolean;
}) {
  const p = CUP_PALETTE[tier];
  const id = useId();
  const gradId = `cup-${id}`;
  const stemId = `stem-${id}`;
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="12" y1="6" x2="36" y2={showcase ? 6 : 30} gradientUnits="userSpaceOnUse">
          {showcase && <stop offset="0%" stopColor={p.dark} />}
          <stop offset={showcase ? "24%" : "0%"} stopColor={p.light} />
          <stop offset={showcase ? "56%" : "48%"} stopColor={p.mid} />
          <stop offset={showcase ? "88%" : "100%"} stopColor={p.dark} />
          {showcase && <stop offset="100%" stopColor={p.mid} />}
        </linearGradient>
        <linearGradient id={stemId} x1="18" y1="30" x2="30" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.light} />
          <stop offset="100%" stopColor={p.dark} />
        </linearGradient>
      </defs>
      {/* Left & right sculpted handles */}
      <path
        d="M14 11H8.5C7.6 11 7 11.7 7.1 12.6C7.8 18.4 10.6 22.3 15.2 23.4"
        stroke={p.mid}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M34 11H39.5C40.4 11 41 11.7 40.9 12.6C40.2 18.4 37.4 22.3 32.8 23.4"
        stroke={p.mid}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Cup bowl */}
      <path
        d="M13 8H35V16.5C35 23.6 30.2 29 24 29C17.8 29 13 23.6 13 16.5V8Z"
        fill={`url(#${gradId})`}
        stroke={p.rim}
        strokeWidth={showcase ? 0.4 : 1}
      />
      {showcase && (
        <path d="M24 13l1.6 3.5 3.9.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.9-.5Z"
          fill={p.dark} opacity=".55" />
      )}
      {/* Specular highlight band */}
      <path
        d="M17 11V17C17 21 19 24.2 21.5 25.8"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth={showcase ? 0.8 : 1.8}
        strokeLinecap="round"
      />
      {/* Top lip */}
      <rect x="11.5" y="6.5" width="25" height="2.6" rx="1.3" fill={p.rim} />
      {/* Stem & collar */}
      <rect x="21.5" y="28.5" width="5" height="7" rx="1" fill={`url(#${stemId})`} />
      <rect x="18" y="34.5" width="12" height="2.8" rx="1.4" fill={p.rim} />
      {/* Plinth base */}
      <path d="M14.5 37.5H33.5L35 42H13L14.5 37.5Z" fill={p.base} stroke={p.mid} strokeWidth="1" />
      <rect x="19" y="39.2" width="10" height="1.4" rx="0.7" fill={p.mid} opacity="0.85" />
    </svg>
  );
}

const BADGE_ACCENTS: Record<string, string> = {
  'pro-win': '#f59e0b',
  'season-champion': '#e5b949',
  'regional-cup': '#38bdf8',
  'daily-5': '#22c55e',
};

export function badgeAccent(id: string) {
  return BADGE_ACCENTS[id] ?? '#a855f7';
}

/** Motorsport vector crest with a short mark for each milestone. */
export function BadgeEmblemSvg({
  id,
  glyph,
  earned,
}: {
  id: string;
  glyph: string;
  earned: boolean;
}) {
  const accent = badgeAccent(id);
  const stroke = earned ? accent : 'rgba(255,255,255,0.22)';
  const fill = earned ? `${accent}22` : 'rgba(255,255,255,0.03)';
  const textFill = earned ? '#ffffff' : 'rgba(255,255,255,0.32)';

  return (
    <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" fill="none" aria-hidden="true">
      {/* Hexagonal FIA-style crest */}
      <path
        d="M22 3L38 11.5V32.5L22 41L6 32.5V11.5L22 3Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={earned ? 1.8 : 1.2}
      />
      <path
        d="M22 6.5L34.8 13.3V30.7L22 37.5L9.2 30.7V13.3L22 6.5Z"
        stroke={earned ? `${accent}55` : 'rgba(255,255,255,0.08)'}
        strokeWidth="0.9"
      />
      {/* Top telemetry chevron */}
      {earned && (
        <path
          d="M17 11.5L22 9L27 11.5"
          stroke={accent}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {/* Emblem mark */}
      <text
        x="22"
        y="25.5"
        textAnchor="middle"
        fill={textFill}
        fontSize={glyph.length >= 3 ? '10.5' : '12.5'}
        fontWeight="700"
        fontFamily="Oxanium, sans-serif"
        letterSpacing="0.04em"
      >
        {glyph}
      </text>
      {/* Bottom timing bar */}
      <rect
        x="15"
        y="30.5"
        width="14"
        height="2"
        rx="1"
        fill={earned ? accent : 'rgba(255,255,255,0.12)'}
      />
    </svg>
  );
}
