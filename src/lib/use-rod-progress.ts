import { useEffect, useState } from 'react';
import { readRodProgress } from './rod-checklist';

const STORAGE = 'fisch-finder-rod-progress-v1';
// Kept for the visit when the browser blocks storage.
let visit: Record<string, true> = {};
export function useRodProgress() {
  const [progress, setProgress] = useState<Record<string, true>>({}), [storageAvailable, setStorageAvailable] = useState(true);
  useEffect(() => {
    const read = () => { try { visit = readRodProgress(localStorage.getItem(STORAGE)); } catch { setStorageAvailable(false); } setProgress(visit); };
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE || event.key === null) read(); };
    read(); window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  function save(next: Record<string, true>) {
    visit = next; setProgress(next);
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); setStorageAvailable(true); } catch { setStorageAvailable(false); }
  }
  const without = (keys: string[]) => Object.fromEntries(Object.entries(visit).filter(([key]) => !keys.includes(key))) as Record<string, true>;
  return { progress, storageAvailable, toggle: (key: string) => save(visit[key] ? without([key]) : { ...visit, [key]: true }), clear: (keys: string[]) => save(without(keys)) };
}
