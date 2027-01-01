import { useMemo } from 'react';
import type { Rod } from '../lib/rods';
import type { QuestDataset } from '../lib/quests';
import type { ChecklistStep, RodLink } from '../lib/rod-checklist';
import { instructionText, progressKey, rodChecklist, rodHint, rodMethod, stepGroups } from '../lib/rod-checklist';
import { stageDate } from '../lib/rod-stages';
import SecondaryNotice from './SecondaryNotice';
import { RodAbilities, RodEnchants, maxWeight, rodStats } from './RodSections';

const listed = (value: string) => value || 'Not listed';
const external = (href: string) => /^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
type Props = {
  rod: Rod; rods: Rod[]; quests?: QuestDataset; questError: string;
  progress: Record<string, true>; storageAvailable: boolean;
  toggle: (key: string) => void; clear: (keys: string[]) => void;
  openRod: (page: string) => void; back?: { name: string; go: () => void };
};
function RodButtons({ links, openRod }: { links: RodLink[]; openRod: Props['openRod'] }) {
  return <>{links.map(link => <button type="button" className="rod-step-rod" key={link.page} onClick={() => openRod(link.page)}>{link.label}{link.unavailable ? ' (unavailable)' : ''} →</button>)}</>;
}
function Step({ step, id, done, toggle, openRod }: { step: ChecklistStep; id: string; done: boolean; toggle: () => void; openRod: Props['openRod'] }) {
  return <li className={done ? 'rod-step rod-step-done' : 'rod-step'}>
    <label htmlFor={id}><input id={id} type="checkbox" checked={done} onChange={toggle}/><span><span className="rod-step-title"><span>{step.title}</span>{step.needs && <em>Must be {step.needs}</em>}</span><span className="rod-step-sub">{step.sub}</span></span></label>
    {step.warning && <p className="rod-step-warning">{step.warning}</p>}
    {(step.links.length > 0 || step.lines.length > 0 || step.rods.length > 0) && <div className="rod-step-more">
      {step.links.map(link => <a key={link.href} href={link.href} {...external(link.href)}>{link.label}</a>)}
      {step.lines.length > 0 && <details><summary>Show me how</summary><ul>{step.lines.map((line, i) => <li key={i} className={line.heading ? 'rod-line-headed' : undefined}>{line.heading && <strong>{line.heading}</strong>}{line.text}{line.rods && line.rods.length > 0 && <span className="rod-line-rods"><RodButtons links={line.rods} openRod={openRod}/></span>}</li>)}</ul></details>}
      <RodButtons links={step.rods} openRod={openRod}/>
    </div>}
  </li>;
}
export default function RodGuide({ rod, rods, quests, questError, progress, storageAvailable, toggle, clear, openRod, back }: Props) {
  const { steps, alternatives, needsQuestData } = useMemo(() => rodChecklist(rod, rods, quests), [rod, rods, quests]);
  const keys = steps.map(step => progressKey(rod, step)), done = keys.filter(key => progress[key]).length, left = steps.length - done;
  const quote = [rod.description, rodHint(rod)].find(text => /[a-z]/i.test(text ?? ''));
  const wiki = rod.secondary ? 'Fisch Fandom' : 'Fischipedia', sections = rod.obtainment?.sections ?? [];
  const idBase = 'rod-step-' + rod.id + '-';
  return <article className="rod-guide" id="rod-detail" aria-labelledby="rod-detail-title">
    {back && <button type="button" className="rod-guide-back" onClick={back.go}>← Back to {back.name}</button>}
    <header><h2 id="rod-detail-title">{rod.name}</h2>{quote && <p className="rod-guide-quote">{quote}</p>}
      <p className="rod-guide-facts"><strong>{rod.stage === 'Not listed' ? 'Stage not listed' : rod.stage}</strong>{rod.stageAsOf && ` (as of ${stageDate(rod.stageAsOf)})`} · {rodMethod(rod)}{rod.source && !/^(?:crafting|purchasing|purchasable)$/i.test(rod.source) ? ` (${rod.source})` : ''}{rod.region && ` · ${rod.region}`} · <a href={rod.url + '#Obtainment'} target="_blank" rel="noopener noreferrer">Open on {wiki}</a></p>
      {rod.unavailable && <p className="rod-guide-unavailable">Marked unavailable on the wiki</p>}<SecondaryNotice source={rod.secondary}/></header>
    <dl className="rod-guide-stats">{[['Lure', listed(rod.lure)], ['Luck', listed(rod.luck)], ['Control', listed(rod.control)], ['Resilience', listed(rod.resilience)], ['Max weight', maxWeight(rod)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section aria-labelledby="rod-how-title" className="rod-checklist"><div className="rod-checklist-heading"><h3 id="rod-how-title">How to get it</h3>{done > 0 && <button type="button" onClick={() => clear(keys)}>Clear checks</button>}</div>
      <div className="rod-checklist-progress"><p role="status"><strong>{done} of {steps.length} done</strong><span>{left ? `${left} ${left === 1 ? 'step' : 'steps'} left` : 'All done'}</span></p><div aria-hidden="true"><div style={{ width: `${done / steps.length * 100}%` }}/></div></div>
      {!storageAvailable && <p className="rod-step-warning">Your browser is not saving checks, so they reset when you leave.</p>}
      {stepGroups.map(group => {
        const items = steps.map((step, i) => ({ step, i })).filter(({ step }) => step.group === group), options = [...new Set(items.map(({ step }) => step.option ?? ''))];
        return items.length > 0 && <div key={group}>{options.map(option => <div key={option}><h4>{option ? `${group}: ${option}` : group}</h4><ul>{items.filter(({ step }) => (step.option ?? '') === option).map(({ step, i }) => <Step key={step.id} step={step} id={idBase + i} done={!!progress[keys[i]]} toggle={() => toggle(keys[i])} openRod={openRod}/>)}</ul></div>)}</div>;
      })}
      {needsQuestData && !quests && <p className="rod-guide-note" role="status">{questError || 'Loading locations and quest steps…'}</p>}
      {alternatives.map(entry => <details className="rod-guide-more" key={entry.title}><summary>{entry.title}</summary><ul>{entry.lines.map((line, i) => <li key={i}>{line.text}</li>)}</ul></details>)}
      {sections.length > 0 && <details className="rod-guide-more"><summary>Full wiki instructions</summary>{sections.map((section, i) => <section key={i}>{sections.length > 1 && <h4>{section.heading}</h4>}<ul>{section.steps.map(step => instructionText(rod, step.text)).filter(Boolean).map((text, j) => <li key={j}>{text}</li>)}</ul></section>)}</details>}
    </section>
    <RodAbilities rod={rod} loading={false}/>
    <section className="rod-guide-enchants"><h3>Preferred enchants</h3><RodEnchants rod={rod}/></section>
    <details className="rod-guide-more"><summary>All stats</summary><dl>{[...rodStats(rod), ['Level required', listed(rod.level)], ['Price', listed(rod.price)], ['Event', listed(rod.event)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
  </article>;
}
