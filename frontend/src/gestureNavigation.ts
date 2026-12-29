export type Landmark={x:number;y:number;z:number};
export type HandPose='orbit'|'pan'|'zoom'|'point'|'unknown';
export type GestureAction={kind:'orbit'|'pan';dx:number;dy:number}|{kind:'zoom';factor:number}|{kind:'rotate';amount:number}|
  {kind:'pointer';x:number;y:number;progress:number}|{kind:'focus';x:number;y:number}|{kind:'idle'};
export function classifyHand(p:Landmark[]):HandPose {
  if(p.length<21)return 'unknown';
  const dist=(a:number,b:number)=>Math.hypot(p[a].x-p[b].x,p[a].y-p[b].y,p[a].z-p[b].z);
  const palm=Math.max(.025,dist(5,17));
  const extended=(tip:number,pip:number)=>dist(tip,0)>dist(pip,0)*1.16;
  const fingers=[[8,6],[12,10],[16,14],[20,18]].map(([tip,pip])=>extended(tip,pip));
  // The index must reach out from the palm to distinguish a pinch from a fist.
  if(dist(4,8)/palm<.34&&dist(8,0)/palm>1.12)return 'pan';
  if(fingers[0]&&!fingers[1]&&!fingers[2]&&!fingers[3])return 'point';
  if(fingers.filter(Boolean).length>=3)return 'orbit';
  if(fingers.every(x=>!x))return 'zoom';
  return 'unknown';
}
export class GestureInterpreter {
  private candidate:HandPose='unknown';
  private stable:HandPose='unknown';
  private since=0;
  private previous:{x:number;y:number}|null=null;
  private smooth:{x:number;y:number}|null=null;
  private dwellStart=0;
  private anchor:{x:number;y:number}|null=null;
  private fired=false;
  reset(){this.candidate='unknown';this.stable='unknown';this.previous=null;this.smooth=null;this.anchor=null;this.fired=false;this.since=0;this.dwellStart=0;}
  update(points:Landmark[],now:number,sensitivity=1):GestureAction[] {
    if(points.length<21){this.reset();return [{kind:'idle'}]}
    const pose=classifyHand(points);
    if(pose!==this.candidate){this.candidate=pose;this.since=now;}
    if(pose!==this.stable&&now-this.since>=140){
      this.stable=pose;this.previous=null;this.anchor=null;this.fired=false;
    }
    // Mirrored camera coordinates match the preview.
    const p=pose==='point'?points[8]:points[9];
    const raw={x:Math.max(0,Math.min(1,1-p.x)),y:Math.max(0,Math.min(1,p.y))};
    const v=this.smooth?{x:this.smooth.x*.55+raw.x*.45,y:this.smooth.y*.55+raw.y*.45}:raw;
    this.smooth=v;
    if(pose!==this.stable||pose==='unknown'){this.previous=null;return [{kind:'idle'}]}
    const prev=this.previous;this.previous=v;
    if(pose==='point'){
      if(!this.anchor||Math.hypot(v.x-this.anchor.x,v.y-this.anchor.y)>.035){
        this.anchor=v;this.dwellStart=now;this.fired=false;
      }
      const progress=Math.min(1,(now-this.dwellStart)/800);
      const actions:GestureAction[]=[{kind:'pointer',...v,progress}];
      if(progress===1&&!this.fired){this.fired=true;actions.push({kind:'focus',...v})}
      return actions;
    }
    if(!prev)return [{kind:'idle'}];
    const dx=v.x-prev.x,dy=v.y-prev.y;
    if(Math.hypot(dx,dy)<.0015)return [];
    if(pose==='zoom')return [{kind:'zoom',factor:Math.exp(Math.max(-.12,Math.min(.12,-dy*3*sensitivity)))}];
    return [{kind:pose==='pan'?'pan':'orbit',dx:dx*sensitivity,dy:dy*sensitivity}];
  }
}

type PalmPair={center:{x:number;y:number};distance:number;angle:number};
export class MultiHandInterpreter {
  private single=new GestureInterpreter();
  private modeValue:'one'|'two'|'switching'='one';
  private countSince=0;
  private wanted:'one'|'two'='one';
  private pose='unknown';
  private poseSince=0;
  private previous:PalmPair|null=null;
  private palms:{x:number;y:number}[]|null=null;
  private pinchSince:number|null=null;
  private fired=false;
  get mode(){return this.modeValue}
  reset(){
    this.single.reset();this.modeValue='one';this.wanted='one';this.countSince=0;
    this.clearPair();
  }
  private clearPair(){
    this.pose='unknown';this.poseSince=0;this.previous=null;this.palms=null;
    this.pinchSince=null;this.fired=false;
  }
  update(hands:Landmark[][],now:number,sensitivity=1):GestureAction[]{
    const valid=hands.filter(h=>h.length>=21).slice(0,2);
    const want=valid.length===2?'two':'one';
    if(want!==this.wanted){this.wanted=want;this.countSince=now;}
    if(valid.length===0){this.reset();return [{kind:'idle'}]}
    if(this.modeValue!==want){
      this.single.reset();this.clearPair();this.modeValue='switching';
      if(now-this.countSince<200)return [{kind:'idle'}];
      this.modeValue=want;
    }
    if(want==='one')return this.single.update(valid[0],now,sensitivity);
    const poses=valid.map(classifyHand);
    const pose=poses.every(p=>p==='orbit')?'palms':
      poses.includes('point')&&poses.includes('pan')?'select':'unknown';
    if(pose!==this.pose){
      this.pose=pose;this.poseSince=now;this.previous=null;this.palms=null;
      this.pinchSince=null;this.fired=false;
    }
    if(pose==='unknown'||now-this.poseSince<160)return [{kind:'idle'}];
    if(pose==='select'){
      const tip=valid[poses.indexOf('point')][8];
      const x=Math.max(0,Math.min(1,1-tip.x)),y=Math.max(0,Math.min(1,tip.y));
      if(this.pinchSince===null)this.pinchSince=now;
      const progress=Math.min(1,(now-this.pinchSince)/180);
      const actions:GestureAction[]=[{kind:'pointer',x,y,progress}];
      if(progress===1&&!this.fired){this.fired=true;actions.push({kind:'focus',x,y})}
      return actions;
    }
    let current=valid.map(h=>({x:1-h[9].x,y:h[9].y}));
    const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
    // The detector can reorder hands between frames.
    if(this.palms && distance(current[0],this.palms[1])+distance(current[1],this.palms[0]) <
      distance(current[0],this.palms[0])+distance(current[1],this.palms[1]))current.reverse();
    const smooth=this.palms?current.map((p,i)=>({
      x:this.palms![i].x*.45+p.x*.55,y:this.palms![i].y*.45+p.y*.55
    })):current;
    this.palms=smooth;
    const [a,b]=smooth;
    const pair={center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},
      distance:distance(a,b),angle:Math.atan2(b.y-a.y,b.x-a.x)};
    const prev=this.previous;this.previous=pair;
    if(!prev||pair.distance<.08||prev.distance<.08)return [{kind:'idle'}];
    const dx=pair.center.x-prev.center.x,dy=pair.center.y-prev.center.y;
    const spread=Math.log(pair.distance/prev.distance);
    const angle=Math.atan2(Math.sin(pair.angle-prev.angle),Math.cos(pair.angle-prev.angle));
    const motion=[Math.hypot(dx,dy),Math.abs(spread)*.22,Math.abs(angle)*.18];
    const largest=Math.max(...motion);
    if(largest<.0015)return [];
    if(motion[0]===largest)return [{kind:'pan',dx:dx*sensitivity,dy:dy*sensitivity}];
    if(motion[1]===largest)return [{kind:'zoom',factor:Math.exp(Math.max(-.12,Math.min(.12,spread*sensitivity*1.8)))}];
    return [{kind:'rotate',amount:Math.max(-.15,Math.min(.15,angle*sensitivity))}];
  }
}

export type HandControlMode='one'|'two';
export class SelectedHandInterpreter {
  private single=new GestureInterpreter();
  private double=new MultiHandInterpreter();
  private selected:HandControlMode|null=null;
  update(hands:Landmark[][],now:number,sensitivity:number,mode:HandControlMode):GestureAction[]{
    if(mode!==this.selected){
      this.single.reset();this.double.reset();this.selected=mode;
    }
    const valid=hands.filter(h=>h.length>=21);
    if(mode==='one')return this.single.update(valid[0]||[],now,sensitivity);
    if(valid.length<2){this.double.reset();return [{kind:'idle'}]}
    return this.double.update(valid.slice(0,2),now,sensitivity);
  }
}
