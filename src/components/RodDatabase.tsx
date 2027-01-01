import { listenForFinderHistory } from '../lib/finder-history';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Rod, RodDataset } from '../lib/rods';
import type { ScheduleData } from '../lib/schedules';
import { progressKey, rodChecklist, rodMethod, rodMethods } from '../lib/rod-checklist';
import { useRodProgress } from '../lib/use-rod-progress';
import { useRodQuests } from '../lib/use-rod-quests';
import { pageOf, searchText, useFinderData, useFinderUrl } from '../lib/use-finder';
import RodGuide from './RodGuide';
import ScheduleStrip from './ScheduleStrip';
import { ActiveFilters, FinderChips, FinderDetail, FinderEmpty, FinderHeading, FinderPages, FinderRow, FinderSearch, FinderSelect, FinderSource, useNarrow } from './FinderParts';
import '../styles/rod-database.css';

type Filters = { how: string; stage: string; region: string; source: string; enchant: string; status: string };
const defaults: Filters = { how: '', stage: '', region: '', source: '', enchant: '', status: '' };
const labels: Record<keyof Filters, string> = { how: 'How', stage: 'Stage', region: 'Region', source: 'Exact method', enchant: 'Enchant', status: 'Availability' };
const keys = Object.keys(defaults) as (keyof Filters)[];
const extraKeys = ['region', 'source', 'enchant', 'status'] as const;
const sorts = { 'stage-desc': 'Highest stage', 'stage-asc': 'Lowest stage', 'level-asc': 'Lowest level', 'lure-desc': 'Highest lure', 'luck-desc': 'Highest luck', 'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A' };
type Sort = keyof typeof sorts;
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
// Bump the schema number when the normalized data format changes, so an older
// cached copy cannot replace this one after a release.
const endpoint = '/api/rods.json?schema=8';
const validate = (next: RodDataset) => Array.isArray(next.rods) && next.rods.length > 0 && next.rods.every(rod => Array.isArray(rod.abilities) && Array.isArray(rod.mastery) && Array.isArray(rod.recommendations) && (rod.secondary || rod.obtainment?.version === 3 && Array.isArray(rod.obtainment.sections) && Array.isArray(rod.obtainment.references)));

export default function RodDatabase({ initialData, initialSchedules }: { initialData: RodDataset; initialSchedules: ScheduleData }) {
  const { data, loading, error, refresh } = useFinderData<RodDataset>({ endpoint, initialData, validate, failed: 'Refresh unavailable. The saved rods below stay searchable.' });
  // Older links used "obtain" for the rod open in the separate flow chart.
  const url = useFinderUrl({ item: 'rod', aliases: ['obtain'], defaults, sorts, defaultSort: 'stage-desc' }), { query, filters, sort, selectedPage } = url;
  const [trail, setTrail] = useState<string[]>([]), narrow = useNarrow(), detailTrigger = useRef<HTMLElement | null>(null), list = useRef<HTMLDivElement>(null);
  const rodProgress = useRodProgress(), { data: quests, error: questError, request: requestQuests } = useRodQuests();
  useEffect(() => listenForFinderHistory(() => setTrail([])), []);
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
  const { visible, count, current } = pageOf(results, url.page);
  // Wide screens always show a guide beside the list; until one is picked, the first result.
  const chosen = data.rods.find(rod => rod.page === selectedPage), selected = chosen ?? (narrow || selectedPage ? undefined : visible[0]);
  const activeExtras = extraKeys.filter(key => filters[key]).length;
  useEffect(() => { if (url.ready && selected) requestQuests(); }, [url.ready, selected?.page, requestQuests]);
  function choose(rod: Rod, trigger: HTMLElement) { detailTrigger.current = trigger; url.select(rod.page); setTrail([]); }
  function openRod(next: string) { if (!selected || next === selected.page) return; setTrail(current => [...current, selected.page]); url.select(next); }
  function closeDetail() { url.select(''); setTrail([]); }
  const previous = data.rods.find(rod => rod.page === trail.at(-1));
  const back = previous && { name: previous.name, go: () => { url.select(previous.page); setTrail(current => current.slice(0, -1)); } };
  const filterValue = (key: keyof Filters) => filters[key] === '__none__' ? 'No recommendation listed' : key === 'status' ? filters[key] === 'available' ? 'Available' : 'Unavailable' : filters[key];
  const guide = selected && <RodGuide key={selected.page} rod={selected} rods={data.rods} quests={quests} questError={questError} {...rodProgress} openRod={openRod} back={back}/>;
  const select = (key: keyof typeof options, all: string) => <FinderSelect key={key} label={labels[key]} value={filters[key]} onChange={value => url.filter(key, value)} options={[['', all], ...(key === 'enchant' ? [['__none__', 'No recommendation listed'] as const] : []), ...(key === 'status' ? [['available', 'Available'], ['unavailable', 'Unavailable']] as const : options[key].map(value => [value, value] as const))]}/>;
  return <section className="finder" aria-label="Rod finder">
    <ScheduleStrip initialData={initialSchedules}/>
    <div className="finder-body"><div className="finder-list-column" ref={list}>
      <FinderHeading title="Rod Finder" count={results.length} total={data.rods.length} noun="rods"/>
      {(error || !loading && data.notice) && <p className="finder-warning" role="status">{error || data.notice}</p>}
      <FinderSearch label="Search rods, places, enchants or ingredients" placeholder="Try Driftwood" value={query} onChange={url.search}/>
      <FinderChips label="How you get the rod" options={[['', 'All'], ...rodMethods.map(method => [method, method] as const)]} value={filters.how} onChange={value => url.filter('how', value)}/>
      <div className="finder-selects">{select('stage', 'Any stage')}<FinderSelect label="Sort by" value={sort} options={Object.entries(sorts)} onChange={url.sortBy}/></div>
      <details className="finder-more"><summary>More filters{activeExtras > 0 && ` (${activeExtras} on)`}</summary><div className="finder-selects">{select('region', 'All regions')}{select('source', 'All methods')}{select('enchant', 'All enchants')}{select('status', 'All rods')}</div></details>
      <ActiveFilters query={query} filters={keys.filter(key => key !== 'how' && filters[key]).map(key => ({ key, label: labels[key], value: filterValue(key) }))} onRemove={url.remove} onClear={url.clear}/>
      {visible.length ? <ul className="finder-list" aria-label="Rod search results">{visible.map(rod => {
        const stage = stageNumber(rod), steps = rodChecklist(rod, data.rods).steps, done = steps.filter(step => rodProgress.progress[progressKey(rod, step)]).length;
        return <FinderRow key={rod.id} current={selected?.page === rod.page} popup={narrow} onPick={trigger => choose(rod, trigger)} name={rod.name}
          tile={<span className="finder-tile"><span className="sr-only">{stage ? 'Stage ' : 'Stage not listed'}</span><span aria-hidden={!stage || undefined}>{stage ?? '–'}</span></span>}
          sub={<>{rodMethod(rod)}{rod.region && ` · ${rod.region}`}{/\d/.test(rod.level) && ` · Lv\u00a0${rod.level}`}</>}
          flag={[rod.unavailable && 'Unavailable', rod.secondary && 'Fandom, provisional'].filter(Boolean).join(' · ')}
          side={(rod.price || done > 0) && <><span>{rod.price}</span>{done > 0 && <strong>{done} of {steps.length}</strong>}</>}/>;
      })}</ul> : <FinderEmpty title="No rods match" onClear={url.clear}>Try part of a rod name or ingredient, or remove a filter.</FinderEmpty>}
      <FinderPages label="Rod list pages" page={current} count={count} onTurn={next => { url.setPage(next); list.current?.scrollIntoView({ block: 'start' }); }}/>
      <FinderSource loading={loading} error={error} data={data} endpoint={endpoint} onRefresh={() => void refresh(true)}><p>Stages describe Fischipedia’s subjective difficulty, not a strict ranking. Stage 0 contains exclusive rods. Fischipedia stopped listing stages in November 2026, so stages marked with a date are its last published values, and newer rods have none.</p><p>Steps are put together from each rod’s wiki page. Your checks are saved in this browser only. This is wiki data, not live game or server state, so check the wiki if something looks different in game.</p></FinderSource>
    </div>
    <FinderDetail narrow={narrow} open={!!chosen} itemKey={selected?.page ?? ''} trigger={detailTrigger} closeLabel="All rods" labelledBy="rod-detail-title" missing={selectedPage && !chosen ? 'The linked rod was not found in this dataset.' : undefined} onClose={closeDetail}>{guide}</FinderDetail></div>
  </section>;
}
