import { useEffect } from 'react';
import type { ScheduleData } from '../lib/schedules';
import { useSchedules } from '../lib/use-schedules';
import { countdown, eventAt, nextHunt, seasonAt } from '../lib/schedules';

/** The season now, when it ends, and the order the others follow in. */
export type SeasonNow = { name: string; endsAt: number; length: number; upcoming: string[] };
/** One slim line of countdowns; small screens show the season and next hunt only. */
export default function ScheduleStrip({ initialData, onSeason }: { initialData: ScheduleData; onSeason?: (season: SeasonNow) => void }) {
  const { data, now } = useSchedules(initialData);
  const season = now === null ? undefined : seasonAt(data, now), event = now === null ? undefined : eventAt(data.events, now);
  const hunts = data.hunts.map(hunt => ({ ...hunt, at: now === null ? 0 : nextHunt(hunt, now) })).sort((a, b) => a.at - b.at);
  const name = season?.name ?? '', endsAt = season?.endsAt ?? 0;
  useEffect(() => {
    if (!name) return; const index = data.seasons.indexOf(name);
    onSeason?.({ name, endsAt, length: data.seasonDuration * 1000, upcoming: [1, 2, 3].map(step => data.seasons[(index + step) % data.seasons.length]) });
  }, [name, endsAt, data.seasons, data.seasonDuration, onSeason]);
  return <ul className="finder-timers" aria-label="Season, hunt and event countdowns">
    <li>{season ? <><strong className="finder-timer-season">{season.name}</strong> · {season.next} in <strong>{countdown(season.endsAt, now!)}</strong></> : 'Loading timers…'}</li>
    {hunts.map(hunt => <li key={hunt.page}>{hunt.name} in <strong>{now === null ? '…' : countdown(hunt.at, now)}</strong></li>)}
    {event && <li>{event.name} {event.start <= now! ? 'ends' : 'starts'} in <strong>{countdown(event.start <= now! ? event.end : event.start, now!)}</strong></li>}
  </ul>;
}
