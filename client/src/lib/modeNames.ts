// Keep the public name independent of the /lane-racer route and saved licence progress.
export const LANE_RACER_NAME = 'Simulator';
export const TRACK_OF_THE_DAY = 'Track of the Day';
export const DRIVER_STANDINGS = 'Driver Standings';
export const REGIONAL_CUPS = 'Regional Cups';

export function hubView(search: string) {
  const params = new URLSearchParams(search);
  if (params.get('school') === '1') return 'school';
  return params.get('season') === '1' ? 'season' : 'paddock';
}

export function championshipView(search: string) {
  return new URLSearchParams(search).get('tab') === 'cups' ? 'cups' : 'standings';
}
