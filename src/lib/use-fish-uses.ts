import { useEffect, useState } from 'react';
import type { FishUses } from './fish-uses';

let visit: FishUses | undefined;
/** Loaded after the fish list, because it is only needed once a fish is open. */
export function useFishUses() {
  const [uses, setUses] = useState<FishUses | undefined>(), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (visit) { setUses(visit); return; }
    const controller = new AbortController(), timer = window.setTimeout(() => controller.abort(), 30000); let alive = true;
    void (async () => {
      try {
        const response = await fetch('/api/fish-uses.json', { signal: controller.signal });
        const body = response.ok ? await response.json() : undefined;
        if (!body?.uses || typeof body.uses !== 'object') throw Error('Unavailable');
        visit = body.uses; if (alive) setUses(visit);
      } catch { if (alive) setFailed(true); }
      finally { window.clearTimeout(timer); }
    })();
    return () => { alive = false; controller.abort(); window.clearTimeout(timer); };
  }, []);
  return { uses, failed };
}
