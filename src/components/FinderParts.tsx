import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import DatasetRefreshButton from './DatasetRefreshButton';
import '../styles/finder.css';

/** Below this width the detail panel opens over the list instead of beside it. */
export function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)'), sync = () => setNarrow(media.matches);
    sync(); media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return narrow;
}
export const sourceTime = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toISOString().replace('T', ' ').replace(/:\d{2}\.\d{3}Z$/, ' UTC'); };
export const TickIcon = () => <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>;

export function FinderHeading({ title, count, total, noun }: { title: string; count: number; total: number; noun: string }) {
  const number = (value: number) => value.toLocaleString('en-US');
  return <header><h1>{title}</h1><p role="status" aria-live="polite">{count === total ? `${number(total)} ${noun}` : `${number(count)} of ${number(total)} ${noun}`}</p></header>;
}
export function FinderSearch({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) {
  return <label className="finder-search"><span>{label}</span><input type="search" placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} autoComplete="off"/></label>;
}
export function FinderChips({ label, options, value, onChange }: { label: string; options: readonly (readonly [string, string])[]; value: string; onChange: (value: string) => void }) {
  return <div className="finder-chips" role="group" aria-label={label}>{options.map(([key, text]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>;
}
/** A labelled menu. A value from an old link that is no longer listed stays selectable. */
export function FinderSelect({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <label><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)}>{value && !options.some(([key]) => key === value) && <option value={value}>{value}</option>}{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>;
}
export function ActiveFilters({ query, filters, onRemove, onClear }: { query: string; filters: { key: string; label: string; value: string }[]; onRemove: (key: string) => void; onClear: () => void }) {
  if (!query && !filters.length) return null;
  return <div className="finder-active" role="group" aria-label="Active search and filters">{[...(query ? [{ key: 'q', label: 'Search', value: query }] : []), ...filters].map(item => <button type="button" key={item.key} onClick={() => onRemove(item.key)} aria-label={`Remove ${item.label.toLowerCase()}: ${item.value}`}><span>{item.label}: {item.value}</span><span aria-hidden="true">×</span></button>)}<button type="button" className="finder-active-clear" onClick={onClear}>Clear all</button></div>;
}
export function FinderRow({ current, popup, onPick, tile, name, sub, line, flag, side, sideActive }: { current: boolean; popup: boolean; onPick: (trigger: HTMLElement) => void; tile: ReactNode; name: string; sub: ReactNode; line?: ReactNode; flag?: string; side?: ReactNode; sideActive?: boolean }) {
  return <li><button type="button" aria-current={current ? 'true' : undefined} aria-haspopup={popup ? 'dialog' : undefined} onClick={event => onPick(event.currentTarget)}>{tile}
    <span className="finder-row-main"><span className="finder-row-name">{name}</span><span>{sub}</span>{line && <span className="finder-row-line">{line}</span>}{flag && <span className="finder-row-flag">{flag}</span>}</span>
    {side && <span className={sideActive ? 'finder-row-side finder-row-side-on' : 'finder-row-side'}>{side}</span>}</button></li>;
}
export function FinderEmpty({ title, children, onClear }: { title: string; children: ReactNode; onClear: () => void }) {
  return <div className="finder-empty"><h2>{title}</h2><p>{children}</p><button type="button" onClick={onClear}>Clear search and filters</button></div>;
}
export function FinderPages({ label, page, count, onTurn }: { label: string; page: number; count: number; onTurn: (page: number) => void }) {
  return count > 1 ? <nav className="finder-pages" aria-label={label}><button type="button" onClick={() => onTurn(page - 1)} disabled={page === 1} aria-label="Previous page">←</button><span>Page {page} of {count}</span><button type="button" onClick={() => onTurn(page + 1)} disabled={page === count} aria-label="Next page">→</button></nav> : null;
}
export function FinderSource({ loading, error, data, endpoint, onRefresh, children }: { loading: boolean; error: string; data: { mode: string; fetchedAt: string }; endpoint: string; onRefresh: () => void; children: ReactNode }) {
  return <footer className="finder-source"><p>{loading ? 'Checking wiki data…' : error || data.mode === 'snapshot' ? 'Saved wiki data' : 'Live wiki data'} · {sourceTime(data.fetchedAt)}</p><DatasetRefreshButton endpoint={endpoint} loading={loading} onRefresh={onRefresh}/>
    <details className="finder-more"><summary>How to read this data</summary>{children}</details></footer>;
}
/** `text` puts small labels above wordy values; numbers read better first. */
export function FactStrip({ facts, text = false }: { facts: [string, ReactNode][]; text?: boolean }) {
  return <dl className={text ? 'finder-facts finder-facts-text' : 'finder-facts'}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export function MarkBox({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return <label className="finder-mark" htmlFor={id}><input id={id} type="checkbox" checked={checked} onChange={onChange}/>{children}</label>;
}
export const StorageNotice = ({ available }: { available: boolean }) => available ? null : <p className="finder-warning">Your browser is not saving checks, so they reset when you leave.</p>;

/**
 * Shows the chosen entry beside the list, or over it on small screens. The
 * page behind stays where it was, and focus goes back to the row that opened it.
 */
export function FinderDetail({ narrow, open, itemKey, trigger, closeLabel, labelledBy, missing, onClose, children }: { narrow: boolean; open: boolean; itemKey: string; trigger: RefObject<HTMLElement | null>; closeLabel: string; labelledBy: string; missing?: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), column = useRef<HTMLDivElement>(null), shown = narrow && open;
  useEffect(() => {
    const modal = dialog.current; if (!shown || !modal) return;
    const scrollY = window.scrollY, body = document.body;
    const saved = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    modal.showModal(); Object.assign(body.style, { position: 'fixed', top: `-${scrollY}px`, width: '100%', overflow: 'hidden' });
    return () => { modal.close(); Object.assign(body.style, saved); window.scrollTo(0, scrollY); trigger.current?.focus({ preventScroll: true }); };
  }, [shown, trigger]);
  useEffect(() => { dialog.current?.scrollTo(0, 0); column.current?.scrollTo(0, 0); }, [itemKey]);
  const notice = missing && <p className="finder-missing">{missing}</p>;
  if (!narrow) return <div className="finder-detail-column" ref={column} tabIndex={-1}>{children}{notice}</div>;
  return <>{notice}<dialog className="finder-dialog" ref={dialog} aria-labelledby={labelledBy} onCancel={event => { event.preventDefault(); onClose(); }}><button type="button" className="finder-dialog-close" onClick={onClose}>← {closeLabel}</button>{open && children}</dialog></>;
}
