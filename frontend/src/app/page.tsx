'use client';
import { useEffect, useState } from 'react';
import { Universe, GraphRequest } from '../Universe';
import { Icon } from '../Icons';
import { api, Node, Neighborhood, Relation, color } from '../lib';

type Section = 'graph'|'tree'|'route'|'book'|'activity';
const sections: {id:Section; label:string}[] = [
  {id:'graph',label:'Graph Explorer'}, {id:'tree',label:'Decision Tree'},
  {id:'route',label:'Path Finder'}, {id:'book',label:'Technique Library'}, {id:'activity',label:'My Training'}
];
type RouteStep = {from:string;technique:Node;result:Node|null;defenses:Node[];start_evidence:Record<string,unknown>;result_evidence:Record<string,unknown>;reaction?:Node;response?:Node;reaction_edge?:Record<string,unknown>;response_edge?:Record<string,unknown>};
type Skill = {id:string; context:string; side:string; intent:string; level:number};
type Attempt = {date:string; partner:string; position:string; technique:string; response:string; success:boolean; resistance:string; followup:string; notes:string};
type Plan = {name:string; nodes:Node[]; conditions?:string[]; fallback?:Node|null};
type Learning = {skills:Skill[]; attempts:Attempt[]; plans:Plan[]};
const emptyLearning:Learning={skills:[],attempts:[],plans:[]};
const levels=['Unexplored','Recognized','Understood','Drilled','Practiced','Reliable','Competition-tested'];
const nice=(s:string)=>s.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const start='POS-CLOSED-GUARD';

function Picker({label,onPick,selected,positionsOnly=false,reactionsOnly=false}:{label:string;onPick:(n:Node)=>void;selected?:Node|null;positionsOnly?:boolean;reactionsOnly?:boolean}) {
  const [q,setQ]=useState(''),[results,setResults]=useState<Node[]>([]),[open,setOpen]=useState(false);
  useEffect(()=>{if(!open)return; const t=setTimeout(()=>{api<Node[]>('/api/graph/search?q='+encodeURIComponent(q)+'&limit=100&label='+ (positionsOnly?'Position':reactionsOnly?'OpponentReaction':'')).then(r=>setResults(positionsOnly?r.filter(n=>n.label==='Position'):reactionsOnly?r.filter(n=>n.label==='OpponentReaction'):r)).catch(()=>setResults([]));},180);return()=>clearTimeout(t)},[q,open,positionsOnly,reactionsOnly]);
  return <div className="picker"><label>{label}<input value={open?q:(selected?.name||'')} placeholder="Search graph…" onFocus={()=>{setOpen(true);setQ('')}} onChange={e=>setQ(e.target.value)} onBlur={()=>setTimeout(()=>setOpen(false),160)}/></label>
    {open&&<div className="pickerResults">{results.map(n=><button key={n.id} onMouseDown={()=>{onPick(n);setOpen(false)}}>{n.name}<small>{n.label}</small></button>)}</div>}</div>;
}

function TreeBranch({node,depth,ancestors,onSelect}:{node:Node;depth:number;ancestors:string[];onSelect:(id:string)=>void}) {
  const [open,setOpen]=useState(depth<1),[children,setChildren]=useState<Node[]|null>(null),[error,setError]=useState(false);
  const cycle=ancestors.includes(node.id);
  useEffect(()=>{if(!open||cycle)return;
    api<Neighborhood>('/api/graph/neighborhood/'+node.id+'?limit=60').then(g=>{
      const outgoing=['HAS_BRANCH','ON_REACTION','RESPONDED_TO_BY','HAS_DEFENSIVE_RESPONSE','RESULTS_IN','TRIGGERS','CHAINS_TO'];
      const ids=g.edges.filter(e=>(e.target===node.id&&e.type==='AVAILABLE_FROM')||(e.source===node.id&&outgoing.includes(e.type)))
        .map(e=>e.source===node.id?e.target:e.source);
      setChildren(g.nodes.filter(n=>ids.includes(n.id)));
    }).catch(()=>setError(true));
  },[open,node.id,cycle]);
  return <div className="treeBranch">
    <div className="treeRow"><button className="plain" onClick={()=>setOpen(!open)} disabled={cycle||depth>=7}><Icon name={open?'down':'chevron'} size={16}/></button>
    <button className="treeName" onClick={()=>onSelect(node.id)}><i style={{background:color(node)}}/>{node.name}<small>{cycle?'Return to earlier state':node.label}</small></button></div>
    {open&&!cycle&&depth<7&&<div className="treeChildren">{error?'Unable to load branch.':children===null?'Loading…':children.length===0?<span className="muted">No documented continuations</span>:children.map(n=><TreeBranch key={n.id} node={n} depth={depth+1} ancestors={[...ancestors,node.id]} onSelect={onSelect}/>)}</div>}
  </div>;
}

export default function Home() {
  const [section,setSection]=useState<Section>('graph');
  const [focusRequest,setFocusRequest]=useState<GraphRequest|null>(null);
  const [selected,setSelected]=useState(start),[detail,setDetail]=useState<Node|null>(null),[rels,setRels]=useState<Relation[]>([]);
  const [error,setError]=useState(''),[inspector,setInspector]=useState(false);
  const [learning,setLearning]=useState<Learning>(emptyLearning),[ready,setReady]=useState(false);
  const [treeRoot,setTreeRoot]=useState<Node|null>(null);
  const [from,setFrom]=useState<Node|null>(null),[target,setTarget]=useState<Node|null>(null),[pathReaction,setPathReaction]=useState<Node|null>(null);
  const [mode,setMode]=useState('shortest'),[depth,setDepth]=useState(3),[pathContext,setPathContext]=useState<'any'|'gi'|'nogi'>('gi'),[unverified,setUnverified]=useState(false);
  const [rules,setRules]=useState(''),[version,setVersion]=useState(''),[age,setAge]=useState(''),[belt,setBelt]=useState('');
  const [excluded,setExcluded]=useState<Node[]>([]),[categories,setCategories]=useState<string[]>([]);
  const [routes,setRoutes]=useState<{transitions:number;steps:RouteStep[]}[]|null>(null);
  const [libPosition,setLibPosition]=useState<Node|null>(null),[libInstructor,setLibInstructor]=useState(''),[libSource,setLibSource]=useState(''),[libDifficulty,setLibDifficulty]=useState(''),[libSort,setLibSort]=useState('name'),[libSkill,setLibSkill]=useState('');
  const [libQ,setLibQ]=useState(''),[libCat,setLibCat]=useState(''),[libContext,setLibContext]=useState(''),[libOffset,setLibOffset]=useState(0),[library,setLibrary]=useState<Node[]>([]);
  const [trainingTab,setTrainingTab]=useState('skills'),[skillContext,setSkillContext]=useState('gi'),[side,setSide]=useState('bottom'),[intent,setIntent]=useState('offense'),[level,setLevel]=useState(0);
  const [attempt,setAttempt]=useState<Attempt>({date:'',partner:'',position:'',technique:'',response:'',success:true,resistance:'light',followup:'',notes:''});
  const [planName,setPlanName]=useState(''),[planNodes,setPlanNodes]=useState<Node[]>([]);
  const [conditions,setConditions]=useState<string[]>([]),[fallback,setFallback]=useState<Node|null>(null);
  const [attemptNodes,setAttemptNodes]=useState<Record<string,Node>>({});
  useEffect(()=>{try {const raw=localStorage.getItem('grappling-learning-v1');if(raw)setLearning(JSON.parse(raw));}catch{}setReady(true)},[]);
  useEffect(()=>{if(ready)localStorage.setItem('grappling-learning-v1',JSON.stringify(learning))},[learning,ready]);
  useEffect(()=>{
    if(section==='book'&&inspector){
      document.getElementById('tool-node-inspector')?.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
  },[section,inspector,selected]);

  useEffect(()=>{
    let active=true;
    Promise.all([api<Node>('/api/graph/node/'+selected),api<Relation[]>('/api/graph/relationships/'+selected)])
      .then(([n,r])=>{if(active){setDetail(n);setRels(r)}}).catch(()=>{});
    return()=>{active=false};
  },[selected]);
  useEffect(()=>{if(section!=='book')return;const t=setTimeout(()=>api<Node[]>('/api/techniques?q='+encodeURIComponent(libQ)+'&category='+encodeURIComponent(libCat)+'&context='+libContext+'&offset='+libOffset+'&limit=24&position='+encodeURIComponent(libPosition?.id||'')+'&instructor='+encodeURIComponent(libInstructor)+'&source='+encodeURIComponent(libSource)+'&difficulty='+encodeURIComponent(libDifficulty)+'&sort='+libSort).then(setLibrary).catch(()=>setError('Unable to load the library.')),180);return()=>clearTimeout(t)},[section,libQ,libCat,libContext,libOffset,libPosition,libInstructor,libSource,libDifficulty,libSort]);
  function openGraph(id:string){
    setSection('graph');setInspector(false);setError('');
    setSelected(id);setFocusRequest({id,serial:Date.now()});
  }
  function exploreRoute(steps:RouteStep[]){
    const ids:string[]=[];
    for(const step of steps)for(const id of [step.from,step.technique.id,step.reaction?.id,step.response?.id,step.result?.id]){
      if(id&&ids[ids.length-1]!==id)ids.push(id);
    }
    if(!ids.length)return;
    const claimIds=steps.flatMap(s=>[s.start_evidence.claim_id,s.reaction_edge?.claim_id,s.response_edge?.claim_id,s.result_evidence.claim_id])
      .filter((id):id is string=>typeof id==='string'&&Boolean(id));
    setFocusRequest({id:ids[0],serial:Date.now(),route:ids,claimIds,context:pathContext==='any'?undefined:pathContext});
    setSection('graph');setInspector(false);setError('');
  }
  function navigate(id:Section){setSection(id);setInspector(false);setError('')}
  function openTool(tool:Section,id:string){
    setSelected(id);navigate(tool);
    if(tool==='activity')setTrainingTab('skills');
    if(tool==='book')setInspector(true);
    if(tool==='tree'){
      api<Node>('/api/graph/node/'+id).then(n=>{if(n.label==='Position')setTreeRoot(n)})
        .catch(()=>setError('Unable to load the starting position.'));
    }
    if(tool==='route'){
      api<Node>('/api/graph/node/'+id).then(n=>{
        if(n.label==='Position')setFrom(n);else setTarget(n);
        setRoutes(null);
      }).catch(()=>setError('Unable to load the selected node.'));
    }
  }
  function saveSkill(){
    const s={id:selected,context:skillContext,side,intent,level};
    setLearning(l=>({...l,skills:[...l.skills.filter(x=>!(x.id===s.id&&x.context===s.context&&x.side===s.side&&x.intent===s.intent)),s]}));
  }
  async function runPath(){
    setError('');setRoutes(null);
    if(!from||!target){setError('Choose a starting position and target.');return}
    if(pathReaction&&(rules||version||age||belt||mode==='ruleset')){setError('Reaction routes do not yet support ruleset constraints. Clear those constraints to continue.');return}
    const proficiency=Object.fromEntries(learning.skills.filter(s=>pathContext==='any'||s.context===pathContext).map(s=>[s.id,Math.max(s.level+1,...learning.skills.filter(x=>x.id===s.id&&(pathContext==='any'||x.context===pathContext)).map(x=>x.level+1))]));
    try {const r=await api<{routes:NonNullable<typeof routes>}>('/api/paths/find',{start:from.id,target:target.id,reaction:pathReaction?.id||'',context:pathContext,mode,max_depth:depth,include_unverified:unverified,proficiency,excluded:excluded.map(n=>n.id),categories,ruleset:rules,version,age,belt});setRoutes(r.routes)}
    catch{setError('Path search could not be completed.')}
  }
  const title=sections.find(s=>s.id===section)!.label;
  const subtitles:Record<Section,string>={graph:'Explore the connections in your grappling knowledge graph.',tree:'Follow documented choices and opponent responses.',route:'Find supported routes between positions and techniques.',book:'Browse the canonical technique catalogue.',activity:'Track your practice and build personal game plans.'};
  return <div className="graphWorkspace">
    <Universe onNavigate={navigate} onTool={openTool} focusRequest={focusRequest}
      toolsOpen={section!=='graph'} currentTool={section}/>
    {section!=='graph'&&<div className="workspaceTools" role="region" aria-label={title}>
      <div className="toolHeader"><div><span className="toolEyebrow">Graph workspace</span><strong>{title}</strong></div>
        <button onClick={()=>navigate('graph')} aria-label="Close workspace tool"><Icon name="close" size={18}/></button></div>
    <main className="main">
      <div className="content">
        <div className="toolDescription">{subtitles[section]}</div>
        {error&&<div className="notice">{error} <button onClick={()=>setError('')}>Dismiss</button></div>}
        {section==='tree'&&<section className="panel"><h2>Decision branches</h2><Picker label="Starting position" selected={treeRoot||((detail?.label==='Position')?detail:null)} positionsOnly onPick={setTreeRoot}/>
          {(treeRoot||(detail?.label==='Position'?detail:null))?<TreeBranch node={(treeRoot||detail)!} depth={0} ancestors={[]} onSelect={id=>openGraph(id)}/>:<p className="muted">Select a starting position to explore.</p>}</section>}
        {section==='route'&&<section className="panel"><h2>Find a route</h2><div className="formGrid"><Picker label="Starting position" selected={from} onPick={setFrom} positionsOnly/><Picker label="Target position or technique" selected={target} onPick={setTarget}/></div>
          <div className="formGrid"><Picker label="Opponent reaction (optional, first transition)" selected={pathReaction} onPick={setPathReaction} reactionsOnly/>{pathReaction&&<button onClick={()=>setPathReaction(null)}>Clear reaction</button>}</div>
          {pathReaction&&<p className="muted">Branches are scoped to the triggering technique. Source-listed branches require Include unverified evidence.</p>}
          <div className="formGrid"><label>Optimization<select value={mode} onChange={e=>setMode(e.target.value)}>{[['shortest','Shortest path'],['personal','Strongest personal game'],['defensive','Defensive route'],['alternatives','Explore alternatives'],['ruleset','Ruleset constrained']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <label>Training context<select value={pathContext} onChange={e=>setPathContext(e.target.value as 'any'|'gi'|'nogi')}><option value="any">Any</option><option value="gi">Gi</option><option value="nogi">No-Gi</option></select></label>
          <label>Maximum transitions<input type="number" min={1} max={6} value={depth} onChange={e=>setDepth(Math.min(6,Math.max(1,+e.target.value)))}/></label></div>
          <details><summary>Technique preferences</summary><Picker label="Exclude technique" onPick={n=>setExcluded(prev=>prev.some(x=>x.id===n.id)?prev:[...prev,n])}/>
          {excluded.map(n=><button key={n.id} onClick={()=>setExcluded(prev=>prev.filter(x=>x.id!==n.id))}>{n.name} ×</button>)}
          <div className="formGrid">{['Submission','Sweep','Passing','Escape','Control','Takedown'].map(c=><label className="check" key={c}><input type="checkbox" checked={categories.includes(c)} onChange={e=>setCategories(prev=>e.target.checked?[...prev,c]:prev.filter(x=>x!==c))}/>{c}</label>)}</div></details>
          <details><summary>Ruleset constraints</summary><div className="formGrid">{[['Organization',rules,setRules],['Version',version,setVersion],['Age division',age,setAge],['Belt',belt,setBelt]].map(([l,v,set])=><label key={l as string}>{l as string}<input value={v as string} onChange={e=>(set as (s:string)=>void)(e.target.value)}/></label>)}</div></details>
          <label className="check"><input type="checkbox" checked={unverified} onChange={e=>setUnverified(e.target.checked)}/> Include unverified evidence</label>
          <button className="primary" onClick={runPath}>Find routes <Icon name="route" size={17}/></button>
          {routes!==null&&<div className="routeResults"><h3>Route results</h3>{routes.length===0?<p className="muted">No supported route matches these constraints.</p>:routes.map((r,i)=><div className="routeResult" key={i}><b>Route {i+1} · {r.transitions} transitions</b><button onClick={()=>exploreRoute(r.steps)}>Explore route in graph</button>{r.steps.map((s,j)=><div key={j}><button className="textButton" onClick={()=>openGraph(s.technique.id)}>{s.technique.name}</button>{s.reaction&&<> → {s.reaction.name} → <button className="textButton" onClick={()=>openGraph(s.response!.id)}>{s.response?.name}</button></>} → {(s.result?.name||'Target technique')}<small>{String(s.start_evidence.verification_status||'Unverified')+' start · '+String(s.result_evidence.verification_status||'Unknown')+' result'}</small>
          {typeof s.response_edge?.condition==='string'&&<small>Branch condition · {String(s.response_edge.condition)}</small>}
          {!s.reaction&&s.defenses.length>0&&<small>Documented defenses · {s.defenses.map(d=>d.name).join(', ')}</small>}
          {typeof s.response_edge?.source_url==='string'&&<a className="sourceLink" href={s.response_edge.source_url} target="_blank" rel="noreferrer">Reaction source <Icon name="external" size={13}/></a>}
          {typeof s.result_evidence.source_url==='string'&&<a className="sourceLink" href={s.result_evidence.source_url} target="_blank" rel="noreferrer">Route source <Icon name="external" size={13}/></a>}</div>)}</div>)}</div>}
        </section>}
        {section==='book'&&<section className="panel"><h2>Technique catalogue</h2><div className="formGrid"><label>Search<input value={libQ} onChange={e=>{setLibQ(e.target.value);setLibOffset(0)}} placeholder="Technique name"/></label>
          <label>Category<select value={libCat} onChange={e=>{setLibCat(e.target.value);setLibOffset(0)}}><option value="">All categories</option>{['Submission','Sweep','Passing','Escape','Control','Takedown','Throw','Pin','Choke','Joint lock'].map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Context<select value={libContext} onChange={e=>{setLibContext(e.target.value);setLibOffset(0)}}><option value="">All</option><option value="gi">Gi</option><option value="nogi">No-Gi</option></select></label></div>
          <details><summary>More filters and sorting</summary><div className="formGrid">
            <Picker label="Starting position" positionsOnly selected={libPosition} onPick={n=>{setLibPosition(n);setLibOffset(0)}}/>
            <label>Instructor<input value={libInstructor} onChange={e=>{setLibInstructor(e.target.value);setLibOffset(0)}}/></label>
            <label>Source ID<input placeholder="e.g. SRC-WBC" value={libSource} onChange={e=>{setLibSource(e.target.value);setLibOffset(0)}}/></label>
            <label>Difficulty<select value={libDifficulty} onChange={e=>{setLibDifficulty(e.target.value);setLibOffset(0)}}><option value="">All</option>{['Beginner','Intermediate','Advanced'].map(d=><option key={d}>{d}</option>)}</select></label>
            <label>Sort<select value={libSort} onChange={e=>{setLibSort(e.target.value);setLibOffset(0)}}><option value="name">Name</option><option value="category">Category</option></select></label>
            <label>Proficiency on this page<select value={libSkill} onChange={e=>setLibSkill(e.target.value)}><option value="">All</option>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select></label>
          </div><button onClick={()=>{setLibPosition(null);setLibInstructor('');setLibSource('');setLibDifficulty('');setLibSkill('');setLibOffset(0)}}>Clear filters</button></details>
          <div className="libraryGrid">{library.filter(n=>libSkill===''||learning.skills.some(s=>s.id===n.id&&s.level===+libSkill)).map(n=><button className="libraryItem" key={n.id} onClick={()=>{setSelected(n.id);setInspector(true)}}><i style={{background:color(n)}}/><b>{n.name}</b><small>{n.category} · {n.martial_art||'BJJ'}</small></button>)}</div>
          <div className="pagination"><button disabled={!libOffset} onClick={()=>setLibOffset(Math.max(0,libOffset-24))}>Previous</button><span>Page {libOffset/24+1}</span><button disabled={library.length<24} onClick={()=>setLibOffset(libOffset+24)}>Next</button></div></section>}
        {section==='activity'&&<section className="panel"><h2>Personal learning</h2><div className="seg">{['skills','sessions','plans'].map(t=><button key={t} className={trainingTab===t?'on':''} onClick={()=>setTrainingTab(t)}>{nice(t)}</button>)}</div>
          <p className="muted">Records are stored in this browser on this device.</p>
          {trainingTab==='skills'&&<><Picker label="Technique" onPick={n=>{setSelected(n.id);setDetail(n)}} selected={detail}/>
          <div className="formGrid"><label>Context<select value={skillContext} onChange={e=>setSkillContext(e.target.value)}><option value="gi">Gi</option><option value="nogi">No-Gi</option></select></label>
          <label>Position role<select value={side} onChange={e=>setSide(e.target.value)}><option>top</option><option>bottom</option></select></label>
          <label>Intent<select value={intent} onChange={e=>setIntent(e.target.value)}><option>offense</option><option>defense</option></select></label>
          <label>Proficiency<select value={level} onChange={e=>setLevel(+e.target.value)}>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select></label></div>
          <button className="primary" disabled={detail?.label!=='Technique'} onClick={saveSkill}>Save proficiency</button>
          {learning.skills.map(s=><div className="record" key={[s.id,s.context,s.side,s.intent].join()}>{s.id} · {s.context} / {s.side} / {s.intent} · {levels[s.level]}</div>)}</>}
          {trainingTab==='sessions'&&<><div className="formGrid">{(['date','partner','response','notes'] as const).map(k=><label key={k}>{nice(k)}<input type={k==='date'?'date':'text'} value={attempt[k]} onChange={e=>setAttempt({...attempt,[k]:e.target.value})}/></label>)}
          {(['position','technique','followup'] as const).map(k=><Picker key={k} label={nice(k)} positionsOnly={k==='position'} selected={attemptNodes[k]||null} onPick={n=>{setAttemptNodes(prev=>({...prev,[k]:n}));setAttempt(prev=>({...prev,[k]:n.id}))}}/>)}
          <label>Result<select value={String(attempt.success)} onChange={e=>setAttempt({...attempt,success:e.target.value==='true'})}><option value="true">Success</option><option value="false">Failure</option></select></label>
          <label>Resistance<select value={attempt.resistance} onChange={e=>setAttempt({...attempt,resistance:e.target.value})}>{['light','moderate','full'].map(x=><option key={x}>{x}</option>)}</select></label></div>
          <button className="primary" disabled={!attempt.date||!attempt.technique} onClick={()=>{setLearning(l=>({...l,attempts:[...l.attempts,attempt]}));setAttempt({...attempt,technique:'',notes:''});setAttemptNodes(prev=>{const next={...prev};delete next.technique;return next})}}>Log attempt</button>
          {learning.attempts.map((a,i)=><div className="record" key={i}>{a.date} · {a.technique} · {a.success?'Success':'Failure'}</div>)}</>}
          {trainingTab==='plans'&&<><label>Game plan name<input value={planName} onChange={e=>setPlanName(e.target.value)}/></label><Picker label="Add graph node" onPick={n=>{setPlanNodes(p=>[...p,n]);setConditions(p=>[...p,''])}}/>
          {planNodes.map((n,i)=><div className="record" key={i}><b>{n.name}</b><label>Condition or note<input value={conditions[i]||''} placeholder="Optional branch condition" onChange={e=>setConditions(p=>p.map((v,j)=>j===i?e.target.value:v))}/></label>
          <button onClick={()=>{setPlanNodes(p=>p.filter((_,j)=>j!==i));setConditions(p=>p.filter((_,j)=>j!==i))}}>Remove step</button></div>)}
          <Picker label="Fallback option" selected={fallback} onPick={setFallback}/><button className="primary" disabled={!planName||!planNodes.length} onClick={()=>{setLearning(l=>({...l,plans:[...l.plans,{name:planName,nodes:planNodes,conditions,fallback}]}));setPlanName('');setPlanNodes([]);setConditions([]);setFallback(null)}}>Save game plan</button>
          {learning.plans.map((p,i)=><div className="record" key={i}><b>{p.name}</b> · {p.nodes.map((n,j)=>p.conditions?.[j]?n.name+' ('+p.conditions[j]+')':n.name).join(' → ')}{p.fallback&&' · Fallback: '+p.fallback.name}</div>)}</>}
        </section>}
      </div>
    </main>
    {section==='book'&&inspector&&<aside id="tool-node-inspector" className="inspector inspectorOpen">
      <div className="inspectorHeader"><span><Icon name="layers" size={18}/> Node inspector</span><button className="closeInspector" onClick={()=>setInspector(false)}><Icon name="close" size={18}/></button></div>
      {detail?<div className="inspectorBody"><div className="nodeBadge" style={{color:color(detail),background:color(detail)+'18'}}><i style={{background:color(detail)}}/>{detail.label}</div>
        <h2>{detail.name}</h2><div className="nodeId">{detail.id}</div>
        <div className="infoSection"><h3>Overview</h3><p>{detail.description||'Explore the connected entities to see the documented context for this entry.'}</p>
          <div className="facts"><div><span>Category</span><b>{detail.category||detail.label}</b></div><div><span>Applicability</span><b>{detail.applicability==='both'?'Gi & No-Gi':detail.applicability||'Unknown'}</b></div>
          <div><span>Evidence</span><b>{detail.verification_status||'Unknown'}</b></div></div></div>
        {detail.label==='Technique'&&rels.some(r=>r.source===detail.id&&r.type==='RESULTS_IN')&&
          <div className="infoSection"><h3>Resulting positions</h3>
            <div className="related">{rels.filter(r=>r.source===detail.id&&r.type==='RESULTS_IN'&&r.neighbor.label==='Position').map((r,i)=>
              <div key={i} className="record">
                <button className="textButton" onClick={()=>setSelected(r.neighbor.id)}>{r.neighbor.name}</button>
                <small>{r.props.outcome_stage==='follow_up'?'After a follow-up':'Possible landing'}</small>
                {r.props.condition&&<p>{String(r.props.condition)}</p>}
                {r.props.source_url&&<a className="sourceLink" href={String(r.props.source_url)} target="_blank" rel="noreferrer">Reference <Icon name="external" size={12}/></a>}
              </div>)}</div></div>}
        <div className="infoSection"><h3>Connected entities <em>{rels.filter(r=>!['DOCUMENTS','DOCUMENTED_BY'].includes(r.type)).length}</em></h3>
          <div className="related">{rels.filter(r=>!['DOCUMENTS','DOCUMENTED_BY'].includes(r.type)).slice(0,10).map((r,i)=><button key={i} onClick={()=>{setSelected(r.neighbor.id)}}><i style={{background:color(r.neighbor)}}/><span><b>{r.neighbor.name}</b><small>{nice(r.type)}</small></span><Icon name="chevron" size={14}/></button>)}</div>
          {!rels.some(r=>!['DOCUMENTS','DOCUMENTED_BY'].includes(r.type))&&<p className="muted">No documented connections yet.</p>}
        </div>
        <div className="infoSection"><h3>Ruleset legality</h3>
          {rels.filter(r=>r.type==='PERMITTED_UNDER').length?rels.filter(r=>r.type==='PERMITTED_UNDER').map((r,i)=><p key={i}>{r.neighbor.name} · {String(r.props.status||'Unknown')} · {String(r.props.version||'Version unknown')}</p>):<p>Unknown. No division-specific evidence recorded.</p>}</div>
        <div className="infoSection"><h3>Source reference</h3>{detail.source_url?<a className="sourceLink" href={detail.source_url} target="_blank" rel="noreferrer">{detail.source_title||'View source'} <Icon name="external" size={14}/></a>:<p className="muted">No source URL recorded.</p>}</div>
        <div className="inspectorActions"><button className="primary" onClick={()=>openGraph(selected)}><Icon name="graph" size={16}/>Open in graph</button>
          {detail.label==='Technique'&&<button onClick={()=>{navigate('activity');setTrainingTab('skills')}}>Record proficiency</button>}</div>
        </div>:<p className="muted inspectorBody">Select a graph node to inspect it.</p>}
    </aside>}
    </div>}
  </div>;
}
