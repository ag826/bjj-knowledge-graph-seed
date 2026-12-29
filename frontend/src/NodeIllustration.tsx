'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Edge, Node } from './lib';
import { MannequinScene } from './mannequinScene';
import { poseForPosition, poseForTechnique, motionForTechnique, guardContextMotion, reactionPose, referenceAthlete, type Athlete, type Vec } from './poseIllustration';

type Screen={x:number;y:number;depth:number;scale:number};
type Primitive={depth:number;draw:()=>void};
type Camera={yaw:number;pitch:number;zoom:number};
const initial:Camera={yaw:.34,pitch:.38,zoom:1};
const illustrationReferences:Record<string,string>={
  'TECH-ARM-DRAG':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'TECH-KIMURA-BACK-TAKE':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'TECH-TRIANGLE-POSTURE-RECOVERY':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'TECH-KNEE-ON-BELLY-SINGLE-LEG-ENTRY':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'TECH-KNEE-ON-BELLY-ESCAPE':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'POS-KNEE-SHIELD':'https://cheatsheets.davidveksler.com/brazilian-jiu-jitsu.html#curriculum',
  'TECH-BUTTERFLY-TO-HALF-GUARD':'https://submissionsearcher.com/technique-type/butterfly-to-half-guard-transition/',
  'TECH-BUTTERFLY-TO-DEEP-HALF':'https://submissionsearcher.com/technique-type/butterfly-to-deep-half-guard-entry/',
  'TECH-GP-X-GUARD-ENTRY':'https://submissionsearcher.com/technique-type/butterfly-to-x-guard-transition/',
  'POS-RUBBER-GUARD':'https://www.grapplearts.com/a-glossary-of-guards-part-1-the-closed-guard/'
};

const mix=(a:Vec,b:Vec,t:number):Vec=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const offset=(a:Vec,b:Vec,k:number):Vec=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
function resolvePose(node:Node,edges:Edge[],nodes:Map<string,Node>) {
  function linkedPosition(id:string) {
    const candidates=edges.filter(e=>
      (e.source===id&&e.type==='AVAILABLE_FROM') ||
      (e.target===id&&e.type==='OFFERS_SUBMISSION') ||
      (e.source===id&&e.type==='RESULTS_IN'));
    candidates.sort((a,b)=>Number(b.type==='AVAILABLE_FROM')-Number(a.type==='AVAILABLE_FROM'));
    for(const edge of candidates){
      const positionId=edge.source===id?edge.target:edge.source;
      if(nodes.get(positionId)?.label!=='Position')continue;
      const pose=poseForPosition(positionId);
      if(pose)return {pose,caption:edge.type==='AVAILABLE_FROM'?'Starting position · '+pose.name:
        edge.type==='RESULTS_IN'?'Possible result · '+pose.name:'Related position · '+pose.name};
    }
    return undefined;
  }
  if(node.label==='Position'){
    const pose=poseForPosition(node.id);
    if(pose)return {pose,caption:'Schematic · '+pose.name};
  }
  if(node.label==='Technique'){
    const linked=linkedPosition(node.id);
    if(linked)return linked;
    const pose=poseForTechnique(node.id);
    if(pose)return {pose,caption:'Technique family schematic · '+pose.name};
  }
  if(node.label==='OpponentReaction'||node.label==='DecisionBranch'){
    const related=edges.filter(e=>
      (e.target===node.id&&/HAS_DEFENSIVE_RESPONSE|RESPONDED_TO_BY|HAS_BRANCH|ON_REACTION/.test(e.type)) ||
      (e.source===node.id&&/RESPONDED_TO_BY|ON_REACTION|HAS_BRANCH/.test(e.type)));
    for(const edge of related){
      const other=nodes.get(edge.source===node.id?edge.target:edge.source);
      if(!other)continue;
      const base=other.label==='Position'?poseForPosition(other.id):
        poseForTechnique(other.id)||linkedPosition(other.id)?.pose;
      if(!base)continue;
      const reaction=reactionPose(base,node.name);
      return reaction?{pose:reaction,caption:'Reaction family schematic · '+reaction.name}:
        {pose:base,caption:'Related technique context · '+base.name};
    }
  }
  return {pose:{name:'Reference mannequin',athletes:[referenceAthlete()] as Athlete[]},caption:'Reference mannequin · no pose mapped'};
}
function paint(ctx:CanvasRenderingContext2D,w:number,h:number,camera:Camera,athletes:Athlete[],gi:boolean) {
  const cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
  const unit=Math.min(w/4.15,h/2.65)*camera.zoom;
  function project(p:Vec):Screen {
    const x=p[0]*cy+p[2]*sy,z=-p[0]*sy+p[2]*cy,y=p[1]-.72;
    const vertical=y*cp-z*sp,depth=y*sp+z*cp;
    const perspective=7/Math.max(2.5,7-depth);
    return {x:w/2+x*unit*perspective,y:h*.53-vertical*unit*perspective,depth,scale:unit*perspective};
  }
  ctx.clearRect(0,0,w,h);
  const bg=ctx.createRadialGradient(w*.5,h*.6,5,w*.5,h*.55,Math.max(w,h)*.75);
  bg.addColorStop(0,'#193665');bg.addColorStop(.55,'#101d35');bg.addColorStop(1,'#080f1c');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.lineWidth=1;
  for(let i=-8;i<=8;i++){
    for(const axis of [0,1]){
      const a=project(axis?[ -4,0,i*.5]:[i*.5,0,-4]);
      const b=project(axis?[4,0,i*.5]:[i*.5,0,4]);
      ctx.strokeStyle=i===0?'rgba(105,149,212,.26)':'rgba(105,149,212,.13)';
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
  }
  const parts:Primitive[]=[];
  const colors=[['#a7c1ff','#477dff','#173ca4'],['#ffb1a6','#f25252','#a52536']];
  const body=['#e3e7ec','#a8b1bb','#616d79'];
  const belt=['#647080','#303844','#171d25'];
  const lapels=[['#d2dfff','#749cff','#365fcd'],['#ffd0c9','#ff8277','#c23d43']];
  function joint(p:Vec,r:number,c:string[]) {
    const q=project(p),rad=r*q.scale;
    parts.push({depth:q.depth,draw:()=>{
      const g=ctx.createRadialGradient(q.x-rad*.34,q.y-rad*.42,rad*.03,q.x,q.y,rad);
      g.addColorStop(0,'#e1eaff');g.addColorStop(.17,c[0]);g.addColorStop(.55,c[1]);g.addColorStop(1,c[2]);
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(q.x,q.y,rad,0,Math.PI*2);ctx.fill();
    }});
  }
  function segment(a:Vec,b:Vec,ra:number,rb:number,c:string[],bias=0) {
    const p=project(a),q=project(b),r1=ra*p.scale,r2=rb*q.scale;
    const dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
    parts.push({depth:(p.depth+q.depth)/2+bias,draw:()=>{
      if(len<1){ctx.fillStyle=c[1];ctx.beginPath();ctx.arc(p.x,p.y,Math.max(r1,r2),0,Math.PI*2);ctx.fill();return}
      const mx=(p.x+q.x)/2,my=(p.y+q.y)/2,r=(r1+r2)/2;
      const g=ctx.createLinearGradient(mx-nx*r,my-ny*r,mx+nx*r,my+ny*r);
      g.addColorStop(0,c[2]);g.addColorStop(.32,c[1]);g.addColorStop(.52,c[0]);g.addColorStop(.69,c[1]);g.addColorStop(1,c[2]);
      ctx.fillStyle=g;ctx.beginPath();
      ctx.moveTo(p.x+nx*r1,p.y+ny*r1);ctx.lineTo(q.x+nx*r2,q.y+ny*r2);
      ctx.arc(q.x,q.y,r2,Math.atan2(ny,nx),Math.atan2(-ny,-nx),true);
      ctx.lineTo(p.x-nx*r1,p.y-ny*r1);
      ctx.arc(p.x,p.y,r1,Math.atan2(-ny,-nx),Math.atan2(ny,nx),true);
      ctx.closePath();ctx.fill();
    }});
  }
  athletes.forEach((a,index)=>{
    const c=colors[index];
    const ground=project([a.hip[0],0,a.hip[2]]);
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();
    ctx.ellipse(ground.x,ground.y,unit*.7,unit*.22,0,0,Math.PI*2);ctx.fill();
    const shoulders:[Vec,Vec]=[offset(a.shoulder,a.side,-.22),offset(a.shoulder,a.side,.22)];
    const hips:[Vec,Vec]=[offset(a.hip,a.side,-.14),offset(a.hip,a.side,.14)];
    const skin=gi?body:c;
    segment(a.hip,a.shoulder,gi?.26:.21,gi?.32:.27,c);
    segment(shoulders[0],shoulders[1],gi?.15:.12,gi?.15:.12,c);
    segment(hips[0],hips[1],.16,.16,c);
    segment(a.shoulder,a.head,.11,.12,skin);
    joint(a.head,.21,skin);
    if(gi){
      // Folded lapels and a contrasting belt distinguish the gi from the body.
      const front=(p:Vec,k:number)=>offset(p,a.forward,k);
      const facing=(-a.forward[0]*sy+a.forward[2]*cy)*cp+a.forward[1]*sp;
      if(facing>-.12){
        segment(front(shoulders[0],.17),front(mix(a.hip,a.shoulder,.42),.29),.06,.05,lapels[index],.18);
        segment(front(shoulders[1],.17),front(mix(a.hip,a.shoulder,.35),.29),.06,.05,lapels[index],.18);
      }
      const waist=mix(a.hip,a.shoulder,.2);
      segment(offset(waist,a.side,-.25),offset(waist,a.side,.25),.06,.06,belt,.1);
      if(facing>-.12){
        segment(offset(front(waist,.21),a.side,-.22),offset(front(waist,.21),a.side,.22),.05,.05,belt,.18);
        segment(front(waist,.25),front(offset(waist,a.side,.09),.29),.065,.045,belt,.2);
      }
    }
    for(let i=0;i<2;i++){
      const cuff=mix(a.elbows[i],a.wrists[i],gi?.88:1);
      segment(shoulders[i],a.elbows[i],gi?.15:.115,gi?.13:.09,c);
      joint(a.elbows[i],gi?.13:.095,c);
      segment(a.elbows[i],cuff,gi?.13:.09,gi?.105:.065,c);
      if(gi){
        segment(mix(a.elbows[i],cuff,.88),cuff,.11,.11,lapels[index]);
        segment(cuff,a.wrists[i],.075,.065,skin);
      }
      joint(a.wrists[i],.085,skin);
      segment(hips[i],a.knees[i],gi?.18:.145,gi?.14:.11,c);
      joint(a.knees[i],gi?.14:.11,c);
      const hem=mix(a.knees[i],a.ankles[i],gi?.88:1);
      segment(a.knees[i],hem,gi?.14:.11,gi?.11:.065,c);
      if(gi)segment(hem,a.ankles[i],.065,.065,skin);
      segment(a.ankles[i],offset(a.ankles[i],a.forward,.18),.075,.06,skin);
    }
  });
  parts.sort((a,b)=>a.depth-b.depth).forEach(p=>p.draw());
}

// Two-bone interpolation keeps limbs from collapsing as joints travel between
// authored poses. Endpoint distances follow the source poses, so the preview
// remains continuous when crossing a keyframe.
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=(a:Vec)=>Math.hypot(...a);
const unit=(a:Vec,fallback:Vec):Vec=>norm(a)>1e-6?offset([0,0,0],a,1/norm(a)):fallback;
function bendLimb(root:Vec,jointA:Vec,endA:Vec,jointB:Vec,endB:Vec,
  rootA:Vec,rootB:Vec,t:number):[Vec,Vec] {
  const end=mix(endA,endB,t),delta=sub(end,root);
  const axis=unit(delta,[1,0,0]);
  const upper=norm(sub(jointA,rootA))*(1-t)+norm(sub(jointB,rootB))*t;
  const lower=norm(sub(endA,jointA))*(1-t)+norm(sub(endB,jointB))*t;
  if(upper<1e-5||lower<1e-5)return [mix(jointA,jointB,t),end];
  const distance=Math.max(Math.abs(upper-lower)+1e-5,Math.min(upper+lower-1e-5,norm(delta)));
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const pole=sub(mix(jointA,jointB,t),root);
  let bend=sub(pole,offset([0,0,0],axis,dot(pole,axis)));
  if(norm(bend)<1e-5){
    const candidate:Vec=Math.abs(axis[1])<.8?[0,1,0]:[0,0,1];
    bend=sub(candidate,offset([0,0,0],axis,dot(candidate,axis)));
  }
  const center=offset(root,axis,along);
  let direction=unit(bend,[0,1,0]);
  if(center[1]+direction[1]*height<.09){
    const up:Vec=[0,1,0];
    const lifted=sub(up,offset([0,0,0],axis,dot(up,axis)));
    if(norm(lifted)>1e-5)direction=unit(lifted,direction);
  }
  return [offset(center,direction,height),offset(root,axis,distance)];
}
function blendAthletes(a:Athlete[],b:Athlete[],t:number):Athlete[] {
  if(a.length!==b.length)return a;
  if(t<=0)return a;
  if(t>=1)return b;
  return a.map((person,i)=>{
    const next=b[i],shoulder=mix(person.shoulder,next.shoulder,t),hip=mix(person.hip,next.hip,t);
    const side=unit(mix(person.side,next.side,t),person.side);
    const forward=unit(mix(person.forward,next.forward,t),person.forward);
    const elbows:Vec[]=[],wrists:Vec[]=[],knees:Vec[]=[],ankles:Vec[]=[];
    for(let j=0;j<2;j++){
      const sign=j===0?-1:1;
      const arm=bendLimb(offset(shoulder,side,sign*.205),person.elbows[j],person.wrists[j],
        next.elbows[j],next.wrists[j],offset(person.shoulder,person.side,sign*.205),
        offset(next.shoulder,next.side,sign*.205),t);
      const leg=bendLimb(offset(hip,side,sign*.135),person.knees[j],person.ankles[j],
        next.knees[j],next.ankles[j],offset(person.hip,person.side,sign*.135),
        offset(next.hip,next.side,sign*.135),t);
      elbows.push(arm[0]);wrists.push(arm[1]);knees.push(leg[0]);ankles.push(leg[1]);
    }
    return {head:mix(person.head,next.head,t),shoulder,hip,side,forward,
      elbows:elbows as [Vec,Vec],wrists:wrists as [Vec,Vec],
      knees:knees as [Vec,Vec],ankles:ankles as [Vec,Vec]};
  });
}

export function NodeIllustration({node,edges,nodes,nextPositions,gi=false}:{node:Node;edges:Edge[];nodes:Map<string,Node>;nextPositions?:string[];gi?:boolean}) {
  const result=useMemo(()=>resolvePose(node,edges,nodes),[node,edges,nodes]);
  const [poseContext,setPoseContext]=useState('');
  const contexts=useMemo(()=>node.label==='Technique'&&edges.some(e=>e.source===node.id&&e.target==='POS-RUBBER-GUARD'&&e.type==='AVAILABLE_FROM')&&guardContextMotion(node.id,'POS-RUBBER-GUARD')
    ?[{id:'POS-RUBBER-GUARD',name:'From rubber guard'}]:[],[node.id,node.label,edges]);
  const motion=useMemo(()=>node.label==='Technique'?
    guardContextMotion(node.id,poseContext)||motionForTechnique(node.id):undefined,[node.id,node.label,poseContext]);
  const playhead=useRef(0),stepRef=useRef(0);
  const [motionStep,setMotionStep]=useState(0),[seekVersion,setSeekVersion]=useState(0);
  const nextPose=useMemo(()=>{
    for(const id of nextPositions||[]){
      const pose=poseForPosition(id);
      if(pose&&pose.name!==result.pose.name&&pose.athletes.length===result.pose.athletes.length)return pose;
    }
    return undefined;
  },[nextPositions,result]);
  const [loop,setLoop]=useState(true);
  useEffect(()=>{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)setLoop(false)},[]);
  const canvas=useRef<HTMLCanvasElement>(null);
  const scene=useRef<MannequinScene|null>(null);
  const [camera,setCamera]=useState<Camera>(initial);
  const [expanded,setExpanded]=useState(false);
  const [size,setSize]=useState({w:280,h:180});
  const drag=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>{
    setCamera(initial);setPoseContext('');playhead.current=0;stepRef.current=0;setMotionStep(0);
  },[node.id]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width&&height)setSize({w:Math.round(width),h:Math.round(height)});
    });
    observer.observe(el);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    try {scene.current=new MannequinScene(el,gi)} catch {scene.current=null}
    return()=>{scene.current?.dispose();scene.current=null};
  },[gi]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const renderer=scene.current;
    const ctx=renderer?null:el.getContext('2d');
    if(!renderer&&!ctx)return;
    if(ctx){
      const dpr=Math.min(2,window.devicePixelRatio||1);
      el.width=Math.round(size.w*dpr);el.height=Math.round(size.h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    let frame=0,lastDraw=0,lastTime=0;
    const draw=(time:number)=>{
      if(time&&lastTime&&loop)playhead.current+=Math.min(100,time-lastTime);
      if(time)lastTime=time;
      if(!lastDraw||time-lastDraw>=33){
        lastDraw=time;
        let athletes=result.pose.athletes;
        if(motion){
          const frames=motion.frames,segmentMs=1450;
          const duration=(frames.length-1)*segmentMs+1000;
          const elapsed=playhead.current%duration;
          const progress=Math.min(frames.length-1,elapsed/segmentMs);
          const index=Math.floor(progress),next=Math.min(frames.length-1,index+1);
          const fraction=progress-index;
          const eased=fraction*fraction*(3-2*fraction);
          athletes=blendAthletes(frames[index].pose.athletes,frames[next].pose.athletes,eased);
          const shown=Math.round(progress);
          if(shown!==stepRef.current){stepRef.current=shown;setMotionStep(shown)}
          // Briefly fade at the loop boundary so the reset is easy to follow.
          el.style.opacity=String(loop?Math.max(.12,Math.min(1,elapsed/180,(duration-elapsed)/220)):1);
        }else if(nextPose&&loop){
          const phase=(playhead.current%3200)/3200;
          const t=(1-Math.cos(phase*Math.PI*2))/2;
          athletes=blendAthletes(result.pose.athletes,nextPose.athletes,t);
        }
        if(renderer)renderer.render(athletes,size.w,size.h,camera);
        else if(ctx)paint(ctx,size.w,size.h,camera,athletes,gi);
      }
      if(loop&&(motion||nextPose))frame=requestAnimationFrame(draw);
    };
    draw(0);
    return()=>{cancelAnimationFrame(frame);el.style.opacity='1'};
  },[camera,size,result,nextPose,loop,gi,motion,seekVersion]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();e.stopPropagation();
      setCamera(c=>({...c,zoom:Math.max(.65,Math.min(2.2,c.zoom*Math.exp(-e.deltaY*.0015)))}));
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>el.removeEventListener('wheel',wheel);
  },[]);
  useEffect(()=>{
    if(!expanded)return;
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopImmediatePropagation();setExpanded(false)}};
    window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
  },[expanded]);
  return <section className={'nodeIllustration'+(expanded?' poseExpanded':'')} aria-label={'Illustration for '+node.name}>
    <header><span>{nextPositions?'Route illustration':'3D illustration'}</span><button onClick={()=>setExpanded(v=>!v)} aria-label={expanded?'Close expanded illustration':'Expand illustration'}>{expanded?'Close':'⤢'}</button></header>
    <canvas ref={canvas} tabIndex={0} aria-label={'Interactive schematic of '+result.pose.name+'. Drag or use arrow keys to rotate.'}
      onPointerDown={e=>{e.stopPropagation();drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;drag.current={x:e.clientX,y:e.clientY};setCamera(c=>({...c,yaw:c.yaw+dx*.012,pitch:Math.max(.05,Math.min(1.35,c.pitch+dy*.012))}))}}
      onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}
      onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();setCamera(c=>({...c,yaw:c.yaw+(e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0),pitch:Math.max(.05,Math.min(1.35,c.pitch+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0)))}))}}/>
      <div className="poseCaption">{motion?'Movement schematic · '+motion.frames[Math.min(motionStep,motion.frames.length-1)].label:result.caption}</div>
      <footer><span><i className="poseBlue"/> Athlete A {result.pose.athletes.length>1&&<><i className="poseRed"/> Athlete B</>}</span>
        <span className="poseViews"><button onClick={()=>setCamera({yaw:0,pitch:.25,zoom:1})}>Side</button>
          <button onClick={()=>setCamera({yaw:0,pitch:1.3,zoom:1})}>Top</button>
          <button onClick={()=>setCamera(initial)}>Reset</button></span></footer>
      {contexts.length>0&&<label className="poseContext">Illustration context
        <select value={poseContext} onChange={e=>{setPoseContext(e.target.value);playhead.current=0;
          stepRef.current=0;setMotionStep(0);setSeekVersion(v=>v+1)}}>
          <option value="">Default preview</option>
          {contexts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>}
      {(motion||nextPose)&&<div className="poseLoop"><button onClick={()=>setLoop(v=>!v)} aria-pressed={loop}>{loop?'Pause loop':'Play loop'}</button>
        {motion?<label>Step {motionStep+1} / {motion.frames.length}
          <input aria-label="Movement step" type="range" min={0} max={motion.frames.length-1} step={1} value={Math.min(motionStep,motion.frames.length-1)}
            onChange={e=>{const i=Number(e.target.value);setLoop(false);playhead.current=i*1450;stepRef.current=i;setMotionStep(i);setSeekVersion(v=>v+1)}}/></label>:
          <span>Pose preview → {nextPose?.name}</span>}</div>}
      {(illustrationReferences[node.id]||poseContext==='POS-RUBBER-GUARD')&&<small>Pose reference ·
        {' '}<a href={poseContext==='POS-RUBBER-GUARD'?'https://submissionsearcher.com/technique-type/rubber-guard-to-guillotine/':illustrationReferences[node.id]}
          target="_blank" rel="noreferrer">{node.id==='POS-RUBBER-GUARD'?'Grapplearts':illustrationReferences[node.id]?.includes('cheatsheets.davidveksler.com')?'Veksler curriculum':'Submission Searcher'} ↗</a>
        {' '}· Authored schematic
      </small>}
      <small>{motion||nextPose?'Schematic motion · ':''}Drag to rotate · Scroll to zoom</small>
  </section>;
}
