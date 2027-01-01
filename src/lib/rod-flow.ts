import type { ChecklistStep } from './rod-checklist';

/** The last box of every chart: the rod itself. */
export const GOAL='goal';
/** One box holding every item, used when a recipe has too many for separate lines. */
export const ITEMS='items';
export const MANY_ITEMS=6;
export type FlowEdge = { from:string; to:string };
export type RodFlow = { columns:string[][]; edges:FlowEdge[]; grouped:boolean };

/**
 * Turns a rod's steps into a left-to-right chart. Unlocks happen in order, the
 * items to collect can be done in any order so they sit side by side, and
 * everything meets again at the craft, purchase or claim step.
 */
export function rodFlow(steps:ChecklistStep[],canGroup=true):RodFlow {
 const ids=(group:ChecklistStep['group'])=>steps.filter(step=>step.group===group).map(step=>step.id);
 const unlock=ids('Unlock'),collect=ids('Collect'),finish=ids('Finish');
 const chain=(items:string[]):FlowEdge[]=>items.slice(1).map((to,i)=>({from:items[i],to}));
 const edges=[...chain(unlock),...chain([...finish,GOAL])],last=unlock.at(-1),first=finish[0]??GOAL,grouped=canGroup&&collect.length>MANY_ITEMS;
 if(grouped){if(last)edges.push({from:last,to:ITEMS});edges.push({from:ITEMS,to:first});}
 else if(collect.length)for(const item of collect){if(last)edges.push({from:last,to:item});edges.push({from:item,to:first});}
 else if(last)edges.push({from:last,to:first});
 const columns=[unlock,collect,finish].filter(column=>column.length);
 // A fourth column would squeeze the text, so the rod then sits under the last step.
 if(grouped||columns.length>2)columns[columns.length-1]=[...columns[columns.length-1],GOAL];else columns.push([GOAL]);
 return {columns,edges,grouped};
}
