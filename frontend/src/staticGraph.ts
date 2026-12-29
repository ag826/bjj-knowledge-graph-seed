import type { Node, Edge, Relation } from './lib';
import snapshot from './data/public-graph.json';

const nodes = snapshot.nodes as unknown as Node[];
const edges = snapshot.edges as unknown as Edge[];
const byId = new Map(nodes.map(n => [n.id, n]));
const adjacent = new Map<string, Edge[]>();
for (const e of edges) {
  for (const id of new Set([e.source, e.target])) {
    const list = adjacent.get(id) || [];
    list.push(e); adjacent.set(id, list);
  }
}
const lower = (s: unknown) => String(s ?? '').toLowerCase();
const normalized = (s: unknown) => lower(s).replace(/[\s-]+/g, '');
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const neighbors = (id: string) => adjacent.get(id) || [];
const other = (e: Edge, id: string) => byId.get(e.source === id ? e.target : e.source);
const structural = (e: Edge) => !['DOCUMENTED_BY','DOCUMENTS','CLASSIFIED_AS','ASSOCIATED_WITH_POSITION'].includes(e.type);
function related(id: string): Relation[] {
  return neighbors(id).flatMap(e => {
    const neighbor = other(e,id);
    return neighbor ? [{...e,neighbor}] : [];
  }).sort((a,b) => compare(a.type,b.type) || compare(a.target,b.target));
}
function has(id: string, types: string[], test: (n: Node) => boolean, outgoing = false) {
  return neighbors(id).some(e => types.includes(e.type) && (!outgoing || e.source === id) &&
    Boolean(other(e,id) && test(other(e,id)!)));
}
function applicable(n: Node, context: string) {
  return !context || context === 'any' || n.applicability === 'both' || n.applicability === context;
}
type Step = {from:string; technique:Node; result:Node|null; start_evidence:Edge['props']; result_evidence:Edge['props']; defenses:Node[];
  reaction?:Node; response?:Node; reaction_edge?:Edge['props']; response_edge?:Edge['props']};
type Request = {start:string; target:string; reaction?:string; context?:string; mode?:string; max_depth?:number; excluded?:string[];
  categories?:string[]; proficiency?:Record<string,number>; include_unverified?:boolean;
  ruleset?:string; version?:string; age?:string; belt?:string};
function routes(req: Request) {
  const queue: {position:string; steps:Step[]; seen:Set<string>}[] =
    [{position:req.start,steps:[],seen:new Set([req.start])}];
  const found: Step[][] = [];
  const eligible = (p:Edge['props']) => req.include_unverified ||
    (!p.inferred && ['Reviewed','Verified'].includes(String(p.verification_status)));
  const reactionBranches = (tech:Node):Partial<Step>[] => {
    if (!req.reaction || req.ruleset || req.mode==='ruleset') return [];
    const r=byId.get(req.reaction);
    if (!r || r.label!=='OpponentReaction') return [];
    const incoming=neighbors(r.id).filter(e=>e.target===r.id&&['HAS_DEFENSIVE_RESPONSE','ON_REACTION'].includes(e.type)&&byId.get(e.source)?.label==='Technique');
    const origins=new Set(incoming.map(e=>e.source));
    const branches:Partial<Step>[]=[];
    for(const a of incoming.filter(e=>e.source===tech.id&&eligible(e.props))){
      for(const b of neighbors(r.id).filter(e=>e.source===r.id&&e.type==='RESPONDED_TO_BY'&&eligible(e.props))){
        const scope=b.props.trigger_technique_id;
        if ((scope&&scope!==tech.id)||(!scope&&origins.size!==1)) continue;
        const response=byId.get(b.target);
        if(!response||response.label!=='Technique'||req.excluded?.includes(response.id)||!applicable(response,req.context||'any'))continue;
        const ends=neighbors(response.id).filter(e=>e.source===response.id&&e.type==='RESULTS_IN'&&
          ['Position','Outcome'].includes(byId.get(e.target)?.label||'')&&e.props.outcome_stage!=='follow_up');
        if(!ends.length) branches.push({reaction:r,response,reaction_edge:a.props,response_edge:b.props,result:null,result_evidence:{}});
        for(const e of ends){const result=byId.get(e.target)!;if(eligible(e.props)&&applicable(result,req.context||'any'))
          branches.push({reaction:r,response,reaction_edge:a.props,response_edge:b.props,result,result_evidence:e.props});}
      }
    }
    return branches;
  };
  let visits = 0;
  while (queue.length && visits++ < 400 && found.length < 30) {
    const {position,steps,seen} = queue.shift()!;
    if (steps.length >= (req.max_depth || 3)) continue;
    const starts = neighbors(position).filter(e => e.type === 'AVAILABLE_FROM' && e.target === position);
    for (const start of starts) {
      const tech = byId.get(start.source);
      if (!tech || tech.label !== 'Technique' || req.excluded?.includes(tech.id) ||
          !applicable(tech,req.context || 'any') || !eligible(start.props)) continue;
      if (req.categories?.length && !req.categories.some(c => lower(c) === lower(tech.category))) continue;
      if(req.reaction&&!steps.length){
        for(const branch of reactionBranches(tech)){
          const response=branch.response!, result=branch.result;
          const next:Step={from:position,technique:tech,result:result||null,start_evidence:start.props,
            result_evidence:branch.result_evidence||{},defenses:[branch.reaction!],...branch};
          if(response.id===req.target||result?.id===req.target)found.push([next]);
          if(result?.label==='Position'&&!seen.has(result.id))
            queue.push({position:result.id,steps:[next],seen:new Set([...seen,result.id])});
        }
        continue;
      }
      const adjacentTech = neighbors(tech.id);
      const ends = adjacentTech.filter(e => e.source === tech.id && e.type === 'RESULTS_IN' &&
        ['Position','Outcome'].includes(byId.get(e.target)?.label || ''));
      const defenses = adjacentTech.filter(e => e.source === tech.id &&
        ['HAS_DEFENSIVE_RESPONSE','DEFENDED_BY'].includes(e.type)).flatMap(e => byId.get(e.target) || []);
      if (!ends.length) {
        if (tech.id === req.target && !req.ruleset && req.mode !== 'ruleset')
          found.push([...steps,{from:position,technique:tech,result:null,start_evidence:start.props,result_evidence:{},defenses}]);
        continue;
      }
      for (const end of ends) {
        const result = byId.get(end.target)!;
        if (!eligible(end.props) || !applicable(result,req.context || 'any')) continue;
        if (req.ruleset || req.mode === 'ruleset') {
          if (!req.ruleset || !req.version || !req.age || !req.belt || !req.context || req.context === 'any') continue;
          const legal = adjacentTech.some(e => e.source === tech.id && e.type === 'PERMITTED_UNDER' &&
            e.props.ruleset === req.ruleset && e.props.version === req.version && e.props.age === req.age &&
            e.props.belt === req.belt && e.props.division === req.context && e.props.status === 'Permitted' &&
            e.props.verification_status === 'Verified');
          if (!legal) continue;
        }
        const next = [...steps,{from:position,technique:tech,result,start_evidence:start.props,result_evidence:end.props,defenses}];
        if (result.id === req.target || tech.id === req.target) found.push(next);
        if (result.label === 'Position' && !seen.has(result.id))
          queue.push({position:result.id,steps:next,seen:new Set([...seen,result.id])});
      }
    }
  }
  const score = (s:Step[]) => req.mode === 'personal' ?
    s.reduce((v,x) => v + Math.max(0,Math.min(7,req.proficiency?.[x.technique.id] ?? 1)),0)/s.length :
    req.mode === 'defensive' ? s.filter(x => x.defenses.length).length/s.length : 0;
  found.sort((a,b) => score(b)-score(a) || a.length-b.length);
  const seen = new Set<string>();
  return found.filter(s => {
    const key = JSON.stringify(s.map(x => [x.technique.id,x.response?.id,x.result?.id]));
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0,req.mode === 'alternatives' ? 5 : 3).map(steps => ({transitions:steps.length,steps}));
}

export function staticApi(path: string, body?: unknown): unknown {
  const url = new URL(path,'https://graph.invalid');
  const p = url.searchParams, route = url.pathname;
  const number = (key:string, fallback:number, max:number) => Math.max(0,Math.min(max,Number(p.get(key) ?? fallback) || 0));
  if (route === '/api/health') return {status:'ok',mode:'static'};
  if (route === '/api/paths/find') {
    const req = body as Request;
    if (!req || byId.get(req.start)?.label !== 'Position' || !byId.has(req.target) || (req.reaction && byId.get(req.reaction)?.label!=='OpponentReaction')) throw new Error('Invalid route endpoints');
    return {routes:routes(req),note:'Routes use documented start and result edges.'};
  }
  if (route === '/api/graph/universe') {
    const limit = number('limit',2000,5000), edgeLimit = number('edge_limit',12000,25000);
    const selected = nodes.slice(0,limit), ids = new Set(selected.map(n => n.id));
    const links = edges.filter(e => ids.has(e.source) && ids.has(e.target));
    return {nodes:selected,edges:links.slice(0,edgeLimit),total_nodes:nodes.length,
      truncated:selected.length < nodes.length || links.length > edgeLimit};
  }
  const match = route.match(/^\/api\/graph\/(node|relationships|neighborhood)\/(.+)$/);
  if (match) {
    const id = decodeURIComponent(match[2]), node = byId.get(id);
    if (!node) throw new Error('Node not found');
    if (match[1] === 'node') return node;
    const rels = related(id);
    if (match[1] === 'relationships') return rels.slice(0,number('limit',100,300));
    const types = p.get('types')?.split(',');
    const selected = rels.filter(e => (!types || types.includes(e.type)) &&
      (p.get('include_metadata') === 'true' || structural(e))).slice(0,number('limit',35,100));
    const unique = new Map([[id,node],...selected.map(e => [e.neighbor.id,e.neighbor] as [string,Node])]);
    return {center:id,nodes:[...unique.values()],edges:selected.map(({neighbor:_,...e}) => e)};
  }
  if (route === '/api/graph/search') {
    const q = lower(p.get('q')), norm = normalized(q), label=p.get('label');
    return nodes.filter(n => (!label || n.label===label) && ([n.name,n.category,n.instructors,(n as Node & {canonical_name?:string}).canonical_name]
      .some(s => lower(s).includes(q)) || normalized(n.name).includes(norm) ||
      has(n.id,['ALIASED_AS'],a => lower(a.name).includes(q) || normalized(a.name).includes(norm),true) ||
      has(n.id,['DOCUMENTED_BY','DOCUMENTS'],a => a.label === 'Source' && lower(a.name).includes(q))))
      .sort((a,b) => Number(lower(b.name) === q)-Number(lower(a.name) === q) || compare(a.name,b.name))
      .slice(0,number('limit',20,100));
  }
  if (['/api/techniques','/api/positions','/api/sources'].includes(route)) {
    const label = route === '/api/techniques' ? 'Technique' : route === '/api/positions' ? 'Position' : 'Source';
    const q = lower(p.get('q')), category = lower(p.get('category')), context = p.get('context') || '';
    const position = p.get('position'), instructor = lower(p.get('instructor')), source = p.get('source'),
      difficulty = lower(p.get('difficulty'));
    const filtered = nodes.filter(n => n.label === label &&
      (lower(n.name).includes(q) || (label === 'Technique' && has(n.id,['ALIASED_AS'],a => lower(a.name).includes(q),true))) &&
      (!category || lower(n.category) === category) && applicable(n,context) &&
      (!position || has(n.id,['AVAILABLE_FROM'],a => a.id === position,true)) &&
      (!instructor || lower(n.instructors).includes(instructor) || has(n.id,['DEMONSTRATED_BY'],a => lower(a.name).includes(instructor),true)) &&
      (!source || n.source_id === source || has(n.id,['DOCUMENTED_BY','DOCUMENTS'],a => a.id === source)) &&
      (!difficulty || lower((n as Node & {difficulty?:string}).difficulty) === difficulty));
    filtered.sort((a,b) => (p.get('sort') === 'category' ? compare(a.category || '',b.category || '') : 0) || compare(a.name,b.name));
    const offset = number('offset',0,Number.MAX_SAFE_INTEGER);
    return filtered.slice(offset,offset+number('limit',40,100));
  }
  throw new Error('Unknown graph endpoint');
}
