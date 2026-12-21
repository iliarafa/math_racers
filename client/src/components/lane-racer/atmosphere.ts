export const FOG_NEAR = 32;
export const FOG_FAR = 155;

// The same haze colour joins the sky, distant geometry and loading screen.
const skies = {
  noon:    { high: '#327bbe', low: '#87cbfa', horizon: '#fff0cf', fog: '#c2d9e2' },
  mist:    { high: '#405f84', low: '#a6cada', horizon: '#ffefcc', fog: '#b0cbd1' },
  coast:   { high: '#287dda', low: '#5cdbfa', horizon: '#fff0cc', fog: '#acdce6' },
  sunset:  { high: '#393980', low: '#e07e9a', horizon: '#ffcb77', fog: '#d69b89' },
  dusk:    { high: '#1e225c', low: '#855caa', horizon: '#ffab79', fog: '#ad7793' },
  night:   { high: '#060e28', low: '#192656', horizon: '#635899', fog: '#353965' },
  neon:    { high: '#100c34', low: '#3b1e63', horizon: '#dd559e', fog: '#61326a' },
};

type Landscape = 'city' | 'pines' | 'palms' | 'hills' | 'desert';

function setting(time: keyof typeof skies, landscape: Landscape, accent: string, ground: string) {
  const night = time === 'night' || time === 'neon';
  return {
    sky: skies[time], landscape, accent, ground, night,
    floodlit: night || time === 'dusk' || time === 'sunset',
  };
}

export type CircuitSetting = ReturnType<typeof setting>;

export const CIRCUIT_SETTINGS: Record<string, CircuitSetting> = {
  melbourne:  setting('coast',  'city',   '#00cdb4', '#377454'),
  china:      setting('mist',   'city',   '#e53947', '#47685a'),
  suzuka:     setting('noon',   'hills',  '#e02e47', '#4b833b'),
  miami:      setting('coast',  'palms',  '#fb55aa', '#0aa7b4'),
  canada:     setting('noon',   'pines',  '#f34746', '#44723c'),
  monaco:     setting('coast',  'city',   '#e32b39', '#455162'),
  barcelona:  setting('noon',   'hills',  '#f94125', '#98764a'),
  austria:    setting('coast',  'pines',  '#df2935', '#618f42'),
  silverstone:setting('mist',   'hills',  '#2381ee', '#315e48'),
  spa:        setting('mist',   'pines',  '#ffbe26', '#265438'),
  hungary:    setting('noon',   'hills',  '#10af89', '#59813d'),
  zandvoort:  setting('coast',  'hills',  '#ff7714', '#bf9c6d'),
  monza:      setting('noon',   'pines',  '#e01022', '#305f36'),
  madrid:     setting('sunset', 'city',   '#ffbf2f', '#514d56'),
  baku:       setting('noon',   'city',   '#3db8e7', '#535c65'),
  malaysia:   setting('mist',   'palms',  '#00ceac', '#317243'),
  singapore:  setting('night',  'city',   '#29d9ff', '#202c49'),
  austin:     setting('noon',   'hills',  '#e73346', '#324e87'),
  mexico:     setting('sunset', 'hills',  '#09cd86', '#376251'),
  brazil:     setting('noon',   'city',   '#ffe337', '#39934e'),
  lasvegas:   setting('neon',   'city',   '#ff52bb', '#392544'),
  qatar:      setting('night',  'desert', '#d94a8c', '#7d5b65'),
  abudhabi:   setting('dusk',   'desert', '#34e0e7', '#11778c'),
};

export function circuitSetting(id: string): CircuitSetting {
  return CIRCUIT_SETTINGS[id] ?? CIRCUIT_SETTINGS.suzuka;
}
