import type { FactStats } from "./factMastery";
import { profileKey } from "./driverProfiles";

export function roomEndpoints(configured: string | undefined, origin: string) {
  try {
    const url = new URL(configured?.trim() || origin);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && (url.origin === origin ||
      ["localhost", "127.0.0.1"].includes(url.hostname)))) return null;
    return {
      http: url.origin + "/api/multiplayer",
      ws: (url.protocol === "https:" ? "wss://" : "ws://") + url.host + "/ws",
    };
  } catch { return null; }
}

// Seed the first matches with recent addition fluency. Send only a band, never a profile.
export function startingBand(stats: FactStats) {
  const recent = Object.entries(stats).filter(([key]) => /^\d+\+\d+$/.test(key))
    .map(([, stat]) => stat).sort((a,b) => b.lastAt - a.lastAt).slice(0, 30);
  const seen = recent.reduce((n, row) => n + row.seen, 0);
  if (seen < 10) return 0;
  const accuracy = recent.reduce((n, row) => n + row.correct, 0) / seen;
  const clean = recent.filter(row => row.ewmaMs > 0);
  if (accuracy < 0.75 || !clean.length) return 0;
  const ms = clean.reduce((n, row) => n + row.ewmaMs, 0) / clean.length;
  return ms < 2000 && accuracy >= 0.95 ? 3 : ms < 3500 && accuracy >= 0.85 ? 2 : ms < 5500 ? 1 : 0;
}

export function matchRating(stats: FactStats) {
  try {
    const value = localStorage.getItem(profileKey("multiplayerRating"));
    if (value && Number.isFinite(+value) && +value >= 0 && +value <= 4) return +value;
  } catch { /* device storage unavailable */ }
  return startingBand(stats);
}

export function recordMatch(stats: FactStats, won: boolean) {
  const next = Math.max(0, Math.min(4, matchRating(stats) + (won ? 0.25 : -0.25)));
  try { localStorage.setItem(profileKey("multiplayerRating"), String(next)); } catch { /* optional */ }
}
