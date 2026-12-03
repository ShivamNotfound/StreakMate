import { useEffect, useState } from 'react';
import { getLocalDateString } from '../lib/time';

/**
 * Pure React hook returning today's YYYY-MM-DD calendar date in `timeZone`.
 * Updates automatically when the tab regains focus or midnight passes.
 */
export function useTodayDate(timeZone = 'UTC'): string {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sync = () => setNowMs(Date.now());
    const intervalId = window.setInterval(sync, 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return getLocalDateString(nowMs, timeZone);
}
