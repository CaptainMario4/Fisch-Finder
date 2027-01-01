export type Marks = Record<string, true>;
/** Reads a saved set of ticks, ignoring anything that is not one of ours. */
export function readMarks(value: string | null, key = /^[a-z0-9]+$/): Marks {
  try {
    const saved = JSON.parse(value ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([name, done]) => done === true && key.test(name)).slice(0, 10000)) as Marks;
  } catch { return {}; }
}
