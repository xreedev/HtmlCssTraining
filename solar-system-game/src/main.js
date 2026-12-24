import * as THREE from 'three';
import { buildWorld, buildSky, RockField, beltDust, softDot, dateAt } from './world.js';
import { makeShip } from './ship.js';
import * as A from './audio.js';
import { finalFrag } from './shaders.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
const V3=THREE.Vector3, $=s=>document.querySelector(s), clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), damp=(k,dt)=>1-Math.exp(-k*dt), sstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
const KM=200, SAVE='grand-tour-v1';
let touch=matchMedia('(pointer:coarse)').matches; if(touch)document.body.classList.add('touch');

// ---------- scene ----------
const canvas=$('#c'); let renderer;
try{ renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'}); }
catch(e){ $('.sub').textContent='This game needs WebGL, which is turned off or unavailable in this browser. Turn on hardware acceleration or try another browser.'; $('#go').remove(); throw e; }
renderer.autoClear=false; renderer.toneMapping=THREE.NoToneMapping;
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(60,1,1.2,42000), shipScene=new THREE.Scene(), shipCam=new THREE.PerspectiveCamera(60,1,.05,60);
const sky=buildSky(scene,renderer), world=buildWorld(scene,renderer), {list,byId}=world;
const sunL=new THREE.DirectionalLight(0xfffaf2,4.2), amb=new THREE.HemisphereLight(0xffffff,0x05060a,.0), fill=new THREE.AmbientLight(0x8fa3c8,.10); shipScene.add(sunL,sunL.target,amb,fill);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;sunL.castShadow=true;sunL.shadow.mapSize.set(2048,2048);Object.assign(sunL.shadow.camera,{left:-1.1,right:1.1,top:1.1,bottom:-1.1,near:5,far:15});sunL.shadow.bias=-.0006;sunL.shadow.normalBias=.006;
{const pm=new THREE.PMREMGenerator(renderer);shipScene.environment=pm.fromCubemap(sky.cube).texture;shipScene.environmentIntensity=2.5;}
const rockL=new THREE.PointLight(0xfffaf2,4,0,0); scene.add(rockL,new THREE.AmbientLight(0x8fa3c8,.05));
const ship=makeShip(); shipScene.add(ship);
beltDust(scene);
const beltMask=p=>{const r=Math.hypot(p.x,p.z);return sstep(3080,3350,r)*(1-sstep(3850,4120,r))*(1-sstep(90,190,Math.abs(p.y)));};
const belt=new RockField(scene,{n:420,box:560,min:1.2,max:17,color:0x8d8071,mask:beltMask});
const sat=byId.saturn, rn=new V3(0,1,0).applyQuaternion(sat.tiltG.quaternion);
const ice=new RockField(scene,{n:900,box:46,detail:2,min:.05,max:.55,color:0xd9cfbd,emissive:.12,mask:p=>{const h=p.dot(rn),r=Math.sqrt(Math.max(0,p.lengthSq()-h*h))/sat.R;return (r>1.27&&r<1.94)||(r>2.03&&r<2.26)?1-sstep(.8,2.2,Math.abs(h)):0;}});
// speed streaks
const SN=260,SB=90,sb=[...Array(SN)].map(()=>new V3(Math.random()*SB,Math.random()*SB,Math.random()*SB)), sp=new Float32Array(SN*6), sc=new Float32Array(SN*6);
const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3).setUsage(THREE.DynamicDrawUsage));sg.setAttribute('color',new THREE.BufferAttribute(sc,3).setUsage(THREE.DynamicDrawUsage));
const streaks=new THREE.LineSegments(sg,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));streaks.frustumCulled=false;shipScene.add(streaks);

let mapOn=false; // ---------- post: HDR, bloom, film tone curve ----------
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:touch?2:4}));
const pWorld=new RenderPass(scene,cam),pShip=new RenderPass(shipScene,shipCam);pShip.clear=false;pShip.clearDepth=true;
const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.42,.7,1.35);
const film=new ShaderPass(new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null},uT:{value:0},uAsp:{value:1},uGlare:{value:new V3()}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:finalFrag}));
[pWorld,pShip,bloom,film].forEach(p=>composer.addPass(p));
let glare=0,expo=1,cockpit=false;
let dpr=Math.min(devicePixelRatio||1,touch?1.5:2), W=1,H=1;
function resize(){W=innerWidth;H=innerHeight;renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);composer.setPixelRatio(dpr);composer.setSize(W,H);film.uniforms.uAsp.value=W/H;cam.aspect=shipCam.aspect=W/H;sky.pr.value=dpr;if(mapOn)drawMap();}
addEventListener('resize',()=>{resize();view(.001);});

// ---------- state ----------
const S={mode:'title',t:0,play:0,pos:new V3(),q:new THREE.Quaternion(),vel:new V3(),speed:0,thr:0,shield:100,hitT:-9,warp:null,warpS:0,target:byId.earth,inv:false,done:false,face:null,note:'',noteT:-9,noteBad:false};
const camQ=new THREE.Quaternion(), input={x:0,y:0,mx:0,my:0,mouse:false,keys:new Set(),boost:false,up:false,down:false,tid:null};
let shake=0, smX=0, smY=0, sideInit=0;
function save(){try{localStorage.setItem(SAVE,JSON.stringify({f:list.filter(b=>b.found).map(b=>b.id),play:S.play,inv:S.inv,done:S.done}));}catch{}}
try{const s=JSON.parse(localStorage.getItem(SAVE)||'null');if(s){for(const id of s.f||[])if(byId[id])byId[id].found=true;S.play=+s.play||0;S.inv=!!s.inv;S.done=!!s.done;}}catch{}
const found=()=>list.filter(b=>b.found).length;
const nameOf=b=>b.secret&&!b.found?'Unknown signal':b.name;
const surf=b=>S.pos.distanceTo(b.pos)-b.R;
const dist=u=>{const k=Math.max(0,u)*KM;return k>=1e6?(k/1e6).toFixed(k<1e7?2:1)+' million km':(k<1e4?Math.round(k/10)*10:Math.round(k/100)*100).toLocaleString('en-US')+' km';};

const tmp=new V3(),tmp2=new V3(),tmp3=new V3(),tq=new THREE.Quaternion(),fwd=new V3(),m4=new THREE.Matrix4(),UP=new V3(0,1,0);
const lookQ=(from,to,up,out)=>out.setFromRotationMatrix(m4.lookAt(from,to,up));
function spawn(b=byId.earth){
  const s=b.pos.clone().negate().normalize(), side=new V3().crossVectors(UP,s).normalize();
  S.pos.copy(b.pos).addScaledVector(s.multiplyScalar(.75).add(side.multiplyScalar(.95)).add(new V3(0,.22,0)).normalize(),b.R*3.6);
  // look slightly past the planet so it sits off-centre
  lookQ(S.pos,b.pos,UP,S.q); S.q.multiply(tq.setFromAxisAngle(UP,.27)); camQ.copy(S.q); S.vel.set(0,0,0);S.speed=0;S.thr=0;S.warp=null;S.warpS=0;S.shield=100;
}
world.place(0);world.place(0);spawn();resize();
S.target=byId.earth.found?nextTarget()||byId.earth:byId.earth;

function nextTarget(){let best=null,bd=1e9;for(const b of list){if(b.found)continue;const d=surf(b)*(b.secret?1.6:1);if(d<bd){bd=d;best=b;}}return best;}
function note(t,bad=false,d=3){S.note=t;S.noteT=S.t+d;S.noteBad=bad;}
function setTarget(b){if(!b)return;if(S.warp&&S.target!==b)endWarp();S.target=b;S.face=null;A.sfx.select();if(mapOn){drawMap();fillList();}}
const arriveR=b=>b.R*b.exit;
function toggleWarp(){
  if(S.mode!=='play')return; if(S.warp){endWarp();note('Warp cancelled');return;}
  const b=S.target; if(!b)return; if(S.pos.distanceTo(b.pos)<arriveR(b)*1.3){S.face=b;note('Already at '+nameOf(b));return;}
  S.warp={t:0};S.face=null;A.sfx.warp();
}
function parkMouse(){if(!touch){input.mouse=false;input.park=true;input.px=null;}}
function endWarp(){parkMouse();S.warp=null;S.thr=0;S.speed=Math.min(S.speed,60);S.vel.clampLength(0,S.speed);S.warpS=Math.min(S.warpS,.04);A.sfx.drop();}

// ---------- flight ----------
const aim=new V3();
function warpAim(b){ // arrive on the sunlit side
  tmp.subVectors(S.pos,b.pos).normalize(); tmp2.copy(b.pos).negate().normalize();
  if(b.id==='sun')tmp2.copy(tmp); aim.copy(tmp).addScaledVector(tmp2,1.1); if(aim.lengthSq()<.05)aim.set(tmp2.z,.2,-tmp2.x); aim.y+=.12;
  aim.normalize().multiplyScalar(arriveR(b)).add(b.pos);
  const goal=aim.distanceTo(S.pos); tmp3.subVectors(aim,S.pos).normalize();
  let hit=null,ht=1e9; for(const o of list){const c=tmp.subVectors(o.pos,S.pos),t=c.dot(tmp3);if(t<=0||t>goal+o.R)continue;const p=Math.sqrt(Math.max(0,c.lengthSq()-t*t));if(p<o.R*o.avoid&&t<ht){ht=t;hit=o;}}
  if(hit){const t=ht;tmp.copy(S.pos).addScaledVector(tmp3,t).sub(hit.pos);if(tmp.length()<hit.R*.05)tmp.crossVectors(tmp3,UP);
    aim.copy(hit.pos).addScaledVector(tmp.normalize(),hit.R*hit.avoid*1.3);}
  return goal;
}
function nearest(){let n=null,d=1e9;for(const b of list){const s=surf(b);if(s<d){d=s;n=b;}}return [n,d];}
function damage(x){S.shield-=x;S.hitT=S.t;if(S.shield<=0){A.sfx.hit();respawn();}}
function respawn(){S.shield=100;S.mode='dead';$('#flash').style.opacity=1;setTimeout(()=>{spawn();S.mode='play';$('#flash').style.opacity=0;note('Shield lost. You were towed back to Earth.',true,5);},900);}

function sim(dt){
  S.t+=dt; world.place(S.t);
  // ride along with nearby bodies as they orbit
  const drift=tmp.set(0,0,0);
  for(const pass of [0,1])for(const b of list){if(!!b.parentB!==!!pass)continue;const w=1-sstep(b.R*(pass?3:7)+10,b.R*(pass?6:12)+30,S.pos.distanceTo(b.pos));if(w>0)drift.lerp(b.delta,w);}
  S.pos.add(drift);
  if(S.mode!=='play')return; S.play+=dt;
  const k=input.keys, on=(...c)=>c.some(x=>k.has(x));
  if(on('KeyW')||input.up)S.thr=Math.min(1,S.thr+dt*.8); if(on('KeyS')||input.down){S.thr=Math.max(0,S.thr-dt*1.1);if(S.warp)endWarp();}
  let kx=(on('ArrowRight')?1:0)-(on('ArrowLeft')?1:0), ky=(on('ArrowUp')?1:0)-(on('ArrowDown')?1:0); if(kx||ky)input.mouse=false;
  const dz=v=>{const a=Math.abs(v);return a<.07?0:Math.sign(v)*Math.pow((a-.07)/.93,1.5);};
  let ix=kx||(input.mouse?dz(input.mx):0), iy=ky||(input.mouse?-dz(input.my):0); if(S.inv)iy=-iy;
  const roll=(on('KeyQ','KeyA')?1:0)-(on('KeyE','KeyD')?1:0);
  smX+=(ix-smX)*damp(4.2,dt); smY+=(iy-smY)*damp(4.2,dt);
  const boost=(on('ShiftLeft','ShiftRight')||input.boost); if(boost&&S.thr<1&&!S.warp)S.thr=Math.min(1,S.thr+dt*2);
  const [nb,nd]=nearest();
  fwd.set(0,0,-1).applyQuaternion(S.q);
  if(S.warp){
    S.warp.t+=dt; const b=S.target, goal=warpAim(b); tmp2.set(0,1,0).applyQuaternion(S.q).lerp(UP,.02);
    lookQ(S.pos,aim,tmp2,tq); S.q.slerp(tq,Math.min(1,1.9*dt/Math.max(.01,S.q.angleTo(tq))+ (S.speed>300?3*dt:0)));
    fwd.set(0,0,-1).applyQuaternion(S.q); const al=fwd.dot(tmp.subVectors(aim,S.pos).normalize());
    let v=al>.985?Math.min(2600,30+Math.pow(Math.max(0,S.warp.t-.4),2)*420,40+goal*1.5):Math.min(S.speed,25+Math.max(0,al)*60);
    for(const o of list)v=Math.min(v,70+Math.max(0,surf(o))*(o===b?2.2:3));
    S.speed+=(v-S.speed)*damp(v<S.speed?9:5,dt); S.speed=Math.min(S.speed,goal/dt*.5);
    S.warpS+=(sstep(200,1500,S.speed)-S.warpS)*damp(4,dt);
    if(goal<Math.max(2,b.R*.12)){endWarp();S.speed=0;S.vel.set(0,0,0);S.face=b;}
    else if(S.warp.t>60){endWarp();note('Warp cancelled');}
  }else{
    S.warpS*=1-damp(5,dt);
    if(S.face){ // turn to look at the place we arrived at
      if(Math.abs(ix)>.25||Math.abs(iy)>.25||roll)S.face=null;
      else{tmp2.set(0,1,0).applyQuaternion(S.q);lookQ(S.pos,S.face.pos,tmp2,tq);const a=S.q.angleTo(tq);S.q.slerp(tq,damp(2.4,dt));if(a<.03)S.face=null;}
    }
    if(!S.face){ // steering
      S.q.multiply(tq.setFromAxisAngle(UP,-smX*1.25*dt)).multiply(tq.setFromAxisAngle(tmp.set(1,0,0),smY*1.15*dt)).multiply(tq.setFromAxisAngle(tmp.set(0,0,1),roll*1.7*dt));
      if(!roll){tmp.set(1,0,0).applyQuaternion(S.q);fwd.set(0,0,-1).applyQuaternion(S.q);tmp2.set(0,1,0).applyQuaternion(S.q);const lv=-Math.atan2(tmp.y,Math.abs(tmp2.y)+.2)*(1-Math.abs(fwd.y));S.q.multiply(tq.setFromAxisAngle(tmp.set(0,0,1),lv*.8*dt));}
      S.q.normalize();
    }
    // gentle near worlds, fast in open space
    const env=clamp(10+Math.max(0,nd)*.75,10,240)*(boost?3:1); const v=S.thr*env;
    S.speed+=(v-S.speed)*damp(v<S.speed?2.6:1.6,dt);
  }
  fwd.set(0,0,-1).applyQuaternion(S.q); tmp.copy(fwd).multiplyScalar(S.speed);
  // thrusters pull the flight path round to the nose, so the ship drifts through turns
  if(S.warp||S.warpS>.05)S.vel.copy(tmp);else S.vel.lerp(tmp,damp(boost?2.2:1.5,dt));
  S.pos.addScaledVector(S.vel,dt);
  // collisions
  for(const b of list){const d=S.pos.distanceTo(b.pos),m=b.R*1.012+1.2;if(d<m){tmp.subVectors(S.pos,b.pos).normalize();S.pos.copy(b.pos).addScaledVector(tmp,m);const into=-S.vel.dot(tmp);
    if(into>3){if(S.t-S.hitT>.5){damage(4+into*.8);shake=1;A.sfx.hit();if(S.shield>0)note('Too low. Pull up!',true,2);}S.speed*=.5;S.vel.addScaledVector(tmp,into*1.3);S.pos.addScaledVector(tmp,1);}}}
  if(belt.active&&!S.warp)for(const m of belt.items)if(m.r>0){const d=S.pos.distanceTo(m.p);if(d<m.r*.92+.6){tmp.subVectors(S.pos,m.p).normalize();S.pos.copy(m.p).addScaledVector(tmp,m.r+1.4);if(S.t-S.hitT>.4){damage(6+S.speed*.12);shake=1;A.sfx.hit();if(S.shield>0)note('Asteroid strike',true,2);}S.speed*=.25;S.thr*=.4;S.vel.multiplyScalar(-.25);}}
  const sd=surf(byId.sun); S.heat=sd<360&&!S.warp?1-sd/360:0; if(S.heat>0){damage(S.heat*30*dt);if(S.mode==='play'){note('Too close to the Sun. Turn away!',true,.6);if(S.t%1.2<dt)A.sfx.warn();}}
  if(S.t-S.hitT>4)S.shield=Math.min(100,S.shield+9*dt);
  // survey
  S.scanB=null; let bs=1e9;
  for(const b of list){const d=S.pos.distanceTo(b.pos);if(!b.found&&!S.warp&&d<arriveR(b)*1.45+8){tmp.subVectors(b.pos,S.pos).normalize();const need=Math.cos(Math.min(1.2,.5+Math.asin(Math.min(1,b.R/d))));if(fwd.dot(tmp)>need&&d/b.R<bs){bs=d/b.R;S.scanB=b;}}}
  for(const b of list)if(b!==S.scanB&&!b.found)b.scan=Math.max(0,b.scan-dt*.3);
  if(S.scanB){const b=S.scanB,o=b.scan;b.scan+=dt/3;if((o*8|0)!==(b.scan*8|0))A.sfx.tick();if(b.scan>=1)discover(b);}
}
let cardT=0;
function discover(b){
  b.found=true;S.scanB=null;A.sfx.found();const c=$('#card');c.querySelector('.k').textContent=`Surveyed, ${found()} of ${list.length}`;c.querySelector('h3').textContent=b.name;c.querySelector('p').textContent=b.fact;
  c.querySelector('dl').replaceChildren(...Object.entries(b.stats).flatMap(([k,v])=>{const a=document.createElement('dt'),d=document.createElement('dd');a.textContent=k;d.textContent=v;return [a,d];}));
  c.classList.add('on');cardT=S.t+16; if(S.target===b||!S.target){const n=nextTarget();if(n)S.target=n;}
  if(found()===list.length&&!S.done){S.done=true;setTimeout(()=>{const m=Math.round(S.play/60);$('#et').textContent=`You surveyed all ${list.length} places in ${m} minute${m===1?'':'s'} of flight. The real Voyager 2 took 12 years to get from Earth to Neptune.`;$('#end').classList.add('on');S.mode='pause';A.suspend();},5000);}
  save();
}

// ---------- drawing ----------
let bankX=0,pitchX=0,fov=60,lastS=new V3();
const off=new V3();
function view(dt){
  const title=S.mode==='title', narrow=W<H;
  camQ.slerp(S.q,title?1:damp(S.warpS>.3?9:5.5,dt));
  fov+=((narrow?72:58)+S.warpS*26+clamp(S.speed/700,0,1)*9*(1-S.warpS)-fov)*damp(4,dt); cam.fov=shipCam.fov=fov;
  shake*=1-damp(4,dt); const sh=shake*.05+S.warpS*.006;
  off.set((Math.random()-.5)*sh,.78+(Math.random()-.5)*sh,(narrow?3.3:2.95)-S.warpS*.35);
  ship.visible=!cockpit||title;if(cockpit&&!title){camQ.slerp(S.q,damp(14,dt));off.set((Math.random()-.5)*sh*.4,(Math.random()-.5)*sh*.4,0);}
  if(title){tq.setFromAxisAngle(UP,-.62+Math.sin(S.t*.1)*.12);off.set(narrow?0:-.35,.5,2.2);cam.quaternion.copy(S.q);off.applyQuaternion(tq);cam.quaternion.multiply(tq).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1,0,0),-.08));cam.position.copy(off.applyQuaternion(S.q)).add(S.pos);}
  else{cam.quaternion.copy(camQ);cam.position.copy(off.applyQuaternion(camQ)).add(S.pos);}
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  world.updateShaders(cam.position,S.t);
  // the ship is drawn in its own pass, centred on the origin, for precision
  shipCam.position.subVectors(cam.position,S.pos);shipCam.quaternion.copy(cam.quaternion);shipCam.updateProjectionMatrix();
  ship.quaternion.copy(S.q); const b=ship.userData.body; bankX+=((S.warp?0:-smX*.65)-bankX)*damp(5,dt);pitchX+=((S.warp?0:smY*.2)-pitchX)*damp(5,dt);b.rotation.set(pitchX,-smX*.12,bankX);
  b.position.y=Math.sin(S.t*1.3)*.012;
  ship.userData.update(S.t,title?.25:clamp(.12+S.thr*.6+(S.speed>240?.3:0),0,1),S.warpS);
  sunL.position.copy(S.pos).negate().normalize().multiplyScalar(10); let shd=1;
  for(const o of list){if(o.id==='sun')continue;tmp.subVectors(o.pos,S.pos);const l=S.pos.length(),t=-tmp.dot(S.pos)/l;if(t>0&&t<l){const p=Math.sqrt(Math.max(0,tmp.lengthSq()-t*t));shd=Math.min(shd,sstep(.97,1.03,p/o.R));}}
  sunL.intensity=.02+4.2*shd;
  // speed streaks, relative to the ship
  const vis=clamp((S.speed-4)/50,0,1)*(title?0:1), len=clamp(S.speed*.02,.12,26), f=tmp2.set(0,0,-1).applyQuaternion(S.q), warp=S.warpS;
  lastS.addScaledVector(f,S.speed*dt); for(const kk of ['x','y','z'])lastS[kk]%=SB;
  for(let i=0;i<SN;i++){const s=sb[i],j=i*6;const g=a=>{let v=(s[a]-lastS[a])%SB;if(v<0)v+=SB;return v-SB/2;};const x=g('x'),y=g('y'),z=g('z');
    const ax=x*f.x+y*f.y+z*f.z,rr=Math.sqrt(Math.max(0,x*x+y*y+z*z-ax*ax)),a=vis*sstep(1.4,5,rr)*(1-sstep(30,44,Math.hypot(x,y,z)))*(.16+warp*.6);
    sp[j]=x;sp[j+1]=y;sp[j+2]=z;sp[j+3]=x+f.x*len;sp[j+4]=y+f.y*len;sp[j+5]=z+f.z*len;sc[j]=sc[j+1]=a*.9;sc[j+2]=a;sc[j+3]=sc[j+4]=sc[j+5]=0;sc[j+3]=a*warp*.4;sc[j+4]=a*warp*.6;sc[j+5]=a*warp*.8;}
  sg.attributes.position.needsUpdate=sg.attributes.color.needsUpdate=true;
  const br=Math.hypot(S.pos.x,S.pos.z); belt.update(S.pos,S.t,tmp3.set(0,0,0),br>2750&&br<4450&&Math.abs(S.pos.y)<500&&S.warpS<.6);
  tmp.subVectors(S.pos,sat.pos);ice.update(tmp.clone(),S.t,sat.pos,Math.abs(tmp.dot(rn))<26&&tmp.length()<sat.R*2.5);
  for(const o of list)if(o.orbit)o.orbit.material.opacity=(o===S.target?.26:.07)*(orbitsOn?1:0)*(title?.0:1);
  // light bounced off the nearest world onto the ship
  let bb=null,bk=0;for(const o of list){if(o.id==='sun'||o.type==='PROBE')continue;const k=(o.R/S.pos.distanceTo(o.pos))**2;if(k>bk){bk=k;bb=o;}}
  if(bb){amb.position.subVectors(bb.pos,S.pos).normalize();const ph=.5-.5*amb.position.dot(tmp.copy(bb.pos).normalize())*-1;amb.color.set(SHINE[bb.id]||'#9a958d');amb.intensity=Math.min(1,bk*3.2)*1.5*clamp(1-ph+.05,0,1);}
  // the Sun's glare: fades when something is in front of it, and the eye adapts to it
  tmp3.set(0,0,0).project(cam);const sd0=cam.position.length();tmp.copy(cam.position).negate().normalize();const fr=tmp.dot(tmp2.set(0,0,-1).applyQuaternion(cam.quaternion));
  let gt=0;if(fr>0){gt=(1-sstep(.95,1.5,Math.max(Math.abs(tmp3.x),Math.abs(tmp3.y))))*(sstep(1300,2600,sd0)*.75+.12)*Math.min(1,Math.pow(3200/sd0,.35));
    let bl=1;for(const o of list){if(o.id==='sun')continue;tmp2.subVectors(o.pos,cam.position);const t=tmp2.dot(tmp);if(t<=0||t>sd0)continue;const q=Math.sqrt(Math.max(0,tmp2.lengthSq()-t*t)),sr=400*t/sd0;bl=Math.min(bl,sstep(o.R-sr,o.R+sr,q));}gt*=bl;}
  glare+=(gt-glare)*damp(9,dt);film.uniforms.uGlare.value.set(tmp3.x,tmp3.y,glare<.003?0:glare);film.uniforms.uT.value=S.t%10;
  let lit=glare*.9;for(const o of list){if(o.type==='PROBE')continue;tmp2.subVectors(o.pos,cam.position);const d=tmp2.length();if(tmp2.dot(fwd.set(0,0,-1).applyQuaternion(cam.quaternion))>0)lit+=Math.min(1,(o.R/d)**2*(o.id==='sun'?9:5)*(o.id==='sun'?1:clamp(.55+.5*tmp2.dot(o.pos)/d/o.pos.length(),0,1)));}
  expo+=((1-.72*clamp(lit,0,1))-expo)*damp(1.6,dt);sky.ex.value=expo*1.15;scene.backgroundIntensity=expo;
  composer.render(dt);
}
let orbitsOn=true;
const SHINE={earth:'#8fb8e8',mars:'#d08a5c',venus:'#f0dcae',jupiter:'#dcc6a4',saturn:'#e6d2a2',uranus:'#bfe6ea',neptune:'#a4cbe6',io:'#e8d88a',titan:'#e0a850'};

// ---------- HUD ----------
const labels=list.map(b=>{const e=document.createElement('button');e.className='lb';e.tabIndex=-1;e.innerHTML='<i></i><span></span><small class="num"></small>';e.addEventListener('pointerdown',ev=>{ev.stopPropagation();setTarget(b);});$('#labels').append(e);return {b,e,s:e.children[1],d:e.children[2],on:false};});
const set=(e,v)=>{if(e.textContent!==v)e.textContent=v;};
const pv=new V3();
function occluded(b,d){for(const o of list){if(o===b)continue;tmp.subVectors(o.pos,cam.position);tmp2.subVectors(b.pos,cam.position).divideScalar(d);const t=tmp.dot(tmp2);if(t>0&&t<d&&tmp.lengthSq()-t*t<o.R*o.R*.98)return true;}return false;}
let hudT=0;
function hud(dt){
  hudT+=dt;const slow=hudT>.12;if(slow)hudT=0;
  const placed=[];const items=labels.map(l=>{const b=l.b,d=cam.position.distanceTo(b.pos);let show=b===S.target||(!b.parentB&&!b.secret)||(b.parentB&&S.pos.distanceTo(b.parentB.pos)<b.parentB.R*13)||(b.secret&&(b.found||d<4500));return {l,b,d,show,pr:b===S.target?-1:(b.parentB?d+300:d*.2)};}).sort((a,b)=>a.pr-b.pr);
  let edge=false;
  for(const it of items){const {l,b,d}=it;let show=it.show;const tg=b===S.target;
    if(show){pv.copy(b.pos).project(cam);const front=tmp.subVectors(b.pos,cam.position).dot(tmp2.set(0,0,-1).applyQuaternion(cam.quaternion))>0;
      let x=(pv.x*.5+.5)*W,y=(-pv.y*.5+.5)*H;const inS=front&&x>10&&x<W-10&&y>10&&y<H-10;
      if(tg&&!inS){edge=true;tmp.subVectors(b.pos,cam.position).applyQuaternion(tq.copy(cam.quaternion).invert());const a=Math.atan2(-tmp.y,tmp.x),rx=Math.min(W*.4,W/2-40),ry=Math.min(H*.36,H/2-50);$('#edge').style.transform=`translate(${W/2+Math.cos(a)*rx}px,${H/2+Math.sin(a)*ry}px) rotate(${a}rad)`;}
      show=inS; const pr=b.R/d*H/(2*Math.tan(fov*Math.PI/360)); // apparent radius in px
      if(show&&pr>H*.16&&!tg)show=false; if(show&&!tg&&occluded(b,d))show=false;
      if(show){ if(pr>7){x+=pr*.72+6;y-=pr*.72+6;} x=Math.min(x,W-110); const w=tg?150:85; if(!tg&&placed.some(p=>Math.abs(p[1]-y)<18&&x<p[0]+p[2]&&x+w>p[0]))show=false; else{placed.push([x,y,w]);l.e.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;if(slow||!l.on){set(l.s,nameOf(b));set(l.d,tg?dist(surf(b)):'');}}}}
    if(show!==l.on){l.on=show;l.e.style.display=show?'':'none';}
    const c='lb'+(tg?' tg':'')+(b.found?' found':'');if(l.e.className!==c)l.e.className=c;
  }
  $('#edge').style.display=edge?'block':'none';
  const st=$('#stick'),cx=W/2,cy=H/2,us=input.mouse&&S.mode==='play'&&!S.warp;st.style.opacity=us?1:0;if(us){const R=stickR(),ox=touch?input.ox:cx,oy=touch?input.oy:cy,x=ox+input.mx*R,y=oy+input.my*R;$('#sr').setAttribute('cx',ox);$('#sr').setAttribute('cy',oy);$('#sd').setAttribute('cx',x);$('#sd').setAttribute('cy',y);for(const [a,v] of [['x1',ox],['y1',oy],['x2',x],['y2',y]])$('#sl').setAttribute(a,v);}
  $('#thb').style.transform=`scaleX(${S.thr})`;$('#shb').style.transform=`scaleX(${Math.max(0,S.shield)/100})`;$('#shb').style.background=S.shield<35?'#ff6a3d':'';
  $('#hurt').style.opacity=clamp(Math.max(S.heat||0,shake*.7),0,1);
  if(slow){
    const v=S.vel.length()*KM;$('#spd').innerHTML=`${v>=1e5?(v/1e3).toFixed(0)+',000':(Math.round(v/10)*10).toLocaleString('en-US')}<small>km/s</small>`;
    set($('#thn'),Math.round(S.thr*100)+'%');set($('#shn'),Math.round(Math.max(0,S.shield))+'%');
    $('#cnt').textContent=`${found()} of ${list.length} surveyed`;set($('#date'),dateAt(S.t).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}));
    const b=S.target;set($('#tn'),b?nameOf(b):'');set($('#td'),b?`${b.secret&&!b.found?'Unidentified':b.kind}, ${dist(surf(b))} away${b.found?', surveyed':''}`:'');
    if(S.t>cardT)$('#card').classList.remove('on');
    // one line telling the player what is going on or what to do next
    let m='',bar=-1,bad=false;const near=b&&S.pos.distanceTo(b.pos)<arriveR(b)*1.45+8;
    if(S.t<S.noteT){m=S.note;bad=S.noteBad;}
    else if(S.warp)m=S.speed<150?`Lining up on ${nameOf(b)}`:`Warping to ${nameOf(b)}`;
    else if(S.scanB){m=`Surveying ${nameOf(S.scanB)}`;bar=S.scanB.scan;}
    else if(b&&near&&!b.found)m=`Point the ship at ${nameOf(b)} to survey it`;
    else if(b&&!b.found&&S.thr<.05)m=touch?`Tap Warp to fly to ${nameOf(b)}`:`Press <kbd>Space</kbd> to warp to ${nameOf(b)}, or <kbd>W</kbd> to fly yourself`;
    const me=$('#mt');if(me.dataset.m!==m){me.dataset.m=m;me.innerHTML=m;}$('#msg').classList.toggle('bad',bad);$('#msg').classList.toggle('under',$('#card').classList.contains('on')&&!bad&&bar<0&&!S.warp);$('#mb').style.display=bar>=0?'':'none';if(bar>=0)$('#mb i').style.transform=`scaleX(${bar})`;
    $('#pw').classList.toggle('on',!!S.warp);
  }
}

// ---------- map ----------
const mc=$('#mapc canvas');let mapPts=[];
const mapR=(r,Rm)=>r<=0?0:(Math.pow(r/15600,.62))*Rm;
function drawMap(){
  const r=mc.getBoundingClientRect(),k=Math.min(2,devicePixelRatio||1);mc.width=r.width*k;mc.height=r.height*k;const g=mc.getContext('2d');g.scale(k,k);const cx=r.width/2,cy=(r.height-64)/2,Rm=Math.min(cx,cy)*.93;mapPts=[];
  const P=v=>{const l=Math.hypot(v.x,v.z)||1,q=mapR(l,Rm);return [cx+v.x/l*q,cy+v.z/l*q];};
  g.clearRect(0,0,r.width,r.height);
  g.strokeStyle='rgba(169,157,136,.13)';g.lineWidth=mapR(3950,Rm)-mapR(3250,Rm);g.beginPath();g.arc(cx,cy,mapR(3600,Rm),0,7);g.stroke();g.lineWidth=1;
  for(const b of list)if(b.a){g.strokeStyle=b===S.target?'rgba(255,154,77,.7)':'rgba(241,237,228,.17)';g.beginPath();g.arc(cx,cy,mapR(b.a,Rm),0,7);g.stroke();}
  const C={sun:'#ffb648',mercury:'#a79d92',venus:'#eccf92',earth:'#5f9fe8',mars:'#d5764a',ceres:'#8c857d',jupiter:'#d9b48c',saturn:'#e8d09a',uranus:'#a5e0e4',neptune:'#5b86ee',pluto:'#cbb199',encke:'#a8efe0',voyager:'#e0a92c'};
  g.font='13px "Avenir Next","Segoe UI",system-ui,sans-serif';g.textBaseline='middle';const boxes=list.filter(b=>!b.parentB).map(b=>{const [x,y]=P(b.pos);return [x-6,y,12];});boxes.push([...P(S.pos).map((v,i)=>v-(i?0:9)),18]);
  for(const b of [...list].filter(b=>!b.parentB).sort((x,y)=>(y===S.target)-(x===S.target))){const [x,y]=P(b.pos),s=b.id==='sun'?9:clamp(2.5+b.R/20,3.5,9);mapPts.push({b,x,y});
    g.fillStyle=b.secret&&!b.found?'#a9adb8':C[b.id];g.beginPath();g.arc(x,y,s,0,7);g.fill();if(b.id==='saturn'){g.strokeStyle=C.saturn;g.beginPath();g.ellipse(x,y,s*1.9,s*.6,-.4,0,7);g.stroke();}
    if(b===S.target){g.strokeStyle='#ff9a4d';g.lineWidth=2;g.beginPath();g.arc(x,y,s+6,0,7);g.stroke();g.lineWidth=1;}
    const n=nameOf(b),w=g.measureText(n).width;let lx=x+s+8,ly=y;spot:for(const o of [0,16,-16,32,-32,48])for(const X of [x+s+8,x-s-8-w]){if(X<4||X+w>r.width-4)continue;if(!boxes.some(q=>Math.abs(q[1]-(y+o))<14&&X<q[0]+q[2]&&X+w>q[0])){lx=X;ly=y+o;break spot;}}boxes.push([lx,ly,w]);g.fillStyle=b===S.target?'#ff9a4d':b.found?'#9fd8a4':'#d9d6ce';g.fillText(n,lx,ly);}
  const [sx,sy]=P(S.pos);fwd.set(0,0,-1).applyQuaternion(S.q);g.save();g.translate(sx,sy);g.rotate(Math.atan2(fwd.z,fwd.x));g.fillStyle='#fff';g.strokeStyle='#05060a';g.lineWidth=2;g.beginPath();g.moveTo(11,0);g.lineTo(-7,-7);g.lineTo(-3,0);g.lineTo(-7,7);g.closePath();g.stroke();g.fill();g.restore();
  $('#mwarp').textContent='Warp to '+nameOf(S.target);
}
function fillList(){const L=$('#list'),sc=L.scrollTop;const h=document.createElement('h2');h.textContent=`${found()} of ${list.length} surveyed`;
  L.replaceChildren(h,...list.map(b=>{const e=document.createElement('button');e.className='it'+(b.parentB?' moon':'')+(b.found?' found':'')+(b===S.target?' tg':'');const i=document.createElement('i'),n=document.createElement('div'),s=document.createElement('span');n.textContent=nameOf(b);s.className='num';s.textContent=dist(surf(b));e.append(i,n,s);e.onclick=()=>setTarget(b);return e;}));L.scrollTop=sc;}
mc.addEventListener('pointerdown',e=>{const r=mc.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let n=null,d=34;for(const p of mapPts){const q=Math.hypot(p.x-x,p.y-y);if(q<d){d=q;n=p.b;}}if(n)setTarget(n);});
function toggleMap(v=!mapOn){if(v&&S.mode!=='play')return;mapOn=v;S.mode=v?'map':'play';$('#map').classList.toggle('on',v);input.keys.clear();parkMouse();if(v){A.suspend();fillList();drawMap();}}
function pause(v=S.mode==='play'){if(v&&S.mode!=='play')return;if(!v&&S.mode!=='pause')return;S.mode=v?'pause':'play';$('#pause').classList.toggle('on',v);input.keys.clear();parkMouse();if(v){A.suspend();save();}}

// ---------- input ----------
const stickR=()=>touch?70:Math.min(W,H)*.42;
addEventListener('keydown',e=>{ if(e.ctrlKey||e.metaKey||e.altKey)return;const c=e.code;
  if(S.mode==='title'){if((c==='Enter'||c==='Space')&&!e.repeat){e.preventDefault();start();}return;}
  if(['Space','Tab','ArrowUp','ArrowDown'].includes(c)&&S.mode==='play')e.preventDefault(); if(e.repeat)return;
  if(c==='Escape'){if(mapOn)toggleMap(false);else pause(S.mode==='play');return;}
  if(c==='KeyM'){if(S.mode==='play'||mapOn)toggleMap();return;} if(c==='KeyP'){pause(S.mode==='play');return;}
  if(mapOn&&(c==='Space'||c==='Enter')&&!e.target.closest('button')){e.preventDefault();toggleMap(false);toggleWarp();return;}
  if(S.mode!=='play')return; input.keys.add(c);
  if(c==='Space')toggleWarp(); if(c==='KeyX'){if(S.warp)endWarp();S.thr=0;} if(c==='KeyV')cockpit=!cockpit; if(c==='KeyO')orbitsOn=!orbitsOn; if(c==='KeyN')mute();
  if(c==='Tab'||c==='KeyT'){const o=[...list].sort((a,b)=>surf(a)-surf(b));const pool=o.filter(b=>!b.found);const l=pool.length?pool:o;S.cyc=(S.cycT===S.target?(S.cyc||0)+1:0)%l.length;let b=l[S.cyc];if(b===S.target&&l.length>1){S.cyc=(S.cyc+1)%l.length;b=l[S.cyc];}setTarget(b);S.cycT=b;}
});
addEventListener('keyup',e=>input.keys.delete(e.code));
addEventListener('blur',()=>{input.keys.clear();input.boost=input.up=input.down=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true);});
document.addEventListener('mouseleave',()=>{if(!touch){input.mx=input.my=0;}});
addEventListener('pointermove',e=>{ if(e.pointerType==='mouse'){if(touch)return;const R=stickR();let x=(e.clientX-W/2)/R,y=(e.clientY-H/2)/R;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}if(input.park){if(input.px==null){input.px=x;input.py=y;}if(Math.hypot(x-input.px,y-input.py)<.06)return;input.park=false;}input.mx=x;input.my=y;input.mouse=true;}
  else if(e.pointerId===input.tid){let x=(e.clientX-input.ox)/70,y=(e.clientY-input.oy)/70;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}input.mx=x;input.my=y;}});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;if(!touch){touch=true;document.body.classList.add('touch');}if(input.tid!==null)return;input.tid=e.pointerId;input.ox=e.clientX;input.oy=e.clientY;input.mx=input.my=0;input.mouse=true;});
const rel=e=>{if(e.pointerId===input.tid){input.tid=null;input.mouse=false;input.mx=input.my=0;}};addEventListener('pointerup',rel);addEventListener('pointercancel',rel);
addEventListener('contextmenu',e=>e.preventDefault());
const hold=(id,k)=>{const e=$(id);e.addEventListener('pointerdown',()=>{input[k]=true;e.classList.add('on');});for(const t of ['pointerup','pointercancel','pointerleave'])e.addEventListener(t,()=>{input[k]=false;e.classList.remove('on');});};
hold('#pb','boost');hold('#pu','up');hold('#pd','down');$('#pw').onclick=toggleWarp;
function mute(){$('#mute').textContent='Sound: '+(A.toggleMute()?'off':'on');}
const inv=()=>$('#inv').textContent='Invert pitch: '+(S.inv?'on':'off');inv();
$('#mute').onclick=mute;$('#inv').onclick=()=>{S.inv=!S.inv;inv();save();};$('#bmap').onclick=()=>toggleMap(true);$('#mclose').onclick=()=>toggleMap(false);$('#mwarp').onclick=()=>{toggleMap(false);toggleWarp();};
$('#bpause').onclick=()=>pause(true);$('#res').onclick=()=>pause(false);$('#econt').onclick=()=>{$('#end').classList.remove('on');S.mode='play';};$('#card .x').onclick=()=>$('#card').classList.remove('on');
let armed=false;$('#reset').onclick=e=>{if(!armed){armed=true;e.target.textContent='Erase progress?';setTimeout(()=>{armed=false;e.target.textContent='Start over';},3000);return;}list.forEach(b=>{b.found=false;b.scan=0;});S.play=0;S.done=false;S.target=byId.earth;save();spawn();pause(false);$('#card').classList.remove('on');};
for(const b of document.querySelectorAll('button'))b.addEventListener('click',()=>b.blur());
const CTL='<div class="touch-only" style="grid-column:1/-1">Drag anywhere to steer. Use Faster and Slower for speed, and Warp to travel to your target. Tap a name to target it.</div>'+[['Mouse or arrows','Steer'],['W / S','Throttle up / down'],['Shift','Boost'],['Space','Warp to target, or cancel'],['Tab','Next target (or click a name)'],['A / D','Roll'],['M','Map'],['V','Cockpit or outside view'],['O','Show or hide orbits']].map(([k,v])=>`<div class="key-only"><kbd>${k}</kbd></div><div class="key-only">${v}</div>`).join('');
$('#ctl').innerHTML=$('#ctl2').innerHTML=CTL; if(found())$('#go').textContent=`Continue, ${found()} of ${list.length} surveyed`;
function start(){if(S.mode!=='title')return;A.startAudio();S.mode='play';document.body.classList.remove('title');camQ.copy(cam.quaternion);parkMouse();}
$('#go').onclick=start;

// ---------- loop ----------
let needDpr=0,last=0,avg=16,fr=0;
function frame(now){
  requestAnimationFrame(frame);const raw=now-last;last=now;const dt=clamp(raw/1000,.001,.05);
  if(window.__hold)return;
  if(S.mode==='map'||S.mode==='pause'){return;}
  if(needDpr){dpr=needDpr;needDpr=0;resize();} // resizing clears the canvas, so only do it right before drawing
  sim(dt);view(dt);if(S.mode!=='title'){hud(dt);A.engine(S.thr,S.warpS);}
  // drop resolution if the machine cannot keep up
  if(raw<400){avg+=(raw-avg)*.05;if(++fr>90&&avg>26&&dpr>.7){needDpr=Math.max(.7,dpr*.82);fr=0;}else if(fr>240&&avg>30&&bloom.enabled){bloom.enabled=false;}}
}
setInterval(()=>{if(S.mode==='play')save();},15000);
window.game={S,list,byId,sim,view,hud,setTarget,toggleWarp,spawn,start,cam,resize,setDpr:v=>{dpr=v;resize();}};
requestAnimationFrame(frame);
