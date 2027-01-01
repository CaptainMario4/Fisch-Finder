import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { moduleUri } from './compile-module.mjs';

const load=name=>import(moduleUri(new URL(`../src/lib/${name}.ts`,import.meta.url)));
const step=(group,id,option)=>({group,id,option,title:id,sub:'',lines:[],rods:[],links:[]});
const ref=(page,quantity='',attributes='',kind='fish')=>({kind,page,name:page,quantity,attributes});

test('flow chart keeps unlocks in order, items side by side, and one goal at the end',async()=>{
 const {rodFlow,GOAL,ITEMS,MANY_ITEMS}=await load('rod-flow');
 const pairs=flow=>flow.edges.map(edge=>edge.from+'>'+edge.to).sort();
 const full=rodFlow([step('Unlock','level'),step('Unlock','area'),step('Collect','a'),step('Collect','b'),step('Finish','craft')]);
 assert.deepEqual(full.columns,[['level','area'],['a','b'],['craft',GOAL]]);
 assert.deepEqual(pairs(full),['a>craft','area>a','area>b','b>craft','craft>goal','level>area'].sort());
 assert.deepEqual(rodFlow([step('Finish','buy')]).columns,[['buy'],[GOAL]]);
 assert.deepEqual(pairs(rodFlow([step('Unlock','level'),step('Finish','buy')])),['buy>goal','level>buy']);
 assert.deepEqual(rodFlow([step('Collect','a')]).edges,[{from:'a',to:GOAL}]);
 // Big recipes share one box when wide, and keep their own branches when stacked.
 const many=[step('Unlock','area'),...Array.from({length:MANY_ITEMS+1},(_,i)=>step('Collect','i'+i)),step('Finish','craft')];
 const wide=rodFlow(many),stacked=rodFlow(many,false);
 assert.equal(wide.grouped,true);assert.deepEqual(pairs(wide),['area>items','craft>goal','items>craft'].sort());
 assert.equal(stacked.grouped,false);assert.ok(!pairs(stacked).join().includes(ITEMS));
 for(const flow of [wide,stacked])assert.equal(new Set(flow.columns.flat()).size,many.length+1,'every step is drawn once');
});

test('needed-for lists obtainable rods and current quests only, and merges repeats',async()=>{
 const {buildFishUses,usesOf}=await load('fish-uses');
 const rod=(name,ingredients,unavailable=false)=>({page:name,name,region:'',unavailable,obtainment:{recipes:[{ingredients}]}});
 const quest=(page,status,fish,archived=false)=>({page,name:page+' — quests',npc:page,status,locations:['Skycrest'],stages:[{archived,steps:[{tasks:[{fish}]}]}]});
 const uses=buildFishUses([rod('Kraken Rod',[ref('Jagged Bone','2','Boglin, Shiny'),ref('Jagged Bone','','Grim'),ref('Jagged Bone','3')]),rod('Old Rod',[ref('Jagged Bone')],true)],
  [quest('Ned','available',[ref('Jagged Bone')]),quest('Gone','unavailable',[ref('Jagged Bone')]),quest('Past','available',[ref('Jagged Bone')],true)]);
 assert.deepEqual(usesOf(uses,'jagged bone'),[{kind:'rod',page:'Kraken Rod',name:'Kraken Rod',place:'',count:3,needs:['2 × Boglin + Shiny','Grim']},{kind:'quest',page:'Ned',name:'Ned',place:'Skycrest',count:1,needs:[]}]);
 assert.deepEqual(usesOf(uses,'constructor'),[]);assert.deepEqual(usesOf(undefined,'Ned'),[]);
});

test('leftover wiki markup is removed without touching normal text',async()=>{
 const {tidy,placeName}=await load('wiki-tidy');
 assert.equal(tidy('.]] Witch Kitty can be heard ⁓350 studs away.'),'Witch Kitty can be heard about 350 studs away.');
 assert.equal(tidy('Feed it. Location Context Cheese.png|Cheese on the shelf.'),'Feed it. Cheese on the shelf.');
 assert.equal(tidy('|-|Initiation= After completing this part, rewarded.'),'After completing this part, rewarded.');
 assert.equal(tidy('Rewarded the Skin. |-| omojilea='),'Rewarded the Skin.');
 assert.equal(tidy('Catch it &rarr; Reach 50&percnt; of [[The Depths|the Depths]]'),'Catch it → Reach 50% of the Depths');
 for(const text of ['33% chance: +5% Progress','Reach level 5 (10 → 15)','A or B, then C.'])assert.equal(tidy(text),text);
 assert.equal(placeName('Fischmas 3#North Pole|North Pole'),'North Pole');assert.equal(placeName('Sunken Depths'),'Sunken Depths');assert.equal(placeName('Ocean/Deep'),'Ocean / Deep');
});

test('quest summaries name the real reward and never mislabel a quest without a match',async()=>{
 const {questSummary}=await load('quest-summary');
 const quest=(rewards,names=['A'],extra={})=>({name:'X — quests',npc:'X',rewards,events:[],stages:names.map(name=>({name,steps:[],archived:false})),...extra});
 const sum=(...args)=>questSummary(quest(...args),['Breeze Caster','Long Rod'],['Nico']);
 assert.deepEqual(sum(['400 XP','Breeze Caster'],['Aero: First','Aero: Second']).stages.map(stage=>[stage.label,stage.reward]),[['First','400 XP'],['Second','Breeze Caster']]);
 assert.deepEqual(sum(['400 XP'],['One','Two']).stages.map(stage=>stage.reward),['',''],'unequal counts are not guessed');
 const rod=sum(['Completing the quest rewards the player with the Breeze Caster.']);assert.equal(rod.top,'Breeze Caster');assert.deepEqual(rod.kinds,['Rod']);
 assert.deepEqual(sum(['Completing this rewards a long rod of wood.']).kinds,['Other']);
 assert.deepEqual(sum(['Completing this rewarded the Nico Companion Skin.']).kinds,['Other'],'a skin is not the companion');
 assert.deepEqual(sum(['Nico and 100 XP'],['A'],{events:['Fischmas']}).kinds,['Companion','Event']);
 assert.equal(sum(['|-|Initiation= After completing this part of the questline, the player is rewarded with the Pester Charm.']).top,'Pester Charm');
 assert.equal(sum([]).top,'');
});

test('saved ticks ignore anything unexpected',async()=>{
 const {readMarks}=await load('read-marks');
 assert.deepEqual(readMarks('{"celestialkoi":true,"__proto__":true,"Bad Key":true,"x":1}'),{celestialkoi:true});
 for(const value of [null,'','[]','nonsense','5'])assert.deepEqual(readMarks(value),{});
});

test('every saved rod draws a chart that reaches the rod from every step',async()=>{
 const {rodFlow,GOAL}=await load('rod-flow'),{rodChecklist}=await load('rod-checklist'),{decodeBackup}=await import('../scripts/dataset-backups.mjs');
 const {rods}=decodeBackup(JSON.parse(fs.readFileSync(new URL('../src/data/last-good-datasets.json',import.meta.url)))).rods;
 for(const rod of rods){
  const {steps}=rodChecklist(rod,rods),flow=rodFlow(steps,false);
  assert.deepEqual(flow.columns.flat().sort(),[...steps.map(item=>item.id),GOAL].sort(),rod.name);
  for(const {id} of steps){let at=id,hops=0;while(at!==GOAL&&hops++<60)at=flow.edges.find(edge=>edge.from===at)?.to;assert.equal(at,GOAL,`${rod.name}: ${id}`);}
 }
});
