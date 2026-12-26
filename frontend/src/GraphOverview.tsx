'use client';
import { useMemo, useState } from 'react';
import type { Node, Edge } from './lib';
import { color } from './graphColors';

function seed(s:string){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967296}

export function GraphOverview({nodes,edges,focus,pins,onFocus}:{
  nodes:Node[];edges:Edge[];focus:string;pins:string[];onFocus:(id:string)=>void
}){
  const [open,setOpen]=useState(true);
  const map=useMemo(()=>{
    const points=nodes.map(n=>({node:n,x:(seed(n.id+'x')-.5)*400,y:(seed(n.id+'y')-.5)*260,vx:0,vy:0}));
    const index=new Map(points.map((p,i)=>[p.node.id,i]));
    const links=edges.flatMap(e=>{const a=index.get(e.source),b=index.get(e.target);return a===undefined||b===undefined||a===b?[]:[[a,b]]});
    // A stable overview layout independent of the active camera.
    const iterations=points.length>1200?25:90;
    for(let step=0;step<iterations;step++){
      const fx=new Float64Array(points.length),fy=new Float64Array(points.length);
      const stride=Math.max(1,Math.ceil(points.length/700));
      for(let i=0;i<points.length;i++)for(let j=i+1+step%stride;j<points.length;j+=stride){
        const a=points[i],b=points[j],dx=a.x-b.x||.01,dy=a.y-b.y,d2=Math.max(16,dx*dx+dy*dy);
        const f=110/(d2*Math.sqrt(d2));fx[i]+=dx*f;fy[i]+=dy*f;fx[j]-=dx*f;fy[j]-=dy*f;
      }
      for(const [i,j] of links){
        const a=points[i],b=points[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
        const f=(d-19)*.008/d;fx[i]+=dx*f;fy[i]+=dy*f;fx[j]-=dx*f;fy[j]-=dy*f;
      }
      points.forEach((p,i)=>{p.vx=(p.vx+fx[i]-p.x*.0007)*.72;p.vy=(p.vy+fy[i]-p.y*.0007)*.72;p.x+=p.vx;p.y+=p.vy});
    }
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const minX=Math.min(...xs,0),maxX=Math.max(...xs,1),minY=Math.min(...ys,0),maxY=Math.max(...ys,1);
    const scale=Math.min(180/Math.max(1,maxX-minX),90/Math.max(1,maxY-minY));
    return {points:points.map(p=>({node:p.node,x:100+(p.x-(minX+maxX)/2)*scale,y:55+(p.y-(minY+maxY)/2)*scale})),links};
  },[nodes,edges]);
  return <section className="graphOverview" aria-label="Network overview">
    <button className="overviewToggle" onClick={()=>setOpen(!open)} aria-expanded={open}>Network overview {open?'−':'+'}</button>
    {open&&<><svg viewBox="0 0 200 110" aria-label="Click a node to explore">
      {map.links.map(([a,b],i)=><line key={i} x1={map.points[a].x} y1={map.points[a].y} x2={map.points[b].x} y2={map.points[b].y} stroke="#728395" strokeWidth=".45" opacity=".45"/>)}
      {map.points.map(p=><g key={p.node.id} role="button" tabIndex={0} aria-label={'Explore '+p.node.name}
        onClick={()=>onFocus(p.node.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onFocus(p.node.id)}}}>
        <circle cx={p.x} cy={p.y} r="4" fill="transparent"/>
        <circle cx={p.x} cy={p.y} r={p.node.id===focus?3.3:2} fill={color(p.node)}/>
        {(p.node.id===focus||pins.includes(p.node.id))&&<circle cx={p.x} cy={p.y} r="4.5" fill="none" stroke="#d4e2ed" strokeWidth="1"/>}
        <title>{p.node.name}</title>
      </g>)}
    </svg><small>Click a node to explore</small></>}
  </section>;
}
