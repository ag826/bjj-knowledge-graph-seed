// Simplified, manually authored spatial poses. Coordinates are schematic.
export type Vec = [number,number,number];
export type Athlete = {
  head:Vec; shoulder:Vec; hip:Vec; side:Vec; forward:Vec;
  elbows:[Vec,Vec]; wrists:[Vec,Vec]; knees:[Vec,Vec]; ankles:[Vec,Vec];
};
export type Pose = {name:string; athletes:[Athlete,Athlete]};
const V=(x:number,y:number,z=0):Vec=>[x,y,z];
const pair=(a:Vec,b:Vec):[Vec,Vec]=>[a,b];
function athlete(head:Vec,shoulder:Vec,hip:Vec,elbows:[Vec,Vec],wrists:[Vec,Vec],knees:[Vec,Vec],ankles:[Vec,Vec],forward:Vec=V(1,0),side:Vec=V(0,0,1)):Athlete {
  return {head,shoulder,hip,elbows,wrists,knees,ankles,forward,side};
}
function standing(sign:1|-1):Athlete {
  const x=(n:number)=>sign*n, p=(a:number,b:number,c:number)=>V(x(a),b,c);
  return athlete(p(.65,1.72,0),p(.68,1.38,0),p(.78,.87,0),
    pair(p(.35,1.15,-.35),p(.35,1.15,.35)),pair(p(.05,1.23,-.24),p(.05,1.23,.24)),
    pair(p(.55,.46,-.18),p(1,.46,.18)),pair(p(.5,.09,-.2),p(1.05,.09,.2)),V(-sign,0));
}
const supine=athlete(V(-1.02,.25),V(-.67,.24),V(.05,.23),
  pair(V(-.52,.42,-.4),V(-.52,.42,.4)),pair(V(-.25,.54,-.25),V(-.25,.54,.25)),
  pair(V(.5,.43,-.24),V(.5,.43,.24)),pair(V(.85,.1,-.28),V(.85,.1,.28)),V(1,0));
const kneeler=athlete(V(.15,1.43),V(.16,1.12),V(.23,.67),
  pair(V(-.2,.92,-.32),V(-.2,.92,.32)),pair(V(-.42,.64,-.24),V(-.42,.64,.24)),
  pair(V(.06,.13,-.45),V(.06,.13,.45)),pair(V(.61,.09,-.43),V(.61,.09,.43)),V(-1,0));
const guardTop=athlete(V(.58,1.03),V(.67,.79),V(.95,.38),
  pair(V(.35,.59,-.38),V(.35,.59,.38)),pair(V(.05,.55,-.25),V(.05,.55,.25)),
  pair(V(.8,.13,-.34),V(.8,.13,.34)),pair(V(1.32,.08,-.34),V(1.32,.08,.34)),V(-1,0));
const guardBottom=athlete(V(-1.03,.25),V(-.68,.24),V(-.04,.23),
  pair(V(-.38,.45,-.4),V(-.38,.45,.4)),pair(V(-.05,.55,-.24),V(-.05,.55,.24)),
  pair(V(.34,.58,-.48),V(.34,.58,.48)),pair(V(.82,.43,-.25),V(.82,.43,.25)),V(1,0));
const seated=athlete(V(-.77,1.12),V(-.77,.82),V(-.82,.3),
  pair(V(-.47,.64,-.36),V(-.47,.64,.36)),pair(V(-.18,.6,-.26),V(-.18,.6,.26)),
  pair(V(-.28,.58,-.38),V(-.28,.58,.38)),pair(V(.05,.1,-.34),V(.05,.1,.34)),V(1,0));
const sideTop=athlete(V(-.5,.94,.33),V(-.27,.72,.28),V(.42,.47,.5),
  pair(V(-.69,.52,-.1),V(-.1,.42,.63)),pair(V(-.85,.32,-.24),V(-.37,.27,.47)),
  pair(V(.68,.14,.7),V(.19,.16,.92)),pair(V(1.05,.1,.72),V(.55,.09,1.08)),V(-1,0));
const mountTop=athlete(V(-.25,1.48),V(-.18,1.17),V(.08,.73),
  pair(V(-.51,.91,-.34),V(-.51,.91,.34)),pair(V(-.73,.55,-.24),V(-.73,.55,.24)),
  pair(V(.12,.14,-.49),V(.12,.14,.49)),pair(V(.49,.09,-.5),V(.49,.09,.5)),V(-1,0));
const turtle=athlete(V(-.86,.52),V(-.55,.58),V(.04,.53),
  pair(V(-.65,.23,-.27),V(-.65,.23,.27)),pair(V(-.84,.08,-.24),V(-.84,.08,.24)),
  pair(V(.04,.13,-.2),V(.04,.13,.2)),pair(V(.45,.1,-.2),V(.45,.1,.2)),V(-1,0));
const backRider=athlete(V(.32,1.08),V(.37,.82),V(.65,.43),
  pair(V(.03,.59,-.34),V(.02,.73,.34)),pair(V(-.27,.49,-.23),V(-.23,.65,.23)),
  pair(V(.29,.26,-.37),V(.29,.26,.37)),pair(V(.04,.12,-.32),V(.04,.12,.32)),V(-1,0));
const halfBottom=athlete(V(-1,.27),V(-.68,.27),V(.02,.25),
  pair(V(-.5,.43,-.38),V(-.5,.43,.38)),pair(V(-.23,.51,-.24),V(-.23,.51,.24)),
  pair(V(.35,.53,-.26),V(.34,.3,.22)),pair(V(.68,.12,.13),V(.79,.09,.25)),V(1,0));
const poses:Record<string,Pose>={
  standing:{name:'Standing engagement',athletes:[standing(1),standing(-1)]},
  closed:{name:'Closed guard',athletes:[guardBottom,guardTop]},
  open:{name:'Open guard',athletes:[halfBottom,guardTop]},
  butterfly:{name:'Butterfly guard',athletes:[seated,guardTop]},
  half:{name:'Half guard',athletes:[halfBottom,guardTop]},
  side:{name:'Side control',athletes:[supine,sideTop]},
  mount:{name:'Mount',athletes:[supine,mountTop]},
  back:{name:'Back control',athletes:[seated,backRider]},
  turtle:{name:'Turtle',athletes:[turtle,backRider]},
  seated:{name:'Seated guard',athletes:[seated,guardTop]},
};
const positionMap:Record<string,string>={
  'POS-STANDING':'standing','POS-CLINCH':'standing','POS-CLOSED-GUARD':'closed','POS-CLOSED-GUARD-TOP':'closed',
  'POS-OPEN-GUARD':'open','POS-OPEN-GUARD-TOP':'open','POS-HALF-GUARD':'half','POS-HALF-GUARD-TOP':'half',
  'POS-KNEE-SHIELD':'kneeShield','POS-DEEP-HALF':'deepHalf','POS-RUBBER-GUARD':'rubber','POS-BUTTERFLY-GUARD':'butterfly','POS-SEATED-GUARD':'seated',
  'POS-MOUNT':'mount','POS-S-MOUNT':'mount','POS-SIDE-CONTROL':'side','POS-KESA-GATAME':'side',
  'POS-NORTH-SOUTH':'side','POS-BACK-CONTROL':'back','POS-BACK-TAKEN':'back','POS-TURTLE':'turtle',
};
export function poseForPosition(id:string):Pose|undefined {
  const key=positionMap[id];return key?poses[key]:undefined;
}

export function referenceAthlete():Athlete { return standing(1); }
// Additional position families. These are schematic endpoints, not recordings
// of a particular athlete's movement.
function translated(a:Athlete,d:Vec):Athlete {
  const move=(p:Vec):Vec=>[p[0]+d[0],p[1]+d[1],p[2]+d[2]];
  const both=(p:[Vec,Vec]):[Vec,Vec]=>[move(p[0]),move(p[1])];
  return {...a,head:move(a.head),shoulder:move(a.shoulder),hip:move(a.hip),
    elbows:both(a.elbows),wrists:both(a.wrists),knees:both(a.knees),ankles:both(a.ankles)};
}
const seatedTop=translated(guardTop,[-.35,0,0]);
const standingGuard=standing(1);
const seatedBackRider:Athlete={...backRider,
  head:V(-1.07,1.13),shoulder:V(-1.06,.83),hip:V(-1.08,.34),
  elbows:pair(V(-.83,.66,-.32),V(-.82,.88,.31)),
  wrists:pair(V(-.53,.62,-.2),V(-.52,.79,.2)),
  knees:pair(V(-.43,.28,-.36),V(-.43,.28,.36)),
  ankles:pair(V(.02,.11,-.31),V(.02,.11,.31))};
poses.back={name:'Back control',athletes:[seated,seatedBackRider]};
const dlr:Athlete={...halfBottom,
  knees:pair(V(.34,.64,-.37),V(.22,.35,.26)),
  ankles:pair(V(.77,.46,.08),V(.58,.13,.35))};
const reverseDlr:Athlete={...halfBottom,
  knees:pair(V(.32,.43,-.2),V(.36,.65,.32)),
  ankles:pair(V(.69,.19,-.35),V(.73,.39,.08))};
const spider:Athlete={...guardBottom,
  elbows:pair(V(-.51,.42,-.43),V(-.51,.42,.43)),
  wrists:pair(V(-.12,.58,-.48),V(-.12,.58,.48)),
  knees:pair(V(.27,.72,-.5),V(.27,.72,.5)),
  ankles:pair(V(.6,.72,-.37),V(.6,.72,.37))};
const lasso:Athlete={...guardBottom,
  knees:pair(V(.2,.7,-.48),V(.3,.42,.3)),
  ankles:pair(V(.56,.71,-.3),V(.75,.22,.3))};
const xGuard:Athlete={...halfBottom,
  knees:pair(V(.27,.55,-.16),V(.45,.43,.18)),
  ankles:pair(V(.76,.26,.21),V(.63,.64,-.22))};
const singleX:Athlete={...halfBottom,
  knees:pair(V(.36,.64,-.22),V(.24,.33,.24)),
  ankles:pair(V(.7,.61,.12),V(.59,.11,-.14))};
const seatedLeg:Athlete={...seated,
  knees:pair(V(-.28,.42,-.2),V(-.04,.35,.26)),
  ankles:pair(V(.13,.1,.15),V(.24,.1,-.12))};
const legOther:Athlete={...seated,
  head:V(.86,1.06,.08),shoulder:V(.79,.77,.08),hip:V(.7,.29,.08),
  elbows:pair(V(.47,.53,-.24),V(.47,.53,.37)),
  wrists:pair(V(.19,.42,-.15),V(.19,.42,.24)),
  knees:pair(V(.35,.46,-.17),V(.34,.47,.32)),
  ankles:pair(V(.04,.17,-.09),V(.04,.17,.23)),forward:V(-1,0)};
const fiftyBottom:Athlete={...halfBottom,
  knees:pair(V(.32,.45,-.18),V(.38,.34,.22)),
  ankles:pair(V(.72,.26,.16),V(.72,.13,-.17))};
const saddleBottom:Athlete={...fiftyBottom,
  knees:pair(V(.27,.6,-.25),V(.39,.31,.19)),
  ankles:pair(V(.72,.46,.1),V(.65,.12,-.18))};
const headTop:Athlete={...turtle,
  head:V(-.9,.8),shoulder:V(-.58,.73),hip:V(.11,.48),
  elbows:pair(V(-.79,.48,-.24),V(-.53,.47,.25)),
  wrists:pair(V(-.94,.39,-.12),V(-.76,.38,.13)),
  knees:pair(V(.22,.2,-.31),V(.39,.2,.31)),
  ankles:pair(V(.48,.08,-.33),V(.65,.08,.33))};
const headBottom:Athlete={...turtle,
  head:V(-.85,.48),shoulder:V(-.52,.5),hip:V(.12,.53)};
const kneeTop:Athlete={...sideTop,
  head:V(-.38,1.12,.24),shoulder:V(-.16,.86,.26),hip:V(.31,.61,.43),
  knees:pair(V(.02,.35,.18),V(.57,.13,.85)),
  ankles:pair(V(.37,.12,.3),V(.97,.08,.98))};
const northTop:Athlete={...sideTop,
  head:V(.56,.78),shoulder:V(.26,.59),hip:V(-.47,.46),
  elbows:pair(V(.43,.31,-.3),V(.43,.31,.3)),
  wrists:pair(V(.7,.23,-.23),V(.7,.23,.23)),
  knees:pair(V(-.72,.14,-.25),V(-.72,.14,.25)),
  ankles:pair(V(-1,.09,-.27),V(-1,.09,.27)),forward:V(1,0)};
const headStanding:Athlete={...standing(-1),
  head:V(.09,1.27),shoulder:V(.33,1.31),hip:V(.74,.86),
  elbows:pair(V(-.1,1.13,-.29),V(-.1,1.13,.29)),
  wrists:pair(V(-.3,1.2,-.12),V(-.3,1.2,.12))};
const shot:Athlete={...standing(1),
  head:V(-.13,1.04),shoulder:V(.12,.86),hip:V(.57,.53),
  elbows:pair(V(-.04,.62,-.28),V(-.04,.62,.28)),
  wrists:pair(V(-.42,.44,-.18),V(-.42,.44,.18)),
  knees:pair(V(.18,.3,-.18),V(.83,.28,.2)),
  ankles:pair(V(.3,.09,-.21),V(1.03,.09,.23)),forward:V(-1,0)};
const sprawl:Athlete={...standing(-1),
  head:V(.0,.67),shoulder:V(.3,.58),hip:V(.91,.37),
  elbows:pair(V(.03,.33,-.3),V(.03,.33,.3)),
  wrists:pair(V(-.28,.1,-.2),V(-.28,.1,.2)),
  knees:pair(V(1.28,.25,-.24),V(1.28,.25,.24)),
  ankles:pair(V(1.65,.09,-.26),V(1.65,.09,.26)),forward:V(-1,0)};
const armbarBottom:Athlete={...guardBottom,
  head:V(-1.02,.26,-.1),shoulder:V(-.67,.26),hip:V(-.02,.25),
  elbows:pair(V(-.38,.5,-.18),V(-.31,.48,.14)),
  wrists:pair(V(.03,.57,-.08),V(.02,.59,.1)),
  knees:pair(V(.24,.61,-.31),V(.18,.58,.3)),
  ankles:pair(V(.43,.43,-.13),V(.44,.4,.11))};
const triangleBottom:Athlete={...guardBottom,
  knees:pair(V(.21,.75,-.36),V(.18,.67,.29)),
  ankles:pair(V(.51,.72,.12),V(.23,.84,-.13))};
const lowTop:Athlete={...guardTop,
  head:V(.28,.74),shoulder:V(.47,.63),hip:V(.91,.36),
  elbows:pair(V(.21,.46,-.34),V(.21,.46,.34)),
  wrists:pair(V(-.04,.41,-.24),V(-.04,.41,.24))};

// Guard-specific endpoints. These are authored schematics based on the
// publicly described positions, not reconstructions of third-party footage.
const butterflyBottom:Athlete={...seated,
  knees:pair(V(-.28,.51,-.47),V(-.28,.51,.47)),
  ankles:pair(V(.13,.43,-.16),V(.13,.43,.16))};
const butterflyTop:Athlete=translated(guardTop,[-.12,0,0]);
const halfTop:Athlete={...lowTop,
  head:V(.02,.87,.08),shoulder:V(.22,.65,.12),hip:V(.64,.47,.22),
  knees:pair(V(.35,.15,.04),V(.72,.14,.58)),
  ankles:pair(V(.58,.09,-.08),V(1.06,.09,.63))};
const halfRecovered:Athlete={...halfBottom,
  head:V(-1,.32,-.18),shoulder:V(-.68,.29,-.15),hip:V(-.04,.25,-.1),
  knees:pair(V(.28,.49,-.31),V(.32,.24,.19)),
  ankles:pair(V(.58,.27,.09),V(.57,.1,-.14))};
const kneeShieldBottom:Athlete={...halfRecovered,
  knees:pair(V(.23,.68,-.35),V(.32,.25,.19)),
  ankles:pair(V(.58,.55,.1),V(.57,.1,-.14))};
const deepHalfBottom:Athlete={...halfRecovered,
  head:V(-.05,.27,-.38),shoulder:V(-.37,.25,-.32),hip:V(-.84,.23,-.22),
  elbows:pair(V(-.23,.43,-.35),V(-.18,.38,-.06)),
  wrists:pair(V(.12,.46,-.12),V(.12,.42,.05)),
  knees:pair(V(.02,.46,-.18),V(.02,.24,.23)),
  ankles:pair(V(.48,.29,.12),V(.43,.11,-.13))};
const deepHalfTop:Athlete={...halfTop,
  head:V(-.05,.88,.17),shoulder:V(.16,.67,.15),hip:V(.48,.45,.22),
  knees:pair(V(.23,.17,-.06),V(.74,.14,.48)),
  ankles:pair(V(.5,.09,-.09),V(1.12,.09,.5))};
const rubberBottom:Athlete={...guardBottom,
  knees:pair(V(.23,.72,-.37),V(.35,.46,.37)),
  ankles:pair(V(.44,.73,.22),V(.55,.59,.15)),
  elbows:pair(V(-.36,.45,-.34),V(-.28,.48,.35)),
  wrists:pair(V(-.03,.55,-.19),V(.04,.59,.17))};
const rubberTop:Athlete={...lowTop,
  head:V(.24,.73,.04),shoulder:V(.47,.62,.04),hip:V(.91,.36,.04)};
Object.assign(poses,{
  butterfly:{name:'Butterfly guard',athletes:[butterflyBottom,butterflyTop]},
  half:{name:'Half guard',athletes:[halfRecovered,halfTop]},
  kneeShield:{name:'Knee shield',athletes:[kneeShieldBottom,halfTop]},
  deepHalf:{name:'Deep half guard',athletes:[deepHalfBottom,deepHalfTop]},
  rubber:{name:'Rubber guard',athletes:[rubberBottom,rubberTop]},
  dlr:{name:'De la Riva guard',athletes:[dlr,standingGuard]},
  reverseDlr:{name:'Reverse De la Riva guard',athletes:[reverseDlr,standingGuard]},
  spider:{name:'Spider guard',athletes:[spider,guardTop]},
  lasso:{name:'Lasso guard',athletes:[lasso,guardTop]},
  x:{name:'X-guard',athletes:[xGuard,standingGuard]},
  singleX:{name:'Single-leg X-guard',athletes:[singleX,standingGuard]},
  fifty:{name:'50/50',athletes:[fiftyBottom,legOther]},
  ashi:{name:'Ashi garami',athletes:[singleX,legOther]},
  saddle:{name:'Saddle',athletes:[saddleBottom,legOther]},
  legs:{name:'Leg entanglement',athletes:[halfBottom,legOther]},
  frontHead:{name:'Front headlock',athletes:[headBottom,headTop]},
  knee:{name:'Knee on belly',athletes:[supine,kneeTop]},
  headquarters:{name:'Headquarters',athletes:[halfBottom,seatedTop]},
  legDrag:{name:'Leg drag position',athletes:[{...halfBottom,knees:pair(V(.33,.38,.24),V(.41,.29,.42)),ankles:pair(V(.7,.11,.26),V(.79,.09,.45))},sideTop]},
  north:{name:'North-south',athletes:[supine,northTop]},
  scarf:{name:'Scarf hold',athletes:[supine,{...sideTop,head:V(-.72,.96,.32),shoulder:V(-.48,.7,.32),hip:V(-.07,.4,.66)}]},
  scramble:{name:'Scramble',athletes:[{...turtle,hip:V(.12,.54)},headTop]},
  seatedGuard:{name:'Seated guard',athletes:[seated,seatedTop]},
  armbar:{name:'Armbar family',athletes:[armbarBottom,{...lowTop,elbows:pair(V(.16,.45,-.12),V(.28,.48,.28)),wrists:pair(V(-.02,.52,-.08),V(.02,.56,.12))}]},
  triangle:{name:'Triangle family',athletes:[triangleBottom,lowTop]},
  choke:{name:'Front headlock family',athletes:[headBottom,headTop]},
  collar:{name:'Collar-control family',athletes:[guardBottom,lowTop]},
  lock:{name:'Arm-lock family',athletes:[supine,sideTop]},
  legLock:{name:'Leg-lock family',athletes:[saddleBottom,legOther]},
} satisfies Record<string,Pose>);
Object.assign(positionMap,{
  'POS-50-50':'fifty','POS-ASHI-GARAMI':'ashi','POS-DE-LA-RIVA':'dlr',
  'POS-REVERSE-DE-LA-RIVA':'reverseDlr','POS-SPIDER-GUARD':'spider','POS-LASSO-GUARD':'lasso',
  'POS-X-GUARD':'x','POS-SINGLE-LEG-X':'singleX','POS-SADDLE':'saddle','POS-LEG-ENTANGLEMENT':'legs',
  'POS-FRONT-HEADLOCK':'frontHead','POS-KNEE-ON-BELLY':'knee','POS-HEADQUARTERS':'headquarters',
  'POS-LEG-DRAG':'legDrag','POS-NORTH-SOUTH':'north','POS-KESA-GATAME':'scarf',
  'POS-SCRAMBLE':'scramble','POS-SEATED-GUARD':'seatedGuard','POS-NE-WAZA':'side'
});

// Where the graph lacks a specific start position, show a labeled family
// schematic. This mapping does not assert a new graph relationship.
const techniqueFamilies:Record<string,string>={
  'TECH-GP-ANACONDA-CHOKE':'choke','TECH-GP-DARCE-CHOKE':'choke','TECH-GP-GUILLOTINE-CHOKE':'choke',
  'TECH-GP-BASEBALL-BAT-CHOKE':'collar','TECH-GP-INSIDE-HEEL-HOOK-SADDLE':'legLock',
  'TECH-GP-KNEEBAR':'legLock','TECH-GP-STRAIGHT-ANKLE-LOCK':'legLock','TECH-GP-TOE-HOLD':'legLock',
  'TECH-OMOPLATA-SWEEP':'closed',
  'TECH-JUDO-069':'scarf','TECH-JUDO-070':'scarf','TECH-JUDO-071':'scarf','TECH-JUDO-072':'side',
  'TECH-JUDO-073':'north','TECH-JUDO-074':'north','TECH-JUDO-075':'side','TECH-JUDO-076':'mount',
  'TECH-JUDO-077':'side','TECH-JUDO-078':'side','TECH-JUDO-079':'collar','TECH-JUDO-080':'collar',
  'TECH-JUDO-081':'collar','TECH-JUDO-083':'back','TECH-JUDO-084':'side','TECH-JUDO-085':'side',
  'TECH-JUDO-086':'side','TECH-JUDO-087':'collar','TECH-JUDO-088':'collar','TECH-JUDO-089':'triangle',
  'TECH-JUDO-090':'closed','TECH-JUDO-094':'armbar','TECH-JUDO-096':'armbar',
  'TECH-JUDO-097':'armbar','TECH-JUDO-098':'armbar','TECH-JUDO-099':'triangle','TECH-JUDO-100':'legLock',
};
export function poseForTechnique(id:string):Pose|undefined {
  const key=techniqueFamilies[id];return key?poses[key]:undefined;
}

// Schematic defensive movements applied to the linked position's athletes.
// The pose is deliberately labeled as a family preview in the UI.
export function reactionPose(base:Pose,name:string):Pose|undefined {
  const a=base.athletes[0],b=base.athletes[1];
  const n=name.toLowerCase();
  // Local coordinates follow each athlete's facing direction and hip height.
  const local=(person:Athlete,f:number,y:number,s:number):Vec=>[
    person.hip[0]+person.forward[0]*f+person.side[0]*s,
    Math.max(.09,person.hip[1]+y),
    person.hip[2]+person.forward[2]*f+person.side[2]*s
  ];
  let changed:Athlete;
  if(/sprawl/.test(n))return {name:'Sprawl family',athletes:[shot,sprawl]};
  if(/wrestle up|snap down|neck exposed/.test(n))return {name:'Standing entry family',athletes:[shot,headStanding]};
  if(/stack|posture/.test(n))return {name:'Posture family',athletes:[a,{...b,
    head:local(b,-.04,.78,0),shoulder:local(b,-.02,.48,0)}]};
  if(/knee shield|catch half|bridge|recover half/.test(n))changed={...a,
    knees:pair(local(a,.32,.36,-.2),local(a,.32,.16,.22)),
    ankles:pair(local(a,.65,.12,-.12),local(a,.66,-.1,.22))};
  else if(/frame|wrist defense|strip|retract|straighten the arm|post the free hand/.test(n)){
    const shoulder=a.shoulder;
    const arm=(f:number,y:number,s:number):Vec=>[
      shoulder[0]+a.forward[0]*f+a.side[0]*s,Math.max(.09,shoulder[1]+y),
      shoulder[2]+a.forward[2]*f+a.side[2]*s];
    changed={...a,elbows:pair(arm(.15,-.2,-.23),arm(.15,-.2,.23)),
      wrists:pair(arm(.37,-.04,-.13),arm(.37,-.04,.13))};
  }
  else if(/heel|knee line|straighten the leg|trapped leg/.test(n))changed={...a,
    knees:pair(local(a,.27,.12,-.22),local(a,.39,.1,.22)),
    ankles:pair(local(a,.64,-.15,-.23),local(a,.76,-.15,.22))};
  else if(/base|grapevine|switch hips|re-square|turn in|hip escape|hook|sit out|seatbelt/.test(n))
    changed={...a,knees:pair(local(a,.23,.08,-.43),local(a,.33,.15,.35)),
      ankles:pair(local(a,.55,-.19,-.43),local(a,.66,-.18,.35))};
  else return undefined;
  return {name:'Reaction family',athletes:[changed,b]};
}

// Authored, simplified key poses for standalone technique previews.
// These are movement schematics, not frame-by-frame instructional recordings.
export type MotionFrame = {label:string;pose:Pose};
export type TechniqueMotion = {frames:MotionFrame[]};
const frame=(label:string,a:Athlete,b:Athlete):MotionFrame=>({label,pose:{name:label,athletes:[a,b]}});
const rising:Athlete={...guardTop,
  head:V(.65,1.43),shoulder:V(.69,1.1),hip:V(.85,.68),
  elbows:pair(V(.37,.88,-.33),V(.37,.88,.33)),
  wrists:pair(V(.1,.65,-.24),V(.1,.65,.24)),
  knees:pair(V(.53,.4,-.22),V(1.03,.38,.24)),
  ankles:pair(V(.47,.09,-.24),V(1.13,.09,.26))};
const closedForBreak:Athlete={...guardBottom,
  knees:pair(V(.52,.54,-.46),V(.52,.54,.46)),
  ankles:pair(V(1.13,.37,.08),V(1.12,.36,-.08))};
const guardBreak:TechniqueMotion={frames:[
  frame('Closed guard',closedForBreak,guardTop),
  frame('Posture rising',closedForBreak,rising),
  frame('Standing posture',{...guardBottom,knees:pair(V(.32,.5,-.46),V(.4,.48,.4)),ankles:pair(V(.72,.3,-.34),V(.8,.27,.32))},standing(1)),
  frame('Open guard',halfBottom,standing(1))
]};
const sittingSweep:TechniqueMotion={frames:[
  frame('Closed guard',guardBottom,guardTop),
  frame('Sit up',{...seated,hip:V(-.4,.3),head:V(-.4,1.12),shoulder:V(-.4,.82)},lowTop),
  frame('Weight shifts',{...mountTop,head:V(.04,1.16),shoulder:V(.03,.9),hip:V(.05,.53)}, {...supine,head:V(.62,.48,.3),shoulder:V(.41,.48,.3),hip:V(.03,.38,.13)}),
  frame('Mount',mountTop,supine)
]};
const closedArmbar:TechniqueMotion={frames:[
  frame('Closed guard',guardBottom,guardTop),
  frame('Angle changes',{...armbarBottom,head:V(-.91,.3,-.18),knees:pair(V(.2,.72,-.35),V(.12,.62,.35))},lowTop),
  frame('Armbar position',armbarBottom,poses.armbar.athletes[1])
]};
const triangleMotion:TechniqueMotion={frames:[
  frame('Closed guard',guardBottom,guardTop),
  frame('Leg position changes',{...triangleBottom,ankles:pair(V(.65,.46,.08),V(.19,.73,-.17))},lowTop),
  frame('Triangle position',triangleBottom,lowTop)
]};
const kneeCut:TechniqueMotion={frames:[
  frame('Half guard',halfBottom,guardTop),
  frame('Passing position',{...halfBottom,knees:pair(V(.31,.48,-.14),V(.37,.32,.32))},
    {...kneeTop,head:V(.04,1.03),shoulder:V(.14,.77),hip:V(.62,.49,.3)}),
  frame('Side control',supine,sideTop)
]};
const mountEscape:TechniqueMotion={frames:[
  frame('Mount',supine,mountTop),
  frame('Bridge',{...supine,hip:V(.02,.62),knees:pair(V(.5,.56,-.24),V(.5,.56,.24))},
    {...mountTop,head:V(-.42,1.33,-.24),shoulder:V(-.25,1.02,-.2),hip:V(.06,.8,-.12)}),
  frame('Reversal',mountTop,supine)
]};
const doubleLeg:TechniqueMotion={frames:[
  frame('Standing engagement',standing(1),standing(-1)),
  frame('Level change',shot,standing(-1)),
  frame('Ground position',sideTop,supine)
]};
const butterflySweep:TechniqueMotion={frames:[
  frame('Seated guard',seated,seatedTop),
  frame('Off-balance',{...seated,head:V(-.95,.72,-.25),shoulder:V(-.9,.52,-.18),hip:V(-.78,.26)},
    {...seatedTop,head:V(.2,.8,-.25),shoulder:V(.38,.6,-.21),hip:V(.66,.3)}),
  frame('Side control',sideTop,supine)
]};
const backControl:TechniqueMotion={frames:[
  frame('Back control',seated,seatedBackRider),
  frame('Arms reposition',{...seated,elbows:pair(V(-.45,.6,-.32),V(-.45,.6,.32))},
    {...seatedBackRider,elbows:pair(V(-.87,.7,-.27),V(-.86,.83,.27)),
      wrists:pair(V(-.59,.78,-.1),V(-.59,.78,.1))}),
  frame('Rear control',{...seated,elbows:pair(V(-.45,.6,-.32),V(-.45,.6,.32))},
    {...seatedBackRider,elbows:pair(V(-.85,.72,-.25),V(-.84,.85,.25)),
      wrists:pair(V(-.6,.82,-.08),V(-.6,.82,.08))})
]};
const frontControl:TechniqueMotion={frames:[
  frame('Front headlock',headBottom,headTop),
  frame('Control changes',{...headBottom,head:V(-.84,.39,-.08),shoulder:V(-.52,.48,-.08)},
    {...headTop,shoulder:V(-.57,.7),elbows:pair(V(-.78,.47,-.18),V(-.63,.49,.18)),
      wrists:pair(V(-.91,.43,-.05),V(-.86,.43,.05))}),
  frame('Front control',{...headBottom,head:V(-.83,.35,-.1)},
    {...headTop,head:V(-.94,.74),shoulder:V(-.58,.68)})
]};
const butterflyToHalf:TechniqueMotion={frames:[
  frame('Butterfly guard',butterflyBottom,butterflyTop),
  frame('Guard shifts to one side',{...halfRecovered,hip:V(-.29,.29,-.08),
    shoulder:V(-.74,.46,-.1),head:V(-.98,.65,-.1)},halfTop),
  frame('Half guard',halfRecovered,halfTop)
]};
const butterflyToDeepHalf:TechniqueMotion={frames:[
  frame('Butterfly guard',butterflyBottom,butterflyTop),
  frame('Move underneath',{...deepHalfBottom,hip:V(-.68,.26,-.2),
    shoulder:V(-.34,.33,-.25),head:V(-.04,.36,-.3)},deepHalfTop),
  frame('Deep half guard',deepHalfBottom,deepHalfTop)
]};
const butterflyToX:TechniqueMotion={frames:[
  frame('Butterfly guard',butterflyBottom,butterflyTop),
  frame('Leg position changes',{...xGuard,hip:V(-.48,.28,-.04),
    shoulder:V(-.79,.38,-.04),head:V(-1.04,.43,-.04)},standingGuard),
  frame('X-guard',xGuard,standingGuard)
]};
// An optional guard-context preview for the shared guillotine node.
const guardGuillotineBottom:Athlete={...guardBottom,
  head:V(-.58,.92,-.08),shoulder:V(-.55,.65,-.06),hip:V(-.15,.27,-.02),
  elbows:pair(V(-.27,.71,-.22),V(-.25,.68,.18)),
  wrists:pair(V(-.09,.79,-.08),V(-.08,.76,.05)),
  knees:pair(V(.22,.58,-.39),V(.22,.57,.39)),
  ankles:pair(V(.69,.43,-.18),V(.69,.43,.18))};
const guardGuillotineTop:Athlete={...lowTop,
  head:V(-.12,.77,.04),shoulder:V(.22,.61,.04),hip:V(.81,.36,.04),
  elbows:pair(V(.17,.4,-.27),V(.17,.4,.3)),
  wrists:pair(V(-.05,.38,-.2),V(-.05,.38,.21)),
  knees:pair(V(.63,.14,-.3),V(.63,.14,.34)),
  ankles:pair(V(1.12,.09,-.3),V(1.12,.09,.34))};
const rubberToGuillotine:TechniqueMotion={frames:[
  frame('Rubber guard',rubberBottom,rubberTop),
  frame('Guard opens',{...guardGuillotineBottom,head:V(-.76,.63,-.08),
    shoulder:V(-.63,.46,-.06),hip:V(-.13,.25,-.02)},guardGuillotineTop),
  frame('Seated guillotine context',guardGuillotineBottom,guardGuillotineTop)
]};
export function guardContextMotion(id:string,position:string):TechniqueMotion|undefined {
  return id==='TECH-GP-GUILLOTINE-CHOKE'&&position==='POS-RUBBER-GUARD'?rubberToGuillotine:undefined;
}
const kneeOnBellyEscape:TechniqueMotion={frames:[
  frame('Knee on belly',supine,kneeTop),
  frame('Turn to the side',{...halfRecovered,hip:V(.02,.26,-.08),
    head:V(-1,.3,-.13),shoulder:V(-.68,.28,-.12),
    knees:pair(V(.08,.49,-.35),V(.3,.26,.2))},
    {...kneeTop,hip:V(.52,.54,.35),knees:pair(V(.24,.34,.1),V(.78,.14,.69))}),
  frame('Knee shield recovered',kneeShieldBottom,halfTop)
]};
// Contextual previews for the curriculum additions. These show possible
// movements and do not imply a guaranteed outcome.
const standingArmDrag:TechniqueMotion={frames:[
  frame('Standing engagement',standing(1),standing(-1)),
  frame('Angle changes',{...standing(1),hip:V(.65,.87,-.15),shoulder:V(.42,1.37,-.19),
    head:V(.39,1.7,-.2),wrists:pair(V(-.06,1.26,-.17),V(.03,1.23,-.06))},
    {...standing(-1),shoulder:V(-.36,1.36,-.2),head:V(-.32,1.69,-.25),hip:V(-.75,.87,.02)}),
  frame('Side angle',{...standing(1),hip:V(.33,.87,-.43),shoulder:V(.04,1.35,-.44),
    head:V(-.02,1.68,-.44),wrists:pair(V(-.35,1.22,-.29),V(-.29,1.23,-.2))},
    {...standing(-1),hip:V(-.72,.87,.03),shoulder:V(-.37,1.36,-.12),head:V(-.35,1.69,-.13)})
]};
const kimuraBackTake:TechniqueMotion={frames:[
  frame('Closed guard context',guardBottom,guardTop),
  frame('Angle toward the back',{...seated,hip:V(-.46,.29,-.2),
    shoulder:V(-.55,.73,-.18),head:V(-.56,1.02,-.18)},lowTop),
  frame('Back control if established',seated,seatedBackRider)
]};
const trianglePosture:TechniqueMotion={frames:[
  frame('Early triangle context',triangleBottom,lowTop),
  frame('Posture attempt',triangleBottom,{...guardTop,head:V(.46,1.04),shoulder:V(.57,.8)}),
  frame('Posture recovered if successful',guardBottom,guardTop)
]};
const kneeBellySingle:TechniqueMotion={frames:[
  frame('Knee on belly',supine,kneeTop),
  frame('Come up',{...seated,hip:V(-.56,.29),head:V(-.62,1.12),shoulder:V(-.61,.82)},
    {...kneeTop,hip:V(.57,.66,.48)}),
  frame('Single-leg entry',shot,standing(-1))
]};
const motionMap:Record<string,TechniqueMotion>={
  'TECH-ARM-DRAG':standingArmDrag,
  'TECH-KIMURA-BACK-TAKE':kimuraBackTake,
  'TECH-TRIANGLE-POSTURE-RECOVERY':trianglePosture,
  'TECH-KNEE-ON-BELLY-SINGLE-LEG-ENTRY':kneeBellySingle,
  'TECH-KNEE-ON-BELLY-ESCAPE':kneeOnBellyEscape,
  'TECH-BUTTERFLY-TO-HALF-GUARD':butterflyToHalf,
  'TECH-BUTTERFLY-TO-DEEP-HALF':butterflyToDeepHalf,
  'TECH-GP-X-GUARD-ENTRY':butterflyToX,
  'TECH-GP-STANDING-GUARD-BREAK':guardBreak,
  'TECH-HIP-BUMP-SWEEP':sittingSweep,
  'TECH-ARMBAR-CLOSED-GUARD':closedArmbar,
  'TECH-WBC-011':triangleMotion,
  'TECH-GP-KNEE-CUT-PASS':kneeCut,
  'TECH-GP-UPA-ESCAPE':mountEscape,
  'TECH-GP-DOUBLE-LEG-TAKEDOWN':doubleLeg,
  'TECH-GP-BUTTERFLY-SWEEP':butterflySweep,
  'TECH-GP-REAR-NAKED-CHOKE':backControl,
  'TECH-GP-GUILLOTINE-CHOKE':frontControl,
};
export function motionForTechnique(id:string):TechniqueMotion|undefined {return motionMap[id]}
