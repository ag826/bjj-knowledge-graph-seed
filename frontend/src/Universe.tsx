'use client';
import { GesturePanel } from './GesturePanel';
import type { GestureAction } from './gestureNavigation';
import { GraphOverview, type OverviewFrame } from './GraphOverview';
import { NodeIllustration } from './NodeIllustration';
import { filterGraphContext, type GraphContext } from './graphContext';
import { relationshipGroups, relationshipGroup, ringPositions, routeEdges, routeEdgeKey, routeColor, routePositions, type RelationshipGroup } from './exploration';
import { palette, group, color } from './graphColors';
import { edgePattern, edgeDescription } from './edgePattern';
import { edgeLabelColor, nodeLabelColor, labelVisualScale, relationshipLabel } from './graphLabelStyle';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import cytoscape, { Core, ElementDefinition } from 'cytoscape';
import dynamic from 'next/dynamic';
import type { SpatialControls } from './SpatialGraph';
const SpatialGraph=dynamic(()=>import('./SpatialGraph'),{ssr:false,loading:()=> <div className="uLoading">Loading 3D view…</div>});
class SpatialBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onFailure()}
  render(){return this.state.failed?null:this.props.children}
}

import { api, Node, Edge, edgeKey } from './lib';
import { Icon } from './Icons';

type UniverseData = {nodes:Node[]; edges:Edge[]; total_nodes:number; truncated:boolean};
export type Section = 'graph'|'tree'|'route'|'book'|'activity';
export type GraphRequest = {id:string; serial:number; route?:string[]; claimIds?:string[]; context?:GraphContext};
type Tab = 'general'|'info'|'analysis';
const linkPalette:Record<string,string> = {
  AVAILABLE_FROM:'#7472a5', RESULTS_IN:'#6d9da9', HAS_DEFENSIVE_RESPONSE:'#c66b68',
  COUNTERS:'#c66b68', TRANSITIONS_TO:'#87a9d1', OFFERS_SUBMISSION:'#58a87e', CORRESPONDS_TO:'#b888ce', SHARES_TECHNIQUE_FAMILY:'#b888ce', SUBCATEGORY_OF:'#656d83', CHAINS_TO:'#9b80c6', CLASSIFIED_AS:'#656d83',
  DOCUMENTS:'#596474', DOCUMENTED_BY:'#596474'
};
const nav: [Section,string][] = [['graph','Whole graph'],['tree','Decision Tree'],['route','Path Finder'],['book','Technique Library'],['activity','My Training']];
function hash(s:string) {
  let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);return (h^(h>>>16))>>>0;
}
function unit(s:string){return hash(s)/4294967296}

// A bounded force simulation keeps disconnected components in the overview
// without arranging them into a single row. All springs are stored graph links.
function forceLayout(cy:Core, animate:boolean, done:()=>void):()=>void {
  const ns=cy.nodes().toArray();
  if(!ns.length){done();return ()=>{}}
  const index=new Map(ns.map((n,i)=>[n.id(),i]));
  const w=Math.max(500,cy.width()),h=Math.max(400,cy.height());
  const points=ns.map(n=>({x:n.position('x')-w/2,y:n.position('y')-h/2,vx:0,vy:0}));
  const links=cy.edges().toArray().map(e=>[index.get(e.source().id())!,index.get(e.target().id())!,Number(e.data('strength')||1)]);
  const degrees=ns.map(n=>Math.max(1,n.degree()));
  let frame=0,step=0,stopped=false;
  const iterations=ns.length>1200?80:220;
  function advance() {
    const fx=new Float64Array(points.length),fy=new Float64Array(points.length);
    // Sample distant repulsion for very large overviews.
    const stride=points.length>1200?Math.ceil(points.length/1200):1;
    for(let i=0;i<points.length;i++)for(let j=i+1+(step%stride);j<points.length;j+=stride){
      const a=points[i],b=points[j];let dx=a.x-b.x,dy=a.y-b.y;
      if(dx===0&&dy===0)dx=.01;
      const d2=Math.max(36,dx*dx+dy*dy),d=Math.sqrt(d2);
      const f=850/d2, x=f*dx/d,y=f*dy/d;
      fx[i]+=x;fy[i]+=y;fx[j]-=x;fy[j]-=y;
    }
    for(const [i,j,strength] of links){
      if(i===undefined||j===undefined||i===j)continue;
      const a=points[i],b=points[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy));
      const f=(d-46)*.022*strength/Math.sqrt(Math.max(1,Math.max(degrees[i],degrees[j])/5));
      const x=f*dx/d,y=f*dy/d;fx[i]+=x;fy[i]+=y;fx[j]-=x;fy[j]-=y;
    }
    points.forEach((p,i)=>{
      p.vx=(p.vx+fx[i]-p.x*.0009)*.78;p.vy=(p.vy+fy[i]-p.y*.0009)*.78;
      const speed=Math.hypot(p.vx,p.vy),limit=speed>9?9/speed:1;
      p.x+=p.vx*limit;p.y+=p.vy*limit;
    });
    step++;
  }
  function normalize(){
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const p of points){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}
    const dx=Math.max(1,maxX-minX),dy=Math.max(1,maxY-minY);
    for(const p of points){p.x=(p.x-minX)/dx*(w-90)-(w-90)/2;p.y=(p.y-minY)/dy*(h-90)-(h-90)/2}
  }
  function render(){
    cy.batch(()=>ns.forEach((n,i)=>n.position({x:points[i].x+w/2,y:points[i].y+h/2})));
  }
  if(!animate){
    while(step<iterations)advance();
    normalize();render();cy.fit(undefined,32);done();return ()=>{};
  }
  const tick=()=>{
    if(stopped)return;
    for(let k=0;k<4&&step<iterations;k++)advance();
    render();
    if(step<iterations)frame=requestAnimationFrame(tick);else {normalize();render();cy.fit(undefined,32);done()}
  };
  frame=requestAnimationFrame(tick);
  return ()=>{stopped=true;cancelAnimationFrame(frame);done()};
}

export function Universe({onNavigate,onTool,focusRequest,toolsOpen,currentTool}:{
  onNavigate:(s:Section)=>void; onTool:(s:Section,id:string)=>void;
  focusRequest:GraphRequest|null; toolsOpen:boolean; currentTool:Section
}) {
  const [data,setData]=useState<UniverseData|null>(null),[error,setError]=useState(''),[cap,setCap]=useState(2000);
  const [tab,setTab]=useState<Tab>('general'),[selected,setSelected]=useState(''),[hover,setHover]=useState('');
  const [nodeSize,setNodeSize]=useState(1),[linkSize,setLinkSize]=useState(1),[arrow,setArrow]=useState(20);
  const [nodeMode,setNodeMode]=useState('uniform'),[labelMode,setLabelMode]=useState('key');
  const [linkMode,setLinkMode]=useState('type'),[linkWidth,setLinkWidth]=useState('default');
  const [hidden,setHidden]=useState<string[]>(['Reference']),[search,setSearch]=useState(''),[panel,setPanel]=useState(true);
  const [labelSize,setLabelSize]=useState(65);
  const [scope,setScope]=useState<'grappling'|'all'>('all');
  const [context,setContext]=useState<GraphContext>('gi');
  const [includeUnclassified,setIncludeUnclassified]=useState(true);
  const [neighborhoodRoot,setNeighborhoodRoot]=useState('');
  const [dimension,setDimension]=useState<'3d'|'2d'>('3d');
  const [layoutMode,setLayoutMode]=useState<'original'|'fixed'>('fixed');
  const [depth,setDepth]=useState<1|2>(1),[history,setHistory]=useState<string[]>([]),[forward,setForward]=useState<string[]>([]);
  const [pins,setPins]=useState<string[]>([]),[pinsReady,setPinsReady]=useState(false);
  const [enabledGroups,setEnabledGroups]=useState<RelationshipGroup[]>(relationshipGroups.filter(g=>g!=='References / taxonomy'));
  const [edgeHover,setEdgeHover]=useState(''),[overview,setOverview]=useState(true),[pinsOpen,setPinsOpen]=useState(false);
  useEffect(()=>{
    try{const saved=JSON.parse(localStorage.getItem('grappling-graph-pins')||'[]');if(Array.isArray(saved))setPins(saved.filter((x):x is string=>typeof x==='string'))}catch{}
    try{const saved=Number(localStorage.getItem('grappling-label-size-v2'));if(saved>=10&&saved<=180)setLabelSize(saved)}catch{}
    setPinsReady(true);
  },[]);
  useEffect(()=>{if(pinsReady)try{localStorage.setItem('grappling-graph-pins',JSON.stringify(pins))}catch{}},[pins,pinsReady]);
  useEffect(()=>{if(pinsReady)try{localStorage.setItem('grappling-label-size-v2',String(labelSize))}catch{}},[labelSize,pinsReady]);
  const [routeClaimIds,setRouteClaimIds]=useState<string[]>([]);
  const [route,setRoute]=useState<string[]>([]),[routeIndex,setRouteIndex]=useState(0),[playingRoute,setPlayingRoute]=useState(false);
  const [loopRoute,setLoopRoute]=useState(true);
  const [direction,setDirection]=useState<'all'|'out'|'in'>('all'),[relationFilter,setRelationFilter]=useState('all');
  const spatialRef=useRef<SpatialControls|null>(null);
  const [gestureOpen,setGestureOpen]=useState(false);
  useEffect(()=>{if(toolsOpen)setGestureOpen(false)},[toolsOpen]);
  const [spatialNotice,setSpatialNotice]=useState(false);
  const [legendOpen,setLegendOpen]=useState(true),[showLabels,setShowLabels]=useState(true),[showEdgeLabels,setShowEdgeLabels]=useState(false);
  const [labelDensity,setLabelDensity]=useState<'adaptive'|'all'>('all');
  const labelFitZoom=useRef(1);
  const exploring=Boolean(neighborhoodRoot||route.length);
  const focusRoot=route.length?route[0]:neighborhoodRoot;
  const [running,setRunning]=useState(false),[stats,setStats]=useState({components:0,isolated:0,zoom:100});
  const [infoOpen,setInfoOpen]=useState(true);
  const canvasRef=useRef<HTMLElement>(null);
  const toolbarRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const canvas=canvasRef.current,toolbar=toolbarRef.current;
    if(!canvas||!toolbar||!gestureOpen||toolsOpen)return;
    const position=()=>{
      const top=toolbar.getBoundingClientRect().bottom-canvas.getBoundingClientRect().top+8;
      canvas.style.setProperty('--gesture-top',Math.max(0,top)+'px');
    };
    position();
    const observer=new ResizeObserver(position);
    observer.observe(toolbar);observer.observe(canvas);
    return()=>{observer.disconnect();canvas.style.removeProperty('--gesture-top')};
  },[gestureOpen,toolsOpen]);
  const container=useRef<HTMLDivElement>(null), cyRef=useRef<Core|null>(null), stopRef=useRef<(()=>void)|null>(null);
  const selectRef=useRef<(id:string)=>void>(()=>{}),focusRef=useRef<(id:string)=>void>(()=>{});
  selectRef.current=(id:string)=>{setSelected(id);setInfoOpen(true)};
  focusRef.current=(id:string)=>showNeighborhood(id);
  useEffect(()=>{if(window.matchMedia('(max-width: 700px)').matches){setPanel(false);setLegendOpen(false);setOverview(false)}},[]);
  useEffect(()=>{
    let active=true;setError('');
    api<UniverseData>('/api/graph/universe?limit='+cap+'&edge_limit=25000').then(r=>{if(active)setData(r)}).catch(()=>{if(active)setError(process.env.NEXT_PUBLIC_STATIC_GRAPH === '1' ? 'Unable to load the bundled graph snapshot.' : 'Unable to load the whole graph. Restart the API and check Neo4j is running.')});
    return()=>{active=false};
  },[cap]);
  const contextData=useMemo(()=>{
    if(!data)return null;
    const filtered=filterGraphContext(data,context,includeUnclassified);
    if(!route.length)return filtered;
    // Keep an explicitly requested route visible even when it spans contexts.
    const routeIds=new Set(route), visible=new Set(filtered.nodes.map(n=>n.id));
    const extra=data.nodes.filter(n=>routeIds.has(n.id)&&!visible.has(n.id));
    const claims=new Set(filtered.edges.map(e=>String(e.props.claim_id||e.source+e.type+e.target)));
    const links=data.edges.filter(e=>routeIds.has(e.source)&&routeIds.has(e.target)&&
      !claims.has(String(e.props.claim_id||e.source+e.type+e.target)));
    return {...filtered,nodes:[...filtered.nodes,...extra],edges:[...filtered.edges,...links]};
  },[data,context,includeUnclassified,route]);
  const view=useMemo(()=>{
    const data=contextData;
    if(!data)return data;
    const allById=new Map(data.nodes.map(n=>[n.id,n]));
    const allowed=new Set(enabledGroups);
    const routePairs=new Set(route.slice(1).flatMap((id,i)=>[route[i]+'|'+id,id+'|'+route[i]]));
    const filteredEdges=data.edges.filter(e=>allowed.has(relationshipGroup(e,allById))||routePairs.has(e.source+'|'+e.target));
    if(focusRoot){
      const anchors=new Set(route.length?route:[focusRoot]);
      const direct=filteredEdges.filter(e=>anchors.has(e.source)||anchors.has(e.target));
      const ids=new Set([focusRoot,...pins,...route,...direct.flatMap(e=>[e.source,e.target])]);
      if(depth===2){
        const first=new Set(ids);
        const candidates=new Set<string>();
        for(const e of filteredEdges){
          if(first.has(e.source)&&!first.has(e.target))candidates.add(e.target);
          if(first.has(e.target)&&!first.has(e.source))candidates.add(e.source);
        }
        [...candidates].slice(0,150).forEach(id=>ids.add(id));
      }
      const edges=filteredEdges.filter(e=>ids.has(e.source)&&ids.has(e.target)&&
        (!route.length||anchors.has(e.source)||anchors.has(e.target)));
      return {...data,nodes:data.nodes.filter(n=>ids.has(n.id)),edges};
    }
    if(scope==='all'){
      if(enabledGroups.length===relationshipGroups.length)return {...data,edges:filteredEdges};
      const visible=new Set([...pins,...filteredEdges.flatMap(e=>[e.source,e.target])]);
      return {...data,nodes:data.nodes.filter(n=>visible.has(n.id)),edges:filteredEdges};
    }
    const metadata=new Set(['DOCUMENTS','DOCUMENTED_BY','CLASSIFIED_AS','ASSOCIATED_WITH_POSITION',
      'ALIASED_AS','DEMONSTRATED_BY','HAS_RESOURCE','PERMITTED_UNDER','SUPPORTED_IN','SUBCATEGORY_OF','CORRESPONDS_TO','SHARES_TECHNIQUE_FAMILY']);
    const edges=filteredEdges.filter(e=>!metadata.has(e.type)&&e.props.extraction_method!=='taxonomy_mapping');
    const ids=new Set(edges.flatMap(e=>[e.source,e.target]));
    return {...data,nodes:data.nodes.filter(n=>ids.has(n.id)),edges};
  },[contextData,scope,focusRoot,depth,pins,route,enabledGroups]);
  const byId=useMemo(()=>new Map((view?.nodes||[]).map(n=>[n.id,n])),[view]);
  const node=byId.get(selected);
  const illustrationNodes=useMemo(()=>new Map((data?.nodes||[]).map(n=>[n.id,n])),[data]);
  const degree=useMemo(()=>{
    const m=new Map<string,number>();
    view?.edges.forEach(e=>{m.set(e.source,(m.get(e.source)||0)+1);m.set(e.target,(m.get(e.target)||0)+1)});
    return m;
  },[view]);
  const counts=useMemo(()=>{
    const m:Record<string,number>={};view?.nodes.forEach(n=>{const g=group(n);m[g]=(m[g]||0)+1});return m;
  },[view]);
  useEffect(()=>{
    if(dimension!=='2d'||!container.current||!view)return;
    const routeKeys=routeEdges(view.edges,route,new Map(view.nodes.map(n=>[n.id,n])),routeClaimIds);
    const rings=route.length?routePositions(view.nodes.map(n=>n.id),view.edges,route):focusRoot?ringPositions(view.nodes.map(n=>n.id),view.edges,focusRoot,byId):null;
    const elements:ElementDefinition[]=[
      ...view.nodes.map(n=>{
        const h=unit(n.id+'-x'),h2=unit(n.id+'-y');
        return {data:{id:n.id,name:n.name,group:group(n),degree:degree.get(n.id)||0,diameter:8,tint:palette[group(n)],onRoute:route.includes(n.id)?1:0,display:''},
          position:rings?.get(n.id)||{x:h*Math.max(500,container.current!.clientWidth),y:h2*Math.max(400,container.current!.clientHeight)}};
      }),
      ...[...new Map(view.edges.map(e=>[[e.source,e.target,e.type].join('|'),e])).values()].map(e=>({data:{id:'edge:'+edgeKey(e),source:e.source,target:e.target,type:e.type,
        onRoute:routeKeys.has(routeEdgeKey(e))?1:0,routeReverse:route.some((id,i)=>id===e.target&&route[i+1]===e.source)?1:0,lineWidth:1,tint:'#7472a5',strength:(e.type==='ASSOCIATED_WITH_POSITION'||e.props.extraction_method==='taxonomy_mapping')?.08:1,broad:Number(e.type==='ASSOCIATED_WITH_POSITION'||e.props.extraction_method==='taxonomy_mapping'),evidence:String(e.props.verification_status||'Unknown'),pattern:edgePattern(e),description:edgeDescription(e)}}))
    ];
    const cy=cytoscape({container:container.current,elements,autoungrabify:true,layout:{name:'preset'},minZoom:.08,maxZoom:5,wheelSensitivity:.25,
      style:[
        {selector:'node',style:{width:'data(diameter)',height:'data(diameter)','background-color':'data(tint)',
          'border-width':0,label:'data(display)',color:'data(labelTint)','font-size':12,'font-weight':'normal','font-family':'system-ui, sans-serif','min-zoomed-font-size':0,
          'text-valign':'bottom','text-margin-y':5,'text-wrap':'wrap','text-max-width':'110px','text-background-opacity':0,'overlay-opacity':0}},
        {selector:'node',style:{opacity:route.length? .24:1}},
        {selector:'node[onRoute = 1]',style:{opacity:1,'border-width':2,'border-color':routeColor}},
        {selector:'node:selected',style:{'z-index':10}},
        {selector:'edge',style:{width:'data(lineWidth)','line-color':'data(tint)','target-arrow-color':'data(tint)',
          'target-arrow-shape':'triangle','arrow-scale':0,'curve-style':exploring?'bezier':'haystack',opacity:exploring?.95:.48,
          label:'data(edgeDisplay)','font-size':10,'font-weight':'normal','font-style':'italic','text-opacity':.82,color:edgeLabelColor,
          'text-background-opacity':0,'text-rotation':'autorotate','text-margin-y':-12,'overlay-opacity':0}},
        {selector:'edge[broad = 1]',style:{opacity:exploring?.65:.13}},
        {selector:'edge[pattern = "dashed"]',style:{'line-style':'dashed','curve-style':'bezier'}},
        {selector:'edge[pattern = "dotted"]',style:{'line-style':'dotted','curve-style':'bezier'}},
        {selector:'edge',style:{opacity:route.length?.16:exploring?.95:.48}},
        {selector:'edge[onRoute = 1]',style:{width:3.5,opacity:1,color:routeColor,'line-color':routeColor,'target-arrow-color':routeColor}},
        {selector:'edge:selected',style:{opacity:1}}
      ]});
    cyRef.current=cy;
    cy.on('tap','node',e=>{selectRef.current(e.target.id());cy.nodes().unselect();e.target.select()});
    cy.on('mouseover','node',e=>{setHover(String(e.target.id()));container.current!.style.cursor='pointer'});
    cy.on('dbltap','node',e=>focusRef.current(e.target.id()));
    cy.on('mouseover','edge',e=>{const edge=e.target;setEdgeHover(edge.source().data('name')+' → '+String(edge.data('type')).replaceAll('_',' ')+' → '+edge.target().data('name')+(edge.data('description')?' · '+edge.data('description'):''))});
    cy.on('mouseout','edge',()=>setEdgeHover(''));
    cy.on('mouseout','node',()=>{setHover('');if(container.current)container.current.style.cursor='default'});
    cy.on('zoom',()=>setStats(s=>({...s,zoom:Math.round(cy.zoom()*100)})));
    const observer=new ResizeObserver(()=>{cy.resize();cy.fit(undefined,32)});observer.observe(container.current);
    // Seed styles before layout, since the renderer uses node dimensions.
    cy.nodes().forEach(n=>{n.data({diameter:8,tint:palette[n.data('group')]||palette.Reference,display:''})});
    cy.edges().forEach(e=>{e.data({lineWidth:1,tint:'#7472a5'})});
    const updateStats=(baseZoom=cy.zoom())=>{
      labelFitZoom.current=baseZoom||1;
      setStats({components:cy.elements().components().length,
        isolated:cy.nodes().filter(n=>n.degree()===0).length,zoom:Math.round(cy.zoom()*100)});
    };
    if(rings){
      const positions=route.length?route.map(id=>rings.get(id)!).filter(Boolean):[...rings.values()];
      const rx=Math.max(1,...positions.map(p=>Math.abs(p.x))),ry=Math.max(1,...positions.map(p=>Math.abs(p.y)));
      const fitted=Math.max(.08,Math.min(1.5,(cy.width()-90)/(2*rx),(cy.height()-150)/(2*ry)));
      cy.viewport({zoom:fitted*.9,pan:{x:cy.width()/2,y:cy.height()/2}});
      cy.animate({zoom:{level:fitted,renderedPosition:{x:cy.width()/2,y:cy.height()/2}},duration:350});
      updateStats(fitted);stopRef.current=null
    }
    else stopRef.current=forceLayout(cy,false,updateStats);
    return()=>{observer.disconnect();stopRef.current?.();cy.destroy();cyRef.current=null};
  },[view,degree,dimension,exploring,focusRoot,route,routeClaimIds]);
  useEffect(()=>{
    const cy=cyRef.current;if(!cy)return;
    const zoom=Math.max(.08,cy.zoom()),relative=zoom/(labelFitZoom.current||1);
    const scale=labelVisualScale(relative)*labelSize/100,revealAll=labelDensity==='all'||Boolean(route.length)||relative>=(exploring?.9:1.7),adaptive=!revealAll;
    const priority=new Set((view?.nodes||[]).slice().sort((a,b)=>
      Number(b.id===focusRoot||b.id===selected)-Number(a.id===focusRoot||a.id===selected)||
      (degree.get(b.id)||0)-(degree.get(a.id)||0)).slice(0,Math.max(8,Math.floor(12*relative))).map(n=>n.id));
    let edgeCount=0;
    cy.batch(()=>{
      cy.nodes().forEach(n=>{
        const raw=byId.get(n.id());if(!raw)return;
        const d=degree.get(n.id())||0,g=group(raw);
        const tint=color(raw);
        const base=nodeMode==='degree'?Math.min(14,4.5+Math.sqrt(d)*1.3):7;
        const display=!showLabels?'':route.length?(route.includes(raw.id)?raw.name:''):
          exploring?(!adaptive||priority.has(raw.id)||raw.id===focusRoot||raw.id===selected?raw.name:''):
          (labelMode!=='none'&&(revealAll||labelMode==='all'||((stats.zoom>=90&&d>=15)||n.id()===selected))?raw.name:'');
        n.data({diameter:base*nodeSize*(route.includes(n.id())?1.7:1),tint,display,labelTint:nodeLabelColor(tint)});
        n.style('display',hidden.includes(g)&&n.id()!==neighborhoodRoot&&!route.includes(n.id())?'none':'element');
      });
      cy.edges().forEach(e=>{
        const type=String(e.data('type'));
        const tint=linkMode==='type'?(linkPalette[type]||'#7472a5'):
          linkMode==='evidence'?(e.data('evidence')==='Reviewed'||e.data('evidence')==='Verified'?'#69a596':'#626d7e'):'#758196';
        const weight=linkWidth==='degree'?Math.min(3, .7+Math.log2(1+(degree.get(e.source().id())||0))/3):1;
        const eligible=!adaptive||(relative>=1.15&&(e.source().id()===focusRoot||e.target().id()===focusRoot)&&edgeCount<Math.max(4,Math.floor(7*relative)));
        const display=(exploring||revealAll)&&showEdgeLabels&&(!route.length||e.data('onRoute')===1)&&eligible;
        if(display)edgeCount++;
        e.data({tint,lineWidth:Math.max(exploring?1.5:.2,weight*linkSize),
          edgeDisplay:display?relationshipLabel(type.replaceAll('_',' ')):''});
      });
    });
    const styles=cy.style();
    styles.selector('node').style({'font-size':12*scale/zoom,'text-margin-y':6*scale/zoom,'text-max-width':(110*scale/zoom)+'px'} as cytoscape.Css.Node);
    styles.selector('edge').style({'font-size':10*scale/zoom,'text-margin-y':-11*scale/zoom,'arrow-scale':exploring?Math.max(.7,arrow/100):arrow/100,'target-arrow-shape':arrow>0||exploring?'triangle':'none',
      'curve-style':arrow>0||exploring?'bezier':'haystack'} as cytoscape.Css.Edge);
    styles.selector('edge[onRoute = 1][routeReverse = 1]').style({'source-arrow-shape':'triangle',
      'source-arrow-color':routeColor,'target-arrow-shape':'none'} as cytoscape.Css.Edge).update();
  },[view,degree,byId,nodeSize,nodeMode,labelMode,linkMode,linkWidth,linkSize,arrow,hidden,selected,dimension,exploring,showLabels,stats.zoom,neighborhoodRoot,showEdgeLabels,route,labelDensity,labelSize,focusRoot]);
  function play(){
    const cy=cyRef.current;if(!cy)return;
    if(running){stopRef.current?.();setRunning(false);return}
    setRunning(true);
    stopRef.current=forceLayout(cy,true,()=>setRunning(false));
  }
  function focusNode(id:string){showNeighborhood(id)}
  function inspectNode(id:string){setSelected(id);setInfoOpen(true)}
  useEffect(()=>{
    if(!focusRequest||!data)return;
    if(focusRequest.route?.length&&focusRequest.context&&focusRequest.context!=='all')setContext(focusRequest.context);
    setNeighborhoodRoot(focusRequest.id);
    setScope('all');setHistory([]);setForward([]);
    setRoute(focusRequest.route||[]);setRouteClaimIds(focusRequest.claimIds||[]);setRouteIndex(0);setPlayingRoute(false);
    setSelected(focusRequest.id);
    setInfoOpen(!focusRequest.route?.length);
  },[focusRequest,data]);
  function showNeighborhood(id:string){
    if(!id)return;
    setRoute([]);setRouteClaimIds([]);setPlayingRoute(false);
    if(neighborhoodRoot!==id){setHistory(h=>[...h,neighborhoodRoot]);setForward([])}
    setNeighborhoodRoot(id);setSelected(id);setInfoOpen(true);setDirection('all');setRelationFilter('all');
    setHover('');setEdgeHover('');
  }
  function restoreFocus(id:string){
    setRoute([]);setRouteClaimIds([]);setPlayingRoute(false);setNeighborhoodRoot(id);setSelected(id);setInfoOpen(Boolean(id));
    setDirection('all');setRelationFilter('all');
  }
  function goBack(){
    if(!history.length)return;
    const prev=history[history.length-1];
    setHistory(h=>h.slice(0,-1));setForward(f=>[...f,neighborhoodRoot]);restoreFocus(prev);
  }
  function goForward(){
    if(!forward.length)return;
    const next=forward[forward.length-1];
    setForward(f=>f.slice(0,-1));setHistory(h=>[...h,neighborhoodRoot]);restoreFocus(next);
  }
  function fullGraph(){
    if(neighborhoodRoot){setHistory(h=>[...h,neighborhoodRoot]);setForward([])}
    restoreFocus('');setDepth(1);
  }
  function changeContext(next:GraphContext){
    fullGraph();setSelected('');setInfoOpen(false);setContext(next);setHover('');setEdgeHover('');
  }
  function togglePin(id:string){if(id)setPins(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id])}
  function routeStep(index:number){
    if(index<0||index>=route.length)return;
    setRouteIndex(index);setNeighborhoodRoot(route[index]);setSelected(route[index]);setInfoOpen(false);
  }
  useEffect(()=>{
    if(!playingRoute||route.length<2)return;
    const timer=setTimeout(()=>{
      const next=routeIndex>=route.length-1?(loopRoute?0:-1):routeIndex+1;
      if(next<0){setPlayingRoute(false);return}
      setRouteIndex(next);setNeighborhoodRoot(route[next]);
      setSelected(route[next]);setInfoOpen(false);
    },3400);
    return()=>clearTimeout(timer);
  },[playingRoute,route,routeIndex,loopRoute]);
  const readOverview=useCallback(():OverviewFrame|null=>{
    if(dimension==='3d')return spatialRef.current?.overview()||null;
    const cy=cyRef.current;if(!cy)return null;
    const zoom=cy.zoom()||1,pan=cy.pan(),points=new Map<string,{x:number;y:number}>();
    cy.nodes().forEach(n=>{const p=n.position();points.set(n.id(),{x:p.x,y:-p.y})});
    return {points,target:{x:(cy.width()/2-pan.x)/zoom,y:-(cy.height()/2-pan.y)/zoom},
      halfWidth:cy.width()/zoom/2,halfHeight:cy.height()/zoom/2};
  },[dimension]);
  const panOverview=useCallback((dx:number,dy:number)=>{
    if(dimension==='3d'){spatialRef.current?.panOverview(dx,dy);return}
    const cy=cyRef.current;if(cy)cy.panBy({x:-dx*cy.zoom(),y:dy*cy.zoom()});
  },[dimension]);
  const gestureHover=useRef<HTMLButtonElement|null>(null);
  function gestureAction(action:GestureAction):string|undefined {
    const controlAt=(x:number,y:number):HTMLButtonElement|null=>{
      const rect=canvasRef.current?.getBoundingClientRect();
      if(!rect)return null;
      const hit=document.elementFromPoint(rect.left+x*rect.width,rect.top+y*rect.height);
      const button=hit?.closest<HTMLButtonElement>('[data-gesture-controls] button');
      return button&&!button.disabled?button:null;
    };
    const setGestureHover=(button:HTMLButtonElement|null)=>{
      if(gestureHover.current===button)return;
      gestureHover.current?.removeAttribute('data-gesture-hover');
      gestureHover.current=button;
      button?.setAttribute('data-gesture-hover','true');
    };
    const pick=(x:number,y:number):string|null=>{
      const rect=canvasRef.current?.getBoundingClientRect();
      if(!rect)return null;
      const hit=document.elementFromPoint(rect.left+x*rect.width,rect.top+y*rect.height);
      if(!hit?.closest('.universeCy'))return null;
      if(dimension==='3d')return spatialRef.current?.pickAt(x,y)||null;
      const cy=cyRef.current;if(!cy)return null;
      let best=26,id:string|null=null;
      cy.nodes().forEach(n=>{const p=n.renderedPosition(),d=Math.hypot(p.x-x*cy.width(),p.y-y*cy.height());
        if(d<best){best=d;id=n.id()}});
      return id;
    };
    if(action.kind==='pointer'){
      const button=controlAt(action.x,action.y);setGestureHover(button);
      if(button)return button.getAttribute('aria-label')||button.title||button.textContent?.trim()||undefined;
      const id=pick(action.x,action.y);return id?byId.get(id)?.name:undefined;
    }
    if(action.kind==='focus'){
      const button=controlAt(action.x,action.y);setGestureHover(null);
      if(button){button.click();return}
      const id=pick(action.x,action.y);if(id)showNeighborhood(id);return;
    }
    setGestureHover(null);
    if(action.kind==='orbit'||action.kind==='pan'){
      if(dimension==='3d'){
        if(action.kind==='orbit')spatialRef.current?.orbit(action.dx,action.dy);
        else spatialRef.current?.pan(action.dx,action.dy);
      }else {const cy=cyRef.current;if(cy)cy.panBy({x:action.dx*cy.width(),y:action.dy*cy.height()})}
    }
    if(action.kind==='rotate'&&dimension==='3d'){spatialRef.current?.orbit(action.amount/(2*Math.PI),0)}
    if(action.kind==='zoom'){
      if(dimension==='3d')spatialRef.current?.zoom(action.factor,0);
      else {const cy=cyRef.current;if(cy)cy.zoom({level:Math.max(.08,Math.min(5,cy.zoom()*action.factor)),
        renderedPosition:{x:cy.width()/2,y:cy.height()/2}})}
    }
  }
  function zoom(f:number){if(dimension==='3d'){spatialRef.current?.zoom(f);return}const cy=cyRef.current;if(cy)cy.animate({zoom:{level:Math.max(.08,Math.min(5,cy.zoom()*f)),renderedPosition:{x:cy.width()/2,y:cy.height()/2}},duration:150})}
  const routeNextPositions=useMemo(()=>route.slice(routeIndex+1).filter(id=>illustrationNodes.get(id)?.label==='Position'),[route,routeIndex,illustrationNodes]);
  const routeNode=illustrationNodes.get(route[routeIndex]);
  const matches=search.trim()?(contextData?.nodes||[]).filter(n=>n.name.toLowerCase().includes(search.toLowerCase())).slice(0,8):[];
  const neighbors=useMemo(()=>{
    const seen=new Set<string>();
    return selected?(view?.edges||[]).filter(e=>{
      if(e.source!==selected&&e.target!==selected)return false;
      const key=[e.source,e.target,e.type].join('|');
      if(seen.has(key))return false;seen.add(key);return true;
    }):[];
  },[view,selected]);
  const spatialStyles=useMemo(()=>{
    const colors=new Map<string,string>(),nodeGroups=new Map<string,string>();
    for(const n of view?.nodes||[]){
      const g=group(n);nodeGroups.set(n.id,g);
      colors.set(n.id,color(n));
    }
    return {colors,nodeGroups,hidden:new Set(hidden)};
  },[view,hidden]);
  useEffect(()=>{
    if(dimension!=='3d'||!view)return;
    const adj=new Map<string,string[]>();
    view.nodes.forEach(n=>adj.set(n.id,[]));
    view.edges.forEach(e=>{adj.get(e.source)?.push(e.target);adj.get(e.target)?.push(e.source)});
    const seen=new Set<string>();let components=0,isolated=0;
    for(const [id,links] of adj){
      if(!links.length)isolated++;
      if(seen.has(id))continue;
      components++;const q=[id];seen.add(id);
      while(q.length){for(const n of adj.get(q.pop()!)||[])if(!seen.has(n)){seen.add(n);q.push(n)}}
    }
    setStats({components,isolated,zoom:100});
  },[view,dimension]);
  const hoverNode=byId.get(hover);
  const hoverPreview=useMemo(()=>{
    if(!hover)return [];
    const ids=new Set<string>();
    for(const e of view?.edges||[]){if(e.source===hover)ids.add(e.target);if(e.target===hover)ids.add(e.source)}
    return [...ids].map(id=>byId.get(id)?.name).filter((x):x is string=>Boolean(x)).slice(0,3);
  },[hover,view,byId]);
  useEffect(()=>{
    if(toolsOpen)return;
    const key=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable=true]'))return;
      if(e.key.toLowerCase()==='f'&&(selected||hover)){e.preventDefault();showNeighborhood(hover||selected)}
      else if(e.key==='Escape'){e.preventDefault();if(pinsOpen)setPinsOpen(false);else if(history.length)goBack();else if(neighborhoodRoot)fullGraph();else setInfoOpen(false)}
      else if(e.code==='Space'&&route.length>1){e.preventDefault();if(routeIndex===route.length-1)routeStep(0);setPlayingRoute(v=>!v)}
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  const relationTypes=[...new Set(neighbors.map(e=>e.type))].sort();
  const filteredNeighbors=neighbors.filter(e=>(direction==='all'||(direction==='out'?e.source===selected:e.target===selected))&&(relationFilter==='all'||e.type===relationFilter));
  return <div className="universe">
    <aside className={'universePanel '+(!panel?'panelClosed':'')}>
      <div className="universeBrand"><span className="ggMark">GG</span><strong>Grappling Graph</strong>
        <button className="panelClose" onClick={()=>setPanel(false)} aria-label="Close controls"><Icon name="close" size={17}/></button></div>
      <div className="universeTabs">{(['general','info','analysis'] as Tab[]).map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}</div>
      <div className="universePanelScroll">
        
        {tab==='general'&&<>
          <label className="uField">View<select value={dimension} onChange={e=>{setDimension(e.target.value as '3d'|'2d');setRunning(false)}}>
            <option value="3d">3D spatial</option><option value="2d">2D graph</option></select></label>
          <label className="uCheck"><input type="checkbox" checked={showLabels} onChange={e=>setShowLabels(e.target.checked)}/> Node labels</label>
          <label className="uCheck"><input type="checkbox" checked={showEdgeLabels} onChange={e=>setShowEdgeLabels(e.target.checked)}/> Edge labels</label>
          <label className="uField">Label size <b>{labelSize}%</b><input type="range" min="10" max="180" step="5" value={labelSize} onChange={e=>setLabelSize(Number(e.target.value))}/></label>
          <button onClick={()=>setLabelSize(65)}>Reset label size</button>
          <label className="uField">Label density<select value={labelDensity} onChange={e=>setLabelDensity(e.target.value as 'adaptive'|'all')}>
            <option value="adaptive">Adaptive</option><option value="all">All labels</option></select></label>
          <label className="uField">Training context<select value={context} onChange={e=>changeContext(e.target.value as GraphContext)}>
            <option value="gi">Gi</option><option value="nogi">No-Gi</option></select></label>
          {context!=='all'&&<><label className="uCheck"><input type="checkbox" checked={includeUnclassified}
            onChange={e=>{changeContext(context);setIncludeUnclassified(e.target.checked)}}/> Include unclassified</label>
            <p className="exploreHelp">Shared techniques remain visible. Unclassified includes unknown and context-dependent entries.</p></>}
          <label className="uField">Graph scope<select value={scope} onChange={e=>{fullGraph();setScope(e.target.value as 'grappling'|'all');setHover('')}}>
            <option value="all">Complete network</option><option value="grappling">Tactical links only</option></select></label>
          <label className="uField searchU">Find a node<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search graph…"/></label>
          {search&&<div className="uMatches">{matches.length?matches.map(n=><button key={n.id} onClick={()=>{if(dimension==='3d'||!byId.has(n.id))showNeighborhood(n.id);else focusNode(n.id);setSearch('')}}>{n.name}</button>):<span>No matches</span>}</div>}
          <details open><summary>Node appearance</summary>
            <label className="uField">Node size by<select value={nodeMode} onChange={e=>setNodeMode(e.target.value)}><option value="degree">Connection count</option><option value="uniform">Uniform</option></select></label>
            <label className="uField">{dimension==='3d'?'Hover labels':'Node label by'}<select value={labelMode} onChange={e=>setLabelMode(e.target.value)}><option value="key">{dimension==='3d'?'Show on hover':'Key nodes'}</option>{dimension==='2d'&&<option value="all">Name</option>}<option value="none">Hidden</option></select></label>
            <label className="uField">Node scale <b>{nodeSize.toFixed(1)}</b><input type="range" min=".4" max="2.5" step=".1" value={nodeSize} onChange={e=>setNodeSize(+e.target.value)}/></label>
          </details>
          <details open><summary>Link appearance</summary>
            <p className="exploreHelp">Result edges · Solid = direct or unspecified, dashed = follow-up, dotted = inferred or explicitly unverified. Highlighted routes use a solid line.</p>
            <label className="uField">Link width by<select value={linkWidth} onChange={e=>setLinkWidth(e.target.value)}><option value="default">Default</option><option value="degree">Connection count</option></select></label>
            <label className="uField">Link color by<select value={linkMode} onChange={e=>setLinkMode(e.target.value)}><option value="type">Relationship type</option><option value="evidence">Evidence status</option><option value="uniform">Default</option></select></label>
            <label className="uField">Link scale <b>{linkSize.toFixed(1)}</b><input type="range" min=".2" max="3" step=".1" value={linkSize} onChange={e=>setLinkSize(+e.target.value)}/></label>
            <label className="uField">Arrow scale <b>{arrow}%</b><input type="range" min="0" max="150" step="10" value={arrow} onChange={e=>setArrow(+e.target.value)}/></label>
          </details>
          <details><summary>Navigation shortcuts</summary>
            <p className="exploreHelp">Click to inspect. Double-click or press F to focus. Scroll to zoom. Drag to orbit in 3D. Shift-drag to pan. Esc goes back. Space pauses or plays a route.</p>
          </details>
          <details><summary>Relationship filters</summary>
            {relationshipGroups.map(g=><label className="uCheck" key={g}><input type="checkbox" checked={enabledGroups.includes(g)}
              onChange={e=>setEnabledGroups(v=>e.target.checked?[...v,g]:v.filter(x=>x!==g))}/>{g}</label>)}
            <button onClick={()=>setEnabledGroups([...relationshipGroups])}>Show all relationships</button>
          </details>
          <details><summary>Visible categories</summary>{Object.entries(palette).map(([g,c])=><label className="uCheck" key={g}><input type="checkbox" checked={!hidden.includes(g)} onChange={e=>setHidden(h=>e.target.checked?h.filter(x=>x!==g):[...h,g])}/><i style={{background:c}}/>{g}</label>)}</details>
        </>}
        {tab==='info'&&<div className="uInfo"><h3>{node?.name||'Select a node'}</h3><p>{node?.description||'Click a node to inspect its details and connections.'}</p>
          {node&&<><p>{node.label} · {node.category}</p><p>{node.applicability||'Unknown'} · {node.verification_status||'Unknown'}</p>
          {node.source_url&&<a href={node.source_url} target="_blank" rel="noreferrer">View source ↗</a>}
          <button onClick={()=>showNeighborhood(node.id)}>Open neighborhood</button></>}</div>}
        {tab==='analysis'&&<div className="uInfo"><h3>Graph analysis</h3><p>{view?.nodes.length||0} visible nodes</p><p>{view?.edges.length||0} visible links</p>
          <p>{stats.components} connected components</p><p>{stats.isolated} isolated nodes</p>
          <p>Components reflect stored relationships. Separate clusters remain separate until a supported relationship is added.</p>
          {Object.entries(counts).map(([g,n])=><p key={g}><i style={{background:palette[g]}}/> {g} · {n}</p>)}</div>}
      </div>
    </aside>
    <main className="universeCanvas" ref={canvasRef}>
      {dimension==='2d'?<div ref={container} className="universeCy" aria-label="Whole knowledge graph"/>:
        <div className="universeCy">{view&&<SpatialBoundary onFailure={()=>{setDimension('2d');setSpatialNotice(true)}}><SpatialGraph nodes={view.nodes} edges={view.edges} root={focusRoot}
          selected={selected} {...spatialStyles} degrees={degree} nodeScale={nodeSize} linkScale={linkSize}
          nodeMode={nodeMode} labelMode={labelMode} showLabels={showLabels} showEdgeLabels={showEdgeLabels} labelDensity={labelDensity} labelSize={labelSize} labelInset={node&&infoOpen&&!toolsOpen?290:0} linkMode={linkMode} linkWidth={linkWidth} arrow={arrow} layoutMode={layoutMode} apiRef={spatialRef}
          onSelect={inspectNode} onFocus={showNeighborhood} onHover={id=>setHover(labelMode==='none'&&!exploring?'':id)} onEdgeHover={setEdgeHover}
          routeIds={route} routeClaimIds={routeClaimIds} linkColors={linkPalette}/></SpatialBoundary>}</div>}
      <div className="graphNav" aria-label="Workspace tools" data-gesture-controls>
        {nav.map(([id,label])=><button key={id} className={currentTool===id?'active':''}
          onClick={()=>onNavigate(id)}><Icon name={id} size={15}/>{label}</button>)}
      </div>
      <div className="uTop" ref={toolbarRef} data-gesture-controls><div className="uTopLeft">{!panel&&<button onClick={()=>setPanel(true)}><Icon name="sliders" size={16}/> Controls</button>}
        <span className="uTitle">Knowledge universe</span>
        {!toolsOpen&&<button aria-pressed={gestureOpen} onClick={()=>setGestureOpen(v=>!v)}>Hand gestures</button>}
        <button onClick={goBack} disabled={!history.length} aria-label="Go back" title="Back (Esc)">←</button>
        <button onClick={goForward} disabled={!forward.length} aria-label="Go forward" title="Forward">→</button>
        {neighborhoodRoot?<button onClick={fullGraph}>Full graph</button>:
          <button onClick={()=>showNeighborhood(selected||'POS-CLOSED-GUARD')}>Explore node</button>}
        <button onClick={()=>setPinsOpen(v=>!v)} aria-expanded={pinsOpen}>Pins · {pins.length}</button>
        <button onClick={()=>setOverview(v=>!v)} aria-expanded={overview}>Map</button>
        <button onClick={()=>{setDimension(dimension==='3d'?'2d':'3d');setRunning(false)}}>{dimension==='3d'?'3D':'2D'} ⇄</button></div>
        <div className="uStats"><span title={`${view?.nodes.length||0} visible of ${data?.total_nodes||0} database nodes`}><b>{view?.nodes.length.toLocaleString()||0}</b> Nodes</span><span title={`${data?.edges.length||0} loaded database links`}><b>{view?.edges.length.toLocaleString()||0}</b> Links</span>
          {dimension==='3d'?<><span className="spatialActive">Orbit</span>
            <span role="group" aria-label="Graph layout">
              <button className={layoutMode==='original'?'spatialActive':''} aria-pressed={layoutMode==='original'} onClick={()=>setLayoutMode('original')}>Original view</button>
              <button className={layoutMode==='fixed'?'spatialActive':''} aria-pressed={layoutMode==='fixed'} onClick={()=>setLayoutMode('fixed')}>Fixed view</button>
            </span>
            </>:
            <button onClick={play}><Icon name={running?'minus':'route'} size={15}/>{running?'Pause':'Play layout'}</button>}</div>
      </div>
      {pinsOpen&&<aside className="explorePins">
        <header> pinned nodes <button onClick={()=>setPinsOpen(false)} aria-label="Close pins">×</button></header>
        {pins.length?pins.map(id=><div key={id}><button onClick={()=>{showNeighborhood(id);setPinsOpen(false)}}>{data?.nodes.find(n=>n.id===id)?.name||id}</button>
          <button onClick={()=>togglePin(id)} aria-label="Unpin node">×</button></div>):<p>Pin nodes from the inspector to keep them nearby.</p>}
      </aside>}
      {overview&&contextData&&<GraphOverview nodes={contextData.nodes} edges={contextData.edges} focus={selected||neighborhoodRoot} pins={pins} route={route} readFrame={readOverview} panBy={panOverview} onFocus={showNeighborhood}/>}
      {route.length>0&&!toolsOpen&&<div className="spatialRoute">
        <b>Route · {routeIndex+1} / {route.length}</b>
        <div><button disabled={routeIndex===0} onClick={()=>{setPlayingRoute(false);routeStep(routeIndex-1)}}>Previous</button>
          <button onClick={()=>{if(routeIndex===route.length-1)routeStep(0);setPlayingRoute(!playingRoute)}}>{playingRoute?'Pause':'Play'}</button>
          <button disabled={routeIndex===route.length-1} onClick={()=>{setPlayingRoute(false);routeStep(routeIndex+1)}}>Next</button></div>
        <select aria-label="Route step" value={routeIndex} onChange={e=>{setPlayingRoute(false);routeStep(+e.target.value)}}>
          {route.map((id,i)=><option key={i} value={i}>{i+1} · {illustrationNodes.get(id)?.name||id}</option>)}</select>
        <label className="routeLoopToggle"><input type="checkbox" checked={loopRoute} onChange={e=>setLoopRoute(e.target.checked)}/> Loop route</label>
        {routeNode&&data&&<><div className="routeCurrentNode">{routeNode.name}</div>
          <NodeIllustration node={routeNode} edges={data.edges} nodes={illustrationNodes} nextPositions={routeNextPositions} gi={context==='gi'}/></>}
      </div>}
      {neighborhoodRoot&&!route.length&&<div className="spatialContext" style={route.length?{top:215}:undefined}>
        <b>{data?.nodes.find(n=>n.id===neighborhoodRoot)?.name||neighborhoodRoot}</b>
        <span>{neighbors.length} relationship types / claims</span>
        <label>Radius <select value={depth} onChange={e=>setDepth(+e.target.value as 1|2)}>
          <option value={1}>Direct neighbors</option><option value={2}>2 hops (up to 150 extra)</option></select></label>
        <details><summary>Connections</summary>{relationshipGroups.map(g=><label className="uCheck" key={g}>
          <input type="checkbox" checked={enabledGroups.includes(g)} onChange={e=>setEnabledGroups(v=>e.target.checked?[...v,g]:v.filter(x=>x!==g))}/>{g}</label>)}</details>
      </div>}
      {dimension==='3d'&&<div className="spatialHint">Drag to orbit · Shift-drag to pan · Scroll to zoom · Double-click to focus</div>}
      {spatialNotice&&<div className="spatialNotice">3D could not start. Showing the 2D graph. <button onClick={()=>setSpatialNotice(false)}>Dismiss</button></div>}
      {(!data||error)&&<div className="uLoading">{error||'Loading graph…'}</div>}
      {data?.truncated&&<div className="uTruncated">Showing {data.nodes.length} of {data.total_nodes} nodes or a limited set of links.
        {cap<5000&&<button onClick={()=>setCap(Math.min(5000,cap*2))}>Load more</button>}</div>}
      <div className="uLegend"><button className="legendToggle" onClick={()=>setLegendOpen(!legendOpen)}>{legendOpen?'Hide legend':'Legend'}</button>
        {legendOpen&&Object.entries(palette).filter(([g])=>counts[g]).map(([g,c])=><button key={g} className={hidden.includes(g)?'off':''}
        onClick={()=>setHidden(h=>h.includes(g)?h.filter(x=>x!==g):[...h,g])}><i style={{background:c}}/>{g}</button>)}</div>
      <div className="uZoom"><button title="Zoom in" onClick={()=>zoom(1.3)}>+</button><button title="Zoom out" onClick={()=>zoom(.77)}>−</button>
        <button title="Fit graph" onClick={()=>dimension==='3d'?spatialRef.current?.fit():cyRef.current?.fit(undefined,48)}><Icon name="fit" size={17}/></button><span>{dimension==='3d'?'3D':stats.zoom+'%'}</span></div>
      {(hoverNode||edgeHover)&&<div className="explorePreview" aria-live="off">
        {hoverNode?<><span>{hoverNode.label}</span><div>{hoverNode.name}</div>
          <small>{degree.get(hoverNode.id)||0} connections{hoverPreview.length?' · '+hoverPreview.join(', '):''}</small></>:
          <><span>Relationship</span><div>{edgeHover}</div></>}
      </div>}
      {node&&infoOpen&&!toolsOpen&&<aside className="uInspector"><div className="uInspectorHead"><span>{node.label}</span><button onClick={()=>setInfoOpen(false)} aria-label="Close inspector"><Icon name="close" size={16}/></button></div>
        <h2>{node.name}</h2>{data&&<NodeIllustration node={node} edges={data.edges} nodes={illustrationNodes} gi={context==='gi'}/>}<p>{node.description||node.category||'Graph entity'}</p><p>{degree.get(node.id)||0} connections</p>
        {node.source_url&&<a href={node.source_url} target="_blank" rel="noreferrer">Source ↗</a>}
        <button onClick={()=>showNeighborhood(node.id)}>Open neighborhood</button>
        <button onClick={()=>togglePin(node.id)}>{pins.includes(node.id)?'Unpin node':'Pin node'}</button>
        <button onClick={()=>onTool('route',node.id)}>Find path</button>
        {node.label==='Position'&&<button onClick={()=>onTool('tree',node.id)}>Decision tree</button>}
        {node.label==='Technique'&&<button onClick={()=>onTool('activity',node.id)}>Record proficiency</button>}
        <button onClick={()=>onTool('book',node.id)}>Library</button>
        {data&&node.label==='Technique'&&data.edges.some(e=>e.source===node.id&&e.type==='RESULTS_IN'&&byId.get(e.target)?.label==='Position')&&
          <div className="uNeighborFilters"><b>Resulting positions</b>
            {data.edges.filter(e=>e.source===node.id&&e.type==='RESULTS_IN'&&byId.get(e.target)?.label==='Position').map(e=>
              <div className="record" key={edgeKey(e)}><button onClick={()=>focusNode(e.target)}>{byId.get(e.target)?.name}</button>
                <small>{e.props.outcome_stage==='follow_up'?'Follow-up':e.props.outcome_stage==='direct'?'Direct landing':'Stage unspecified'} · {String(e.props.verification_status||'Unknown')}</small>
                {e.props.condition&&<p>{String(e.props.condition)}</p>}
                {e.props.source_url&&<a href={String(e.props.source_url)} target="_blank" rel="noreferrer">Reference ↗</a>}
              </div>)}
          </div>}
        {data&&node.label==='OpponentReaction'&&<div className="uNeighborFilters"><b>Conditional response branches</b>
          {data.edges.filter(e=>e.source===node.id&&e.type==='RESPONDED_TO_BY').map(e=><div className="record" key={edgeKey(e)}>
            <button onClick={()=>focusNode(e.target)}>{byId.get(e.target)?.name||e.target}</button>
            {e.props.trigger_technique_id&&<small>After {byId.get(String(e.props.trigger_technique_id))?.name||String(e.props.trigger_technique_id)}</small>}
            {e.props.condition&&<p>{String(e.props.condition)}</p>}
            {e.props.source_url&&<a href={String(e.props.source_url)} target="_blank" rel="noreferrer">Reference ↗</a>}
          </div>)}
          {!data.edges.some(e=>e.source===node.id&&e.type==='RESPONDED_TO_BY')&&<small>No documented response branches in this view.</small>}
        </div>}
        {data&&node.label==='Technique'&&data.edges.some(e=>e.source===node.id&&e.type==='DOCUMENTED_BY'&&byId.get(e.target)?.source_url)&&
          <div className="uNeighborFilters"><b>References</b>
            {[...new Set(data.edges.filter(e=>e.source===node.id&&e.type==='DOCUMENTED_BY').map(e=>e.target))].map(id=>{
              const source=byId.get(id);return source?.source_url?<div className="record" key={id}>
                <a href={source.source_url} target="_blank" rel="noreferrer">{source.name} ↗</a>
              </div>:null;
            })}
          </div>}
        <div className="uNeighborFilters"><b>Connected nodes</b>
          <select aria-label="Connection direction" value={direction} onChange={e=>setDirection(e.target.value as 'all'|'out'|'in')}>
            <option value="all">All directions</option><option value="out">Outgoing</option><option value="in">Incoming</option></select>
          <select aria-label="Relationship type" value={relationFilter} onChange={e=>setRelationFilter(e.target.value)}>
            <option value="all">All relationships</option>{relationTypes.map(t=><option key={t} value={t}>{t.replaceAll('_',' ')}</option>)}</select>
        </div>
        <div className="uNeighbors">{filteredNeighbors.map((e,i)=>{const other=byId.get(e.source===selected?e.target:e.source);return other?<button key={i} onClick={()=>focusNode(other.id)}><i style={{background:palette[group(other)]}}/>{other.name}<small>{e.source===selected?'→':'←'} {e.type.replaceAll('_',' ')}{e.props.via_technique?' · via '+(byId.get(String(e.props.via_technique))?.name||String(e.props.via_technique)):''}{e.props.inferred===true?' · inferred':''}</small></button>:null})}</div>
      </aside>}
      {node&&!infoOpen&&!toolsOpen&&<button className="uReopen" onClick={()=>setInfoOpen(true)}>Inspect {node.name}</button>}
      {gestureOpen&&!toolsOpen&&<GesturePanel onAction={gestureAction} onClose={()=>setGestureOpen(false)} canvasRef={canvasRef}/>}
    </main>
  </div>;
}
