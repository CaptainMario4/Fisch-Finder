import { useState } from 'react';
import type { Quest, QuestDataset, QuestTask } from '../lib/quests';
import type { QuestSummary } from '../lib/quest-summary';
import type { Marks } from '../lib/read-marks';
import { fishMatch, taskProgressKey } from '../lib/quest-search';
import { placeName, tidy } from '../lib/wiki-tidy';
import { FactStrip, StorageNotice } from './FinderParts';
import { Blocks, CatchHelp, MutationRodOverview, fishUrl } from './QuestCatchHelp';

const MAIN_NOTES = 'Requirements & guide notes';
function Task({ task, data, id, done, toggle }: { task: QuestTask; data: QuestDataset; id: string; done: boolean; toggle: () => void }) {
  const fish = task.fish.flatMap(ref => fishMatch(data, ref.page) ?? []).filter((item, i, all) => all.indexOf(item) === i), several = fish.length > 1;
  const where = fish.slice(0, 3).map(item => (several ? item.name + ': ' : '') + [item.location && placeName(item.location), ...item.time, ...item.weather, item.season.join(' or '), item.bait.length && 'Bait: ' + item.bait.join(' or ')].filter(Boolean).join(' · '));
  return <li className={done ? 'finder-step finder-step-done' : 'finder-step'}>
    <label htmlFor={id}><input id={id} type="checkbox" checked={done} onChange={toggle}/><span><span className="finder-step-title"><span>{tidy(task.text)}</span></span>{where.map((text, i) => <span className="finder-step-sub" key={i}>{text}</span>)}</span></label>
    {(fish.length > 0 || task.rods.length > 0 || task.mutations.length > 0 || !!task.solutions?.length) && <div className="finder-step-more">
      {fish.slice(0, 3).map(item => <a key={item.page} href={fishUrl(item.page)}>{several ? item.name : 'Open'} in Fish Finder</a>)}
      <details><summary>Show me how</summary><CatchHelp task={task} data={data}/></details></div>}
  </li>;
}
type Props = { quest: Quest; summary: QuestSummary; data: QuestDataset; progress: Marks; storageAvailable: boolean; toggle: (key: string) => void; clear: (keys: string[]) => void };
export default function QuestGuide({ quest, summary, data, progress, storageAvailable, toggle, clear }: Props) {
  const { stages } = summary, keysOf = (stage: typeof stages[number]) => stage.steps.flatMap(step => step.tasks.map(task => taskProgressKey(quest, task)));
  const keys = stages.flatMap(keysOf), done = keys.filter(key => progress[key]).length, left = keys.length - done;
  // Until one is opened by hand, the first unfinished quest stays open.
  const [picked, setPicked] = useState<string>(), [confirming, setConfirming] = useState(false), [shared, setShared] = useState(''), [link, setLink] = useState('');
  const open = picked ?? stages.find(stage => keysOf(stage).some(key => !progress[key]))?.id;
  const archived = quest.stages.filter(stage => stage.archived), notes = quest.notes.find(block => block.heading === MAIN_NOTES);
  const before = (notes?.paragraphs ?? []).filter(text => !quest.rewards.includes(text)).map(tidy).filter(Boolean);
  const blocks = quest.notes.map(block => block === notes ? { ...block, paragraphs: [] } : block).filter(block => block.paragraphs.length || block.tables.length);
  const mutations = stages.some(stage => stage.steps.some(step => step.tasks.some(task => task.mutations.length > 0)));
  async function share() {
    const url = new URL(window.location.pathname, window.location.origin); url.searchParams.set('quest', quest.page);
    try { await navigator.clipboard.writeText(url.href); setLink(''); setShared('Link copied.'); } catch { setLink(url.href); setShared('Copy the link below.'); }
  }
  const tasks = (stage: typeof stages[number]) => stage.steps.map(step => <div key={step.id}>{stage.steps.length > 1 && !(step.tasks.length === 1 && step.tasks[0].text === step.title) && <h4>{tidy(step.title)}</h4>}<ul>{step.tasks.map(task => { const key = taskProgressKey(quest, task); return <Task key={task.id} task={task} data={data} id={'quest-' + key.replace(':', '-')} done={!!progress[key]} toggle={() => { setPicked(stage.id); toggle(key); }}/>; })}</ul></div>);
  return <article className="finder-panel" id="quest-detail" aria-labelledby="quest-detail-title">
    <header><div className="finder-title"><h2 id="quest-detail-title">{summary.title}</h2><button type="button" className="finder-mark" onClick={() => void share()}>Copy link</button></div>
      {shared && <p className="finder-note" role="status">{shared}</p>}{link && <label className="finder-search">Guide link<input readOnly value={link} onFocus={event => event.target.select()}/></label>}
      {quest.description && <p className="finder-quote">{tidy(quest.description)}</p>}
      <p className="finder-meta">{quest.npc && quest.npc !== summary.title && <><strong>From {quest.npc}</strong> · </>}<a href={quest.url} target="_blank" rel="noopener noreferrer">Open on Fischipedia</a></p>
      {quest.status !== 'available' && <p className="finder-unavailable">{quest.status === 'unavailable' ? 'No longer in the game, according to the wiki' : 'The wiki does not say if this is still in the game'}</p>}</header>
    <FactStrip text facts={[['Where', quest.locations.map(placeName).join(', ') || 'Not listed'], ['Coordinates', quest.gps || 'Not listed'], ['Quests', String(stages.length)], ['Event', quest.events.join(', ') || 'None listed']]}/>
    {summary.rewards.length > 0 && <section className="finder-prose" aria-labelledby="quest-reward-title"><h3 id="quest-reward-title">Reward</h3><ul>{summary.rewards.map(text => <li key={text}>{text}</li>)}</ul></section>}
    <section aria-labelledby="quest-steps-title" className="finder-checklist"><div className="finder-checklist-heading"><h3 id="quest-steps-title">Steps</h3>{done > 0 && !confirming && <button type="button" className="finder-clear" onClick={() => setConfirming(true)}>Clear checks</button>}</div>
      {confirming && <p className="finder-confirm">Clear all {done} checks for this guide? <button type="button" onClick={() => { clear(keys); setConfirming(false); setPicked(undefined); }}>Clear them</button><button type="button" onClick={() => setConfirming(false)}>Keep them</button></p>}
      {keys.length > 0 && <div className="finder-checklist-progress"><p role="status"><strong>{done} of {keys.length} done</strong><span>{left ? `${left} ${left === 1 ? 'step' : 'steps'} left` : 'All done. Claim your reward.'}</span></p><div aria-hidden="true"><div style={{ width: `${done / keys.length * 100}%` }}/></div></div>}
      <StorageNotice available={storageAvailable}/>
      {quest.incomplete && <p className="finder-warning">The wiki page is missing details here, or the target changes. Check your Quest Book in game.</p>}
      {before.length > 0 && <div className="finder-prose"><ul>{before.map((text, i) => <li key={i}>{text}</li>)}</ul></div>}
      {!stages.length ? <p className="finder-note">The wiki has no steps for this quest yet. Use your Quest Book and the wiki page.</p> : stages.length === 1 ? tasks(stages[0]) : <ol className="quest-stages">{stages.map((stage, i) => {
        const all = keysOf(stage), ticked = all.filter(key => progress[key]).length, isOpen = open === stage.id, body = 'quest-stage-' + stage.id;
        return <li key={stage.id}><h4><button type="button" aria-expanded={isOpen} aria-controls={isOpen ? body : undefined} onClick={() => setPicked(isOpen ? '' : stage.id)}><span className="quest-stage-sign" aria-hidden="true">{isOpen ? '–' : '+'}</span><span className="quest-stage-name"><span>{i + 1}. {stage.label}</span>{stage.reward && <span>Reward: {stage.reward}</span>}</span><span className={ticked ? 'quest-stage-count quest-stage-started' : 'quest-stage-count'}>{all.length > 0 && (ticked === all.length ? 'Done' : `${ticked} of ${all.length}`)}</span></button></h4>{isOpen && <div className="quest-stage-body" id={body}>{all.length ? tasks(stage) : <p className="finder-note">No steps listed.</p>}</div>}</li>;
      })}</ol>}
      <p className="finder-note">Accept the quest first, and check if fish must be freshly caught. Checks here do not change anything in the game.</p>
    </section>
    {(mutations || blocks.length > 0 || archived.length > 0) && <div>
      {blocks.length > 0 && <details className="finder-disclosure"><summary>Guide notes and tables</summary><Blocks data={data} blocks={blocks}/></details>}
      {mutations && <details className="finder-disclosure"><summary>Rods for each mutation</summary><MutationRodOverview quest={quest} data={data}/></details>}
      {archived.length > 0 && <details className="finder-disclosure"><summary>{archived.length} old {archived.length === 1 ? 'quest' : 'quests'} no longer offered</summary><ul>{archived.map(stage => <li key={stage.id}>{stage.name}</li>)}</ul></details>}</div>}
  </article>;
}
