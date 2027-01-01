export type WikiRequest = (params: Record<string, string>) => Promise<any>;
/** The wiki answered, but rejected the query (for example, an unknown field). */
export class WikiApiError extends Error {}
export function wikiApiError(error: unknown): WikiApiError {
  const info = typeof error === 'string' ? error : (error as { info?: string })?.info ?? JSON.stringify(error);
  return new WikiApiError('Wiki API error: ' + String(info).slice(0, 200));
}
export const problemText = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 250);

const MAX_MISSING = 3;
const select = (bucket: string, fields: string[], limit: number) => `mw.bucket('${bucket}').select(${fields.map(field => `'${field}'`).join(',')}).limit(${limit}):run()`;
/**
 * Read a wiki table. If the wiki has dropped an optional column, find it by
 * halving and load the rest, so one renamed field cannot freeze a dataset.
 * Losing a required column, or many at once, still fails and keeps saved data.
 */
export async function bucketRows(request: WikiRequest, bucket: string, required: string[], optional: string[]): Promise<{ rows: any; missing: string[] }> {
  const load = async (fields: string[], limit = 5000) => (await request({ action: 'bucket', query: select(bucket, fields, limit) })).bucket;
  try { return { rows: await load([...required, ...optional]), missing: [] }; }
  catch (error) {
    if (!(error instanceof WikiApiError)) throw error;
    const accepted = async (fields: string[]) => {
      try { await load([...required, ...fields], 1); return true; }
      catch (reason) { if (reason instanceof WikiApiError) return false; throw reason; }
    };
    if (!await accepted([])) throw error;
    const missing: string[] = [];
    const search = async (fields: string[]): Promise<void> => {
      if (missing.length > MAX_MISSING || await accepted(fields)) return;
      if (fields.length === 1) { missing.push(fields[0]); return; }
      const middle = Math.ceil(fields.length / 2);
      await search(fields.slice(0, middle)); await search(fields.slice(middle));
    };
    await search(optional);
    if (!missing.length || missing.length > MAX_MISSING) throw error;
    console.warn(`Fischipedia no longer provides ${bucket}: ${missing.join(', ')}`);
    return { rows: await load([...required, ...optional.filter(field => !missing.includes(field))]), missing };
  }
}
/** A few deleted or half-edited pages are skipped; a broad gap is a failed refresh. */
export const tolerableGap = (missing: number, total: number) => missing <= Math.max(2, Math.floor(total * .05));
