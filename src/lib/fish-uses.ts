import type { Rod } from './rods';
import type { Quest } from './quests';

export type FishUse = { kind:'rod'|'quest'; page:string; name:string; place:string; count:number; needs:string[] };
export type FishUses = Record<string,FishUse[]>;
const fold=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const usesOf=(uses:FishUses|undefined,page:string)=>uses&&Object.hasOwn(uses,fold(page))?uses[fold(page)]:[];
type Wanted = { page:string; quantity:string; attributes:string };
/** Lists, for each fish or item, the obtainable rods and quests that ask for it. */
export function buildFishUses(rods:Rod[],quests:Quest[]):FishUses {
 const uses:FishUses={};
 function add(target:Pick<FishUse,'kind'|'page'|'name'|'place'>,wanted:Wanted[]) {
  for(const item of wanted) {
   const key=fold(item.page);if(!key)continue;
   const list=Object.hasOwn(uses,key)?uses[key]:uses[key]=[];
   let use=list.find(entry=>entry.kind===target.kind&&entry.page===target.page);
   if(!use)list.push(use={...target,count:0,needs:[]});
   const count=Math.max(1,Number(item.quantity.replace(/[^\d.]/g,''))||1),attributes=item.attributes.replace(/\s*,\s*/g,' + ').trim();
   if(!attributes)use.count+=count;
   else {const need=(count>1?count+' × ':'')+attributes;if(!use.needs.includes(need))use.needs.push(need);}
  }
 }
 for(const rod of rods)if(!rod.unavailable)for(const recipe of rod.obtainment?.recipes??[])add({kind:'rod',page:rod.page,name:rod.name,place:rod.region},recipe.ingredients);
 for(const quest of quests)if(quest.status!=='unavailable')add({kind:'quest',page:quest.page,name:quest.npc||quest.name,place:quest.locations[0]??''},quest.stages.filter(stage=>!stage.archived).flatMap(stage=>stage.steps.flatMap(step=>step.tasks.flatMap(task=>task.fish))));
 return uses;
}
