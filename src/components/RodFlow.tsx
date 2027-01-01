import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Rod } from '../lib/rods';
import type { ChecklistStep } from '../lib/rod-checklist';
import { ITEMS, rodFlow } from '../lib/rod-flow';
import { TickIcon } from './FinderParts';
import '../styles/rod-flow.css';

type Box = { left: number; right: number; top: number; bottom: number };
type Line = { key: string; path: string; done: boolean };
const WIDE = 640, RAIL = 15, BEND = 10;
const middle = (a: number, b: number) => (a + b) / 2;
/** Side by side: curves between columns, straight lines down a column. */
function wideLine(from: Box, to: Box) {
  if (to.top >= from.bottom && to.left < from.right) { const thin = from.right - from.left < to.right - to.left ? from : to; return `M${middle(thin.left, thin.right)} ${from.bottom}V${to.top}`; }
  const y1 = middle(from.top, from.bottom), y2 = middle(to.top, to.bottom), bend = (to.left - from.right) / 2;
  return `M${from.right} ${y1}C${from.right + bend} ${y1} ${to.left - bend} ${y2} ${to.left} ${y2}`;
}
/** Stacked: one rail down the left, with a branch into each item to collect. */
function stackedLine(from: Box, to: Box, started: boolean) {
  if (to.left > RAIL) return `M${RAIL} ${from.bottom}V${to.top + 30 - BEND}Q${RAIL} ${to.top + 30} ${RAIL + BEND} ${to.top + 30}H${to.left}`;
  if (from.left > RAIL) return started ? `M${RAIL} ${from.top + 30 - BEND}V${to.top}` : `M${from.left} ${from.top + 30}H${RAIL}V${to.top}`;
  return `M${RAIL} ${from.bottom}V${to.top}`;
}
type Props = { rod: Rod; steps: ChecklistStep[]; isDone: (id: string) => boolean; toggle: (id: string) => void; idBase: string; detail: (step: ChecklistStep) => ReactNode };
export default function RodFlow({ rod, steps, isDone, toggle, idBase, detail }: Props) {
  const chart = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), nodes = useRef(new Map<string, HTMLElement>());
  const [picked, setPicked] = useState<string | null>(null), [layout, setLayout] = useState<{ wide: boolean; height: number; width: number; boxes: Map<string, Box> }>();
  const wide = layout?.wide ?? true, { columns, edges, grouped } = useMemo(() => rodFlow(steps, wide), [steps, wide]);
  const next = steps.find(step => !isDone(step.id)), collect = steps.filter(step => step.group === 'Collect'), finished = (id: string) => id === ITEMS ? collect.every(step => isDone(step.id)) : isDone(id);
  // Until a box is picked, the chart explains the next unfinished step.
  const open = picked === null ? next : steps.find(step => step.id === picked), allDone = !next;
  useEffect(() => {
    const root = chart.current; if (!root) return;
    const measure = () => {
      const at = root.getBoundingClientRect(), boxes = new Map<string, Box>();
      nodes.current.forEach((node, id) => { const box = node.getBoundingClientRect(); boxes.set(id, { left: box.left - at.left, right: box.right - at.left, top: box.top - at.top, bottom: box.bottom - at.top }); });
      setLayout({ wide: at.width >= WIDE, width: at.width, height: at.height, boxes });
    };
    const observer = new ResizeObserver(measure); observer.observe(root); nodes.current.forEach(node => observer.observe(node)); measure();
    return () => observer.disconnect();
  }, [columns, wide, grouped]);
  const lines: Line[] = (layout ? edges : []).flatMap(({ from, to }) => {
    const a = layout!.boxes.get(from), b = layout!.boxes.get(to); if (!a || !b) return [];
    const joins = edges.filter(edge => edge.to === to), done = wide ? finished(from) : joins.every(edge => finished(edge.from));
    return [{ key: from + '>' + to, done, path: wide ? wideLine(a, b) : stackedLine(a, b, edges.some(edge => edge.to === from)) }];
  }).sort((a, b) => Number(a.done) - Number(b.done));
  const keep = (id: string) => (node: HTMLElement | null) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); };
  function pick(id: string) {
    const closing = open?.id === id && !wide; setPicked(closing ? '' : id);
    if (wide) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }
  function tick(id: string) { if (!isDone(id) && open?.id === id) setPicked(null); toggle(id); }
  const byId = new Map(steps.map(step => [step.id, step]));
  const heading = { Unlock: 'First', Collect: 'Collect, in any order', Finish: 'Then' };
  function node(id: string) {
    const step = byId.get(id);
    if (!step) return <li key={id} ref={keep(id)} className={allDone ? 'flow-goal flow-goal-done' : 'flow-goal'}><span className="flow-goal-icon" aria-hidden="true">{allDone ? <TickIcon/> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 21 17.500 4.500c1.400-1.600 3.500-.6 3.500 1.500v8.500a2.200 2.200 0 0 1-4.400 0"/><circle cx="8.700" cy="17" r="1.800"/></svg>}</span><span><strong>{rod.name}</strong><span>{allDone ? 'All steps done' : 'Yours when every step is done'}</span></span></li>;
    const done = isDone(id), isOpen = open?.id === id, inputId = idBase + steps.indexOf(step);
    return <li key={id} ref={keep(id)} className={['flow-node', done && 'flow-node-done', next?.id === id && 'flow-node-next', isOpen && 'flow-node-open'].filter(Boolean).join(' ')}>
      <div className="flow-node-face"><label className="flow-tick" htmlFor={inputId}><span className="sr-only">Done: {step.title}</span><input id={inputId} type="checkbox" checked={done} onChange={() => tick(id)}/></label>
        <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? idBase + 'detail' : undefined} onClick={() => pick(id)}><span className="flow-node-title">{step.title}</span><span className="flow-node-sub">{step.sub}</span>{step.needs && <em>Must be {step.needs}</em>}{step.rods.some(link => link.unavailable) ? <em>Unavailable</em> : step.warning && <em>Check availability</em>}</button></div>
      {!wide && isOpen && <div className="flow-detail" id={idBase + 'detail'}>{detail(step)}</div>}
    </li>;
  }
  return <div className={!wide ? 'flow flow-stacked' : grouped ? 'flow flow-wide flow-grouped' : 'flow flow-wide'}>
    <div className="flow-chart" ref={chart} style={wide && !grouped ? { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` } : undefined}>
      {layout && <svg className="flow-lines" width={layout.width} height={layout.height} aria-hidden="true">{lines.map(line => <path key={line.key} d={line.path} className={line.done ? 'flow-line-done' : undefined}/>)}</svg>}
      {columns.map((ids, index) => {
        const group = byId.get(ids[0])?.group, options = group === 'Collect' ? [...new Set(ids.map(id => byId.get(id)?.option ?? ''))] : [''];
        return <div key={index} ref={grouped && group === 'Collect' ? keep(ITEMS) : undefined} className={group === 'Collect' ? 'flow-column flow-collect' : 'flow-column'}>{group === 'Collect' && ids.length > 1 && <h4>{options.length > 1 ? 'Collect one set' : heading.Collect}</h4>}
          {options.map(option => <div key={option}>{option && <h5>{option}</h5>}<ol aria-label={option || (group ? heading[group] : 'Result')}>{ids.filter(id => !option || byId.get(id)?.option === option).map(node)}</ol></div>)}</div>;
      })}
    </div>
    {wide && open && <div className="flow-detail" id={idBase + 'detail'} ref={panel}><p className="flow-detail-label">{open.id === next?.id ? 'Next step' : isDone(open.id) ? 'Done' : 'Selected step'}</p><h4>{open.title}{open.needs && <em>Must be {open.needs}</em>}</h4>{detail(open)}</div>}
  </div>;
}
