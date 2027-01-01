import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dataset, Fish } from '../lib/fisch';
import type { ScheduleData } from '../lib/schedules';
import { countdown } from '../lib/schedules';
import type { FishUses } from '../lib/fish-uses';
import { usesOf } from '../lib/fish-uses';
import { useFishUses } from '../lib/use-fish-uses';
import { createSavedMarks } from '../lib/saved-marks';
import { markKey, pageOf, searchText, useFinderData, useFinderUrl } from '../lib/use-finder';
import { placeName } from '../lib/wiki-tidy';
import { ActiveFilters, FactStrip, FinderChips, FinderDetail, FinderEmpty, FinderHeading, FinderPages, FinderRow, FinderSearch, FinderSelect, FinderSource, MarkBox, StorageNotice, TickIcon, useNarrow } from './FinderParts';
import type { SeasonNow } from './ScheduleStrip';
import ScheduleStrip from './ScheduleStrip';
import SecondaryNotice from './SecondaryNotice';

const endpoint = '/api/fish.json?schema=2';
const defaults = { show: '', region: '', location: '', bait: '', time: '', weather: '', season: '', rarity: '', status: '' };
type Filters = typeof defaults;
const labels: Record<keyof Filters, string> = { show: 'Show', region: 'Region', location: 'Location', bait: 'Bait', time: 'Time of day', weather: 'Weather', season: 'Season', rarity: 'Rarity', status: 'Availability' };
const keys = Object.keys(defaults) as (keyof Filters)[], extraKeys = ['region', 'location', 'bait', 'season', 'status'] as const, lists = ['bait', 'time', 'weather', 'season'] as const;
const chips = [['', 'All'], ['season', 'In season now'], ['rod', 'For a rod'], ['quest', 'For a quest'], ['uncaught', 'Not caught']] as const;
const sorts = { 'rarity-desc': 'Rarest first', 'rarity-asc': 'Most common first', season: 'In season first', 'name-asc': 'Name A–Z', 'name-desc': 'Name Z–A' };
const useCaught = createSavedMarks('fisch-finder-fish-caught-v1');
const unavailable = (fish: Fish) => fish.removed || fish.unobtainable;
const listed = (values: string[]) => values.filter(value => value && value !== 'None');
const either = (values: string[]) => listed(values).join(' or ') || 'No preference';
const inSeason = (fish: Fish, season?: SeasonNow) => !fish.season.length || !!season && fish.season.includes(season.name);
// Special categories stay after ranked rarities in either direction; their
// position is a display convention, not a comparison of catch odds.
const rankedRarities = ['Trash', 'Common', 'Uncommon', 'Unusual', 'Rare', 'Legendary', 'Mythical', 'Exotic', 'Secret', 'Apex', 'Divine Secret'];
const specialRarities = ['Limited', 'Extinct', 'Special', 'Relic', 'Fragment', 'Gemstone', 'Seed'];
const rarityPlace = (rarity: string, descending: boolean) => {
  const ranked = rankedRarities.indexOf(rarity), special = specialRarities.indexOf(rarity);
  return ranked >= 0 ? (descending ? rankedRarities.length - ranked : ranked) : 100 + (special < 0 ? specialRarities.length : special);
};
const compareRarity = (a: Fish, b: Fish, descending: boolean) => rarityPlace(a.rarity, descending) - rarityPlace(b.rarity, descending) || a.rarity.localeCompare(b.rarity);
const FishIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M3 12c3-5 9-6 13-2.600l4.500-3v11.200l-4.500-3C12 18 6 17 3 12z"/><circle cx="8" cy="11" r="1" fill="currentColor" stroke="none"/></svg>;

/** Counts down by itself so the list does not redraw every second. */
function SeasonStatus({ fish, season }: { fish: Fish; season: SeasonNow }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  if (!fish.season.length) return <p className="finder-status"><strong>Any season.</strong> The wiki lists no season preference.</p>;
  if (fish.season.includes(season.name)) return <p className="finder-status"><strong>In season now.</strong> {season.name} lasts another {countdown(season.endsAt, now)}.</p>;
  const step = season.upcoming.findIndex(name => fish.season.includes(name));
  return <p className="finder-status finder-status-off"><strong>Out of season.</strong>{step >= 0 && ` ${season.upcoming[step]} starts in ${countdown(season.endsAt + step * season.length, now)}.`}</p>;
}
function NeededFor({ fish, uses, failed }: { fish: Fish; uses?: FishUses; failed: boolean }) {
  const needed = usesOf(uses, fish.page);
  return <section aria-labelledby="fish-needed-title"><h3 id="fish-needed-title">Needed for</h3>
    {!uses ? <p className="finder-note" role="status">{failed ? 'The rod and quest list could not load. Reload the page to try again.' : 'Checking rods and quests…'}</p> : !needed.length ? <p className="finder-note">No obtainable rod recipe or current quest names this catch.</p> : <ul className="finder-uses">{needed.map(use => <li key={use.kind + use.page}>
      <div><p className="finder-step-title"><span>{use.name}</span>{use.needs.map(need => <em key={need}>Needs {need}</em>)}</p><p className="finder-step-sub">{[use.kind === 'rod' ? 'Rod recipe' : use.place ? `Quest in ${placeName(use.place)}` : 'Quest', use.count > 1 && `${use.count} needed`].filter(Boolean).join(' · ')}</p></div>
      <a href={use.kind === 'rod' ? `/rods?rod=${encodeURIComponent(use.page)}` : `/quests?quest=${encodeURIComponent(use.page)}`}>{use.kind === 'rod' ? 'Open rod guide' : 'Open quest guide'}<span className="sr-only"> for {use.name}</span></a></li>)}</ul>}
  </section>;
}
function FishGuide({ fish, season, uses, usesFailed, caught, toggle, storageAvailable }: { fish: Fish; season?: SeasonNow; uses?: FishUses; usesFailed: boolean; caught: boolean; toggle: () => void; storageAvailable: boolean }) {
  const place = fish.location || fish.region, wiki = fish.secondary ? 'Fisch Fandom' : 'Fischipedia', statuses = [fish.removed && 'removed', fish.unobtainable && 'unobtainable'].filter(Boolean).join(' and ');
  const more: [string, string[]][] = [['Region', [fish.region]], ['How', fish.methods], ['Event', [fish.event]], ['Coordinates', fish.radar], ['Listed spots', fish.locations.map(placeName)], ['Crab cages', fish.crabCages.map(placeName)], ['Admin events', fish.adminEvents]];
  return <article className="finder-panel" id="fish-detail" aria-labelledby="fish-detail-title">
    <header><div className="finder-title"><h2 id="fish-detail-title">{fish.name}</h2><MarkBox id="fish-caught" checked={caught} onChange={toggle}>Caught it</MarkBox></div>
      <p className="finder-meta"><strong>{fish.rarity || 'Rarity not listed'}</strong>{fish.region && ` · ${fish.region}`}{fish.nonfish && ' · Not a fish'} · <a href={fish.url} target="_blank" rel="noopener noreferrer">Open on {wiki}</a></p>
      {statuses && <p className="finder-unavailable">Marked {statuses} on the wiki</p>}<SecondaryNotice source={fish.secondary}/><StorageNotice available={storageAvailable}/></header>
    <section aria-labelledby="fish-how-title"><h3 id="fish-how-title">How to catch it</h3>
      {season && !statuses && <SeasonStatus fish={fish} season={season}/>}
      <FactStrip text facts={[['Where', place ? placeName(place) : 'Not listed'], ['Bait', either(fish.bait)], ['Time', either(fish.time)], ['Weather', either(fish.weather)], ['Season', either(fish.season)]]}/>
      <p className="finder-note">These are preferences from the wiki, not guarantees. Some catches have extra rules, so <a href={fish.url + '#Obtainment'} target="_blank" rel="noopener noreferrer">check its page</a> too.</p></section>
    <NeededFor fish={fish} uses={uses} failed={usesFailed}/>
    <details className="finder-disclosure"><summary>More locations and details</summary><dl>{more.map(([label, values]) => <div key={label}><dt>{label}</dt><dd>{listed(values).length ? listed(values).map((value, i) => <span className="finder-value" key={i}>{value}</span>) : 'Not listed'}</dd></div>)}</dl></details>
  </article>;
}

export default function FishDatabase({ initialData, initialSchedules }: { initialData: Dataset; initialSchedules: ScheduleData }) {
  const { data, loading, error, refresh } = useFinderData<Dataset>({ endpoint, initialData, validate: next => Array.isArray(next.fish) && next.fish.length > 0, failed: 'Refresh unavailable. The saved fish below stay searchable.' });
  const url = useFinderUrl({ item: 'fish', defaults, sorts, defaultSort: 'rarity-desc', upgrade: (filters: Filters) => ({ ...filters,
    // Older shared links used four availability values.
    status: ['available', 'unmarked'].includes(filters.status) ? 'available' : ['unavailable', 'removed', 'unobtainable'].includes(filters.status) ? 'unavailable' : '' }) });
  const { query, filters, sort, selectedPage } = url, narrow = useNarrow(), caught = useCaught(), { uses, failed } = useFishUses();
  const [season, setSeason] = useState<SeasonNow>(), trigger = useRef<HTMLElement | null>(null), list = useRef<HTMLDivElement>(null);
  const options = useMemo(() => {
    const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const one = (key: 'region' | 'location') => unique(data.fish.map(fish => fish[key])), many = (key: typeof lists[number]) => unique(data.fish.flatMap(fish => fish[key]));
    return { region: one('region'), location: one('location'), rarity: [...new Set(data.fish.map(fish => fish.rarity).filter(Boolean))].sort((a, b) => rarityPlace(a, false) - rarityPlace(b, false) || a.localeCompare(b)), bait: many('bait'), time: many('time'), weather: many('weather'), season: many('season') };
  }, [data.fish]);
  const needle = searchText(query), marks = filters.show === 'uncaught' ? caught.progress : undefined;
  const results = useMemo(() => data.fish.filter(fish => {
    if (needle && ![fish.name, fish.page, fish.region, fish.location, ...fish.bait].some(value => searchText(value).includes(needle))) return false;
    if (filters.show === 'season' && (unavailable(fish) || !inSeason(fish, season))) return false;
    if ((filters.show === 'rod' || filters.show === 'quest') && !usesOf(uses, fish.page).some(use => use.kind === filters.show)) return false;
    if (marks?.[markKey(fish)]) return false;
    for (const key of ['region', 'location', 'rarity'] as const) if (filters[key] && fish[key] !== filters[key]) return false;
    for (const key of lists) if (filters[key] === '__none__' ? fish[key].length > 0 : filters[key] && !fish[key].includes(filters[key])) return false;
    return !(filters.status === 'available' && unavailable(fish) || filters.status === 'unavailable' && !unavailable(fish));
  }).sort((a, b) => sort === 'name-desc' ? b.name.localeCompare(a.name) : (sort === 'name-asc' ? 0 : Number(unavailable(a)) - Number(unavailable(b)) || (sort === 'season' ? Number(inSeason(b, season)) - Number(inSeason(a, season)) : compareRarity(a, b, sort === 'rarity-desc'))) || a.name.localeCompare(b.name)), [data.fish, needle, filters, sort, season, uses, marks]);
  const { visible, count, current } = pageOf(results, url.page);
  // Wide screens always show a guide beside the list; until one is picked, the first result.
  const chosen = data.fish.find(fish => fish.page === selectedPage), selected = chosen ?? (narrow || selectedPage ? undefined : visible[0]);
  const activeExtras = extraKeys.filter(key => filters[key]).length, waiting = (filters.show === 'rod' || filters.show === 'quest') && !uses;
  const filterValue = (key: keyof Filters) => filters[key] === '__none__' ? 'No preference' : key === 'status' ? filters[key] === 'available' ? 'Available' : 'Unavailable' : key === 'location' ? placeName(filters[key]) : filters[key];
  const select = (key: keyof typeof options, all: string) => <FinderSelect key={key} label={labels[key]} value={filters[key]} onChange={value => url.filter(key, value)} options={[['', all], ...(lists.some(name => name === key) ? [['__none__', 'No preference'] as const] : []), ...options[key].map(value => [value, key === 'location' ? value.split('/').join(' / ') : value] as const)]}/>;
  return <section className="finder" aria-label="Fish finder">
    <ScheduleStrip initialData={initialSchedules} onSeason={setSeason}/>
    <div className="finder-body"><div className="finder-list-column" ref={list}>
      <FinderHeading title="Fish Finder" count={results.length} total={data.fish.length} noun="catches"/>
      {(error || !loading && data.notice) && <p className="finder-warning" role="status">{error || data.notice}</p>}
      <FinderSearch label="Search fish, places or bait" placeholder="Try Skycrest" value={query} onChange={url.search}/>
      <FinderChips label="Show" options={chips} value={filters.show} onChange={value => url.filter('show', value)}/>
      <div className="finder-selects">{select('rarity', 'Any rarity')}{select('time', 'Any time')}{select('weather', 'Any weather')}<FinderSelect label="Sort by" value={sort} options={Object.entries(sorts)} onChange={url.sortBy}/></div>
      <details className="finder-more"><summary>More filters{activeExtras > 0 && ` (${activeExtras} on)`}</summary><div className="finder-selects">{select('region', 'All regions')}{select('location', 'All locations')}{select('bait', 'Any bait')}{select('season', 'Any season')}<FinderSelect label="Availability" value={filters.status} options={[['', 'All'], ['available', 'Available'], ['unavailable', 'Unavailable']]} onChange={value => url.filter('status', value)}/></div></details>
      <ActiveFilters query={query} filters={keys.filter(key => key !== 'show' && filters[key]).map(key => ({ key, label: labels[key], value: filterValue(key) }))} onRemove={url.remove} onClear={url.clear}/>
      {visible.length ? <ul className="finder-list" aria-label="Fish search results">{visible.map(fish => {
        const done = !!caught.progress[markKey(fish)], off = unavailable(fish), now = inSeason(fish, season), place = fish.location || fish.region;
        return <FinderRow key={fish.id} current={selected?.page === fish.page} popup={narrow} onPick={element => { trigger.current = element; url.select(fish.page); }} name={fish.name}
          tile={<span className="finder-tile">{done ? <><TickIcon/><span className="sr-only">Caught</span></> : <FishIcon/>}</span>}
          sub={[fish.rarity, place && placeName(place)].filter(Boolean).join(' · ') || 'Not listed'} line={listed(fish.bait).length ? `Bait: ${either(fish.bait)}` : 'No bait preference'}
          flag={[off && 'Unavailable', fish.secondary && 'Fandom, provisional'].filter(Boolean).join(' · ')}
          side={off || !season ? undefined : !fish.season.length ? 'Any season' : now ? 'In season' : fish.season.join(', ')} sideActive={fish.season.length > 0 && now}/>;
      })}</ul> : waiting ? <p className="finder-note" role="status">{failed ? 'The rod and quest list could not load. Reload the page to try again.' : 'Checking rods and quests…'}</p> : <FinderEmpty title="No catches match" onClear={url.clear}>Try part of a fish name, place or bait, or remove a filter.</FinderEmpty>}
      <FinderPages label="Fish list pages" page={current} count={count} onTurn={next => { url.setPage(next); list.current?.scrollIntoView({ block: 'start' }); }}/>
      <FinderSource loading={loading} error={error} data={data} endpoint={endpoint} onRefresh={() => void refresh(true)}><p>“No preference” means the wiki’s field is empty. It does not mean there are no special requirements. “Unavailable” means the wiki marks the catch as removed or unobtainable.</p><p>“Needed for” lists rods you can still get and quests that are still in the game. Your “Caught it” checks are saved in this browser only. This is wiki data, not live game or server state.</p></FinderSource>
    </div>
    <FinderDetail narrow={narrow} open={!!chosen} itemKey={selected?.page ?? ''} trigger={trigger} closeLabel="All fish" labelledBy="fish-detail-title" missing={selectedPage && !chosen ? 'The linked entry was not found in this dataset.' : undefined} onClose={() => url.select('')}>{selected && <FishGuide key={selected.page} fish={selected} season={season} uses={uses} usesFailed={failed} caught={!!caught.progress[markKey(selected)]} toggle={() => { url.select(selected.page); caught.toggle(markKey(selected)); }} storageAvailable={caught.storageAvailable}/>}</FinderDetail></div>
  </section>;
}
