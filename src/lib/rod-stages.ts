import saved from '../data/rod-stages-saved.json';

// Fischipedia stopped listing rod stages on 2026-11-21. These are the last
// values it published; `stageAsOf` lets the interface label them as older data.
const stages = saved.stages as Record<string, string>;
export const NO_STAGE = 'Not listed';
export function withSavedStage<T extends { page: string; stage: string; secondary?: unknown; stageAsOf?: string }>(rod: T): T {
  return rod.stage === NO_STAGE && !rod.secondary && Object.hasOwn(stages, rod.page)
    ? { ...rod, stage: stages[rod.page], stageAsOf: saved.asOf } : rod;
}
export const stageDate = (asOf: string) => new Date(asOf).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
