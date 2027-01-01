import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},esbuild:{jsx:'automatic'}});
after(()=>server.close());
const {rodChecklist,rodMethod,rodMethods,progressKey,readRodProgress,instructionText}=await server.ssrLoadModule('/src/lib/rod-checklist.ts');
const {reviewedGuide,reviewedPages}=await server.ssrLoadModule('/src/lib/rod-guides.ts');
const {rodFallback:{rods}}=await server.ssrLoadModule('/src/lib/rods.ts');
const {questFallback}=await server.ssrLoadModule('/src/lib/quests.ts');
// Wiki text for the guided rods as of 2027-01-01; the bundled snapshot predates it.
const guided=JSON.parse(readFileSync(new URL('./fixtures/guided-rods.json',import.meta.url)));
const target=page=>rods.find(r=>r.page===page);

test('every rod gets usable steps whose saved checks survive quest data arriving',()=>{
 const saved={};
 for(const rod of rods){
  const before=rodChecklist(rod,rods).steps,steps=rodChecklist(rod,rods,questFallback).steps;
  assert.ok(steps.length&&steps.every(s=>s.title&&s.sub),rod.page);assert.equal(steps.at(-1).group,'Finish',rod.page);
  assert.deepEqual(before.map(s=>s.id),steps.map(s=>s.id),rod.page);assert.equal(new Set(steps.map(s=>s.id)).size,steps.length,rod.page);
  assert.ok(rodMethods.includes(rodMethod(rod)));
  for(const step of steps){saved[progressKey(rod,step)]=true;for(const link of [...step.rods,...step.lines.flatMap(l=>l.rods??[])])assert.ok(target(link.page),link.page);}
 }
 assert.deepEqual(readRodProgress(JSON.stringify(saved)),saved);
});
test('unreadable or foreign saved progress is ignored',()=>{
 for(const value of [null,'','{','[]','"x"','null'])assert.deepEqual(readRodProgress(value),{});
 assert.deepEqual(readRodProgress('{"carbonrod|finish":true,"carbonrod|level":false,"<b>|x":true,"other":true}'),{'carbonrod|finish':true});
});
test('hand-written guides match the saved wiki text and are dropped when a fact they rely on changes',()=>{
 for(const page of reviewedPages){
  const rod=guided.find(r=>r.page===page);
  assert.ok(reviewedGuide(rod),page);
  assert.equal(reviewedGuide({...rod,obtainment:{...rod.obtainment,sections:[]}}),undefined);
 }
 const original=guided.find(r=>r.page==='Trident Rod'),trident=structuredClone(original);
 for(const section of trident.obtainment.sections)for(const step of section.steps)step.text=step.text.replace('5 Enchant Relics','7 Enchant Relics');
 const steps=rodChecklist(trident,rods).steps;assert.ok(JSON.stringify(steps).includes('7 Enchant Relics'));assert.ok(!steps.some(s=>s.id==='relics'));
 assert.equal(rodChecklist({...original,price:'C$ 999'},rods).steps.at(-1).title,'Buy it for C$ 999');
});
test('journal hints, XP rewards and image captions are not shown as instructions',()=>{
 const rod={hint:'Crafted from what Abaia leaves behind.'};
 assert.equal(instructionText(rod,"Crafted from what Abaia leaves behind. Craft it at the anvil. Obtaining Abaia's Spite will reward 8,000 XP in the Rod Journal."),'Craft it at the anvil.');
 assert.equal(instructionText(rod,"??? Obtaining the Miku's Melody does not reward any XP in the Rod Journal."),'');
 assert.equal(instructionText({hint:'Journal Hint'},'Given to editors. Obtaining it does not reward any in the Rod Journal.'),'Given to editors.');
 assert.equal(instructionText(rod,'Location Context Carbon Rod.png|Location context'),'');
});
