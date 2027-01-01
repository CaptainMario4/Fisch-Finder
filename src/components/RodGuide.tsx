import { useEffect, useMemo, useState } from 'react';
import type { Rod } from '../lib/rods';
import type { QuestDataset } from '../lib/quests';
import type { Marks } from '../lib/read-marks';
import type { ChecklistStep, GuideLine, RodLink } from '../lib/rod-checklist';
import { instructionText, progressKey, rodChecklist, rodHint, rodMethod, stepGroups } from '../lib/rod-checklist';
import { stageDate } from '../lib/rod-stages';
import { FactStrip, StorageNotice } from './FinderParts';
import RodFlow from './RodFlow';
import SecondaryNotice from './SecondaryNotice';
import { RodAbilities, RodEnchants, maxWeight, rodStats } from './RodSections';

const listed = (value: string) => value || 'Not listed';
const external = (href: string) => /^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
const VIEW = 'fisch-finder-rod-view-v1';
type View = 'chart' | 'list';
type Props = {
  rod: Rod; rods: Rod[]; quests?: QuestDataset; questError: string;
  progress: Marks; storageAvailable: boolean;
  toggle: (key: string) => void; clear: (keys: string[]) => void;
  openRod: (page: string) => void; back?: { name: string; go: () => void };
};
function RodButtons({ links, openRod }: { links: RodLink[]; openRod: Props['openRod'] }) {
  return <>{links.map(link => <button type="button" className="finder-step-rod" key={link.page} onClick={() => openRod(link.page)}>{link.label}{link.unavailable ? ' (unavailable)' : ''} →</button>)}</>;
}
const StepLinks = ({ step }: { step: ChecklistStep }) => <>{step.links.map(link => <a key={link.href} href={link.href} {...external(link.href)}>{link.label}</a>)}</>;
function Lines({ lines, openRod }: { lines: GuideLine[]; openRod: Props['openRod'] }) {
  return <ul>{lines.map((line, i) => <li key={i} className={line.heading ? 'finder-line-headed' : undefined}>{line.heading && <strong>{line.heading}</strong>}{line.text}{line.rods && line.rods.length > 0 && <span className="finder-line-rods"><RodButtons links={line.rods} openRod={openRod}/></span>}</li>)}</ul>;
}
function Step({ step, id, done, toggle, openRod }: { step: ChecklistStep; id: string; done: boolean; toggle: () => void; openRod: Props['openRod'] }) {
  return <li className={done ? 'finder-step finder-step-done' : 'finder-step'}>
    <label htmlFor={id}><input id={id} type="checkbox" checked={done} onChange={toggle}/><span><span className="finder-step-title"><span>{step.title}</span>{step.needs && <em>Must be {step.needs}</em>}</span><span className="finder-step-sub">{step.sub}</span></span></label>
    {step.warning && <p className="finder-warning">{step.warning}</p>}
    {(step.links.length > 0 || step.lines.length > 0 || step.rods.length > 0) && <div className="finder-step-more">
      <StepLinks step={step}/>
      {step.lines.length > 0 && <details><summary>Show me how</summary><Lines lines={step.lines} openRod={openRod}/></details>}
      <RodButtons links={step.rods} openRod={openRod}/>
    </div>}
  </li>;
}
/** The same facts as a checklist step, opened under the flow chart. */
function StepDetail({ step, openRod }: { step: ChecklistStep; openRod: Props['openRod'] }) {
  return <><p className="finder-step-sub">{step.sub}</p>{step.warning && <p className="finder-warning">{step.warning}</p>}{step.lines.length > 0 && <Lines lines={step.lines} openRod={openRod}/>}
    {(step.links.length > 0 || step.rods.length > 0) && <div className="flow-detail-links"><RodButtons links={step.rods} openRod={openRod}/><StepLinks step={step}/></div>}</>;
}
export default function RodGuide({ rod, rods, quests, questError, progress, storageAvailable, toggle, clear, openRod, back }: Props) {
  const { steps, alternatives, needsQuestData } = useMemo(() => rodChecklist(rod, rods, quests), [rod, rods, quests]);
  const [view, setView] = useState<View>('chart');
  useEffect(() => { try { if (localStorage.getItem(VIEW) === 'list') setView('list'); } catch { /* The flow chart stays the default. */ } }, []);
  function show(next: View) { setView(next); try { localStorage.setItem(VIEW, next); } catch { /* Kept until this rod is closed. */ } }
  const keys = steps.map(step => progressKey(rod, step)), done = keys.filter(key => progress[key]).length, left = steps.length - done;
  const quote = [rod.description, rodHint(rod)].find(text => /[a-z]/i.test(text ?? ''));
  const wiki = rod.secondary ? 'Fisch Fandom' : 'Fischipedia', sections = rod.obtainment?.sections ?? [];
  const idBase = 'rod-step-' + rod.id + '-', keyOf = new Map(steps.map((step, i) => [step.id, keys[i]]));
  return <article className="finder-panel" id="rod-detail" aria-labelledby="rod-detail-title">
    {back && <button type="button" className="finder-back" onClick={back.go}>← Back to {back.name}</button>}
    <header><h2 id="rod-detail-title">{rod.name}</h2>{quote && <p className="finder-quote">{quote}</p>}
      <p className="finder-meta"><strong>{rod.stage === 'Not listed' ? 'Stage not listed' : rod.stage}</strong>{rod.stageAsOf && ` (as of ${stageDate(rod.stageAsOf)})`} · {rodMethod(rod)}{rod.source && !/^(?:crafting|purchasing|purchasable)$/i.test(rod.source) ? ` (${rod.source})` : ''}{rod.region && ` · ${rod.region}`} · <a href={rod.url + '#Obtainment'} target="_blank" rel="noopener noreferrer">Open on {wiki}</a></p>
      {rod.unavailable && <p className="finder-unavailable">Marked unavailable on the wiki</p>}<SecondaryNotice source={rod.secondary}/></header>
    <FactStrip facts={[['Lure', listed(rod.lure)], ['Luck', listed(rod.luck)], ['Control', listed(rod.control)], ['Resilience', listed(rod.resilience)], ['Max weight', maxWeight(rod)]]}/>
    <section aria-labelledby="rod-how-title" className="finder-checklist"><div className="finder-checklist-heading"><h3 id="rod-how-title">How to get it</h3><div className="finder-view" role="group" aria-label="Show the steps as">{([['chart', 'Flow chart'], ['list', 'Checklist']] as const).map(([key, label]) => <button type="button" key={key} aria-pressed={view === key} onClick={() => show(key)}>{label}</button>)}</div></div>
      <div className="finder-checklist-progress"><p role="status"><strong>{done} of {steps.length} done</strong><span>{left ? `${left} ${left === 1 ? 'step' : 'steps'} left` : 'All done'}</span></p><div aria-hidden="true"><div style={{ width: `${done / steps.length * 100}%` }}/></div></div>
      <StorageNotice available={storageAvailable}/>
      {view === 'chart' ? <RodFlow rod={rod} steps={steps} idBase={idBase} isDone={id => !!progress[keyOf.get(id) ?? '']} toggle={id => toggle(keyOf.get(id)!)} detail={step => <StepDetail step={step} openRod={openRod}/>}/> : stepGroups.map(group => {
        const items = steps.map((step, i) => ({ step, i })).filter(({ step }) => step.group === group), options = [...new Set(items.map(({ step }) => step.option ?? ''))];
        return items.length > 0 && <div key={group}>{options.map(option => <div key={option}><h4>{option ? `${group}: ${option}` : group}</h4><ul>{items.filter(({ step }) => (step.option ?? '') === option).map(({ step, i }) => <Step key={step.id} step={step} id={idBase + i} done={!!progress[keys[i]]} toggle={() => toggle(keys[i])} openRod={openRod}/>)}</ul></div>)}</div>;
      })}
      {done > 0 && <button type="button" className="finder-clear" onClick={() => clear(keys)}>Clear checks</button>}
      {needsQuestData && !quests && <p className="finder-note" role="status">{questError || 'Loading locations and quest steps…'}</p>}
      {alternatives.map(entry => <details className="finder-disclosure" key={entry.title}><summary>{entry.title}</summary><ul>{entry.lines.map((line, i) => <li key={i}>{line.text}</li>)}</ul></details>)}
      {sections.length > 0 && <details className="finder-disclosure"><summary>Full wiki instructions</summary>{sections.map((section, i) => <section key={i}>{sections.length > 1 && <h4>{section.heading}</h4>}<ul>{section.steps.map(step => instructionText(rod, step.text)).filter(Boolean).map((text, j) => <li key={j}>{text}</li>)}</ul></section>)}</details>}
    </section>
    <RodAbilities rod={rod} loading={false}/>
    <section className="finder-panel-enchants"><h3>Preferred enchants</h3><RodEnchants rod={rod}/></section>
    <details className="finder-disclosure"><summary>All stats</summary><dl>{[...rodStats(rod), ['Level required', listed(rod.level)], ['Price', listed(rod.price)], ['Event', listed(rod.event)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
  </article>;
}
