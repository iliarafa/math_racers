import { useEffect, useMemo, useState } from 'react';
import { featuredWeekend, type GrandPrixWeekend } from '@/lib/grandPrixWeekends';
import { localDayString } from '@/lib/dailyStreak';
import { msUntilNextLocalDay } from '@/lib/trackOfTheDay';

/**
 * The featured weekend (the track of the day between seasons), kept current on a screen that
 * stays open: it rolls over at local midnight and re-checks the date whenever the app or tab
 * comes back to the foreground (a phone that slept through midnight).
 */
export function useFeaturedWeekend(): GrandPrixWeekend {
  const [day, setDay] = useState(() => localDayString());

  useEffect(() => {
    const refresh = () => setDay(localDayString());
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        refresh();
        arm();
      }, msUntilNextLocalDay() + 1000);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refresh();
        arm();
      }
    };
    arm();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);

  return useMemo(() => featuredWeekend(day), [day]);
}
