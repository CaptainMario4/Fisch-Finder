import type { ReactNode } from 'react';
import type { Rod } from '../lib/rods';
import { RodAbilities, RodEnchants, rodStats } from './RodSections';
import SecondaryNotice from './SecondaryNotice';
import { stageDate } from '../lib/rod-stages';
import '../styles/fish-database.css';
import '../styles/rod-database.css';
const listed = (value: string) => value || 'Not listed';
function Field({ label, children }: { label: string; children: ReactNode }) { return <div className="fish-detail-field"><dt>{label}</dt><dd>{children}</dd></div>; }
/** Rod facts shown over a quest guide; the Rod Finder has its own panel. */
export default function RodDetails({ rod, close, loading = false, notice = '', retry }: { rod: Rod; close: () => void; loading?: boolean; notice?: string; retry?: () => void }) {
  return <aside className="fish-detail" id="quest-rod-detail" aria-label={`Details for ${rod.name}`}>
    <div className="fish-detail-heading"><div><p className="text-mute text-xs font-medium uppercase tracking-wide">Quest Helper / Rod details</p><h2 id="quest-rod-title">{rod.name}</h2><p className="fish-detail-region">{listed(rod.region)}</p></div><button className="fish-close" onClick={close} aria-label="Close rod details">×</button></div>
    <div className="fish-detail-status"><span className="fish-tag">{rod.stage}{rod.stageAsOf && ` · as of ${stageDate(rod.stageAsOf)}`}</span><span className={`fish-tag ${rod.unavailable ? 'fish-tag-warning' : ''}`}>{rod.unavailable ? 'Unavailable' : 'Available'}</span></div>
    <div className="fish-detail-body"><SecondaryNotice source={rod.secondary}/>{notice && <p className="rod-advice-note" role="status">{notice}{retry && <button className="rod-retry" onClick={retry}>Retry loading details</button>}</p>}<h3>Rod stats</h3><dl className="fish-detail-list">
      {rodStats(rod).map(([label,value])=><Field key={label} label={label}>{value}</Field>)}
    </dl><RodAbilities rod={rod} loading={loading}/><h3 className="mt-lg">Preferred enchants</h3><RodEnchants rod={rod}/>
    <h3 className="mt-lg">Obtainment</h3><dl className="fish-detail-list"><Field label="Source">{listed(rod.source)}</Field><Field label="Price">{listed(rod.price)}</Field><Field label="Level required">{listed(rod.level)}</Field><Field label="Quest">{listed(rod.quest)}</Field><Field label="Event">{listed(rod.event)}</Field></dl>
    {rod.description && <div className="rod-description"><h4>Listed description</h4><p>{rod.description}</p></div>}
    {rod.hint && <div className="rod-description"><h4>Journal hint</h4><p>{rod.hint}</p></div>}
    <div className="fish-requirements"><strong>Check the full requirements</strong><p>Stages describe the wiki’s subjective obtainment difficulty. Availability reflects its removed / unobtainable flags; it does not confirm event availability in your server.</p><a href={`${rod.url}#Obtainment`} target="_blank" rel="noopener noreferrer">Read obtainment requirements ↗</a></div></div>
    <div className="fish-detail-footer"><a href={rod.url} target="_blank" rel="noopener noreferrer">Open full {rod.secondary ? 'Fisch Fandom' : 'Fischipedia'} page ↗</a><div className="rod-popup-actions"><a href={`/rods?q=${encodeURIComponent(rod.page)}&rod=${encodeURIComponent(rod.page)}`}>Open in Rod Finder ↗</a><button onClick={close}>Back to quest</button></div></div>
  </aside>;
}

