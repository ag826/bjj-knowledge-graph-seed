'use client';
import { useEffect, useRef, useState } from 'react';
import type { Node, Edge } from './lib';
import { color } from './graphColors';

export type OverviewFrame = {
  points: Map<string,{x:number;y:number}>;
  target: {x:number;y:number};
  halfWidth:number; halfHeight:number;
};

const W=300,H=170,PAD=12;
type Transform={scale:number;cx:number;cy:number};
const project=(x:number,y:number,t:Transform)=>({x:W/2+(x-t.cx)*t.scale,y:H/2-(y-t.cy)*t.scale});

export function GraphOverview({nodes,edges,focus,pins,route,readFrame,panBy,onFocus}:{
  nodes:Node[]; edges:Edge[]; focus:string; pins:string[]; route:string[];
  readFrame:()=>OverviewFrame|null; panBy:(dx:number,dy:number)=>void; onFocus:(id:string)=>void;
}){
  const [open,setOpen]=useState(true),[expanded,setExpanded]=useState(false);
  const [hover,setHover]=useState('');
  const canvas=useRef<HTMLCanvasElement>(null);
  const state=useRef<{frame:OverviewFrame;transform:Transform;hits:{id:string;x:number;y:number}[]}|null>(null);
  const drag=useRef<{x:number;y:number;startX:number;startY:number;moved:boolean}|null>(null);
  const nodeMap=useRef(new Map<string,Node>());
  useEffect(()=>{nodeMap.current=new Map(nodes.map(n=>[n.id,n]))},[nodes]);
  useEffect(()=>{
    if(!open||!canvas.current)return;
    const el=canvas.current,ctx=el.getContext('2d');if(!ctx)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    el.width=W*dpr;el.height=H*dpr;
    let request=0,last=0;
    const draw=(time:number)=>{
      if(time-last>100){
        last=time;
        const frame=readFrame();
        ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
        if(frame){
          const visible=nodes.flatMap(n=>{const p=frame.points.get(n.id);return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?[{n,p}]:[]});
          if(visible.length){
            let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
            for(const {p} of visible){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}
            const transform={cx:(minX+maxX)/2,cy:(minY+maxY)/2,
              scale:Math.min((W-2*PAD)/Math.max(1,maxX-minX),(H-2*PAD)/Math.max(1,maxY-minY))};
            const hits=visible.map(({n,p})=>({id:n.id,...project(p.x,p.y,transform)}));
            const positions=new Map(hits.map(p=>[p.id,p]));
            const routeSet=new Set(route),pinSet=new Set(pins);
            ctx.lineWidth=.6;ctx.strokeStyle='rgba(133,155,176,.38)';ctx.beginPath();
            for(const e of edges){
              const a=positions.get(e.source),b=positions.get(e.target);if(!a||!b)continue;
              ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
            }
            ctx.stroke();
            ctx.strokeStyle='#ebbe70';ctx.lineWidth=2;ctx.beginPath();
            for(let i=1;i<route.length;i++){
              const a=positions.get(route[i-1]),b=positions.get(route[i]);if(a&&b){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}
            }
            ctx.stroke();
            for(const {n} of visible){
              const p=positions.get(n.id)!;
              ctx.fillStyle=color(n);ctx.beginPath();ctx.arc(p.x,p.y,routeSet.has(n.id)?3:2,0,Math.PI*2);ctx.fill();
              if(n.id===focus||pinSet.has(n.id)){
                ctx.strokeStyle=n.id===focus?'#e0f3ff':'#ebbe70';ctx.lineWidth=1.4;
                ctx.beginPath();ctx.arc(p.x,p.y,4.5,0,Math.PI*2);ctx.stroke();
              }
            }
            const center=project(frame.target.x,frame.target.y,transform);
            const hw=frame.halfWidth*transform.scale,hh=frame.halfHeight*transform.scale;
            ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
            ctx.strokeStyle='rgba(194,227,255,.9)';ctx.fillStyle='rgba(150,200,255,.08)';ctx.lineWidth=1.2;
            ctx.fillRect(center.x-hw,center.y-hh,hw*2,hh*2);ctx.strokeRect(center.x-hw,center.y-hh,hw*2,hh*2);
            ctx.beginPath();ctx.moveTo(center.x-3,center.y);ctx.lineTo(center.x+3,center.y);
            ctx.moveTo(center.x,center.y-3);ctx.lineTo(center.x,center.y+3);ctx.stroke();
            ctx.restore();
            state.current={frame,transform,hits};
          }else state.current=null;
        }else state.current=null;
      }
      request=requestAnimationFrame(draw);
    };
    request=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(request);state.current=null};
  },[open,nodes,edges,focus,pins,route,readFrame]);

  function position(e:React.PointerEvent<HTMLCanvasElement>){
    const r=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};
  }
  function nearest(x:number,y:number){
    let id='',distance=7;
    for(const p of state.current?.hits||[]){
      const d=Math.hypot(p.x-x,p.y-y);if(d<distance){distance=d;id=p.id}
    }
    return id;
  }
  return <section className={'graphOverview'+(expanded?' overviewExpanded':'')} aria-label="Network overview">
    <div className="overviewHeader">
      <button className="overviewToggle" onClick={()=>setOpen(!open)} aria-expanded={open}>Network overview {open?'−':'+'}</button>
      {open&&<button className="overviewExpand" onClick={()=>setExpanded(!expanded)} aria-label={expanded?'Shrink map':'Expand map'}>{expanded?'−':'⤢'}</button>}
    </div>
    {open&&<>
      <canvas ref={canvas} className="overviewCanvas" aria-label="Live graph map. Drag to pan, click a node to focus. Arrow keys pan." tabIndex={0}
        onPointerDown={e=>{const p=position(e);drag.current={...p,startX:p.x,startY:p.y,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{
          const p=position(e),d=drag.current;
          if(d&&state.current){
            if(Math.hypot(p.x-d.startX,p.y-d.startY)>4)d.moved=true;
            if(d.moved){const scale=state.current.transform.scale;panBy(-(p.x-d.x)/scale,(p.y-d.y)/scale);d.x=p.x;d.y=p.y;setHover('')}
          }else setHover(nearest(p.x,p.y));
        }}
        onPointerUp={e=>{
          const d=drag.current;drag.current=null;if(!d||d.moved||!state.current)return;
          const p=position(e),id=nearest(p.x,p.y);
          if(id){onFocus(id);return}
          const {transform:t,frame}=state.current;
          const x=t.cx+(p.x-W/2)/t.scale,y=t.cy-(p.y-H/2)/t.scale;
          panBy(x-frame.target.x,y-frame.target.y);
        }}
        onPointerCancel={()=>{drag.current=null}}
        onPointerLeave={()=>setHover('')}
        onKeyDown={e=>{
          const step=(state.current?.frame.halfWidth||1)*.25;
          const delta:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]};
          if(delta[e.key]){e.preventDefault();panBy(...delta[e.key])}
        }}/>
      <small>{hover?nodeMap.current.get(hover)?.name:'Drag to pan · Click a node to focus'}</small>
    </>}
  </section>;
}
