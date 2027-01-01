import { useEffect, useRef, useState } from 'react';
import { DATASET_MAX_AGE } from './refresh-policy';
import { replaceFinderUrl, listenForFinderHistory } from './finder-history';
import { fetchDataset, pollDataset } from './browser-dataset-cache';

type WikiDataset = { fetchedAt: string; mode: 'api' | 'snapshot'; notice: string };
export const PAGE_SIZE = 25;

/** Keeps one dataset fresh. A failed check never replaces what is on screen. */
export function useFinderData<T extends WikiDataset>({ endpoint, initialData, validate, failed, timeout = 45000 }: { endpoint: string; initialData: T; validate: (value: T) => boolean; failed: string; timeout?: number }) {
  const [data, setData] = useState(initialData), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  async function refresh(force = false) {
    active.current?.abort(); const controller = new AbortController(); active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), timeout);
    setLoading(true); setError('');
    try {
      const next = await fetchDataset<T>(endpoint, { force, signal: controller.signal, maxAge: DATASET_MAX_AGE, initialData }, validate);
      // Another server instance may only hold an older copy; keep the newer one.
      setData(current => Date.parse(next.fetchedAt) < Date.parse(current.fetchedAt) ? { ...current, mode: next.mode, notice: next.notice } : next);
    } catch { if (active.current === controller) setError(failed); }
    finally { window.clearTimeout(timer); if (active.current === controller) setLoading(false); }
  }
  useEffect(() => { const stop = pollDataset(endpoint, () => refresh(), DATASET_MAX_AGE); return () => { stop(); active.current?.abort(); }; }, []);
  return { data, loading, error, refresh };
}

/** Search, filters, sorting, page and open entry, kept in the address so links and Back work. */
export function useFinderUrl<F extends Record<string, string>, S extends string>({ item, aliases = [], defaults, sorts, defaultSort, upgrade }: { item: string; aliases?: string[]; defaults: F; sorts: Record<S, string>; defaultSort: NoInfer<S>; upgrade?: (filters: F) => F }) {
  const [query, setQuery] = useState(''), [filters, setFilters] = useState<F>({ ...defaults }), [selectedPage, setSelectedPage] = useState('');
  const [page, setPage] = useState(1), [sort, setSort] = useState<S>(defaultSort), [ready, setReady] = useState(false);
  const keys = Object.keys(defaults) as (keyof F & string)[];
  useEffect(() => {
    const readUrl = () => {
      const params = new URLSearchParams(window.location.search), saved = params.get('sort') ?? '', number = Number(params.get('page'));
      const restored = Object.fromEntries(keys.map(key => [key, params.get(key) ?? defaults[key]])) as F;
      setQuery(params.get('q') || ''); setFilters(upgrade ? upgrade(restored) : restored);
      setSelectedPage([item, ...aliases].map(name => params.get(name)).find(Boolean) || '');
      setSort(Object.hasOwn(sorts, saved) ? saved as S : defaultSort);
      setPage(Number.isFinite(number) ? Math.max(1, Math.floor(number)) : 1); setReady(true);
    };
    readUrl(); return listenForFinderHistory(readUrl);
  }, []);
  useEffect(() => {
    if (!ready) return; const params = new URLSearchParams();
    if (query) params.set('q', query); keys.forEach(key => { if (filters[key] !== defaults[key]) params.set(key, filters[key]); });
    if (selectedPage) params.set(item, selectedPage); if (sort !== defaultSort) params.set('sort', sort); if (page > 1) params.set('page', String(page));
    replaceFinderUrl(`${window.location.pathname}${params.size ? '?' + params.toString() : ''}`);
  }, [query, filters, selectedPage, sort, page, ready]);
  return {
    query, filters, selectedPage, sort, page, ready, setPage,
    // Also called when an entry is ticked: that can move or hide its row, and the open guide must stay.
    select: setSelectedPage,
    search(value: string) { setQuery(value); setPage(1); },
    filter(key: string, value: string) { if (key === 'q') setQuery(value); else setFilters(current => ({ ...current, [key]: value })); setPage(1); },
    remove(key: string) { if (key === 'q') setQuery(''); else setFilters(current => ({ ...current, [key]: defaults[key] })); setPage(1); },
    sortBy(value: string) { setSort(value as S); setPage(1); },
    clear() { setQuery(''); setFilters({ ...defaults }); setPage(1); },
    changed: (key: keyof F) => filters[key] !== defaults[key],
  };
}
export function pageOf<T>(results: T[], page: number) {
  const count = Math.max(1, Math.ceil(results.length / PAGE_SIZE)), current = Math.min(page, count);
  return { count, current, visible: results.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) };
}
export const searchText = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** A tick's saved name: stable across refreshes because wiki page names are. */
export const markKey = (entry: { page: string; id: number }) => searchText(entry.page) || 'id' + entry.id;
