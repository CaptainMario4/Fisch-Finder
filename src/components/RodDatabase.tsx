import DatasetRefreshButton from './DatasetRefreshButton';
import { DATASET_MAX_AGE } from '../lib/refresh-policy';
import { replaceFinderUrl, listenForFinderHistory } from '../lib/finder-history';
import { fetchDataset, pollDataset } from '../lib/browser-dataset-cache';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Rod, RodDataset } from '../lib/rods';
import type { ScheduleData } from '../lib/schedules';
import { progressKey, rodChecklist, rodMethod, rodMethods } from '../lib/rod-checklist';
import { useRodProgress } from '../lib/use-rod-progress';
import { useRodQuests } from '../lib/use-rod-quests';
import RodGuide from './RodGuide';
import ScheduleStrip from './ScheduleStrip';
import '../styles/fish-database.css';
import '../styles/rod-database.css';

type Filters = { how: string; stage: string; region: string; source: string; enchant: string; status: string };
const defaults: Filters = { how: '', stage: '', region: '', source: '', enchant: '', status: '' };
const labels: Record<keyof Filters, string> = { how: 'How', stage: 'Stage', region: 'Region', source: 'Exact method', enchant: 'Enchant', status: 'Availability' };
const keys = Object.keys(defaults) as (keyof Filters)[];
const extraKeys = ['region', 'source', 'enchant', 'status'] as const;
const sorts = { 'stage-desc': 'Highest stage', 'stage-asc': 'Lowest stage', 'level-asc': 'Lowest level', 'lure-desc': 'Highest lure', 'luck-desc': 'Highest luck', 'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A' };
type Sort = keyof typeof sorts;
const defaultSort: Sort = 'stage-desc';
const searchText = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const names = (rod: Rod) => [...new Set(rod.recommendations.flatMap(advice => advice.enchants))];
const stageNumber = (rod: Rod) => rod.stage.match(/\d+/)?.[0];
const numeric = (value: string) => /inf|∞/i.test(value) ? Infinity : Number(value.replace(/[^\d.+-]/g, '')) || 0;
const levelNumber = (rod: Rod) => /\d/.test(rod.level) ? numeric(rod.level) : Infinity;
const descending = (a: number, b: number) => a === b ? 0 : b - a;
// Unlisted stages and levels sort last whichever way the list runs.
const order: Record<Sort, (a: Rod, b: Rod) => number> = {
  'stage-desc': (a, b) => Number(stageNumber(b) ?? -1) - Number(stageNumber(a) ?? -1),
  'stage-asc': (a, b) => Number(stageNumber(a) ?? 999) - Number(stageNumber(b) ?? 999),
  'level-asc': (a, b) => descending(levelNumber(b), levelNumber(a)),
  'lure-desc': (a, b) => descending(numeric(a.lure), numeric(b.lure)),
  'luck-desc': (a, b) => descending(numeric(a.luck), numeric(b.luck)),
  'name-asc': () => 0, 'name-desc': (a, b) => b.name.localeCompare(a.name),
};
const searchFields = (rod: Rod) => [rod.name, rod.region, rod.source, rod.stage, rod.event, ...names(rod), ...(rod.obtainment?.recipes?.flatMap(recipe => recipe.ingredients.flatMap(item => [item.name, item.attributes])) ?? [])];
const pageSize = 25;
function timestamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toISOString().replace('T', ' ').replace(/:\d{2}\.\d{3}Z$/, ' UTC'); }

export default function RodDatabase({ initialData, initialSchedules }: { initialData: RodDataset; initialSchedules: ScheduleData }) {
  const [data, setData] = useState(initialData), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [query, setQuery] = useState(''), [filters, setFilters] = useState<Filters>({ ...defaults });
  const [selectedPage, setSelectedPage] = useState(''), [trail, setTrail] = useState<string[]>([]), [page, setPage] = useState(1), [sort, setSort] = useState<Sort>(defaultSort), [urlReady, setUrlReady] = useState(false);
  const [mobile, setMobile] = useState(false);
  const detailDialog = useRef<HTMLDialogElement>(null), detailColumn = useRef<HTMLDivElement>(null), detailTrigger = useRef<HTMLElement | null>(null), list = useRef<HTMLDivElement>(null);
  const refreshController = useRef<AbortController | null>(null);
  const rodProgress = useRodProgress(), { data: quests, error: questError, request: requestQuests } = useRodQuests();
  useEffect(() => { const media = window.matchMedia('(max-width: 1023px)'); const sync = () => setMobile(media.matches); sync(); media.addEventListener('change', sync); return () => media.removeEventListener('change', sync); }, []);
  async function refresh(force = false) {
    refreshController.current?.abort(); const controller = new AbortController(); refreshController.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 45000);
    setLoading(true); setError('');
    try {
      // Keep an older edge-cached parsing format from replacing this snapshot
      // after a release. Bump this key when the normalized data format changes.
      const next = await fetchDataset<RodDataset>('/api/rods.json?schema=8', { force: force, signal: controller.signal, maxAge: DATASET_MAX_AGE, initialData }, next => Array.isArray(next.rods) && next.rods.length > 0 && next.rods.every(rod => Array.isArray(rod.abilities) && Array.isArray(rod.mastery) && Array.isArray(rod.recommendations) && (rod.secondary || rod.obtainment?.version === 3 && Array.isArray(rod.obtainment.sections) && Array.isArray(rod.obtainment.references))));
      setData(current => Date.parse(next.fetchedAt) < Date.parse(current.fetchedAt) ? { ...current, mode: next.mode, notice: next.notice } : next);
    } catch { if (refreshController.current === controller) setError('Refresh unavailable. The saved rods remain searchable with their original source timestamp.'); }
    finally { window.clearTimeout(timeout); if (refreshController.current === controller) setLoading(false); }
  }
  useEffect(() => {
    const readUrl = () => {
      const params = new URLSearchParams(window.location.search), restored = { ...defaults };
      // Older links used "obtain" for the rod open in the separate flow chart.
      setQuery(params.get('q') || ''); setSelectedPage(params.get('rod') || params.get('obtain') || ''); setTrail([]);
      setSort(Object.hasOwn(sorts, params.get('sort') ?? '') ? params.get('sort') as Sort : defaultSort);
      const requestedPage = Number(params.get('page')); setPage(Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1);
      keys.forEach(key => restored[key] = params.get(key) ?? ''); setFilters(restored); setUrlReady(true);
    };
    readUrl(); const stopRefresh = pollDataset('/api/rods.json?schema=8', () => refresh(), DATASET_MAX_AGE);
    const stopHistory = listenForFinderHistory(readUrl);
    return () => { stopHistory(); stopRefresh(); refreshController.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!urlReady) return; const params = new URLSearchParams();
    if (query) params.set('q', query); keys.forEach(key => { if (filters[key]) params.set(key, filters[key]); });
    if (selectedPage) params.set('rod', selectedPage); if (sort !== defaultSort) params.set('sort', sort); if (page > 1) params.set('page', String(page));
    replaceFinderUrl(`${window.location.pathname}${params.size ? '?' + params.toString() : ''}`);
  }, [query, filters, selectedPage, sort, page, urlReady]);
  const options = useMemo(() => {
    const values = (key: 'stage' | 'region' | 'source') => [...new Set(data.rods.map(rod => rod[key]).filter(Boolean))].sort((a, b) => key === 'stage' ? Number(a.match(/\d+/)?.[0] ?? 999) - Number(b.match(/\d+/)?.[0] ?? 999) : a.localeCompare(b));
    return { stage: values('stage'), region: values('region'), source: values('source'), enchant: [...new Set(data.rods.flatMap(names))].sort((a, b) => a.localeCompare(b)), status: [] as string[] };
  }, [data.rods]);
  const results = useMemo(() => data.rods.filter(rod => {
    const needle = searchText(query);
    if (needle && !searchFields(rod).some(value => searchText(value).includes(needle))) return false;
    if (filters.how && rodMethod(rod) !== filters.how) return false;
    for (const key of ['stage', 'region', 'source'] as const) if (filters[key] && filters[key] !== rod[key]) return false;
    if (filters.enchant === '__none__' ? rod.recommendations.length > 0 : filters.enchant && !names(rod).includes(filters.enchant)) return false;
    return !(filters.status === 'available' && rod.unavailable || filters.status === 'unavailable' && !rod.unavailable);
  }).sort((a, b) => order[sort](a, b) || (sort.startsWith('name') ? 0 : Number(a.unavailable) - Number(b.unavailable)) || a.name.localeCompare(b.name)), [data.rods, query, filters, sort]);
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize)), currentPage = Math.min(page, pageCount);
  const visible = results.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  // Wide screens always show a guide beside the list; until one is picked, the first result.
  const chosen = data.rods.find(rod => rod.page === selectedPage), selected = chosen ?? (mobile || selectedPage ? undefined : visible[0]);
  const activeExtras = extraKeys.filter(key => filters[key]).length;
  const dialogOpen = mobile && !!chosen;
  useEffect(() => { if (urlReady && selected) requestQuests(); }, [urlReady, selected?.page, requestQuests]);
  useEffect(() => {
    const dialog = detailDialog.current; if (!dialogOpen || !dialog) return;
    const scrollY = window.scrollY, body = document.body;
    const saved = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    dialog.showModal(); Object.assign(body.style, { position: 'fixed', top: `-${scrollY}px`, width: '100%', overflow: 'hidden' });
    return () => { dialog.close(); Object.assign(body.style, saved); window.scrollTo(0, scrollY); detailTrigger.current?.focus({ preventScroll: true }); };
  }, [dialogOpen]);
  useEffect(() => { detailDialog.current?.scrollTo(0, 0); detailColumn.current?.scrollTo(0, 0); }, [selected?.page]);
  function updateFilter(key: keyof Filters, value: string) { setFilters(current => ({ ...current, [key]: value })); setPage(1); }
  function clearFilters() { setQuery(''); setFilters({ ...defaults }); setPage(1); }
  function choose(rod: Rod, trigger: HTMLElement) { detailTrigger.current = trigger; setSelectedPage(rod.page); setTrail([]); }
  function openRod(next: string) { if (!selected || next === selected.page) return; setTrail(current => [...current, selected.page]); setSelectedPage(next); }
  function closeDetail() { setSelectedPage(''); setTrail([]); }
  function turnPage(next: number) { setPage(next); list.current?.scrollIntoView({ block: 'start' }); }
  const previous = data.rods.find(rod => rod.page === trail.at(-1));
  const back = previous && { name: previous.name, go: () => { setSelectedPage(previous.page); setTrail(current => current.slice(0, -1)); } };
  const filterValue = (key: keyof Filters) => filters[key] === '__none__' ? 'No recommendation listed' : key === 'status' ? filters[key] === 'available' ? 'Available' : 'Unavailable' : filters[key];
  const guide = selected && <RodGuide key={selected.page} rod={selected} rods={data.rods} quests={quests} questError={questError} {...rodProgress} openRod={openRod} back={back}/>;
  const select = (key: keyof typeof options, all: string) => <label key={key}><span>{labels[key]}</span><select value={filters[key]} onChange={event => updateFilter(key, event.target.value)}><option value="">{all}</option>{key === 'enchant' && <option value="__none__">No recommendation listed</option>}{key === 'status' && <><option value="available">Available</option><option value="unavailable">Unavailable</option></>}{key !== 'status' && filters[key] && filters[key] !== '__none__' && !options[key].includes(filters[key]) && <option value={filters[key]}>{filters[key]}</option>}{options[key].map(value => <option key={value} value={value}>{value}</option>)}</select></label>;
  return <section className="rod-finder" aria-label="Rod finder">
    <ScheduleStrip initialData={initialSchedules}/>
    <div className="rod-finder-body"><div className="rod-list-column" ref={list}>
      <header><h1>Rod Finder</h1><p role="status" aria-live="polite">{results.length === data.rods.length ? `${data.rods.length} rods` : `${results.length} of ${data.rods.length} rods`}</p></header>
      {(error || !loading && data.notice) && <p className="fish-data-notice" role="status">{error || data.notice}</p>}
      <label className="rod-search"><span>Search rods, places, enchants or ingredients</span><input type="search" placeholder="Try Driftwood" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} autoComplete="off"/></label>
      <div className="rod-method-chips" role="group" aria-label="How you get the rod">{['', ...rodMethods].map(method => <button type="button" key={method} aria-pressed={filters.how === method} onClick={() => updateFilter('how', method)}>{method || 'All'}</button>)}</div>
      <div className="rod-selects">{select('stage', 'Any stage')}<label><span>Sort by</span><select value={sort} onChange={event => { setSort(event.target.value as Sort); setPage(1); }}>{Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
      <details className="rod-more-filters"><summary>More filters{activeExtras > 0 && ` (${activeExtras} on)`}</summary><div className="rod-selects">{select('region', 'All regions')}{select('source', 'All methods')}{select('enchant', 'All enchants')}{select('status', 'All rods')}</div></details>
      {(query || keys.some(key => key !== 'how' && filters[key])) && <div className="fish-filter-chips" aria-label="Active search and filters">{query && <button onClick={() => { setQuery(''); setPage(1); }} aria-label={`Remove search: ${query}`}><span>Search: {query}</span><span aria-hidden="true">×</span></button>}{keys.filter(key => key !== 'how' && filters[key]).map(key => <button key={key} onClick={() => updateFilter(key, '')} aria-label={`Remove ${labels[key]} filter`}><span>{labels[key]}: {filterValue(key)}</span><span aria-hidden="true">×</span></button>)}<button className="fish-chip-clear" onClick={clearFilters}>Clear all</button></div>}
      {visible.length ? <ul className="rod-list" aria-label="Rod search results">{visible.map(rod => {
        const stage = stageNumber(rod), steps = rodChecklist(rod, data.rods).steps, done = steps.filter(step => rodProgress.progress[progressKey(rod, step)]).length;
        return <li key={rod.id}><button type="button" aria-current={selected?.page === rod.page ? 'true' : undefined} aria-haspopup={mobile ? 'dialog' : undefined} onClick={event => choose(rod, event.currentTarget)}>
          <span className="rod-stage-tile"><span className="sr-only">{stage ? 'Stage ' : 'Stage not listed'}</span><span aria-hidden={!stage || undefined}>{stage ?? '–'}</span></span>
          <span className="rod-row-main"><span className="rod-row-name">{rod.name}</span><span>{rodMethod(rod)}{rod.region && ` · ${rod.region}`}{/\d/.test(rod.level) && ` · Lv\u00a0${rod.level}`}</span>{(rod.unavailable || rod.secondary) && <span className="rod-row-flag">{[rod.unavailable && 'Unavailable', rod.secondary && 'Fandom, provisional'].filter(Boolean).join(' · ')}</span>}</span>
          <span className="rod-row-side"><span>{rod.price}</span>{done > 0 && <strong>{done} of {steps.length}</strong>}</span>
        </button></li>;
      })}</ul> : <div className="rod-list-empty"><h2>No rods match</h2><p>Try part of a rod name or ingredient, or remove a filter.</p><button type="button" onClick={clearFilters}>Clear search and filters</button></div>}
      {pageCount > 1 && <nav className="rod-pages" aria-label="Rod list pages"><button type="button" onClick={() => turnPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page">←</button><span>Page {currentPage} of {pageCount}</span><button type="button" onClick={() => turnPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page">→</button></nav>}
      <footer className="rod-list-source"><p>{loading ? 'Checking wiki data…' : error || data.mode === 'snapshot' ? 'Saved wiki data' : 'Live wiki data'} · {timestamp(data.fetchedAt)}</p><DatasetRefreshButton endpoint="/api/rods.json?schema=8" loading={loading} onRefresh={() => void refresh(true)}/>
        <details className="rod-more-filters"><summary>How to read this data</summary><p>Stages describe Fischipedia’s subjective difficulty, not a strict ranking. Stage 0 contains exclusive rods. Fischipedia stopped listing stages in November 2026, so stages marked with a date are its last published values, and newer rods have none.</p><p>Steps are put together from each rod’s wiki page. Your checks are saved in this browser only. This is wiki data, not live game or server state, so check the wiki if something looks different in game.</p></details></footer>
    </div>
    {!mobile && <div className="rod-detail-column" ref={detailColumn} tabIndex={-1}>{guide}{selectedPage && !chosen && <p className="fish-data-notice">The linked rod was not found in this dataset.</p>}</div>}</div>
    {mobile && selectedPage && !chosen && <p className="fish-data-notice">The linked rod was not found in this dataset.</p>}
    {mobile && <dialog className="rod-detail-dialog" ref={detailDialog} aria-labelledby={chosen ? 'rod-detail-title' : undefined} aria-label={chosen ? undefined : 'Rod details'} onCancel={event => { event.preventDefault(); closeDetail(); }}><button type="button" className="rod-dialog-close" onClick={closeDetail}>← All rods</button>{guide}</dialog>}
  </section>;
}
