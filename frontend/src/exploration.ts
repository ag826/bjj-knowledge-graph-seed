import type { Edge, Node } from './lib';
import { group } from './graphColors';

export const relationshipGroups = ['Attacks / submissions','Defenses / counters','Transitions / sweeps',
  'Pins / controls','Judo / related families','Positions / entries','References / taxonomy','Other'] as const;
export type RelationshipGroup = typeof relationshipGroups[number];

export function relationshipGroup(e:Edge, nodes:Map<string,Node>):RelationshipGroup {
  const t=e.type;
  if(/SHARES_TECHNIQUE_FAMILY|CORRESPONDS_TO/.test(t))return 'Judo / related families';
  if(/DOCUMENT|CLASSIFIED|SUBCATEGORY|SUPPORTED|RESOURCE|PERMITTED|ALIASED/.test(t))return 'References / taxonomy';
  if(/COUNTER|DEFEN|RESPOND|REACTION|TRIGGER|BRANCH/.test(t))return 'Defenses / counters';
  if(/OFFERS_SUBMISSION/.test(t))return 'Attacks / submissions';
  if(/CONTROL|PIN/.test(t))return 'Pins / controls';
  const n=nodes.get(e.source),g=n?group(n):'';
  if(g==='Attack / submission'&&/AVAILABLE_FROM|RESULTS_IN|CHAINS_TO|SETS_UP/.test(t))return 'Attacks / submissions';
  if(g==='Pin / control'&&/AVAILABLE_FROM|RESULTS_IN|CHAINS_TO|SETS_UP/.test(t))return 'Pins / controls';
  if(/TRANSITIONS|CHAINS_TO|SETS_UP/.test(t)||g==='Transition / sweep')return 'Transitions / sweeps';
  if(/AVAILABLE_FROM|RESULTS_IN|SUBPOSITION|POSITION/.test(t))return 'Positions / entries';
  return 'Other';
}

export function connectionSectors(root:string,edges:Edge[],nodes:Map<string,Node>){
  const sectors=new Map<string,{sector:number;out:boolean}>();
  const rank=(g:RelationshipGroup)=>{const i=relationshipGroups.indexOf(g);return i===6?99:i};
  for(const e of edges){
    if(e.source!==root&&e.target!==root)continue;
    const id=e.source===root?e.target:e.source;
    const sector=relationshipGroups.indexOf(relationshipGroup(e,nodes));
    const old=sectors.get(id);
    if(!old||rank(relationshipGroups[sector])<rank(relationshipGroups[old.sector]))
      sectors.set(id,{sector,out:e.source===root});
  }
  return sectors;
}

export function ringPositions(ids:string[],edges:Edge[],root:string,nodes:Map<string,Node>){
  const sectors=connectionSectors(root,edges,nodes);
  const depth=new Map<string,number>([[root,0]]),adj=new Map<string,string[]>();
  for(const e of edges){adj.set(e.source,[...(adj.get(e.source)||[]),e.target]);adj.set(e.target,[...(adj.get(e.target)||[]),e.source])}
  const queue=[root];
  for(let i=0;i<queue.length;i++)for(const n of adj.get(queue[i])||[])if(!depth.has(n)){depth.set(n,depth.get(queue[i])!+1);queue.push(n)}
  const rings=new Map<number,string[]>();
  for(const id of ids){const d=Math.min(3,depth.get(id)??3);rings.set(d,[...(rings.get(d)||[]),id])}
  const positions=new Map<string,{x:number;y:number}>();
  for(const [d,group] of rings){
    if(!d){positions.set(root,{x:0,y:0});continue}
    group.sort();
    const radius=Math.max(90*d,group.length*8/(Math.PI*2)+d*40);
    if(d===1){
      for(let sector=0;sector<relationshipGroups.length;sector++){
        const members=group.filter(id=>sectors.get(id)?.sector===sector);
        members.forEach((id,i)=>{
          const layer=Math.floor(i/5),slot=i%5,count=Math.min(5,members.length-layer*5);
          const a=2*Math.PI*(sector+(slot+1)/(count+1))/relationshipGroups.length-Math.PI/2;
          const r=(radius+layer*28)*(sectors.get(id)?.out?1:1.12);
          positions.set(id,{x:r*Math.cos(a),y:r*Math.sin(a)});
        });
      }
    }else group.forEach((id,i)=>{const a=2*Math.PI*i/group.length-Math.PI/2+d*.23;positions.set(id,{x:radius*Math.cos(a),y:radius*Math.sin(a)})});
  }
  return positions;
}

export const routeColor='#66dfff';
export function routeEdgeKey(e:Pick<Edge,'source'|'target'|'type'>){return JSON.stringify([e.source,e.target,e.type])}
// A route is an ordered list of nodes. Prefer the tactical relationship
// appropriate to each adjacent pair when several claims connect the pair.
export function routeEdges(edges:Edge[],route:string[],nodes:Map<string,Node>,claimIds:string[]=[]){
  if(claimIds.length){
    const claims=new Set(claimIds);
    return new Set(edges.filter(e=>claims.has(String(e.props.claim_id||''))).map(routeEdgeKey));
  }
  const chosen=new Set<string>();
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],na=nodes.get(a),nb=nodes.get(b);
    const preferred=na?.label==='Position'&&nb?.label==='Technique'?'AVAILABLE_FROM':
      na?.label==='Technique'&&nb?.label==='Position'?'RESULTS_IN':'TRANSITIONS_TO';
    const priority=(t:string)=>t===preferred?0:
      ['TRANSITIONS_TO','CHAINS_TO','OFFERS_SUBMISSION','AVAILABLE_FROM','RESULTS_IN','SETS_UP'].includes(t)?1:2;
    const candidates=edges.filter(e=>(e.source===a&&e.target===b)||(e.source===b&&e.target===a));
    candidates.sort((x,y)=>priority(x.type)-priority(y.type)||routeEdgeKey(x).localeCompare(routeEdgeKey(y)));
    if(candidates[0])chosen.add(routeEdgeKey(candidates[0]));
  }
  return chosen;
}

export function routePositions(ids:string[],edges:Edge[],route:string[]){
  const points=new Map<string,{x:number;y:number}>();
  const step=120;
  route.forEach((id,i)=>points.set(id,{x:(i-(route.length-1)/2)*step,y:0}));
  const routeIndex=new Map(route.map((id,i)=>[id,i]));
  const nearest=new Map<string,number>();
  for(const e of edges){
    const a=routeIndex.get(e.source),b=routeIndex.get(e.target);
    if(a!==undefined&&b===undefined&&!nearest.has(e.target))nearest.set(e.target,a);
    if(b!==undefined&&a===undefined&&!nearest.has(e.source))nearest.set(e.source,b);
  }
  const counts=new Map<number,number>();
  for(const id of [...ids].sort()){
    if(points.has(id))continue;
    const anchor=nearest.get(id)??Math.floor((route.length-1)/2);
    const slot=counts.get(anchor)||0;counts.set(anchor,slot+1);
    const angle=slot*2.399963, radius=55+Math.sqrt(slot)*24;
    points.set(id,{x:(anchor-(route.length-1)/2)*step+radius*Math.cos(angle),y:radius*Math.sin(angle)});
  }
  return points;
}
