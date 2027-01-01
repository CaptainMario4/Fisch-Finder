import type { APIRoute } from 'astro';
import { recoverDataset } from '../../lib/persistent-backup';
import { getCachedRodDataset } from '../../lib/rods';
import { getCachedQuestDataset } from '../../lib/quests';
import { buildFishUses } from '../../lib/fish-uses';
export const prerender = false;
let built: { key: string; body: string } | undefined;
/** Built from data this server already has, so it never makes its own wiki requests. */
export const GET: APIRoute = async () => {
  const [rods, quests] = await Promise.all([recoverDataset('rods', getCachedRodDataset()), recoverDataset('quests', getCachedQuestDataset())]);
  const key = `${rods.fetchedAt} ${quests.fetchedAt}`;
  if (built?.key !== key) built = { key, body: JSON.stringify({ uses: buildFishUses(rods.rods, quests.quests), rodsFetchedAt: rods.fetchedAt, questsFetchedAt: quests.fetchedAt }) };
  return new Response(built.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' } });
};
