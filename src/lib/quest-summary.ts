import type { Quest, QuestStage } from './quests';
import { tidy } from './wiki-tidy';

export type QuestKind = 'Rod' | 'Companion' | 'Event' | 'Other';
export type QuestSummary = { title:string; kinds:QuestKind[]; top:string; rewards:string[]; stages:(QuestStage&{label:string;reward:string})[] };
const fold=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const sentence=(text:string)=>/^(?:(?:after|upon|by) )?complet|^in order|\b(?:player|rewards?|rewarded|obtained?)\b/i.test(text);
/** "…the player is rewarded with the Pester Charm." → "Pester Charm" */
const given=(text='')=>text.match(/(?:rewarded(?: with)?|rewards?(?: the player)?(?: with)?|receives?|obtains?)\s+(?:the |an? )?(?!once|by|is\b|for\b|after)([^.]+?)(?=\.|$|,? which| that | once | after )/i)?.[1]??text;
/** What a quest gives and how its parts are named, for the list and the guide. */
export function questSummary(quest:Quest,rodNames:string[],companionNames:string[]):QuestSummary {
 const rewards=[...new Set(quest.rewards.map(tidy).filter(Boolean))],short=rewards.filter(text=>!sentence(text));
 const parts=short.flatMap(text=>text.split(/,| and | & /)).map(text=>text.replace(/^\d+\s*×\s*/,'').trim()),folded=new Set(parts.map(fold));
 // Names inside sentences must match exactly, so "Long Rod" is not found in prose about long rods.
 const prose=rewards.filter(sentence),find=(names:string[])=>names.filter(name=>fold(name)&&(folded.has(fold(name))||name.length>3&&prose.some(text=>new RegExp('(?:^|[^\\w])'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w\'’-]| Skin| Companion Skin)').test(text)))).sort((a,b)=>b.length-a.length)[0];
 const rod=find(rodNames)??parts.find(text=>/ Rod$/.test(text)),companion=find(companionNames);
 const kinds:QuestKind[]=[...(rod?['Rod' as const]:[]),...(companion?['Companion' as const]:[]),...(quest.events.length?['Event' as const]:[])];
 // The wiki lists one reward per quest in page order, so equal counts line up.
 const paired=quest.stages.length>1&&short.length===quest.stages.length;
 const several=quest.stages.length>1,stages=quest.stages.map((stage,i)=>({...stage,label:several&&stage.name.includes(': ')?stage.name.slice(stage.name.indexOf(': ')+2):stage.name,reward:paired?short[i]:''})).filter(stage=>!stage.archived);
 const title=!quest.npc||fold(quest.name)===fold(quest.npc)?quest.name:quest.name.replace(/ — quests$/,'').endsWith(quest.npc)?quest.npc:quest.name;
 return {title,kinds:kinds.length?kinds:['Other'],top:rod??companion??short.at(-1)??given(prose[0]),stages,
  rewards:paired?prose.filter(text=>!short.some(item=>text.includes(item))):[...short,...prose.filter(text=>!short.some(item=>text.includes(item)))]};
}
