import type { Rod } from '../lib/rods';
const listed = (value: string) => value || 'Not listed';
export const maxWeight = (rod: Rod) => rod.maxWeight ? /inf|∞/i.test(rod.maxWeight) ? 'Unlimited' : `${rod.maxWeight} kg` : 'Not listed';
export const rodStats = (rod: Rod): [string, string][] => [['Lure speed', listed(rod.lure)], ['Luck', listed(rod.luck)], ['Control', listed(rod.control)], ['Resilience', listed(rod.resilience)], ['Max weight', maxWeight(rod)], ['Durability', listed(rod.durability)], ['Disturbance', listed(rod.disturbance)], ['Hunt focus', listed(rod.huntFocus)], ['Line distance', rod.lineDistance ? `${rod.lineDistance} m` : 'Not listed']];
function SourceText({text}:{text:string}) {
  const parts=text.split(/\s*•\s*/).filter(Boolean);
  return parts.length>1||text.trimStart().startsWith('•')?<>{!text.trimStart().startsWith('•')&&<p>{parts[0]}</p>}<ul>{(text.trimStart().startsWith('•')?parts:parts.slice(1)).map((part,index)=><li key={index}>{part}</li>)}</ul></>:<p>{text}</p>;
}
export function RodAbilities({rod,loading}:{rod:Rod;loading:boolean}) {
  const abilities=rod.abilities??[],mastery=rod.mastery??[];
  const categories=[...new Set(abilities.map(ability=>ability.category))];
  return <section className="rod-abilities" aria-label="Rod abilities"><h3>Abilities</h3>{loading?<p className="rod-advice-note" role="status">Loading wiki abilities…</p>:!Array.isArray(rod.abilities)?<p className="rod-advice-note">Wiki abilities have not loaded. Retry or open the full source.</p>:abilities.length?<div className="rod-enchant-groups">{categories.map(category=><section key={category}><h4>{category}</h4><ul>{abilities.filter(ability=>ability.category===category).map((ability,index)=><li key={index}><SourceText text={ability.text}/>{ability.details.length>0&&<ul>{ability.details.map((text,index)=><li key={index}><SourceText text={text}/></li>)}</ul>}{ability.note&&<div className="rod-advice-note"><SourceText text={ability.note}/></div>}</li>)}</ul></section>)}</div>:<p className="rod-advice-note">{rod.secondary ? 'No ability information imported. Check the full Fandom source.' : 'No special ability listed in the wiki source.'}</p>}{mastery.length>0&&<details className="rod-mastery"><summary>Mastery rewards & conditions</summary>{rod.masteryLevel&&<p className="rod-advice-note">Mastery level requirement: {rod.masteryLevel}</p>}<div className="rod-enchant-groups">{mastery.map((task,index)=><section key={index}><h4>{task.name}</h4>{task.objective&&<SourceText text={task.objective}/>}<div><strong>Reward: </strong><SourceText text={task.reward||'Not listed'}/></div>{task.note&&<SourceText text={task.note}/>}</section>)}</div></details>}{!loading&&<a className="rod-source-link" href={`${rod.url}#Ability`} target="_blank" rel="noopener noreferrer">Read abilities on {rod.secondary ? 'Fisch Fandom' : 'Fischipedia'} ↗</a>}</section>;
}
export function RodEnchants({ rod }: { rod: Rod }) {
  return <><p className="rod-advice-note">{rod.secondary ? 'Fisch Fandom' : 'Fischipedia'} recommendations are subjective. The best choice depends on your goal, mastery, and available relics.</p>
    {rod.recommendations.length ? <div className="rod-enchant-groups">{(['Optimal grinding','Miscellaneous','Keeperbound'] as const).map(group => {
      const recommendations = rod.recommendations.filter(advice => advice.group === group);
      return recommendations.length ? <section key={group}><h4>{group}</h4><ul>{recommendations.map((advice, index) => <li key={index}><p>{advice.text}</p>{advice.note && <p className="rod-advice-note">{advice.note}</p>}</li>)}</ul></section> : null;
    })}</div> : <p className="rod-advice-note">No recommendation listed.</p>}
    <a className="rod-source-link" href={`${rod.url}#Enchanting`} target="_blank" rel="noopener noreferrer">Read enchant recommendations on {rod.secondary ? 'Fisch Fandom' : 'Fischipedia'} ↗</a></>;
}
