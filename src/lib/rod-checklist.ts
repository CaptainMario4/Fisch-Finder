import type { Rod } from './rods';
import type { QuestDataset } from './quests';
import type { ObtainRef, ObtainStep } from './rod-obtainment';
import type { AreaAccessGuide } from './rod-purchase';
import type { PathMethod, PathRod } from './rod-quest-path';
import { obtainQuestUrl, obtainWikiUrl } from './rod-obtainment';
import { craftingPath } from './rod-crafting';
import { purchasePath } from './rod-purchase';
import { fishMatch, fold } from './quest-search';
import { matchPathQuest, pathObjective, pathQuestReferences, pathReferencedRods, rodQuestPaths } from './rod-quest-path';
import { reviewedAccess, reviewedGuide } from './rod-guides';

export type RodLink = { page:string; label:string; unavailable:boolean };
export type GuideLine = { heading?:string; text:string; rods?:RodLink[] };
export type GuideLink = { label:string; href:string };
export type StepGroup = 'Unlock'|'Collect'|'Finish';
export type ChecklistStep = { id:string; group:StepGroup; title:string; sub:string; needs?:string; option?:string; warning?:string; lines:GuideLine[]; rods:RodLink[]; links:GuideLink[] };
export type RodChecklist = { steps:ChecklistStep[]; alternatives:{ title:string; lines:GuideLine[] }[]; needsQuestData:boolean };
export const stepGroups:StepGroup[] = ['Unlock','Collect','Finish'];

/** One everyday word for how a rod is obtained, for the filter buttons. */
export const rodMethods = ['Craft','Buy','Quest','Treasure','Other'] as const;
export type RodMethod = typeof rodMethods[number];
export function rodMethod(rod:Rod):RodMethod {
 if(/craft/i.test(rod.source)||rod.obtainment?.recipes?.length)return 'Craft';
 if(rod.questReferences?.length||rod.quest)return 'Quest';
 if(/treasure|chest/i.test(rod.source))return 'Treasure';
 return purchasePath(rod)?'Buy':'Other';
}

const imageLine=/\.(?:png|jpe?g|gif|webp)\s*(?:\||$)/i;
/** The wiki's journal hint, unless it is a placeholder such as "???" or "Journal Hint". */
export const rodHint=(rod:Pick<Rod,'hint'>)=>/[a-z]/i.test(rod.hint??'')&&!/^journal hint$/i.test(rod.hint.trim())?rod.hint:'';
/** Wiki prose without the journal hint, XP reward or image captions around it. */
export function instructionText(rod:Pick<Rod,'hint'>,text:string):string {
 if(imageLine.test(text))return '';
 let value=text.trim();
 if(rodHint(rod)&&value.startsWith(rod.hint))value=value.slice(rod.hint.length);
 return value.replace(/^\?{3}\s*/,'').replace(/(?:^|(?<=[.!?:]\s))[^.!?]*\b(?:rewards?|awards?)\b[^.!?]*\bin the Rod Journal\.?/gi,'')
  .replace(/\s{2,}/g,' ').trim();
}
const money=(text:string)=>text.replace(/C\$\s*(\d{4,})(?![\d,])/g,(_,digits)=>'C$ '+Number(digits).toLocaleString('en-US'));
const toLines=(rod:Rod,steps:ObtainStep[]):GuideLine[]=>steps.map(step=>({text:instructionText(rod,step.text)})).filter(line=>line.text);
const areaLines=(guides:AreaAccessGuide[]):GuideLine[]=>guides.flatMap((guide,index)=>reviewedAccess(guide)??guide.steps.map((step,i)=>({...(index&&!i?{heading:guide.region}:{}),text:step.text})));
const areaUrl=(guide:AreaAccessGuide)=>obtainWikiUrl({kind:'wiki',page:guide.page,name:guide.region,quantity:'',attributes:''})+(guide.page!==guide.region?'#'+encodeURIComponent(guide.region.replace(/ /g,'_')):'');
const fishUrl=(page:string)=>'/?'+new URLSearchParams({q:page,fish:page}).toString();
const sentence=(parts:(string|false|undefined)[])=>parts.filter(Boolean).join(' · ');
const isZero=(price:string)=>/^\D*0$/.test(price.trim());

function rodLinks(options:PathRod[],rods:Rod[],notes:string[]=[]):RodLink[] {
 return options.flatMap(option=>{
  const rod=rods.find(r=>fold(r.page)===fold(option.page)||fold(r.name)===fold(option.name));
  if(!rod)return [];
  // Prefer the wiki's own short rate, e.g. "Trident Rod at a 30% chance".
  const note=notes.find(text=>[rod.name,rod.page].some(name=>text.toLowerCase().startsWith(name.toLowerCase()))&&/\d%/.test(text));
  return [{page:rod.page,label:note?.match(/^.*?\bat an? [\d.]+% chance/i)?.[0]??rod.name,unavailable:rod.unavailable||option.unavailable}];
 });
}
/** Rods whose own ability adds the attribute, read from their listed abilities. */
function attributeRods(wanted:string[],rod:Rod,rods:Rod[]):RodLink[] {
 return rods.flatMap(other=>{
  if(other.page===rod.page||other.unavailable)return [];
  for(const {text} of other.abilities??[]){
   const match=text.match(/^(\d+(?:\.\d+)?)% chance for ([^.(,]+?)\s*$/);
   if(match&&wanted.includes(fold(match[2])))return [{page:other.page,label:`${other.name} at a ${match[1]}% chance`,unavailable:false,rate:Number(match[1])}];
  }
  return [];
 }).sort((a,b)=>b.rate-a.rate).map(({rate,...link})=>link);
}
function methodLines(methods:PathMethod[],rods:Rod[],data:QuestDataset):GuideLine[] {
 return methods.map(method=>{
  const mutation=data.mutations.find(m=>fold(m.name)===fold(method.name)||fold(m.page)===fold(method.name));
  return {text:method.name+': '+method.note,rods:rodLinks(method.rods.slice(0,3),rods,mutation?.notes)};
 });
}
function ingredientStep(ref:ObtainRef,index:string,rod:Rod,rods:Rod[],data?:QuestDataset):ChecklistStep {
 const fish=data&&fishMatch(data,ref.page),owned=rods.find(r=>fold(r.page)===fold(ref.page)&&r.page!==rod.page);
 const count=ref.quantity&&ref.quantity!=='1'?ref.quantity+' needed':'';
 const step:ChecklistStep={id:`item${index}:${fold(ref.page)}:${fold(ref.attributes)}`,group:'Collect',title:ref.name,sub:'',lines:[],rods:owned?rodLinks([{page:owned.page,name:owned.name,role:'required',unavailable:owned.unavailable}],rods):[],links:[],...(ref.attributes?{needs:ref.attributes}:{})};
 // Items that are not fish are usually quest rewards. Only a single matching
 // quest is offered, because a shared name would otherwise send players astray.
 const givers=data&&!fish&&!owned&&ref.name.length>5?data.quests.filter(quest=>quest.rewards.some(reward=>reward.toLowerCase().includes(ref.name.toLowerCase()))):[];
 if(fish){
  step.sub=sentence([fish.location,fish.time.length>0&&fish.time.join(' or '),fish.weather.length>0&&fish.weather.join(' or '),fish.season.length>0&&fish.season.join(' or '),fish.bait.length>0&&'Bait: '+fish.bait.join(' or '),count]);
  step.links.push({label:'Open in Fish Finder',href:fishUrl(fish.page)});
  if(fish.unavailable)step.warning='Marked unavailable on the wiki. You may need one you already own, or a trade.';
 }else if(givers.length===1){
  const quest=givers[0];step.sub=sentence(['Reward from '+quest.npc,quest.locations.join(', '),count]);
  step.links.push({label:'Open quest guide',href:obtainQuestUrl({...ref,kind:'quest',page:quest.page,name:quest.npc})});
 }else step.sub=sentence([owned?'You need this rod first':data?'See the wiki page for where to get it':'Crafting item',count]);
 step.sub||=count||'Where to find it is not listed';
 if(!step.links.length)step.links.push({label:'Open wiki page',href:obtainWikiUrl(ref)});
 if(ref.attributes&&data){
  const wanted=ref.attributes.split(/[,;·]/).map(fold);
  const mutations=data.mutations.filter(m=>wanted.includes(fold(m.name))||wanted.includes(fold(m.page)));
  const methods=pathObjective({id:ref.page,text:`Obtain ${ref.name} ${ref.attributes}`,fish:[ref],rods:[],mutations:mutations.map(m=>m.name)},data,rod).methods;
  step.lines=mutations.flatMap((mutation,i)=>{
   const facts=mutation.notes.filter(note=>!/<!--|following:?$/i.test(note)&&fold(note).length>0&&!fold(note).startsWith(fold(rod.name)));
   return facts.length?facts.map((text,j)=>({...(mutations.length>1&&!j?{heading:mutation.name}:{}),text:/ base chance through Appraisal$/i.test(text)?'Appraisal can add it too':text})):methodLines(methods.filter((_,at)=>at===i).map(method=>({...method,rods:[]})),rods,data);
  });
  const notes=mutations.flatMap(m=>m.notes);
  const options=rodLinks(methods.flatMap(method=>method.rods.slice(0,2)),rods,notes).filter(link=>link.page!==rod.page&&!link.unavailable);
  step.rods.push(...(options.length?options.slice(0,3):attributeRods(wanted,rod,rods).slice(0,2)));
 }
 return step;
}
function questStep(reference:ObtainRef,rod:Rod,rods:Rod[],data?:QuestDataset):ChecklistStep {
 const quest=data&&matchPathQuest(reference,data);
 const path=data&&rodQuestPaths(rod,rods,data).find(entry=>entry.reference.page===reference.page);
 const lines:GuideLine[]=path?.stages.flatMap(({stage,objectives})=>objectives.map((objective,i)=>({
  ...(i?{}:{heading:stage.name}),text:[objective.task.text,...(objective.task.solutions??[])].join(' '),
  rods:rodLinks([...objective.rods,...objective.methods.flatMap(method=>method.rods.slice(0,2))],rods),
 })))??[];
 const name=quest?.npc??reference.name;
 return {id:'quest:'+fold(reference.page),group:'Unlock',title:`Complete ${/^the /i.test(name)?'':'the '}${name} quest`,sub:sentence([quest?.locations.join(', ')||'Quest',path&&!path.scoped&&path.stages.length>0&&'This character has several quests']),lines,rods:[],
  links:[{label:'Open quest guide',href:obtainQuestUrl(quest?{...reference,page:quest.page,name:quest.npc}:reference)}],...(quest?.status==='unavailable'?{warning:'This quest is marked unavailable on the wiki.'}:{})};
}
/** Short prose sits under the step; longer instructions open on request. */
function withProse(step:ChecklistStep,lines:GuideLine[]):ChecklistStep {
 const first=lines[0]&&!lines[0].heading&&lines[0].text.length<=170&&!lines[0].text.endsWith(':');
 return {...step,sub:first?lines[0].text:step.sub,lines:first?lines.slice(1):lines};
}

export function rodChecklist(rod:Rod,rods:Rod[],data?:QuestDataset):RodChecklist {
 const unlock:ChecklistStep[]=[],collect:ChecklistStep[]=[],alternatives:RodChecklist['alternatives']=[];
 const base={lines:[] as GuideLine[],rods:[] as RodLink[],links:[] as GuideLink[]};
 const level=rod.level||rod.obtainment?.level,quests=pathQuestReferences(rod,rods);
 const crafting=craftingPath(rod),purchase=purchasePath(rod),method=rodMethod(rod);
 const sections=rod.obtainment?.sections.flatMap(section=>section.steps)??[];
 if(level)unlock.push({...base,id:'level',group:'Unlock',title:'Reach level '+level,sub:'Required before you can get this rod'});
 if(rod.event)unlock.push({...base,id:'event',group:'Unlock',title:'Event: '+rod.event,sub:'This rod belongs to an event, so it may not be obtainable right now'});

 const reviewed=reviewedGuide(rod);
 if(reviewed)return {steps:[...unlock,...reviewed],alternatives,needsQuestData:false};

 const bestiary=rod.source.match(/^(\d+)%(.*)Bestiary$/i);
 if(bestiary)unlock.push({...base,id:'bestiary',group:'Unlock',title:bestiary[2].trim()?'Complete '+rod.source:`Complete ${bestiary[1]}% of the ${rod.region||'local'} bestiary`,sub:bestiary[2].trim()?rod.region&&rod.region!=='Regionless'?rod.region:'Across the whole game':'Catch the fish listed for this area'});
 for(const reference of quests)unlock.push(questStep(reference,rod,rods,data));

 const area=(id:string,title:string,sub:string,access:Rod['craftingAccess'])=>{
  // Every player starts in Moosewood, so there is nothing to unlock on the way.
  if(!access?.area?.steps.length||access.area.region==='Moosewood')return;
  const guides=[access.area,...access.equipment];
  unlock.push({...base,id,group:'Unlock',title,sub,lines:areaLines(guides),links:[{label:'Open wiki page',href:areaUrl(access.area)}]});
 };
 let finish:ChecklistStep={...base,id:'finish',group:'Finish',title:'',sub:'',links:[]};
 if(crafting&&method==='Craft'){
  area('access:'+fold(crafting.accessPage),'Get into the '+crafting.accessPage,'The crafting anvil is here',rod.craftingAccess);
  crafting.recipes.forEach((recipe,index)=>{
   const many=crafting.recipes.length>1,option=many?`Recipe option ${index+1}${recipe.level?' · Level '+recipe.level:''}${recipe.price?' · '+recipe.price:''}`:undefined;
   for(const ref of recipe.ingredients)collect.push({...ingredientStep(ref,many?String(index+1):'',rod,rods,data),...(option?{option}:{})});
  });
  const price=crafting.recipes.length===1?crafting.recipes[0].price||rod.price:'';
  finish={...finish,title:price&&!isZero(price)?`Pay ${price} and craft it`:'Craft it',sub:crafting.location};
  if(!crafting.recipes.length){finish.warning='The wiki does not list a complete recipe. Check the source for materials and cost.';}
  finish.lines=toLines(rod,crafting.steps);
 }else if(method==='Quest'){
  finish=withProse({...finish,title:rod.price&&!isZero(rod.price)?'Pay '+rod.price:'Claim your rod',sub:rodHint(rod)||rod.region||'After the quest'},toLines(rod,sections));
 }else if(purchase){
  area('access:'+fold(rod.region),'Get to '+rod.region,'How to reach the shop',rod.purchaseAccess);
  finish=withProse({...finish,title:purchase.price&&!isZero(purchase.price)?'Buy it for '+purchase.price:'Buy it',sub:purchase.hint||purchase.location||'Shop not listed'},toLines(rod,sections));
 }else{
  const known=rodHint(rod),hint=known.length<=120?known.replace(/\.$/,''):'';
  finish=withProse({...finish,title:bestiary?'Claim your rod':hint||rod.source||'Check how to get it',sub:bestiary&&known||sentence([hint&&rod.source,rod.region])||(rod.source?'No further steps are listed':'The wiki does not list a method')},toLines(rod,sections));
 }
 if(crafting&&method!=='Craft')alternatives.push({title:'Another way: crafting',lines:toLines(rod,crafting.steps)});
 if(purchase&&method==='Craft'&&purchase.steps.length)alternatives.push({title:'Another way: buying',lines:toLines(rod,purchase.steps)});
 // Quest objectives already name their rods; prose references would repeat them.
 if(!quests.length)for(const other of pathReferencedRods(rod,rods)){
  if(collect.some(step=>step.rods.some(link=>link.page===other.page)))continue;
  // "An upgrade to the No-Life Rod" is a comparison, not a requirement.
  if(sections.some(step=>step.text.toLowerCase().includes('upgrade to the '+other.name.toLowerCase())))continue;
  collect.push({...base,id:'rod:'+fold(other.page),group:'Collect',title:other.name,sub:'The instructions mention using this rod',rods:rodLinks([{page:other.page,name:other.name,role:'objective',unavailable:other.unavailable}],rods),links:[]});
 }
 if(rod.unavailable)finish.warning='Marked unavailable on the wiki. These steps may no longer work.';
 const steps=[...unlock,...collect,finish].map(step=>({...step,sub:money(step.sub),lines:step.lines.map(line=>({...line,text:money(line.text)}))}));
 return {steps,alternatives:alternatives.filter(entry=>entry.lines.length),needsQuestData:quests.length>0||collect.length>0};
}

export const progressKey=(rod:Rod,step:ChecklistStep)=>fold(rod.page)+'|'+step.id;
export function readRodProgress(value:string|null):Record<string,true> {
 try{
  const saved=JSON.parse(value??'{}');
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return {};
  return Object.fromEntries(Object.entries(saved).filter(([key,done])=>done===true&&/^[a-z0-9]+\|[a-z0-9:]+$/.test(key)).slice(0,10000)) as Record<string,true>;
 }catch{return {};}
}
