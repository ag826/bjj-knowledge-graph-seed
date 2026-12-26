import type { Node } from './lib';
export const palette:Record<string,string> = {
  Position:'#5986b3', 'Throw / takedown':'#e19a4c', 'Pin / control':'#65a8b7', 'Attack / submission':'#58a87e', Reaction:'#d7a347',
  'Defense / counter':'#d56b66', 'Transition / sweep':'#9981c6',
  'Concept / grip':'#8895a5', Outcome:'#63aaa7', Reference:'#7b8491'
};
export function group(n:Node) {
  if(n.label==='Position')return 'Position';
  if(n.label==='OpponentReaction'||n.label==='DecisionBranch')return 'Reaction';
  if(n.label==='Outcome')return 'Outcome';
  if(n.label==='Technique'){
    if(/^(te-waza|koshi-waza|ashi-waza|ma-sutemi-waza|yoko-sutemi-waza|throw|takedown)$/i.test(n.category||''))return 'Throw / takedown';
    if(/^(osaekomi-waza|pin|control)$/i.test(n.category||''))return 'Pin / control';
    if(/escape|defense|counter|recovery/i.test(n.category||''))return 'Defense / counter';
    if(/sweep|transition|passing|entry/i.test(n.category||''))return 'Transition / sweep';
    if(/submission|shime-waza|kansetsu-waza|choke|lock/i.test(n.category||''))return 'Attack / submission';
    return 'Concept / grip';
  }
  if(['Source','Resource','Ruleset','RulesetVersion','TechniqueCategory','Alias','Person'].includes(n.label))return 'Reference';
  return 'Concept / grip';
}
export function color(n:Node){return palette[group(n)]||palette.Reference}
