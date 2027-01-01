import type { Rod } from './rods';
import type { ChecklistStep, GuideLine } from './rod-checklist';
import type { AreaAccessGuide } from './rod-purchase';
import { obtainQuestUrl, obtainWikiUrl } from './rod-obtainment';

// Hand-written steps for rods whose wiki page explains a puzzle in prose. Each
// guide lists facts it relies on; if the wiki stops saying them, the guide is
// dropped and the page's own text is shown instead.
type Step = Partial<ChecklistStep> & Pick<ChecklistStep,'id'|'group'|'title'|'sub'> & { how?:string[] };
type Guide = { relies:string[]; steps:Step[] };
const fish=(page:string)=>({label:'Open in Fish Finder',href:'/?'+new URLSearchParams({q:page,fish:page}).toString()});
const wiki=(page:string)=>({label:'Open wiki page',href:obtainWikiUrl({kind:'wiki',page,name:page,quantity:'',attributes:''})});
const quest=(page:string)=>({label:'Open quest guide',href:obtainQuestUrl({kind:'quest',page,name:page,quantity:'',attributes:''})});
const guides:Record<string,Guide>={
 "Heaven's Rod":{relies:['4 energy crystals','5 red buttons','400, 135, 265','5506, 147, -315','2930, 281, 2594','-1715, 149, 737','-2566, 181, 1353','20125, 211, 5449','19873, 448, 5556','19498, 335, 5553','19986, 906, 5453','C$ 250,000 from Hiker #12','Pickaxe'],steps:[
  {id:'buttons',group:'Unlock',title:'Press the five red buttons',sub:'On five islands, in any order',how:['Moosewood: behind the top C$ leaderboard (400, 135, 265).','Ancient Isle: beside the lighthouse door near the Shipwright (5506, 147, -315).','Snowcap Island: behind the lamp post at Upper Snowcap (2930, 281, 2594).','Roslit Bay: on the side of the log that Ashe sits on (-1715, 149, 737).','Forsaken Shores: inside the watch tower closer to the main island (-2566, 181, 1353).']},
  {id:'blue',group:'Collect',title:'Blue Energy Crystal',sub:'Cave near the Northern Summit',how:['Go to 20125, 211, 5449. You need a Pickaxe to break the ice around it.']},
  {id:'green',group:'Collect',title:'Green Energy Crystal',sub:'Frigid Cavern',how:['Talk to the shadowy figure at 19873, 448, 5556.']},
  {id:'yellow',group:'Collect',title:'Yellow Energy Crystal',sub:'Only during an Avalanche',how:['Pick it up at 19498, 335, 5553.']},
  {id:'red',group:'Collect',title:'Red Energy Crystal',sub:'C$ 250,000 from Hiker #12',how:['Hiker #12 sells it once you have the other three crystals and have pressed all five buttons.']},
  {id:'finish',group:'Finish',title:'Place the crystals, then buy it',sub:'The door is at 19986, 906, 5453'}]},
 'Trident Rod':{relies:['5 Enchant Relics',"Desolate Deep's Bestiary",'remains open for all for 1 minute','C$ 205,000','Tridents Temple'],steps:[
  {id:'bestiary',group:'Unlock',title:'Complete the Desolate Deep bestiary',sub:'This can take hours',how:['Short cut: if another player in your server opens the gates, they stay open for everyone for 1 minute.']},
  {id:'relics',group:'Collect',title:'Enchant Relic',sub:'5 needed, sacrificed at the gates',links:[fish('Enchant Relic')],how:['Merlin sells relics. With all five from Merlin, the relics and the rod cost C$ 205,000 together.']},
  {id:'finish',group:'Finish',title:'Buy it',sub:'Tridents Temple, Desolate Deep'}]},
 'Rod Of The Depths':{relies:["100% completion of Vertigo's Bestiary",'The Depths Key','one Abyssal and the other Hexed','Any Diving Gear','Mutation Surge','No-Life Rod','client-sided'],steps:[
  {id:'bestiary',group:'Unlock',title:'Complete 100% of the Vertigo bestiary',sub:'Catch the fish listed for Vertigo'},
  {id:'key',group:'Collect',title:'The Depths Key',sub:'Opens the door into The Depths',links:[wiki('The Depths Key')],how:['You have to open the door yourself. Other players cannot open it for you, but keys can be traded.']},
  {id:'abyssal',group:'Collect',title:'Enchant Relic',needs:'Abyssal',sub:'First of two for the maze entrance',links:[fish('Enchant Relic')],how:['More common when you fish in The Depths with a rod enchanted with Abyssal.']},
  {id:'hexed',group:'Collect',title:'Enchant Relic',needs:'Hexed',sub:'Second of two for the maze entrance',links:[fish('Enchant Relic')],rods:[{page:'No-Life Rod',label:'No-Life Rod',unavailable:false}],how:['Appraise relics during a Mutation Surge, or fish with the No-Life Rod.']},
  {id:'gear',group:'Collect',title:'Any diving gear',sub:'Needed to get through the maze'},
  {id:'finish',group:'Finish',title:'Buy it',sub:'Inside The Depths Maze'}]},
 'Krampus-Kutter':{relies:["Santa's Factory","Santa's Supercomputer's quest"],steps:[
  {id:'quest',group:'Unlock',title:"Complete the Santa's Supercomputer quest",sub:"Santa's Factory",links:[quest("Santa's Supercomputer")]},
  {id:'finish',group:'Finish',title:'Buy it',sub:"Santa's Factory"}]},
 'Sunken Rod':{relies:['1/62.5 (1.6%)','opening 50 Treasure Chests'],steps:[
  {id:'finish',group:'Finish',title:'Open Treasure Chests',sub:'About a 1.6% chance each, guaranteed by your 50th'}]},
};
export const reviewedPages=Object.keys(guides);
export function reviewedGuide(rod:Rod):ChecklistStep[]|undefined {
 const guide=Object.hasOwn(guides,rod.page)?guides[rod.page]:undefined;if(!guide||rod.secondary)return;
 const text=rod.obtainment?.sections.flatMap(section=>section.steps.map(step=>step.text)).join('\n')??'';
 if(!guide.relies.every(fact=>text.includes(fact)))return;
 return guide.steps.map(({how,...step})=>({rods:[],links:[],...step,
  // The price changes more often than the route, so it always comes from the wiki.
  title:step.id==='finish'&&/buy it$/i.test(step.title)&&rod.price?`${step.title} for ${rod.price}`:step.title,
  ...(step.id==='finish'&&rod.unavailable?{warning:'Marked unavailable on the wiki. These steps may no longer work.'}:{}),
  lines:(how??[]).map((text):GuideLine=>({text}))}));
}

const archives={relies:['lower waterfall of the Ancient Isle','5870, 160, 415','Deep Sea Fragment must be placed in the blue pillar','Solar Fragment must be placed in the orange pillar','Earth Fragment must be placed in the cyan pillar','Ancient Fragment must be placed on the purple pillar','remain open permanently','at the end of the bridge','glider'],lines:[
 'Go to the cave behind the lower waterfall on the Ancient Isle (5870, 160, 415) and take the rope down.',
 'Place four fragments on their pillars: Deep Sea on blue, Solar on orange, Earth on cyan, Ancient on purple.',
 'Turn all four pillars to face the front. The door then stays open for you.',
 'The crafting anvil is at the far end of the bridge. A glider gets you across the gaps.']};
export function reviewedAccess(guide:AreaAccessGuide):GuideLine[]|undefined {
 if(guide.region!=='Ancient Archives')return;
 const text=guide.steps.map(step=>step.text).join('\n');
 return archives.relies.every(fact=>text.includes(fact))?archives.lines.map(text=>({text})):undefined;
}
