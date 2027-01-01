import { useMemo, useRef } from 'react';
import type { Companion, CompanionDataset } from '../lib/companions';
import type { ScheduleData } from '../lib/schedules';
import type { CompanionFilters } from '../lib/companion-search';
import { companionFilterDefaults, companionFilterLabels, companionFilterOptions, companionAbilityTypes, findCompanions } from '../lib/companion-search';
import { createSavedMarks } from '../lib/saved-marks';
import { markKey, pageOf, useFinderData, useFinderUrl } from '../lib/use-finder';
import { placeName, tidy } from '../lib/wiki-tidy';
import { ActiveFilters, FactStrip, FinderChips, FinderDetail, FinderEmpty, FinderHeading, FinderPages, FinderRow, FinderSearch, FinderSelect, FinderSource, MarkBox, StorageNotice, TickIcon, useNarrow } from './FinderParts';
import ScheduleStrip from './ScheduleStrip';

const endpoint = '/api/companions.json?schema=1';
const defaults = { show: '', ...companionFilterDefaults };
type Filters = typeof defaults;
const labels: Record<keyof Filters, string> = { show: 'Show', ...companionFilterLabels, ability: 'Helps with' };
const keys = Object.keys(defaults) as (keyof Filters)[], extraKeys = ['region', 'source', 'event'] as const;
const chips = [['', 'All'], ['feed', 'Feed'], ['catch', 'Catch'], ['quest', 'Quest'], ['other', 'Other'], ['missing', 'Not owned']] as const;
const sorts = { 'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A', 'region-asc': 'Location', 'source-asc': 'How you get it' };
const useOwned = createSavedMarks('fisch-finder-companions-owned-v1');
const how = (companion: Companion) => /feed/i.test(companion.source) ? 'feed' : /fish|catch/i.test(companion.source) ? 'catch' : /quest/i.test(companion.source) ? 'quest' : 'other';
const validate = (next: CompanionDataset) => Array.isArray(next.companions) && next.companions.length > 0 && next.companions.every(item => !!item && typeof item.name === 'string' && Array.isArray(item.abilities) && Array.isArray(item.buffs) && Array.isArray(item.obtainment) && Array.isArray(item.gameplayNotes));

/** The wiki writes some lists inline, as "chances given by: • One • Two". */
function AbilityText({ text, details }: { text: string; details: string[] }) {
  const [lead, ...inline] = tidy(text).split(/\s*•\s*/), items = [...inline, ...details.map(tidy)];
  return <>{lead}{items.length > 0 && !/[:.!]$/.test(lead) && ':'}{items.length > 0 && <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>}</>;
}
function summary(companion: Companion) {
  const first = companion.abilities[0]; if (!first) return 'No ability listed';
  const [lead, ...inline] = tidy(first.text).split(/\s*•\s*/), items = [...inline, ...first.details.map(tidy)];
  return items.length ? `${lead.replace(/[:.]$/, '')}: ${items.join(', ')}` : lead;
}
function CompanionGuide({ companion, owned, toggle, storageAvailable }: { companion: Companion; owned: boolean; toggle: () => void; storageAvailable: boolean }) {
  const obtainment = companion.obtainment.map(tidy).filter(Boolean);
  return <article className="finder-panel" id="companion-detail" aria-labelledby="companion-detail-title">
    <header><div className="finder-title"><h2 id="companion-detail-title">{companion.name}</h2><MarkBox id="companion-owned" checked={owned} onChange={toggle}>I have it</MarkBox></div>
      {companion.description && <p className="finder-quote">{tidy(companion.description)}</p>}<p className="finder-meta"><a href={companion.url} target="_blank" rel="noopener noreferrer">Open on Fischipedia</a></p>
      {companion.unavailable && <p className="finder-unavailable">Marked unobtainable on the wiki</p>}<StorageNotice available={storageAvailable}/></header>
    <FactStrip text facts={[['How', companion.source || 'Not listed'], ['Where', companion.region ? placeName(companion.region) : 'Not listed'], ['Food or bait', companion.food || 'Not listed'], ['Event', companion.event || 'None listed']]}/>
    <section className="finder-prose" aria-labelledby="companion-how-title"><h3 id="companion-how-title">How to get it</h3>{obtainment.length === 1 ? <p>{obtainment[0]}</p> : obtainment.length ? <ul>{obtainment.map((text, i) => <li key={i}>{text}</li>)}</ul> : <p className="finder-note">The wiki lists no steps yet. <a href={companion.url + '#Obtainment'} target="_blank" rel="noopener noreferrer">Check its page</a> for changes.</p>}</section>
    <section className="finder-prose" aria-labelledby="companion-does-title"><h3 id="companion-does-title">What it does</h3>
      {companion.abilities.length ? companionAbilityTypes(companion).map(group => <div className="finder-group" key={group}><h4>{group}</h4><ul>{companion.abilities.filter(ability => ability.group === group).map((ability, i) => <li key={i}><AbilityText text={ability.text} details={ability.details}/>{ability.notes.map((note, j) => <p className="finder-note" key={j}>{tidy(note)}</p>)}</li>)}</ul></div>) : <p className="finder-note">No ability listed on the wiki.</p>}
      {companion.notes && <p className="finder-note">{tidy(companion.notes)}</p>}
      <p className="finder-note">Companions reach level 10. Their satchel unlocks at player level 30.</p></section>
    {companion.buffs.length > 0 && <section className="finder-prose" aria-labelledby="companion-buffs-title"><h3 id="companion-buffs-title">Relic-fed buffs</h3><p className="finder-note">One primary and one secondary buff can be active at the same time.</p><ul className="finder-uses">{companion.buffs.map(buff => <li key={buff.food}><div><p className="finder-step-title"><span>{buff.food}</span></p><p>{tidy(buff.effect)}</p><p className="finder-step-sub">Companion level {buff.level} · {buff.type} · {buff.category}</p></div></li>)}</ul></section>}
    {companion.gameplayNotes.length > 0 && <section className="finder-prose" aria-labelledby="companion-notes-title"><h3 id="companion-notes-title">Good to know</h3><ul>{companion.gameplayNotes.map((text, i) => <li key={i}>{tidy(text)}</li>)}</ul></section>}
  </article>;
}

export default function CompanionDatabase({ initialData, initialSchedules }: { initialData: CompanionDataset; initialSchedules: ScheduleData }) {
  const { data, loading, error, refresh } = useFinderData<CompanionDataset>({ endpoint, initialData, validate, failed: 'Refresh unavailable. The saved companions below stay searchable.' });
  const url = useFinderUrl({ item: 'companion', defaults, sorts, defaultSort: 'name-asc' });
  const { query, filters, sort, selectedPage } = url, narrow = useNarrow(), owned = useOwned();
  const trigger = useRef<HTMLElement | null>(null), list = useRef<HTMLDivElement>(null);
  const options = useMemo(() => companionFilterOptions(data.companions), [data.companions]);
  const results = useMemo(() => findCompanions(data.companions, query, filters as CompanionFilters, sort)
    .filter(companion => !filters.show || (filters.show === 'missing' ? !owned.progress[markKey(companion)] : how(companion) === filters.show))
    .sort((a, b) => Number(a.unavailable) - Number(b.unavailable)), [data.companions, query, filters, sort, owned.progress]);
  const { visible, count, current } = pageOf(results, url.page);
  const chosen = data.companions.find(companion => companion.page === selectedPage), selected = chosen ?? (narrow || selectedPage ? undefined : visible[0]);
  const activeExtras = extraKeys.filter(key => filters[key]).length;
  const filterValue = (key: keyof Filters) => filters[key] === '__none__' ? 'Not listed' : key === 'status' ? filters[key] === 'available' ? 'Available' : 'Unavailable' : filters[key];
  const select = (key: keyof typeof options, all: string, none: string) => <FinderSelect key={key} label={labels[key]} value={filters[key]} onChange={value => url.filter(key, value)} options={[['', all], ...options[key].map(value => [value, value] as const), ['__none__', none]]}/>;
  return <section className="finder" aria-label="Companion finder">
    <ScheduleStrip initialData={initialSchedules}/>
    <div className="finder-body"><div className="finder-list-column" ref={list}>
      <FinderHeading title="Companions" count={results.length} total={data.companions.length} noun="companions"/>
      {(error || !loading && data.notice) && <p className="finder-warning" role="status">{error || data.notice}</p>}
      <FinderSearch label="Search companions, food or bonuses" placeholder="Try Progress" value={query} onChange={url.search}/>
      <FinderChips label="Show" options={chips} value={filters.show} onChange={value => url.filter('show', value)}/>
      <div className="finder-selects">{select('ability', 'Anything', 'No ability listed')}<FinderSelect label="Availability" value={filters.status} options={[['', 'All'], ['available', 'Available'], ['unavailable', 'Unavailable']]} onChange={value => url.filter('status', value)}/><FinderSelect label="Sort by" value={sort} options={Object.entries(sorts)} onChange={url.sortBy}/></div>
      <details className="finder-more"><summary>More filters{activeExtras > 0 && ` (${activeExtras} on)`}</summary><div className="finder-selects">{select('region', 'All locations', 'Not listed')}{select('source', 'Any way', 'Not listed')}{select('event', 'All events', 'No event listed')}</div></details>
      <ActiveFilters query={query} filters={keys.filter(key => key !== 'show' && filters[key]).map(key => ({ key, label: labels[key], value: filterValue(key) }))} onRemove={url.remove} onClear={url.clear}/>
      {visible.length ? <ul className="finder-list" aria-label="Companion search results">{visible.map(companion => <FinderRow key={companion.id} current={selected?.page === companion.page} popup={narrow} onPick={element => { trigger.current = element; url.select(companion.page); }} name={companion.name}
        tile={<span className="finder-tile">{owned.progress[markKey(companion)] ? <><TickIcon/><span className="sr-only">Owned</span></> : <span aria-hidden="true">{companion.name[0]}</span>}</span>}
        sub={[companion.source, companion.region && placeName(companion.region)].filter(Boolean).join(' · ') || 'Not listed'} line={summary(companion)} flag={companion.unavailable ? 'Unavailable' : ''}/>)}</ul>
        : <FinderEmpty title="No companions match" onClear={url.clear}>Try part of a companion’s name, food or bonus, or remove a filter.</FinderEmpty>}
      <FinderPages label="Companion list pages" page={current} count={count} onTurn={next => { url.setPage(next); list.current?.scrollIntoView({ block: 'start' }); }}/>
      <FinderSource loading={loading} error={error} data={data} endpoint={endpoint} onRefresh={() => void refresh(true)}><p>Percentages and level bonuses come from Fischipedia, and “Helps with” follows its categories. “Food or bait” is the wiki’s field, not a promise that every companion needs feeding.</p><p>Available means the wiki does not mark it unobtainable. It may still need a certain event, weather, quest or feeding. Your “I have it” checks are saved in this browser only. This is wiki data, not live game or server state.</p></FinderSource>
    </div>
    <FinderDetail narrow={narrow} open={!!chosen} itemKey={selected?.page ?? ''} trigger={trigger} closeLabel="All companions" labelledBy="companion-detail-title" missing={selectedPage && !chosen ? 'The linked companion was not found in this dataset.' : undefined} onClose={() => url.select('')}>{selected && <CompanionGuide key={selected.page} companion={selected} owned={!!owned.progress[markKey(selected)]} toggle={() => { url.select(selected.page); owned.toggle(markKey(selected)); }} storageAvailable={owned.storageAvailable}/>}</FinderDetail></div>
  </section>;
}
