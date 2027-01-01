// Read-only check: can this machine reach Fischipedia, and which of the fields
// Fisch Finder asks for does the wiki still provide? Writes nothing.
const API = 'https://fischipedia.org/w/api.php';
const buckets = {
  rods: ['page_id','page_name','journal','event','source','quest','price','price_type','level','stage','lure','luck','control','resilience','max_weight','durability','disturbance','hunt_focus','pref_disturb','line_dist','is_unob','is_removed','description','hint'],
  fish: ['page_name','name','location','bestiary','bait','weather','time','season','source','base_weight','is_unob','is_removed'],
  npcs: ['page_id','page_name','name','location','event','is_quest','is_event','is_removed'],
  mutations: ['page_id','page_name','name'],
};
async function ask(bucket, fields) {
  const url = new URL(API);
  url.search = new URLSearchParams({ action: 'bucket', format: 'json', formatversion: '2', query: `mw.bucket('${bucket}').select(${fields.map(f => `'${f}'`).join(',')}).limit(1):run()` }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(18000), headers: { 'User-Agent': 'FischFinder/1.0 (Fischipedia companion; read-only)' } });
  const body = await response.text();
  let json; try { json = JSON.parse(body); } catch { throw new Error(`HTTP ${response.status}, not JSON: ${body.match(/<title>(.*?)<\/title>/)?.[1] ?? body.slice(0, 80)}`); }
  return json.error ? { error: typeof json.error === 'string' ? json.error : JSON.stringify(json.error) } : { rows: json.bucket?.length };
}
let failed = false;
for (const [bucket, fields] of Object.entries(buckets)) {
  try {
    const all = await ask(bucket, fields);
    console.log(`${bucket}: ${all.error ? 'FAILED ' + all.error : 'ok, rows ' + all.rows}`);
    if (!all.error) continue;
    failed = true;
    // One at a time: this is a diagnosis, so keep the load on the wiki low.
    for (const field of fields) { const one = await ask(bucket, [field]); if (one.error) console.log(`  missing field "${field}": ${one.error}`); }
  } catch (error) { failed = true; console.log(`${bucket}: UNREACHABLE ${error.message}`); }
}
process.exitCode = failed ? 1 : 0;
