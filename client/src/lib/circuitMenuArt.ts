import { CIRCUITS } from '@/lib/gameLogic';
import { CURRENT_GRAND_PRIX } from '@/lib/currentGrandPrix';

import circuitSpaBlack from '@/assets/circuit_spa_black.png';
import circuitMonacoBlack from '@/assets/circuit_monaco_black.png';
import circuitMonzaBlack from '@/assets/circuit_monza_black.png';
import circuitSuzukaBlack from '@/assets/circuit_suzuka_black.png';
import circuitSilverstoneBlack from '@/assets/circuit_silverstone_black.png';
import circuitHungaryBlack from '@/assets/circuit_hungary_black.png';
import circuitZandvoort from '@/assets/circuit_zandvoort.png';
import madridSetupTrack from '@/assets/madrid_setup_track.png';
import bakuSetupTrack from '@/assets/baku_setup_track.png';
import malaysiaSetupTrack from '@/assets/malaysia_setup_track.png';
import singaporeSetupTrack from '@/assets/singapore_setup_track.png';
import austinSetupTrack from '@/assets/austin_setup_track.png';
import mexicoSetupTrack from '@/assets/mexico_setup_track.png';
import brazilSetupTrack from '@/assets/brazil_setup_track.png';
import lasVegasSetupTrack from '@/assets/lasvegas_setup_track.png';
import qatarSetupTrack from '@/assets/qatar_setup_track.png';
import abuDhabiSetupTrack from '@/assets/abudhabi_setup_track.png';

import flagBelgium from '@/assets/flag_belgium.png';
import flagMonaco from '@/assets/flag_monaco.png';
import flagItaly from '@/assets/flag_italy.png';
import flagJapan from '@/assets/flag_japan.png';
import flagUK from '@/assets/flag_uk.png';
import flagHungary from '@/assets/flag_hungary.png';
import flagNetherlands from '@/assets/flag_netherlands.png';
import flagSpain from '@/assets/flag_spain.png';
import flagAzerbaijan from '@/assets/flag_azerbaijan.png';
import flagMalaysia from '@/assets/flag_malaysia.png';
import flagSingapore from '@/assets/flag_singapore.png';
import flagUS from '@/assets/flag_us.png';
import flagMexico from '@/assets/flag_mexico.png';
import flagBrazil from '@/assets/flag_brazil.png';
import flagQatar from '@/assets/flag_qatar.png';
import flagUAE from '@/assets/flag_uae.png';

export interface CircuitMenuArt {
  /** Thin-line `_black` silhouette, rendered inverted on the dark setup card. */
  image: string;
  flag: string;
  /**
   * `false` when `image` is full-colour detail art (sector ribbon, DRS zones, start line)
   * that must NOT be inverted on the card. Defaults to `true` (black line art).
   */
  invert?: boolean;
}

/**
 * The circuits selectable in the setup menus, and their art — the single source of truth
 * that replaced three divergent per-page maps.
 *
 * This map is BOTH the silhouette/flag source AND the selection gate: a circuit is
 * pickable in Lane Racer / Multiplayer iff it appears here. Only circuits with proper
 * Spa-style thin-line `_black` art (~360px canvas, matching stroke weight) belong.
 *
 * Miami, Canada, Barcelona and Austria were removed because their menu images were heavy
 * raster imports (up to 6175px) that invert to a much thicker, brighter stroke than Spa —
 * an asset problem CSS can't fix. To restore any of them, add real thin-line art here; no
 * other file needs to change.
 */
export const CIRCUIT_MENU_ART: Record<string, CircuitMenuArt> = {
  spa: { image: circuitSpaBlack, flag: flagBelgium },
  monaco: { image: circuitMonacoBlack, flag: flagMonaco },
  monza: { image: circuitMonzaBlack, flag: flagItaly },
  suzuka: { image: circuitSuzukaBlack, flag: flagJapan },
  silverstone: { image: circuitSilverstoneBlack, flag: flagUK },
  hungary: { image: circuitHungaryBlack, flag: flagHungary },
  // Zandvoort art is the ~700px rotation silhouette (not thin-line _black) — fine while
  // the menu is locked to the current GP; revisit if the full picker reopens.
  zandvoort: { image: circuitZandvoort, flag: flagNetherlands },
  // Madrid uses the same full-colour detail map as the Free Practice / GP setup card
  // (sector ribbon, DRS zones, start line) — shown as-is, never inverted.
  madrid: { image: madridSetupTrack, flag: flagSpain, invert: false },
  // Baku, like Madrid, uses the full-colour setup map (sector ribbon, start line) — never inverted.
  baku: { image: bakuSetupTrack, flag: flagAzerbaijan, invert: false },
  // Malaysia (Sepang), like Madrid and Baku, uses the full-colour setup map — never inverted.
  malaysia: { image: malaysiaSetupTrack, flag: flagMalaysia, invert: false },
  // Singapore (Marina Bay), like Madrid, Baku and Malaysia, uses the full-colour setup map — never inverted.
  singapore: { image: singaporeSetupTrack, flag: flagSingapore, invert: false },
  // Austin (Circuit of the Americas), like the rounds before it, uses the full-colour setup map — never inverted.
  austin: { image: austinSetupTrack, flag: flagUS, invert: false },
  // Mexico City (Autódromo Hermanos Rodríguez), like the rounds before it, uses the full-colour setup map — never inverted.
  mexico: { image: mexicoSetupTrack, flag: flagMexico, invert: false },
  // São Paulo (Interlagos), like the rounds before it, uses the full-colour setup map — never inverted.
  brazil: { image: brazilSetupTrack, flag: flagBrazil, invert: false },
  // Las Vegas (Strip Circuit), like the rounds before it, uses the full-colour setup map — never inverted.
  lasvegas: { image: lasVegasSetupTrack, flag: flagUS, invert: false },
  // Qatar (Lusail), like the rounds before it, uses the full-colour setup map — never inverted.
  qatar: { image: qatarSetupTrack, flag: flagQatar, invert: false },
  // Abu Dhabi (Yas Marina), like the rounds before it, uses the full-colour setup map — never inverted.
  abudhabi: { image: abuDhabiSetupTrack, flag: flagUAE, invert: false },
};

/**
 * 1.3.11: the track picker is **locked to the current GP circuit** because the other circuits'
 * menu art is still inconsistent in stroke/size (an asset problem). 1.3.12 ships fresh,
 * consistent `_black` PNGs for every circuit — set this to `false` (and add the remaining
 * circuits to `CIRCUIT_MENU_ART`) to re-open the full picker in both Lane Racer and Multiplayer.
 */
export const LOCK_MENU_TO_CURRENT_GP = true;

/**
 * Circuits pickable in the setup menus, in `CIRCUITS` order. While locked, this collapses to
 * just the current GP circuit, so Lane Racer / Multiplayer show a single, non-interactive TRACK
 * row (see `SetupRow`'s single-option branch).
 */
export const MENU_CIRCUITS = CIRCUITS.filter((c) => {
  if (!(c.id in CIRCUIT_MENU_ART)) return false;
  if (LOCK_MENU_TO_CURRENT_GP) return c.id === CURRENT_GRAND_PRIX.circuitId;
  return true;
});
