'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import ForceGraph3D, { type ForceGraphMethods, type NodeObject } from 'react-force-graph-3d';
import { type Node, type Edge } from './lib';
import type { OverviewFrame } from './GraphOverview';
import { connectionSectors, relationshipGroups, routeEdges, routeEdgeKey, routeColor, routePositions } from './exploration';
import { edgePattern, edgeDescription, type EdgePattern } from './edgePattern';
import { edgeLabelColor, nodeLabelColor, labelVisualScale, relationshipLabel } from './graphLabelStyle';

type Point = {x:number;y:number;z:number};
type Datum = {id:string; name:string; tint:string; degree:number; ring:number; x?:number;y?:number;z?:number;fx?:number;fy?:number;fz?:number};
type Link = {source:string;target:string;type:string;tint:string;weight:number;label:string;onRoute:boolean;pattern:EdgePattern;description:string};
export type SpatialControls = {
  fit:()=>void; zoom:(factor:number,duration?:number)=>void;
  orbit:(dx:number,dy:number)=>void; pan:(dx:number,dy:number)=>void; pickAt:(x:number,y:number)=>string|null;
  overview:()=>OverviewFrame|null; panOverview:(dx:number,dy:number)=>void;
};
type Props = {
  nodes:Node[]; edges:Edge[]; root:string; selected:string;
  colors:Map<string,string>; degrees:Map<string,number>;
  hidden:Set<string>; nodeGroups:Map<string,string>;
  nodeScale:number; linkScale:number; nodeMode:string; labelMode:string; linkMode:string; linkWidth:string; arrow:number; showLabels:boolean; showEdgeLabels:boolean; labelInset:number; labelSize:number; labelDensity:'adaptive'|'all';
  layoutMode:'original'|'fixed'; apiRef:MutableRefObject<SpatialControls|null>;
  onSelect:(id:string)=>void; onFocus:(id:string)=>void; onHover:(id:string)=>void;
  onEdgeHover:(text:string)=>void; routeIds:string[]; routeClaimIds:string[]; linkColors:Record<string,string>;
};
function dimNodeColor(hex:string){
  const h=hex.replace('#','');
  if(h.length!==6)return hex;
  return 'rgba('+[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).join(',')+',0.24)';
}
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
// Perspective projection of a sphere has an elliptical silhouette away from
// the center of the screen. Projecting world-axis offsets can produce enormous
// masks near the camera, erasing otherwise visible links.
type Silhouette = {x:number;y:number;major:number;minor:number;angle:number;px:number;py:number};
function sphereSilhouette(p:{x:number;y:number}, n:Point, camera:{position:Point;fov:number},
  target:Point, size:{width:number;height:number}, radius:number):Silhouette|undefined {
  const f=Math.max(1,size.height)/(2*Math.tan((camera.fov||50)*Math.PI/360));
  const forward={x:target.x-camera.position.x,y:target.y-camera.position.y,z:target.z-camera.position.z};
  const length=Math.hypot(forward.x,forward.y,forward.z)||1;
  const depth=((n.x-camera.position.x)*forward.x+(n.y-camera.position.y)*forward.y+(n.z-camera.position.z)*forward.z)/length;
  if(depth<=0)return;
  // Avoid a singular mask when the camera is inside or very close to a node.
  const r=Math.min(radius,depth*.8),den=depth*depth-r*r;
  const dx=p.x-size.width/2,dy=p.y-size.height/2;
  const a=dx/f,b=dy/f;
  const x=size.width/2+dx*depth*depth/den,y=size.height/2+dy*depth*depth/den;
  const major=f*r*Math.sqrt(depth*depth*(1+a*a+b*b)-r*r)/den;
  const minor=f*r/Math.sqrt(den);
  if(![x,y,major,minor].every(Number.isFinite))return;
  return {x,y,major,minor,angle:Math.atan2(dy,dx),px:p.x,py:p.y};
}
function silhouetteReach(s:Silhouette, ux:number, uy:number) {
  const c=Math.cos(s.angle),v=Math.sin(s.angle);
  const ox=s.px-s.x,oy=s.py-s.y;
  const x=(ox*c+oy*v)/s.major,y=(-ox*v+oy*c)/s.minor;
  const dx=(ux*c+uy*v)/s.major,dy=(-ux*v+uy*c)/s.minor;
  const a=dx*dx+dy*dy,b=2*(x*dx+y*dy),c0=x*x+y*y-1;
  return a>0?Math.max(0,(-b+Math.sqrt(Math.max(0,b*b-4*a*c0)))/(2*a)):0;
}
function escapeHtml(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c))}
type SpatialData = {nodes:Datum[];links:Link[]};
type LabelBox = {key:string; text:string; lines:string[]; x:number;y:number;w:number;h:number; ax:number;ay:number; nodeId?:string;detail?:string;anchorRadius?:number;color:string;scale:number;kind:'node'|'edge'};
function wrapLabel(text:string,max=30){
  const lines:string[]=[];
  for(const part of text.split('\n')){
    let line='';
    for(const word of part.split(' ')){
      if(line && (line+' '+word).length>max){lines.push(line);line=word}
      else line=line?line+' '+word:word;
    }
    if(line)lines.push(line);
  }
  return lines.length?lines:[''];
}
// Project labels into the viewport and place them without covering one
// another. Any labels that cannot fit remain available in the label list.
function SpatialLabels({graph,data,root,size,inset,onSelect,onFocus,showLabels,showEdgeLabels,routeIds,zoomBase,labelDensity,labelSize,fixed}:{
  graph:MutableRefObject<ForceGraphMethods<Datum,Link>|undefined>;data:SpatialData;root:string;
  size:{width:number;height:number};inset:number;onSelect:(id:string)=>void;onFocus:(id:string)=>void;showLabels:boolean;showEdgeLabels:boolean;routeIds:string[];zoomBase:MutableRefObject<number>;labelDensity:'adaptive'|'all';labelSize:number;fixed:boolean
}){
  const [layout,setLayout]=useState<{boxes:LabelBox[];overflow:LabelBox[]}>({boxes:[],overflow:[]});
  const selectRef=useRef(onSelect);selectRef.current=onSelect;
  useEffect(()=>{
    let frame=0,last=0,signature='';
    const tick=(time:number)=>{
      if(time-last>100&&graph.current){
        last=time;
        const g=graph.current;
        const points=new Map<string,{x:number;y:number;r:number}>();
        const cam=g.camera() as unknown as {position:Point},lookAt=(g.controls() as {target:Point}).target;
        const forward={x:lookAt.x-cam.position.x,y:lookAt.y-cam.position.y,z:lookAt.z-cam.position.z};
        for(const n of data.nodes){
          if(n.x===undefined||n.y===undefined||n.z===undefined)continue;
          if((n.x-cam.position.x)*forward.x+(n.y-cam.position.y)*forward.y+(n.z-cam.position.z)*forward.z<=0)continue;
          const p=g.graph2ScreenCoords(n.x,n.y,n.z);
          const silhouette=sphereSilhouette(p,n as Point,g.camera() as unknown as {position:Point;fov:number},lookAt,size,5);
          const r=silhouette?.major??0;
          if(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(r))points.set(n.id,{x:p.x,y:p.y,r});
        }
        const camera=g.camera() as unknown as {position:Point};
        const target=(g.controls() as {target:Point}).target;
        const distance=Math.hypot(camera.position.x-target.x,camera.position.y-target.y,camera.position.z-target.z)||1;
        // Keep text in screen space for readability, while following the
        // camera's zoom relative to the fitted view.
        const zoom=zoomBase.current?zoomBase.current/distance:1;
        const scale=labelVisualScale(zoom)*labelSize/100;
        const items:LabelBox[]=[];
        const make=(key:string,text:string,ax:number,ay:number,kind:'node'|'edge',nodeId?:string,detail?:string,color=edgeLabelColor,anchorRadius?:number)=>{
          const lines=wrapLabel(text,kind==='node'?28:24);
          const charWidth=kind==='node'?6.4:5.3;
          const w=Math.max(28,Math.max(...lines.map(l=>l.length))*charWidth*scale+6);
          const h=(lines.length*(kind==='node'?15:12)+4)*scale;
          items.push({key,text,lines,ax,ay,x:ax,y:ay,w,h,kind,nodeId,detail,color,scale,anchorRadius});
        };
        const names=new Map(data.nodes.map(n=>[n.id,n.name]));
        const ordered=[...data.nodes].sort((a,b)=>
          Number(routeIds.includes(b.id)||b.id===root)-Number(routeIds.includes(a.id)||a.id===root)||b.degree-a.degree||a.id.localeCompare(b.id));
        const revealAll=labelDensity==='all'||Boolean(routeIds.length)||zoom>=(root?.9:1.7);
        const nodeBudget=revealAll?Infinity:Math.max(8,Math.floor(12*zoom));
        let nodeCount=0;
        for(const n of ordered){
          const p=points.get(n.id);
          if(!showLabels||(routeIds.length&&!routeIds.includes(n.id))||!p||p.x<0||p.x>size.width||p.y<100||p.y>size.height-48||(!root&&!revealAll&&p.r<7))continue;
          if(nodeCount>=nodeBudget&&n.id!==root)continue;
          nodeCount++;
          make('n:'+n.id,n.name,p.x,p.y,'node',n.id,undefined,nodeLabelColor(n.tint),p.r);
        }
        let edgeCount=0;
        for(const [i,l] of (showEdgeLabels&&(root||revealAll)?data.links:[]).entries()){
          if(routeIds.length&&!l.onRoute)continue;
          if(!revealAll){
            const a=typeof l.source==='object'?(l.source as unknown as Datum).id:l.source;
            const b=typeof l.target==='object'?(l.target as unknown as Datum).id:l.target;
            if(zoom<1.05||(a!==root&&b!==root)||edgeCount>=Math.max(4,Math.floor(8*zoom)))continue;
          }
          edgeCount++;
          // The force engine may replace endpoint IDs with node objects.
          const source=typeof l.source==='object'?(l.source as unknown as Datum).id:l.source;
          const target=typeof l.target==='object'?(l.target as unknown as Datum).id:l.target;
          const a=points.get(source),b=points.get(target);
          if(a&&b&&(a.x+b.x)/2>=0&&(a.x+b.x)/2<=size.width&&(a.y+b.y)/2>=100&&(a.y+b.y)/2<=size.height-48)make('e:'+i,relationshipLabel(l.label),(a.x+b.x)/2,(a.y+b.y)/2,'edge',undefined,(names.get(source)||source)+' → '+(names.get(target)||target),l.onRoute?routeColor:edgeLabelColor);
        }
        let boxes:LabelBox[]=[],overflow:LabelBox[]=[];
        if(fixed){
        // Anchor labels to their own node or edge. Camera movement only
        // projects the anchor; labels never jump between collision slots.
        const right=size.width-(size.width>700?inset+10:8),bottom=size.height-48,top=100;
        for(const item of items){
          const x=item.ax;
          const y=item.ay+(item.kind==='node'?-item.h/2-(item.anchorRadius||6)-3*scale:-12*scale);
          if(x-item.w/2<8||x+item.w/2>right||y-item.h/2<top||y+item.h/2>bottom)continue;
          boxes.push({...item,x,y});
        }
        }else{

        const right=size.width-(size.width>700?inset+10:8),bottom=size.height-48,top=100;
        const overlaps=(a:LabelBox,b:LabelBox)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+4&&Math.abs(a.y-b.y)<(a.h+b.h)/2+3;
        for(const item of items){
          let placed=false;
          const attempts=revealAll?100:18;
          for(let attempt=0;attempt<attempts;attempt++){
            const angle=attempt*2.399963;
            const radius=attempt===0?0:5+Math.sqrt(attempt)*(revealAll?10:7);
            const x=item.ax+Math.cos(angle)*radius;
            const y=item.ay+(item.kind==='node'?-item.h/2-(item.anchorRadius||6)-3*scale:-12*scale)+Math.sin(angle)*radius;
            const candidate={...item,x,y};
            if(x-item.w/2<8||x+item.w/2>right||y-item.h/2<top||y+item.h/2>bottom)continue;
            if(boxes.some(b=>overlaps(candidate,b)))continue;
            let coversNode=false;
            for(const [id,p] of points){
              if(id===item.nodeId)continue;
              const dx=Math.max(0,Math.abs(x-p.x)-item.w/2),dy=Math.max(0,Math.abs(y-p.y)-item.h/2);
              if(Math.hypot(dx,dy)<p.r+2){coversNode=true;break}
            }
            if(coversNode)continue;
            boxes.push(candidate);placed=true;break;
          }
          if(!placed)overflow.push(item);
        }
        }
        const next=JSON.stringify([boxes.map(b=>[b.key,Math.round(b.x),Math.round(b.y),Math.round(b.ax),Math.round(b.ay),b.scale]),overflow.map(b=>b.key)]);
        if(next!==signature){signature=next;setLayout({boxes,overflow})}
      }
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[graph,data,root,size.width,size.height,inset,showLabels,showEdgeLabels,routeIds,zoomBase,labelDensity,labelSize,fixed]);
  return <>
    <svg className="spatialLabels" width={size.width} height={size.height} aria-label="Graph labels">
      {layout.boxes.filter(b=>b.kind==='node'&&Math.hypot(b.x-b.ax,b.y-b.ay)>28).map(b=><line key={'line:'+b.key} x1={b.ax} y1={b.ay} x2={b.x} y2={b.y}
        stroke={b.color} strokeWidth=".7" strokeDasharray="2 4" opacity=".18"/>)}
      {layout.boxes.map(b=><g key={b.key} className={b.nodeId?'spatialNodeLabel':''}
        role={b.nodeId?'button':undefined} tabIndex={b.nodeId?0:undefined}
        onKeyDown={b.nodeId?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectRef.current(b.nodeId!)}}:undefined}
        onClick={b.nodeId?e=>{e.stopPropagation();selectRef.current(b.nodeId!)}:undefined}>
        <title>{b.detail?b.detail+' · '+b.text:b.text}</title>
        <rect x={b.x-b.w/2} y={b.y-b.h/2} width={b.w} height={b.h} fill="transparent"/>
        {b.lines.map((line,i)=><text key={i} x={b.x} y={b.y-b.h/2+2*b.scale+(i+.5)*(b.kind==='node'?15:12)*b.scale}
          dominantBaseline="middle" textAnchor="middle" fill={b.color}
          fontSize={(b.kind==='node'?12:10)*b.scale} fontFamily="system-ui, sans-serif" opacity={b.kind==='edge'?.85:1} fontWeight="400" fontStyle={b.kind==='edge'?'italic':'normal'}>{line}</text>)}
      </g>)}
    </svg>
    {layout.overflow.length>0&&<details className="spatialLabelOverflow">
      <summary>Additional labels ({layout.overflow.length})</summary>
      <div>{layout.overflow.map(b=>b.nodeId?
        <button key={b.key} onClick={()=>selectRef.current(b.nodeId!)}>{b.text}</button>:
        <span key={b.key}>{b.detail?b.detail+' · ':''}{b.text}</span>)}</div>
    </details>}
  </>;
}
// Draw links in screen space so they remain visible even when the WebGL
// renderer omits thin cylinders or fails to update their geometry.
function SpatialConnections({graph,data,size,root,nodeMode,nodeScale,linkScale,arrow,onEdgeHover,routeIds}:{
  graph:MutableRefObject<ForceGraphMethods<Datum,Link>|undefined>;data:SpatialData;
  size:{width:number;height:number};root:string;nodeMode:string;nodeScale:number;linkScale:number;arrow:number;
  onEdgeHover:(text:string)=>void;routeIds:string[]
}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const segments=useRef<{x1:number;y1:number;x2:number;y2:number;text:string}[]>([]);
  useEffect(()=>{
    const host=canvas.current?.parentElement;if(!host)return;
    let previous='',last=0;
    const move=(event:PointerEvent)=>{
      const now=performance.now();if(now-last<45)return;last=now;
      const rect=host.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
      let best=6,text='';
      for(const s of segments.current){
        const dx=s.x2-s.x1,dy=s.y2-s.y1,d=dx*dx+dy*dy;
        const t=d?Math.max(0,Math.min(1,((x-s.x1)*dx+(y-s.y1)*dy)/d)):0;
        const distance=Math.hypot(x-s.x1-t*dx,y-s.y1-t*dy);
        if(distance<best){best=distance;text=s.text}
      }
      if(text!==previous){previous=text;onEdgeHover(text)}
    };
    const leave=()=>{previous='';onEdgeHover('')};
    host.addEventListener('pointermove',move);host.addEventListener('pointerleave',leave);
    return()=>{host.removeEventListener('pointermove',move);host.removeEventListener('pointerleave',leave);onEdgeHover('')};
  },[onEdgeHover]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ctx=el.getContext('2d');if(!ctx)return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    el.width=Math.round(size.width*ratio);el.height=Math.round(size.height*ratio);
    const radius=(n:Datum)=>3*Math.cbrt((n.id===root?12:nodeMode==='degree'?Math.min(8,1.2+Math.sqrt(n.degree)*.45):2)*nodeScale*(routeIds.includes(n.id)?5:1));
    const names=new Map(data.nodes.map(n=>[n.id,n.name]));
    const routeNodes=new Set(routeIds);
    let frame=0,last=0;
    const draw=(time:number)=>{
      if(time-last>(root?30:45)&&graph.current){
        last=time;
        const g=graph.current;
        ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,size.width,size.height);
        const points=new Map<string,{x:number;y:number;r:number;shape:Silhouette}>();
        const cam=g.camera() as unknown as {position:Point};
        const target=(g.controls() as {target:Point}).target;
        const forward={x:target.x-cam.position.x,y:target.y-cam.position.y,z:target.z-cam.position.z};
        for(const n of data.nodes){
          if(n.x===undefined||n.y===undefined||n.z===undefined)continue;
          if((n.x-cam.position.x)*forward.x+(n.y-cam.position.y)*forward.y+(n.z-cam.position.z)*forward.z<=0)continue;
          const p=g.graph2ScreenCoords(n.x,n.y,n.z),r=radius(n);
          const shape=sphereSilhouette(p,n as Point,cam as {position:Point;fov:number},target,size,r);
          if(shape&&Number.isFinite(p.x)&&Number.isFinite(p.y))points.set(n.id,{x:p.x,y:p.y,r:Math.max(1,shape.major),shape});
        }
        const hits:typeof segments.current=[];
        ctx.lineCap='round';
        const ordered=routeIds.length?[...data.links].sort((a,b)=>Number(a.onRoute)-Number(b.onRoute)):data.links;
        for(const l of ordered){
          const source=typeof l.source==='object'?(l.source as unknown as Datum).id:l.source;
          const target=typeof l.target==='object'?(l.target as unknown as Datum).id:l.target;
          const a=points.get(source),b=points.get(target);if(!a||!b)continue;
          const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.1)continue;
          const ux=dx/d,uy=dy/d;
          const ar=Math.min(d*.49,silhouetteReach(a.shape,ux,uy));
          const br=Math.min(d*.49,silhouetteReach(b.shape,-ux,-uy));
          const x1=a.x+ux*ar,y1=a.y+uy*ar,x2=b.x-ux*br,y2=b.y-uy*br;
          const onRoute=l.onRoute;
          hits.push({x1,y1,x2,y2,text:(names.get(source)||source)+' → '+l.label.replaceAll('\n',' / ')+' → '+(names.get(target)||target)+(l.description?' · '+l.description:'')});
          ctx.globalAlpha=routeIds.length?(onRoute?1:.15):root?.9:.56;ctx.strokeStyle=onRoute?routeColor:l.tint;ctx.fillStyle=onRoute?routeColor:l.tint;
          ctx.lineWidth=Math.max(.8,Math.min(4,linkScale*l.weight*(onRoute?3.8:root?1.8:1.05)));
          ctx.setLineDash(onRoute?[]:l.pattern==='dashed'?[7,5]:l.pattern==='dotted'?[1,5]:[]);
          ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([]);
          if(onRoute||(!routeIds.length&&(root||arrow>0))){
            const length=Math.min(Math.max(1,d-ar-br),Math.max(5,arrow*.055));
            const reverse=onRoute&&routeIds.some((id,i)=>id===target&&routeIds[i+1]===source);
            const tipX=reverse?x1:x2,tipY=reverse?y1:y2,tx=reverse?-ux:ux,ty=reverse?-uy:uy;
            ctx.beginPath();ctx.moveTo(tipX,tipY);ctx.lineTo(tipX-tx*length-ty*length*.42,tipY-ty*length+tx*length*.42);
            ctx.lineTo(tipX-tx*length+ty*length*.42,tipY-ty*length-tx*length*.42);ctx.closePath();ctx.fill();
          }
        }
        segments.current=hits;
        // Keep lines behind the projected node silhouettes.
        ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-out';
        for(const {shape:s} of points.values()){
          if(s.x+s.major<0||s.x-s.major>size.width||s.y+s.major<0||s.y-s.major>size.height)continue;
          ctx.beginPath();ctx.ellipse(s.x,s.y,s.major,s.minor,s.angle,0,Math.PI*2);ctx.fill();
        }
        ctx.globalCompositeOperation='source-over';
        if(routeIds.length){
          ctx.strokeStyle=routeColor;ctx.lineWidth=2;ctx.globalAlpha=1;
          for(const id of routeNodes){const p=points.get(id);if(p){ctx.beginPath();ctx.arc(p.x,p.y,p.r+2,0,Math.PI*2);ctx.stroke()}}
        }
      }
      frame=requestAnimationFrame(draw);
    };
    frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);
  },[graph,data,size.width,size.height,root,nodeMode,nodeScale,linkScale,arrow,routeIds]);
  return <canvas ref={canvas} className="spatialConnections" aria-hidden="true"/>;
}
export default function SpatialGraph(props:Props){
  const {nodes,edges,root,selected,colors,degrees,hidden,nodeGroups,nodeScale,linkScale,nodeMode,labelMode,linkMode,linkWidth,arrow,showLabels,showEdgeLabels,labelInset,labelDensity,labelSize,layoutMode,apiRef,onSelect,onFocus,onHover,onEdgeHover,routeIds,routeClaimIds,linkColors}=props;
  const host=useRef<HTMLDivElement>(null);
  const graph=useRef<ForceGraphMethods<Datum,Link>|undefined>(undefined);
  const labelZoomBase=useRef(0);
  const fixedPositions=useRef(new Map<string,Point>());
  const baselineTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const captureFitZoom=useCallback(()=>{
    clearTimeout(baselineTimer.current);
    baselineTimer.current=setTimeout(()=>{
      const g=graph.current;if(!g)return;
      const camera=g.camera() as unknown as {position:Point},target=(g.controls() as {target:Point}).target;
      labelZoomBase.current=Math.hypot(camera.position.x-target.x,camera.position.y-target.y,camera.position.z-target.z)||1;
    },650);
  },[]);
  useEffect(()=>()=>clearTimeout(baselineTimer.current),[]);
  const [size,setSize]=useState({width:800,height:600});
  useEffect(()=>{
    if(!host.current)return;
    const observer=new ResizeObserver(entries=>{
      const {width,height}=entries[0].contentRect;
      if(width&&height)setSize({width:Math.round(width),height:Math.round(height)});
    });
    observer.observe(host.current);return()=>observer.disconnect();
  },[]);
  const graphData=useMemo(()=>{
    const rings=new Map<string,number>();
    if(root){
      rings.set(root,0);
      const adjacency=new Map<string,string[]>();
      for(const e of edges){
        if(!adjacency.has(e.source))adjacency.set(e.source,[]);
        if(!adjacency.has(e.target))adjacency.set(e.target,[]);
        adjacency.get(e.source)!.push(e.target);adjacency.get(e.target)!.push(e.source);
      }
      const queue=[root];
      for(let i=0;i<queue.length;i++){
        const id=queue[i],depth=rings.get(id)!;
        for(const next of adjacency.get(id)||[])if(!rings.has(next)){rings.set(next,depth+1);queue.push(next)}
      }
    }
    const points=new Map<string,Point>();
    if(routeIds.length){
      const positions=routePositions(nodes.map(n=>n.id),edges,routeIds);
      for(const [id,p] of positions)points.set(id,{...p,z:routeIds.includes(id)?0:(hash(id)%81)-40});
    }
    const sectors=connectionSectors(root,edges,new Map(nodes.map(n=>[n.id,n])));
    if(root&&!routeIds.length){
      points.set(root,{x:0,y:0,z:0});
      for(const depth of [1,2]){
        const ids=nodes.filter(n=>depth===1?rings.get(n.id)===1:n.id!==root&&rings.get(n.id)!==1).sort((a,b)=>hash(a.id)-hash(b.id));
        const radius=depth===1?Math.max(65,Math.sqrt(ids.length)*15):Math.max(125,Math.sqrt(nodes.length)*21);
        if(depth===1){
          for(let sector=0;sector<relationshipGroups.length;sector++){
            const members=ids.filter(n=>sectors.get(n.id)?.sector===sector);
            members.forEach((n,i)=>{
              const layer=Math.floor(i/5),slot=i%5,count=Math.min(5,members.length-layer*5);
              const a=2*Math.PI*(sector+(slot+1)/(count+1))/relationshipGroups.length-Math.PI/2;
              const out=sectors.get(n.id)?.out,r=radius+layer*28;
              points.set(n.id,{x:r*Math.cos(a),y:r*Math.sin(a),z:r*(out?.28:-.28)});
            });
          }
        }else ids.forEach((n,i)=>{
          const y=1-2*(i+.5)/Math.max(1,ids.length),r=Math.sqrt(1-y*y),a=i*Math.PI*(3-Math.sqrt(5));
          points.set(n.id,{x:radius*r*Math.cos(a),y:radius*y,z:radius*r*Math.sin(a)});
        });
      }
    }
    const ns=nodes.filter(n=>n.id===root||routeIds.includes(n.id)||!hidden.has(nodeGroups.get(n.id)||'')).map(n=>{
      const p=(layoutMode==='fixed'?fixedPositions.current.get(n.id):undefined)||points.get(n.id);
      return {id:n.id,name:n.name,tint:colors.get(n.id)||'#8895a5',degree:degrees.get(n.id)||0,ring:rings.get(n.id)??-1,
        ...(p?{x:p.x,y:p.y,z:p.z,fx:p.x,fy:p.y,fz:p.z}:{})};
    });
    const ids=new Set(ns.map(n=>n.id));
    // One rendered link per directed pair. Multiple relationship types remain
    // visible in its label without stacking coincident cylinders and arrows.
    const pairs=new Map<string,{source:string;target:string;types:Set<string>;evidence:boolean;claims:Edge[]}>();
    for(const e of edges){
      if(!ids.has(e.source)||!ids.has(e.target)||e.source===e.target)continue;
      const key=JSON.stringify([e.source,e.target]);
      let pair=pairs.get(key);
      if(!pair){pair={source:e.source,target:e.target,types:new Set(),evidence:false,claims:[]};pairs.set(key,pair)}
      pair.types.add(e.type);pair.claims.push(e);
      pair.evidence ||= e.props.verification_status==='Reviewed'||e.props.verification_status==='Verified';
    }
    const chosen=routeEdges(edges,routeIds,new Map(nodes.map(n=>[n.id,n])),routeClaimIds);
    const links=[...pairs.values()].map(p=>{
      const types=[...p.types].sort(),type=types.join(' / ');
      const routeTypes=types.filter(type=>chosen.has(routeEdgeKey({source:p.source,target:p.target,type})));
      const labelTypes=routeIds.length&&routeTypes.length?routeTypes:types;
      const relevant=p.claims.filter(e=>labelTypes.includes(e.type));
      const patterns=relevant.map(edgePattern);
      const pattern:EdgePattern=patterns.includes('solid')?'solid':patterns.includes('dashed')?'dashed':'dotted';
      const description=[...new Set(relevant.map(edgeDescription).filter(Boolean))].join(' | ');
      const base=linkMode==='type'?(linkColors[types[0]]||'#8796bc'):linkMode==='evidence'?(p.evidence?'#79b7a4':'#8796a8'):'#8796a8';
      return {source:p.source,target:p.target,type,label:labelTypes.map(t=>t.replaceAll('_',' ')).join('\n'),
        onRoute:routeTypes.length>0,pattern,description,tint:base,weight:linkWidth==='degree'?Math.min(3,.7+Math.log2(1+(degrees.get(p.source)||0))/3):1};
    });
    return {nodes:ns,links};
  },[nodes,edges,root,colors,degrees,hidden,nodeGroups,linkColors,linkMode,linkWidth,routeIds,routeClaimIds,layoutMode]);
  const currentData=useRef(graphData);
  currentData.current=graphData;
  useEffect(()=>{
    const controls:SpatialControls={
      fit:()=>{graph.current?.zoomToFit(450,55);captureFitZoom()},
      overview:()=>{
        const g=graph.current;if(!g)return null;
        const camera=g.camera() as unknown as {position:Point;fov:number;aspect:number};
        const target=(g.controls() as {target:Point}).target;
        const p=camera.position;
        const length=Math.hypot(target.x-p.x,target.y-p.y,target.z-p.z)||1;
        const f={x:(target.x-p.x)/length,y:(target.y-p.y)/length,z:(target.z-p.z)/length};
        const flat=Math.hypot(f.x,f.z)||1;
        const right={x:-f.z/flat,y:0,z:f.x/flat};
        const up={x:-f.y*f.x/flat,y:flat,z:-f.y*f.z/flat};
        const dot=(a:Point,b:Point)=>a.x*b.x+a.y*b.y+a.z*b.z;
        const project=(v:Point)=>({x:dot(v,right),y:dot(v,up)});
        const points=new Map<string,{x:number;y:number}>();
        for(const [id,v] of fixedPositions.current)points.set(id,project(v));
        for(const n of currentData.current.nodes){
          if(n.x!==undefined&&n.y!==undefined&&n.z!==undefined)points.set(n.id,project({x:n.x,y:n.y,z:n.z}));
        }
        const halfHeight=length*Math.tan((camera.fov||50)*Math.PI/360);
        return {points,target:project(target),halfHeight,halfWidth:halfHeight*(camera.aspect||1)};
      },
      panOverview:(dx,dy)=>{
        const g=graph.current;if(!g)return;
        const p=(g.camera() as unknown as {position:Point}).position;
        const t=(g.controls() as {target:Point}).target;
        const len=Math.hypot(t.x-p.x,t.y-p.y,t.z-p.z)||1;
        const fx=(t.x-p.x)/len,fy=(t.y-p.y)/len,fz=(t.z-p.z)/len,flat=Math.hypot(fx,fz)||1;
        const x=(-fz/flat)*dx+(-fy*fx/flat)*dy,y=flat*dy,z=(fx/flat)*dx+(-fy*fz/flat)*dy;
        g.cameraPosition({x:p.x+x,y:p.y+y,z:p.z+z},{x:t.x+x,y:t.y+y,z:t.z+z},0);
      },
      orbit:(dx,dy)=>{
        const g=graph.current;if(!g)return;
        const p=(g.camera() as unknown as {position:Point}).position,t=(g.controls() as {target:Point}).target;
        const x=p.x-t.x,y=p.y-t.y,z=p.z-t.z,r=Math.max(.01,Math.hypot(x,y,z));
        const az=Math.atan2(x,z)-dx*Math.PI*2;
        const el=Math.max(-1.45,Math.min(1.45,Math.asin(Math.max(-1,Math.min(1,y/r)))+dy*Math.PI));
        g.cameraPosition({x:t.x+r*Math.cos(el)*Math.sin(az),y:t.y+r*Math.sin(el),
          z:t.z+r*Math.cos(el)*Math.cos(az)},t,0);
      },
      pan:(dx,dy)=>{
        const g=graph.current;if(!g)return;
        const camera=g.camera() as unknown as PerspectiveCamera,p=camera.position,t=(g.controls() as {target:Point}).target;
        const forward=new Vector3(t.x-p.x,t.y-p.y,t.z-p.z),distance=forward.length();forward.normalize();
        const right=new Vector3().crossVectors(forward,new Vector3(0,1,0)).normalize();
        const up=new Vector3().crossVectors(right,forward).normalize();
        const height=2*distance*Math.tan((camera.fov||50)*Math.PI/360);
        const shift=right.multiplyScalar(-dx*height*(camera.aspect||1)).addScaledVector(up,dy*height);
        g.cameraPosition({x:p.x+shift.x,y:p.y+shift.y,z:p.z+shift.z},
          {x:t.x+shift.x,y:t.y+shift.y,z:t.z+shift.z},0);
      },
      pickAt:(x,y)=>{
        const g=graph.current,el=host.current;if(!g||!el)return null;
        const camera=g.camera() as unknown as PerspectiveCamera;
        camera.updateMatrixWorld();
        const w=el.clientWidth,h=el.clientHeight;
        let best=26,id:string|null=null,depth=Infinity;
        for(const n of currentData.current.nodes){
          const pos=n.x!==undefined&&n.y!==undefined&&n.z!==undefined?{x:n.x,y:n.y,z:n.z}:fixedPositions.current.get(n.id);
          if(!pos)continue;
          const p=new Vector3(pos.x,pos.y,pos.z).project(camera);
          if(p.z < -1||p.z>1)continue;
          const distance=Math.hypot((p.x*.5+.5-x)*w,(-p.y*.5+.5-y)*h);
          if(distance<best-1||(Math.abs(distance-best)<=1&&p.z<depth)){best=distance;depth=p.z;id=n.id}
        }
        return id;
      },
      zoom:(factor,duration=200)=>{
        const g=graph.current;if(!g)return;
        const cam=g.camera() as unknown as {position:Point};
        const ctl=g.controls() as {target:Point};
        const p=cam.position,t=ctl.target;
        g.cameraPosition({x:t.x+(p.x-t.x)/factor,y:t.y+(p.y-t.y)/factor,z:t.z+(p.z-t.z)/factor},t,duration);
      },

    };
    apiRef.current=controls;return()=>{apiRef.current=null};
  },[apiRef,captureFitZoom]);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      if(routeIds.length){
        const aspect=Math.max(.3,size.width/Math.max(1,size.height));
        const distance=Math.max(170,((routeIds.length-1)*120+110)*1.12/(.9326*Math.min(1.6,aspect)));
        labelZoomBase.current=distance;
        graph.current?.cameraPosition({x:0,y:0,z:distance},{x:0,y:0,z:0},550);
      }else if(root){
        const radius=Math.max(65,Math.sqrt(nodes.length)*17);
        const aspect=Math.max(1,Math.min(3,size.height/Math.max(1,size.width)*.85));
        labelZoomBase.current=Math.hypot(radius*.28*aspect,radius*3.1*aspect);
        graph.current?.cameraPosition({x:0,y:radius*.28*aspect,z:radius*3.1*aspect},{x:0,y:0,z:0},550);
      }else{
        labelZoomBase.current=0;
        graph.current?.zoomToFit(500,55);captureFitZoom();
      }
    },120);
    return()=>{clearTimeout(timer);clearTimeout(baselineTimer.current)};
  },[graphData,root,nodes.length,size.width,size.height,routeIds,captureFitZoom]);

  const lastClick=useRef({id:'',time:0});
  function selectNode(id:string){
    const now=Date.now(),last=lastClick.current;
    if(last.id===id&&now-last.time<350){lastClick.current={id:'',time:0};onFocus(id)}
    else {lastClick.current={id,time:now};onSelect(id)}
  }
  return <div className="spatialCanvas" ref={host} aria-label="Interactive 3D graph">
    <ForceGraph3D<Datum,Link> ref={graph} graphData={graphData} width={size.width} height={size.height}
      backgroundColor="#303b46" controlType="orbit" showNavInfo={false} enableNodeDrag={layoutMode==='original'&&!root&&!routeIds.length}
      nodeColor={n=>routeIds.length&&!routeIds.includes(n.id)?dimNodeColor(n.tint):n.tint}
      nodeVal={n=>(n.id===root?12:nodeMode==='degree'?Math.min(8,1.2+Math.sqrt(n.degree)*.45):2)*nodeScale*(routeIds.includes(n.id)?5:1)}
      nodeRelSize={3} nodeOpacity={1} nodeResolution={12}
      nodeLabel={()=>''}
      linkVisibility={false} linkColor={l=>l.tint} linkWidth={l=>Math.max(.45,linkScale*(root?1.35:.7)*l.weight)} linkOpacity={root?.95:.55}
      linkDirectionalArrowLength={0} linkDirectionalArrowRelPos={.9}
      linkLabel={l=>escapeHtml(l.label).replaceAll('\n','<br>')}
      cooldownTicks={root||routeIds.length?2:140} onEngineStop={()=>{
        if(root||routeIds.length){
          graph.current?.zoomToFit(450,55);captureFitZoom();return;
        }
        for(const n of graphData.nodes){
          if(n.x===undefined||n.y===undefined||n.z===undefined)continue;
          const p={x:n.x,y:n.y,z:n.z};
          fixedPositions.current.set(n.id,p);
          if(layoutMode==='fixed'){n.fx=p.x;n.fy=p.y;n.fz=p.z}
        }
        graph.current?.zoomToFit(450,55);captureFitZoom();
      }}
      onNodeClick={n=>selectNode(String(n.id))} onNodeHover={n=>onHover(n?String(n.id):'')}
    />
    <SpatialConnections graph={graph} data={graphData} size={size} root={root} nodeMode={nodeMode} nodeScale={nodeScale} linkScale={linkScale} arrow={arrow} onEdgeHover={onEdgeHover} routeIds={routeIds}/>
    {(showLabels||showEdgeLabels)&&(Boolean(root)||labelMode!=='none')&&<SpatialLabels graph={graph} data={graphData} root={root} size={size}
      inset={labelInset} onSelect={selectNode} onFocus={onFocus} showLabels={showLabels} showEdgeLabels={showEdgeLabels} routeIds={routeIds} zoomBase={labelZoomBase} labelDensity={labelDensity} labelSize={labelSize} fixed={layoutMode==='fixed'}/>}
  </div>;
}
