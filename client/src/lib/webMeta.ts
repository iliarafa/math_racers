import { Capacitor } from '@capacitor/core';
import { championshipView, DRIVER_STANDINGS, hubView, LANE_RACER_NAME, REGIONAL_CUPS, TRACK_OF_THE_DAY } from './modeNames';

/**
 * Browser-only page chrome: the tab title, the toolbar tint (`theme-color`) and the
 * `data-web` marker that gates the mouse hover layer in `index.css`.
 *
 * None of it may reach the iPhone/iPad app, so `applyPageMeta` and `markWebDocument`
 * return early on native. WKWebView has no tab bar and ignores theme-color anyway.
 */

export const APP_NAME = 'Math Racer';

export const DARK_THEME_COLOR = '#000000';

interface PageEntry {
  /** Page name shown before the app name in the tab. Empty for the landing page. */
  page: string;
}

const PAGES: Record<string, PageEntry> = {
  '/': { page: '' },
  '/first-lap': { page: 'First Lap' },
  '/hub': { page: 'Paddock' },
  '/game': { page: 'Free Practice' },
  '/game/quick-race': { page: 'Quick Race' },
  '/game/free-practice': { page: 'Free Practice' },
  '/game/grand-prix': { page: 'Grand Prix' },
  '/game/daily': { page: TRACK_OF_THE_DAY },
  '/championship': { page: DRIVER_STANDINGS },
  '/garage': { page: 'Garage' },
  '/privacy': { page: 'Privacy Policy' },
  '/strategy': { page: 'Strategy Guide' },
  '/driving-school': { page: 'Flashcards' },
  '/reaction': { page: 'Reaction Test' },
  '/multiplayer': { page: 'Multiplayer' },
  '/regulations': { page: 'Regulations' },
  '/racer-log': { page: 'Racer Log' },
  '/trophies': { page: 'Trophies' },
  '/map': { page: 'Season Map' },
  '/leaderboard': { page: 'Leaderboard' },
  '/lane-racer': { page: LANE_RACER_NAME },
  '/dev/circuit-maps': { page: 'Circuit Maps' },
};

const RACE: PageEntry = { page: 'Race' };
const NOT_FOUND: PageEntry = { page: 'Page not found' };

export interface PageMeta {
  title: string;
  themeColor: string;
}

/** Only a change of screen or tab changes the browser title. */
export function pageMetaFor(location: string): PageMeta {
  const [pathname, search = ''] = location.split('#')[0].split('?');
  const path = pathname.replace(/\/+$/, '') || '/';
  let { page } = PAGES[path] ?? (path.startsWith('/game/') ? RACE : NOT_FOUND);
  if (path === '/hub') {
    const view = hubView(search);
    if (view === 'season') page = 'Season';
    if (view === 'school') page = 'Driving School';
  }
  if (path === '/championship' && championshipView(search) === 'cups') page = REGIONAL_CUPS;
  return {
    title: page ? `${page} · ${APP_NAME}` : APP_NAME,
    themeColor: DARK_THEME_COLOR,
  };
}

/** Apply the page meta to the document. No-op inside the native app. */
export function applyPageMeta(location: string): void {
  if (Capacitor.isNativePlatform()) return;
  const { title, themeColor } = pageMetaFor(location);
  document.title = title;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
}

/**
 * Stamp `data-web` on <html> in browser builds. It gates the web-only mouse hover layer
 * at the end of `index.css`, so it must never be set inside the native app, where it
 * would switch hover on for an iPad with a trackpad. Returns whether it stamped.
 * `root` and `native` are injectable for tests.
 */
export function markWebDocument(
  root: Pick<Element, 'setAttribute'> | undefined = globalThis.document?.documentElement,
  native: boolean = Capacitor.isNativePlatform(),
): boolean {
  if (native || !root) return false;
  root.setAttribute('data-web', '');
  return true;
}
