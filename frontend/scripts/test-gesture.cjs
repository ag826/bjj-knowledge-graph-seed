const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText,f);
const {classifyHand,GestureInterpreter,MultiHandInterpreter,SelectedHandInterpreter}=require('../src/gestureNavigation.ts');
function hand(extended){
  const p=Array.from({length:21},()=>({x:.5,y:.8,z:0}));
  p[0]={x:.5,y:.9,z:0};p[4]={x:.25,y:.7,z:0};
  for(let j=0;j<4;j++){
    const k=5+j*4,x=.38+j*.08;
    p[k]={x,y:.62,z:0};p[k+1]={x,y:.5,z:0};
    p[k+2]={x,y:extended[j]?.39:.65,z:0};
    p[k+3]={x,y:extended[j]?.26:.69,z:0};
  }
  return p;
}
const palm=hand([1,1,1,1]),point=hand([1,0,0,0]),fist=hand([0,0,0,0]);
const pinch=hand([1,1,1,1]);pinch[4]={...pinch[8]};
assert.equal(classifyHand(palm),'orbit');
assert.equal(classifyHand(point),'point');
assert.equal(classifyHand(fist),'zoom');
assert.equal(classifyHand(pinch),'pan');
assert.equal(classifyHand([]),'unknown');
const i=new GestureInterpreter();
i.update(point,0);i.update(point,150);
assert.equal(i.update(point,1000).filter(a=>a.kind==='focus').length,1);
assert.equal(i.update(point,1200).filter(a=>a.kind==='focus').length,0);
assert.equal(i.update([],1300)[0].kind,'idle');
i.update(palm,1400);i.update(palm,1550);
const moved=palm.map(p=>({...p,x:p.x+.04}));
assert(i.update(moved,1650).some(a=>a.kind==='orbit'&&a.dx<0));
const shift=(h,x,y=0)=>h.map(p=>({...p,x:p.x+x,y:p.y+y}));
const pair=(gap=0)=>[shift(palm,-.23-gap),shift(palm,.23+gap)];
const multi=new MultiHandInterpreter();
assert.equal(multi.update(pair(),0)[0].kind,'idle');
multi.update(pair(),220);
multi.update(pair(),400);
assert.equal(multi.mode,'two');
assert(multi.update(pair().map(h=>shift(h,.04)),500).some(a=>a.kind==='pan'));
const zoom=new MultiHandInterpreter();
zoom.update(pair(),0);zoom.update(pair(),220);zoom.update(pair(),400);
assert(zoom.update(pair(.04),500).some(a=>a.kind==='zoom'&&a.factor>1));
const rotate=new MultiHandInterpreter();
rotate.update(pair(),0);rotate.update(pair(),220);rotate.update(pair(),400);
const turned=pair().map((h,i)=>shift(h,0,i?.06:-.06));
assert(rotate.update(turned,500).some(a=>a.kind==='rotate'));
const select=new MultiHandInterpreter();
select.update([point,pinch],0);select.update([point,pinch],220);
select.update([point,pinch],400);
assert(select.update([pinch,point],600).some(a=>a.kind==='focus'));
assert(!select.update([point,pinch],800).some(a=>a.kind==='focus'));
assert.equal(select.update([palm],850)[0].kind,'idle');
select.update([palm],1060);
assert.equal(select.mode,'one');
assert.equal(select.update([],1100)[0].kind,'idle');
const chosen=new SelectedHandInterpreter();
chosen.update([palm],0,1,'one');chosen.update([palm],160,1,'one');
assert(chosen.update([palm],260,1,'one').length===0);
assert.equal(chosen.update([palm],300,1,'two')[0].kind,'idle');
chosen.update(pair(),400,1,'two');chosen.update(pair(),620,1,'two');
assert(chosen.update(pair(),820,1,'two').every(a=>a.kind==='idle'||a.kind==='pan'));
assert.equal(chosen.update([palm],900,1,'two')[0].kind,'idle');
assert.equal(chosen.update([point],1000,1,'one')[0].kind,'idle');
console.log('Gesture navigation checks passed.');
