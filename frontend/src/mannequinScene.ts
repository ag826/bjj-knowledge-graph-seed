import * as THREE from 'three';
import type { Athlete, Vec } from './poseIllustration';

const vec=(p:Vec)=>new THREE.Vector3(...p);
const lerp=(a:Vec,b:Vec,t:number):Vec=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const shift=(a:Vec,b:Vec,k:number):Vec=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const up=new THREE.Vector3(0,1,0);

// Open fabric shells with shallow, deterministic folds. Local Y runs from
// the beginning of a limb to its end.
function fabricShell(profile:[number,number][], folds:number, strength:number) {
  const positions:number[]=[], indices:number[]=[];
  const count=32;
  profile.forEach(([y,r],row)=>{
    for(let j=0;j<count;j++){
      const t=j/count*Math.PI*2;
      const ripple=1+strength*(Math.sin(t*folds+row*.34)+.35*Math.sin(t*(folds+3)-row*.41));
      positions.push(Math.cos(t)*r*ripple,y,Math.sin(t)*r*ripple);
      if(row<profile.length-1){
        const a=row*count+j,b=row*count+(j+1)%count;
        indices.push(a,a+count,b,b,a+count,b+count);
      }
    }
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

type Rig = {
  torso:THREE.Mesh; head:THREE.Mesh; neck:THREE.Mesh; pelvis:THREE.Mesh;
  limbs:THREE.Mesh[]; joints:THREE.Mesh[]; shoulders:THREE.Mesh[]; hands:THREE.Mesh[]; feet:THREE.Mesh[];
  cuffs:THREE.Mesh[]; lapels:THREE.Mesh[]; belt:THREE.Mesh; knot:THREE.Mesh;
  tails:THREE.Mesh[]; collar:THREE.Mesh; shadows:THREE.Mesh[];
};

/** A reusable, articulated mannequin scene. All dimensions are in pose units. */
export class MannequinScene {
  private renderer:THREE.WebGLRenderer;
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(38,1,.1,60);
  private sphere=new THREE.SphereGeometry(1,20,14);
  private taper=new THREE.CylinderGeometry(.78,1,1,16,1);
  private torsoShape=new THREE.LatheGeometry([
    new THREE.Vector2(.72,-.5),new THREE.Vector2(.88,-.43),
    new THREE.Vector2(.87,-.22),new THREE.Vector2(.96,.05),
    new THREE.Vector2(1.07,.29),new THREE.Vector2(.94,.43),new THREE.Vector2(.62,.5)
  ],24);
  private giTorso=fabricShell([
    [-.72,1.02],[-.68,1.02],[-.54,.96],[-.38,.87],[-.25,.86],
    [-.05,.92],[.16,1.01],[.31,1.04],[.41,.91],[.5,.59]
  ],7,.045);
  private fabricLimb=fabricShell([
    [-.5,1],[-.46,1],[-.3,.98],[-.1,.91],[.12,.87],[.3,.86],[.46,.88],[.5,.88]
  ],5,.045);
  private collarRing=new THREE.TorusGeometry(1,.16,8,32);
  private cylinder=new THREE.CylinderGeometry(1,1,1,24);
  private box=new THREE.BoxGeometry(1,1,1);
  private resources:(THREE.Material|THREE.BufferGeometry|THREE.Texture)[]=[];
  private rigs:Rig[]=[];
  private materials:THREE.MeshStandardMaterial[][]=[];
  private shadowMaterial:THREE.MeshBasicMaterial;
  private shadowShape=new THREE.PlaneGeometry(1,1);
  private lastWidth=0;
  private lastHeight=0;
  private disposed=false;

  constructor(canvas:HTMLCanvasElement,private gi:boolean) {
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
    this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.25;
    this.scene.background=new THREE.Color('#101b2b');
    this.scene.fog=new THREE.Fog('#101b2b',12,25);
    this.scene.add(new THREE.HemisphereLight(0xdceaff,0x48556d,2.1));
    const key=new THREE.DirectionalLight(0xfff2e4,2.8);
    key.position.set(-3,7,4);this.scene.add(key);
    const rim=new THREE.DirectionalLight(0x8db9ff,2.2);
    rim.position.set(3,3,-4);this.scene.add(rim);
    const fill=new THREE.DirectionalLight(0xffe5dc,.55);
    fill.position.set(1,2,5);this.scene.add(fill);

    const floorMat=new THREE.MeshStandardMaterial({color:0x18283e,roughness:1,metalness:0});
    const floorGeo=new THREE.PlaneGeometry(40,40);
    const floor=new THREE.Mesh(floorGeo,floorMat);
    floor.rotation.x=-Math.PI/2;floor.position.y=-.025;this.scene.add(floor);
    const grid=new THREE.GridHelper(16,32,0x6585b2,0x48658b);
    const gridMat=grid.material as THREE.Material;
    gridMat.transparent=true;gridMat.opacity=.25;gridMat.depthWrite=false;
    grid.position.y=-.015;this.scene.add(grid);
    const canvasShadow=document.createElement('canvas');canvasShadow.width=128;canvasShadow.height=128;
    const ctx=canvasShadow.getContext('2d');
    if(ctx){
      const g=ctx.createRadialGradient(64,64,2,64,64,62);
      g.addColorStop(0,'rgba(0,0,0,.52)');g.addColorStop(.48,'rgba(0,0,0,.25)');g.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    }
    const shadowTex=new THREE.CanvasTexture(canvasShadow);
    this.shadowMaterial=new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.85});
    this.resources.push(floorMat,floorGeo,grid.geometry,gridMat,shadowTex,this.shadowMaterial,
      this.sphere,this.taper,this.torsoShape,this.giTorso,this.fabricLimb,this.collarRing,this.cylinder,this.box,this.shadowShape);
    const material=(color:number,roughness:number)=>{
      const m=new THREE.MeshStandardMaterial({color,roughness,metalness:0});
      this.resources.push(m);return m;
    };
    const skin=material(0xaeb9c6,.62),belt=material(0x242b35,.87);
    for(const [color,trim] of [[0x326cf0,0x668ff3],[0xe74849,0xf37470]]){
      const cloth=material(color,gi?.88:.68),accent=material(trim,.86);
      this.materials.push([cloth,accent,gi?skin:cloth,belt]);
      const mesh=(geometry:THREE.BufferGeometry,mat:THREE.Material)=>{
        const m=new THREE.Mesh(geometry,mat);this.scene.add(m);return m;
      };
      const shadows=Array.from({length:4},()=>{
        const m=mesh(this.shadowShape,this.shadowMaterial);m.rotation.x=-Math.PI/2;return m;
      });
      this.rigs.push({
        torso:mesh(this.gi?this.giTorso:this.torsoShape,cloth),head:mesh(this.sphere,skin),
        neck:mesh(this.taper,skin),pelvis:mesh(this.sphere,cloth),
        limbs:Array.from({length:8},(_,i)=>mesh(gi?this.fabricLimb:this.taper,gi?cloth:(i===2||i===6?cloth:skin))),
        joints:Array.from({length:4},()=>mesh(this.sphere,gi?cloth:skin)),
        shoulders:Array.from({length:2},()=>mesh(this.sphere,gi?cloth:skin)),
        hands:Array.from({length:2},()=>mesh(this.sphere,skin)),
        feet:Array.from({length:2},()=>mesh(this.sphere,skin)),
        cuffs:Array.from({length:4},()=>mesh(this.cylinder,accent)),
        lapels:Array.from({length:2},()=>mesh(this.box,accent)),
        belt:mesh(this.cylinder,belt),knot:mesh(this.sphere,belt),
        tails:Array.from({length:2},()=>mesh(this.box,belt)),
        collar:mesh(this.collarRing,accent),shadows
      });
    }
  }

  private ellipsoid(mesh:THREE.Mesh,p:Vec,scale:Vec,axis?:THREE.Vector3){
    mesh.position.copy(vec(p));mesh.scale.set(...scale);
    mesh.quaternion.identity();
    if(axis&&axis.lengthSq()>1e-8)mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  private segment(mesh:THREE.Mesh,a:Vec,b:Vec,r:number){
    const start=vec(a),end=vec(b),direction=end.clone().sub(start),length=direction.length();
    mesh.position.copy(start).addScaledVector(direction,.5);
    mesh.quaternion.setFromUnitVectors(up,length>1e-6?direction.multiplyScalar(1/length):up);
    mesh.scale.set(r,Math.max(.001,length),r);
  }
  private updateRig(rig:Rig,a:Athlete){
    const hip=vec(a.hip),shoulder=vec(a.shoulder);
    const axis=shoulder.clone().sub(hip),length=axis.length();
    const y=length>.001?axis.clone().normalize():up.clone();
    let x=vec(a.side).normalize();
    if(x.lengthSq()<.01)x=new THREE.Vector3(1,0,0);
    let z=new THREE.Vector3().crossVectors(x,y).normalize();
    if(z.lengthSq()<.01)z=new THREE.Vector3(0,0,1);
    if(z.dot(vec(a.forward))<0){x.negate();z.negate()}
    x=new THREE.Vector3().crossVectors(y,z).normalize();
    const rotation=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
    const center=hip.clone().addScaledVector(axis,.5);
    rig.torso.position.copy(center);rig.torso.quaternion.copy(rotation);
    rig.torso.scale.set(this.gi?.29:.255,Math.max(.28,length)*(this.gi?1.22:1.08),this.gi?.195:.165);
    this.ellipsoid(rig.pelvis,a.hip,[.205,.16,.2],y.clone());
    const headAxis=vec(a.head).sub(shoulder);
    this.ellipsoid(rig.head,a.head,[.175,.22,.175],headAxis.clone());
    this.segment(rig.neck,a.shoulder,a.head,.087);
    for(let i=0;i<2;i++){
      const sign=i===0?-1:1;
      const sh=shift(a.shoulder,a.side,sign*.205),hp=shift(a.hip,a.side,sign*.135);
      const index=i*4;
      this.ellipsoid(rig.shoulders[i],sh,this.gi?[.135,.135,.135]:[.108,.108,.108]);
      this.segment(rig.limbs[index],sh,a.elbows[i],this.gi?.125:.097);
      this.segment(rig.limbs[index+1],a.elbows[i],a.wrists[i],this.gi?.105:.078);
      this.segment(rig.limbs[index+2],hp,a.knees[i],this.gi?.16:.135);
      this.segment(rig.limbs[index+3],a.knees[i],a.ankles[i],this.gi?.125:.095);
      this.ellipsoid(rig.joints[i],a.elbows[i],this.gi?[.107,.107,.107]:[.081,.081,.081]);
      this.ellipsoid(rig.joints[i+2],a.knees[i],this.gi?[.133,.133,.133]:[.102,.102,.102]);
      const hand=shift(a.wrists[i],[
        a.wrists[i][0]-a.elbows[i][0],a.wrists[i][1]-a.elbows[i][1],a.wrists[i][2]-a.elbows[i][2]],.2);
      this.ellipsoid(rig.hands[i],hand,[.072,.115,.06],vec(a.wrists[i]).sub(vec(a.elbows[i])));
      const foot=shift(a.ankles[i],a.forward,.085);
      rig.feet[i].position.copy(vec(foot));rig.feet[i].scale.set(.085,.075,.17);
      const footDir=vec(a.forward);footDir.y=0;
      rig.feet[i].quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),footDir.lengthSq()?footDir.normalize():new THREE.Vector3(0,0,1));
      // Narrow fabric hems at the wrist and ankle.
      const cuff=rig.cuffs[i],hem=rig.cuffs[i+2];
      cuff.visible=hem.visible=this.gi;
      if(this.gi){
        this.segment(cuff,lerp(a.elbows[i],a.wrists[i],.86),lerp(a.elbows[i],a.wrists[i],.91),.091);
        this.segment(hem,lerp(a.knees[i],a.ankles[i],.87),lerp(a.knees[i],a.ankles[i],.93),.105);
      }
    }
    rig.belt.visible=rig.knot.visible=rig.collar.visible=this.gi;
    [...rig.lapels,...rig.tails].forEach(m=>m.visible=this.gi);
    if(this.gi){
      const waist=hip.clone().addScaledVector(axis,.23);
      rig.belt.position.copy(waist);rig.belt.quaternion.copy(rotation);rig.belt.scale.set(.29,.052,.205);
      rig.knot.position.copy(waist).addScaledVector(z,.2);rig.knot.quaternion.copy(rotation);rig.knot.scale.set(.085,.07,.06);
      // Collar sits around the neck; lapels cross on the front of the jacket.
      rig.collar.position.copy(shoulder).addScaledVector(y,.025);
      rig.collar.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),y);
      rig.collar.scale.set(.14,.12,.10);
      rig.tails.forEach((tail,i)=>{
        const sign=i===0?-1:1;
        const start=waist.clone().addScaledVector(z,.225).addScaledVector(x,sign*.028);
        const end=start.clone().addScaledVector(y,-(.3+i*.07))
          .addScaledVector(x,sign*.14).addScaledVector(z,.025);
        const d=end.clone().sub(start),len=d.length(),along=d.normalize();
        const across=new THREE.Vector3().crossVectors(along,z).normalize();
        const normal=new THREE.Vector3().crossVectors(across,along).normalize();
        tail.position.copy(start).addScaledVector(along,len*.5);
        tail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,along,normal));
        tail.scale.set(.065,len,.018);
      });
      rig.lapels.forEach((m,i)=>{
        const sign=i===0?-1:1;
        const start=shoulder.clone().addScaledVector(x,sign*.15).addScaledVector(z,.13);
        const end=hip.clone().addScaledVector(axis,.34+i*.1).addScaledVector(x,-sign*.045).addScaledVector(z,.18);
        const d=end.clone().sub(start),len=d.length();
        m.position.copy(start).addScaledVector(d,.5);
        const along=d.normalize(),across=new THREE.Vector3().crossVectors(along,z).normalize();
        const normal=new THREE.Vector3().crossVectors(across,along).normalize();
        m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,along,normal));
        m.scale.set(.06,len,.024);
      });
    }
    const shadowPoints=[lerp(a.hip,a.shoulder,.5),a.head,lerp(a.knees[0],a.ankles[0],.5),lerp(a.knees[1],a.ankles[1],.5)];
    rig.shadows.forEach((m,i)=>{
      const p=shadowPoints[i];m.position.set(p[0],-.008,p[2]);
      const size=i===0?1.25:i===1?.48:.55;
      m.scale.set(size,size*.82,1);
    });
  }

  render(athletes:Athlete[],width:number,height:number,camera:{yaw:number;pitch:number;zoom:number}){
    if(this.disposed||width<1||height<1)return;
    if(width!==this.lastWidth||height!==this.lastHeight){
      this.renderer.setSize(width,height,false);
      this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
      this.lastWidth=width;this.lastHeight=height;
    }
    this.rigs.forEach((rig,i)=>{
      const visible=Boolean(athletes[i]);
      for(const m of [rig.torso,rig.head,rig.neck,rig.pelvis,...rig.limbs,...rig.joints,...rig.shoulders,...rig.hands,...rig.feet,...rig.shadows])m.visible=visible;
      if(visible)this.updateRig(rig,athletes[i]);
      else for(const m of [...rig.cuffs,...rig.lapels,...rig.tails,rig.collar,rig.belt,rig.knot])m.visible=false;
    });
    const tan=Math.tan(THREE.MathUtils.degToRad(19));
    const distance=Math.max(1.28/tan,1.78/(tan*Math.max(.3,width/height)))/camera.zoom;
    const cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
    const target=new THREE.Vector3(0,.72,0);
    this.camera.position.set(-Math.sin(camera.yaw)*cp*distance,.72+sp*distance,Math.cos(camera.yaw)*cp*distance);
    this.camera.lookAt(target);
    this.renderer.render(this.scene,this.camera);
  }
  dispose(){
    this.disposed=true;
    for(const r of this.resources)r.dispose();
    this.renderer.dispose();
    this.scene.clear();
  }
}
