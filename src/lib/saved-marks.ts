import { useEffect, useState } from 'react';
import type { Marks } from './read-marks';
import { readMarks } from './read-marks';

/** Ticks saved in this browser and shared between its tabs. One hook per list. */
export function createSavedMarks(storageKey: string, read: (value: string | null) => Marks = readMarks) {
  // Kept for the visit when the browser blocks storage.
  let visit: Marks = {};
  return function useSavedMarks() {
    const [progress, setProgress] = useState<Marks>({}), [storageAvailable, setStorageAvailable] = useState(true);
    useEffect(() => {
      const load = () => { try { visit = read(localStorage.getItem(storageKey)); } catch { setStorageAvailable(false); } setProgress(visit); };
      const onStorage = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) load(); };
      load(); window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }, []);
    function save(next: Marks) {
      visit = next; setProgress(next);
      try { localStorage.setItem(storageKey, JSON.stringify(next)); setStorageAvailable(true); } catch { setStorageAvailable(false); }
    }
    const without = (keys: string[]) => { const drop = new Set(keys); return Object.fromEntries(Object.entries(visit).filter(([key]) => !drop.has(key))) as Marks; };
    return { progress, storageAvailable, toggle: (key: string) => save(visit[key] ? without([key]) : { ...visit, [key]: true }), clear: (keys: string[]) => save(without(keys)) };
  };
}
