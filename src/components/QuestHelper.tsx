import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { Quest, QuestDataset } from '../lib/quests';
import type { ScheduleData } from '../lib/schedules';
import type { QuestFilters } from '../lib/quest-search';
import { findQuests, questFilterDefaults, questOptions, questTasks, readQuestProgress, rodMatch, taskProgressKey } from '../lib/quest-search';
import { questSummary } from '../lib/quest-summary';
import { createSavedMarks } from '../lib/saved-marks';
import { pageOf, useFinderData, useFinderUrl } from '../lib/use-finder';
import { placeName } from '../lib/wiki-tidy';
import { ActiveFilters, FinderChips, FinderDetail, FinderEmpty, FinderHeading, FinderPages, FinderRow, FinderSearch, FinderSelect, FinderSource, TickIcon, useNarrow } from './FinderParts';
import QuestGuide from './QuestGuide';
import QuestRodPopup from './QuestRodPopup';
import ScheduleStrip from './ScheduleStrip';

const endpoint = '/api/quests.json?schema=4';
const defaults = { show: '', ...questFilterDefaults };
type Filters = typeof defaults;
const labels: Record<keyof Filters, string> = { show: 'Show', location: 'Location', type: 'Quest type', status: 'Availability' };
const keys = Object.keys(defaults) as (keyof Filters)[];
const chips = [['', 'All'], ['started', 'Started'], ['rod', 'Rod'], ['companion', 'Companion'], ['event', 'Event'], ['other', 'Other']] as const;
const sorts = { progress: 'Closest to done', short: 'Fewest steps', 'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A', 'location-asc': 'Location' };
const statuses = [['available', 'Available'], ['unavailable', 'Unavailable'], ['unknown', 'Needs checking'], ['', 'All']] as const;
const useQuestProgress = createSavedMarks('fisch-finder-quest-progress-v1', readQuestProgress);
const validate = (next: QuestDataset) => Array.isArray(next.quests) && next.quests.length > 0 && Array.isArray(next.fish) && Array.isArray(next.rods) && Array.isArray(next.mutations) && next.quests.every(quest => !!quest && typeof quest.page === 'string' && Array.isArray(quest.stages) && Array.isArray(quest.notes));

export default function QuestHelper({ initialData, initialSchedules, companionNames = [] }: { initialData: QuestDataset; initialSchedules: ScheduleData; companionNames?: string[] }) {
  const { data, loading, error, refresh } = useFinderData<QuestDataset>({ endpoint, initialData, validate, failed: 'Refresh unavailable. Saved guides and your checks are still here.', timeout: 60000 });
  const url = useFinderUrl({ item: 'quest', defaults, sorts, defaultSort: 'progress', upgrade: (filters: Filters) => statuses.some(([value]) => value === filters.status) ? filters : { ...filters, status: '' } });
  const { query, filters, sort, selectedPage } = url, narrow = useNarrow(), marks = useQuestProgress(), { progress } = marks;
  const trigger = useRef<HTMLElement | null>(null), list = useRef<HTMLDivElement>(null), rodTrigger = useRef<HTMLElement | null>(null), [rodPage, setRodPage] = useState('');
  const options = useMemo(() => questOptions(data.quests), [data.quests]);
  const summaries = useMemo(() => { const rods = data.rods.map(rod => rod.name); return new Map(data.quests.map(quest => [quest.id, questSummary(quest, rods, companionNames)])); }, [data, companionNames]);
  const count = (quest: Quest) => { const tasks = questTasks(quest), done = tasks.filter(task => progress[taskProgressKey(quest, task)]).length; return { done, total: tasks.length }; };
  const results = useMemo(() => {
    const found = findQuests(data.quests, query, filters as QuestFilters, sort).map(quest => ({ quest, ...count(quest) })).filter(({ quest, done, total }) =>
      !filters.show || (filters.show === 'started' ? done > 0 && done < total : summaries.get(quest.id)!.kinds.some(kind => kind.toLowerCase() === filters.show)));
    // Finished guides and guides without steps have nothing left to do, so they go last.
    const last = (entry: typeof found[number]) => Number(!entry.total || entry.done === entry.total);
    if (sort === 'progress') found.sort((a, b) => last(a) - last(b) || b.done / (b.total || 1) - a.done / (a.total || 1));
    if (sort === 'short') found.sort((a, b) => last(a) - last(b) || a.total - b.total);
    return found;
  }, [data.quests, query, filters, sort, progress, summaries]);
  const { visible, count: pages, current } = pageOf(results, url.page);
  const chosen = data.quests.find(quest => quest.page === selectedPage), selected = chosen ?? (narrow || selectedPage ? undefined : visible[0]?.quest);
  function openRod(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    const target = new URL(link.href), page = target.searchParams.get('rod');
    if (target.origin !== window.location.origin || target.pathname !== '/rods' || !page) return;
    // Rods open over the guide so the quest and its place are kept.
    event.preventDefault(); rodTrigger.current = link; setRodPage(page);
  }
  const filterValue = (key: keyof Filters) => key === 'status' ? statuses.find(([value]) => value === filters.status)![1] : key === 'location' ? placeName(filters[key]) : filters[key];
  return <section className="finder" aria-label="Quest finder">
    <ScheduleStrip initialData={initialSchedules}/>
    <div className="finder-body"><div className="finder-list-column" ref={list}>
      <FinderHeading title="Quest Helper" count={results.length} total={data.quests.length} noun="guides"/>
      {(error || !loading && data.notice) && <p className="finder-warning" role="status">{error || data.notice}</p>}
      <FinderSearch label="Search people, places, rewards or fish" placeholder="Try Skycrest" value={query} onChange={url.search}/>
      <FinderChips label="Show" options={chips} value={filters.show} onChange={value => url.filter('show', value)}/>
      <div className="finder-selects"><FinderSelect label="Location" value={filters.location} options={[['', 'Anywhere'], ...options.location.map(value => [value, placeName(value)] as const).sort((a, b) => a[1].localeCompare(b[1]))]} onChange={value => url.filter('location', value)}/><FinderSelect label="Availability" value={filters.status} options={statuses} onChange={value => url.filter('status', value)}/><FinderSelect label="Sort by" value={sort} options={Object.entries(sorts)} onChange={url.sortBy}/></div>
      <details className="finder-more"><summary>More filters{filters.type && ' (1 on)'}</summary><div className="finder-selects"><FinderSelect label="Quest type" value={filters.type} options={[['', 'All types'], ...options.type.map(value => [value, value] as const)]} onChange={value => url.filter('type', value)}/></div></details>
      <ActiveFilters query={query} filters={keys.filter(key => key !== 'show' && url.changed(key)).map(key => ({ key, label: labels[key], value: filterValue(key) }))} onRemove={url.remove} onClear={url.clear}/>
      {visible.length ? <ul className="finder-list" aria-label="Quest search results">{visible.map(({ quest, done, total }) => {
        const summary = summaries.get(quest.id)!, finished = total > 0 && done === total, off = quest.status === 'unavailable';
        return <FinderRow key={quest.id} current={selected?.page === quest.page} popup={narrow} onPick={element => { trigger.current = element; url.select(quest.page); }} name={summary.title}
          tile={<span className="finder-tile finder-ring" style={{ '--done': `${total ? done / total * 100 : 0}%` } as CSSProperties} aria-hidden="true"><span>{finished ? <TickIcon/> : done || ''}</span></span>}
          sub={[quest.locations[0] && placeName(quest.locations[0]), summary.stages.length > 1 && `${summary.stages.length} quests`].filter(Boolean).join(' · ') || 'Place not listed'} line={!summary.top ? 'Reward not listed' : /[.!]$/.test(summary.top) ? summary.top : `Reward: ${summary.top}`} flag={off ? 'Unavailable' : quest.status === 'unknown' ? 'Needs checking' : ''}
          side={!total ? 'No steps' : finished ? 'Done' : done ? `${done} of ${total}` : `${total} ${total === 1 ? 'step' : 'steps'}`} sideActive={done > 0}/>;
      })}</ul> : filters.show === 'started' && !query ? <FinderEmpty title="Nothing started yet" onClear={url.clear}>Tick a step in any guide and it will show up here.</FinderEmpty> : <FinderEmpty title="No quests match" onClear={url.clear}>Try part of a name, place or reward, or remove a filter.</FinderEmpty>}
      <FinderPages label="Quest list pages" page={current} count={pages} onTurn={next => { url.setPage(next); list.current?.scrollIntoView({ block: 'start' }); }}/>
      <FinderSource loading={loading} error={error} data={data} endpoint={endpoint} onRefresh={() => void refresh(true)}><p>Quests are grouped by the person who gives them. Available is the wiki’s own flag, so events, earlier quests and your level can still matter. When the wiki lists one reward per quest, they are matched in page order.</p><p>The wiki may miss quests or steps, and some targets change, so check your Quest Book. Your checks are saved in this browser only and do not sync with Roblox.</p></FinderSource>
    </div>
    <FinderDetail narrow={narrow} open={!!chosen} itemKey={selected?.page ?? ''} trigger={trigger} closeLabel="All quests" labelledBy="quest-detail-title" missing={selectedPage && !chosen ? 'The linked quest guide was not found in this dataset.' : undefined} onClose={() => url.select('')}>{selected && <div onClick={openRod}><QuestGuide key={selected.page} quest={selected} summary={summaries.get(selected.id)!} data={data} {...marks} toggle={key => { url.select(selected.page); marks.toggle(key); }}/></div>}</FinderDetail></div>
    {rodPage && <QuestRodPopup key={rodPage} page={rodPage} summary={rodMatch(data, rodPage)} trigger={rodTrigger.current} close={() => setRodPage('')}/>}
  </section>;
}
