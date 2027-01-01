import { useEffect, useState } from 'react';
import type { ScheduleData } from './schedules';
import { fetchDataset, pollDataset } from './browser-dataset-cache';

/** Shared wiki schedule refresh and one-second clock for every countdown. */
export function useSchedules(initialData: ScheduleData) {
  const [data, setData] = useState(initialData), [now, setNow] = useState<number | null>(null), [checking, setChecking] = useState(true);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      if (alive) setChecking(true);
      try {
        const next = await fetchDataset<ScheduleData>('/api/schedules.json', { force: false, signal: AbortSignal.timeout(22000), maxAge: 15 * 60 * 1000 }, next => !!next.hunts?.length && next.seasons?.length === 4 && !!next.seasonDuration);
        if (alive) setData(current => Date.parse(next.fetchedAt) < Date.parse(current.fetchedAt) ? { ...current, mode: next.mode } : next);
      } catch { if (alive) setData(current => ({ ...current, mode: 'snapshot' })); }
      finally { if (alive) setChecking(false); }
    }
    const stopRefresh = pollDataset('/api/schedules.json', () => refresh(), 15 * 60 * 1000, () => refresh());
    return () => { alive = false; stopRefresh(); };
  }, []);
  useEffect(() => {
    const tick = () => setNow(Date.now()); tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return { data, now, checking };
}
