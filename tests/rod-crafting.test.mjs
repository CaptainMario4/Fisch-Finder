import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},esbuild:{jsx:'automatic'}});
after(()=>server.close());
const {extractRodObtainment}=await server.ssrLoadModule('/src/lib/rod-obtainment.ts');
const {craftingPath}=await server.ssrLoadModule('/src/lib/rod-crafting.ts');
const {withPurchaseAreas}=await server.ssrLoadModule('/src/lib/rod-access-cache.ts');
const {rodFallback}=await server.ssrLoadModule('/src/lib/rods.ts');
const {rodChecklist}=await server.ssrLoadModule('/src/lib/rod-checklist.ts');
const {questFallback}=await server.ssrLoadModule('/src/lib/quests.ts');
const target=page=>rodFallback.rods.find(r=>r.page===page);
const plan=(rod,data)=>rodChecklist(rod,rodFallback.rods,data);
const step=(rod,id,data)=>plan(rod,data).steps.find(s=>s.id.startsWith(id));

test('all 34 saved crafting rods expose complete counted recipes; the retired Moosewood route remains historical',()=>{
 const rods=rodFallback.rods.filter(r=>/craft/i.test(r.source));assert.equal(rods.length,34);
 for(const rod of rods){const path=craftingPath(rod);assert.ok(path?.recipes.length,rod.page);assert.ok(path.recipes.every(r=>r.ingredients.length&&r.ingredients.every(i=>i.quantity)),rod.page);assert.ok(rod.craftingAccess?.area,rod.page);}
 const old=target('Rod Of Time');assert.equal(craftingPath(old).accessPage,'Moosewood');assert.ok(old.unavailable);assert.match(step(old,'finish').warning,/unavailable/);
});
test('separate recipe attributes, legacy slash notes, default counts, zero prices and event currencies are preserved',()=>{
 const parsed=extractRodObtainment('== Obtainment ==\n{{Recipe|level=50|price=0|sort=Ruby;Driftwood;Magic Thread|Ruby=1|Driftwood=2/Mythical|Driftwood_attrs=Sparkling|Magic Thread_attrs=Shiny}}');
 assert.equal(parsed.version,3);assert.equal(parsed.price,'C$ 0');assert.deepEqual(parsed.recipes[0].ingredients.map(i=>[i.page,i.quantity,i.attributes]),[['Ruby','1',''],['Driftwood','2','Sparkling · Mythical'],['Magic Thread','1','Shiny']]);
 assert.equal(craftingPath(target('North Pole')).recipes[0].price,'Bells 15,000');
 const summer=craftingPath(target('Sand Castle Caster')).recipes[0];assert.equal(summer.price,'Sunshells 5,000');assert.equal(summer.ingredients.find(i=>i.page==='Sand Fort').attributes,'Sandy');
 const abaia=craftingPath(target("Abaia's Spite")).recipes[0];assert.equal(abaia.ingredients.find(i=>i.page==='Abaia').quantity,'1');assert.equal(abaia.ingredients.find(i=>i.page==='Empyrean Relic').attributes,'Petrified');
});
test('a crafting checklist runs level, Archives puzzle, ingredients, then craft, without fishing sections',()=>{
 const rod=target('Cusk Purger'),{steps}=plan(rod,questFallback);
 const collect=steps.filter(s=>s.group==='Collect');assert.equal(collect.length,7);assert.ok(collect.some(s=>/3 needed/.test(s.sub)));
 assert.equal(steps[0].id,'level');assert.equal(steps[1].id,'access:ancientarchives');assert.equal(steps.at(-1).title,'Pay C$ 750,000 and craft it');assert.match(steps.at(-1).sub,/Ancient Isle → Ancient Archives/);
 const access=JSON.stringify(steps[1]);
 for(const fragment of ['Deep Sea','Solar','Earth','Ancient'])assert.match(access,new RegExp(fragment+' on'));
 assert.match(access,/stays open/);assert.match(access,/glider/);assert.match(access,/5870, 160, 415/);assert.match(access,/Ancient_Isle#Ancient_Archives/);
 assert.ok(!JSON.stringify(steps).match(/Bestiary|four players|Rod Journal/));
 assert.ok(!craftingPath(rod).steps.some(s=>/Monstrous Cusk Tooth ×|Rod Journal|required:$/.test(s.text)),'the recipe and journal XP are not repeated as prose');
});
test('the short Archives steps give way to the wiki text once the wiki changes the puzzle',()=>{
 const rod=structuredClone(target('Cusk Purger'));const pillar=rod.craftingAccess.area.steps.find(s=>/blue pillar/.test(s.text));pillar.text=pillar.text.replace('blue','green');
 const access=step(rod,'access');assert.ok(access.lines.some(l=>/green pillar/.test(l.text)));assert.ok(!access.lines.some(l=>/Deep Sea on blue/.test(l.text)));
});
test('attribute guidance offers rods that add it and never the rod being crafted',()=>{
 const wood=step(target('Wisdom Rod'),'item:driftwood',questFallback);assert.equal(wood.needs,'Mythical');assert.ok(wood.rods.some(r=>r.page==='Mythical Rod'&&/%/.test(r.label)));assert.ok(wood.lines.length);
 for(const s of plan(target('Spiritbinder'),questFallback).steps)assert.ok(!s.rods.some(r=>r.page==='Spiritbinder'));
 // Fossilized is not in the quest guide's mutation list; the rods' own abilities supply it.
 assert.ok(step(target('Requiem'),'item:plesiosaur',questFallback).rods.some(r=>r.page==='Voyager Rod'));
});
test('multiple recipes retain their own quantities and costs, and a purchase alternative stays separate',()=>{
 const rod={...target('Wisdom Rod'),source:'Quest',obtainment:extractRodObtainment('== Obtainment ==\n=== Crafting ===\nCraft at [[Ancient Archives]].\n{{Recipe|level=5|price=0|sort=Ruby|Ruby=2}}\n{{Recipe|level=50|price=500|sort=Ruby|Ruby=3}}\n=== Purchasing ===\nAlternatively buy from [[Shopkeeper]].')};
 const {steps,alternatives}=plan(rod),collect=steps.filter(s=>s.group==='Collect');
 assert.equal(new Set(collect.map(s=>s.id)).size,2);assert.match(collect[0].option,/option 1 · Level 5/);assert.match(collect[1].option,/option 2 .*C\$ 500/);
 assert.match(collect[0].sub,/2 needed/);assert.match(collect[1].sub,/3 needed/);
 assert.match(alternatives[0].title,/buying/);assert.match(alternatives[0].lines[0].text,/Shopkeeper/);assert.ok(!steps.some(s=>/Shopkeeper/.test(s.title)));
});
test('missing recipes do not invent materials and crafting does not appear for ordinary purchase rods',()=>{
 const missing={...target('Wisdom Rod'),obtainment:extractRodObtainment('== Obtainment ==\nCraft at [[Ancient Archives]] after [[Level]] 50. See [[Rod Journal]].')};
 assert.match(step(missing,'finish').warning,/complete recipe/);assert.ok(!plan(missing).steps.some(s=>s.group==='Collect'));assert.equal(craftingPath(missing).recipes.length,0);
 assert.equal(craftingPath(target('Decayed Rod')),undefined);assert.match(step(target('Decayed Rod'),'finish').title,/^Buy it/);
});
test('Archives text is shared by all crafting rods, revalidated incrementally and retained when the source fails',async()=>{
 const rods=[target('Wisdom Rod'),target('Cusk Purger')];let calls=[],fail=false;
 const request=async params=>{calls.push(params);if(fail)throw new Error('Offline');return {query:{redirects:[{from:'Ancient Archives',to:'Ancient Isle'}],pages:[{pageid:1,title:'Ancient Isle',revisions:[{revid:181789}]}]}};};
 const first=await withPurchaseAreas(rods,request);assert.equal(calls.filter(p=>p.titles==='Ancient Archives').length,1);assert.ok(calls.every(p=>!p.rvprop.includes('content')));assert.deepEqual(first[0].craftingAccess,first[1].craftingAccess);
 fail=true;const offline=await withPurchaseAreas(rods,request);assert.deepEqual(offline[0].craftingAccess,first[0].craftingAccess);
});
