import type { ScheduleData } from '../lib/schedules';
import { useSchedules } from '../lib/use-schedules';
import { countdown, nextHunt, seasonAt } from '../lib/schedules';

/** One slim line of season and hunt countdowns; small screens show the next hunt only. */
export default function ScheduleStrip({ initialData }: { initialData: ScheduleData }) {
  const { data, now } = useSchedules(initialData);
  const season = now === null ? undefined : seasonAt(data, now);
  const hunts = data.hunts.map(hunt => ({ ...hunt, at: now === null ? 0 : nextHunt(hunt, now) })).sort((a, b) => a.at - b.at);
  return <ul className="rod-timers" aria-label="Season and hunt countdowns">
    <li>{season ? <><strong className="rod-timer-season">{season.name}</strong> · {season.next} in <strong>{countdown(season.endsAt, now!)}</strong></> : 'Loading timers…'}</li>
    {hunts.map(hunt => <li key={hunt.page}>{hunt.name} in <strong>{now === null ? '…' : countdown(hunt.at, now)}</strong></li>)}
  </ul>;
}
