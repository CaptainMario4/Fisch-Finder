import type { Rod } from '../lib/rods';
import { FactStrip } from './FinderParts';
import { RodAbilities, RodEnchants, maxWeight, rodStats } from './RodSections';
import SecondaryNotice from './SecondaryNotice';
import { stageDate } from '../lib/rod-stages';
import '../styles/rod-database.css';
const listed = (value: string) => value || 'Not listed';
/** Rod facts shown over a quest guide; the Rod Finder has its own panel. */
export default function RodDetails({ rod, close, loading = false, notice = '', retry }: { rod: Rod; close: () => void; loading?: boolean; notice?: string; retry?: () => void }) {
  const wiki = rod.secondary ? 'Fisch Fandom' : 'Fischipedia';
  return <><button type="button" className="finder-dialog-close" onClick={close}>← Back to quest</button><article className="finder-panel" id="quest-rod-detail" aria-labelledby="quest-rod-title">
    <header><h2 id="quest-rod-title">{rod.name}</h2>{rod.description && <p className="finder-quote">{rod.description}</p>}
      <p className="finder-meta"><strong>{rod.stage === 'Not listed' ? 'Stage not listed' : rod.stage}</strong>{rod.stageAsOf && ` (as of ${stageDate(rod.stageAsOf)})`}{rod.region && ` · ${rod.region}`} · <a href={rod.url} target="_blank" rel="noopener noreferrer">Open on {wiki}</a></p>
      {rod.unavailable && <p className="finder-unavailable">Marked unavailable on the wiki</p>}<SecondaryNotice source={rod.secondary}/>
      {notice && <p className="finder-note" role="status">{notice}{retry && <button type="button" className="finder-clear rod-retry" onClick={retry}>Try again</button>}</p>}</header>
    <FactStrip facts={[['Lure', listed(rod.lure)], ['Luck', listed(rod.luck)], ['Control', listed(rod.control)], ['Resilience', listed(rod.resilience)], ['Max weight', maxWeight(rod)]]}/>
    <section aria-labelledby="quest-rod-how"><h3 id="quest-rod-how">How to get it</h3><FactStrip text facts={[['How', listed(rod.source)], ['Price', listed(rod.price)], ['Level', listed(rod.level)], ['Quest', listed(rod.quest)], ['Event', rod.event || 'None listed']]}/>{rod.hint && <p className="finder-note">Journal hint: {rod.hint}</p>}<a className="rod-open" href={`/rods?rod=${encodeURIComponent(rod.page)}`}>See every step in the Rod Finder</a></section>
    <RodAbilities rod={rod} loading={loading}/>
    <section><h3>Preferred enchants</h3><RodEnchants rod={rod}/></section>
    <details className="finder-disclosure"><summary>All stats</summary><dl>{rodStats(rod).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
  </article></>;
}
