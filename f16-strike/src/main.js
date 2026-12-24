import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import * as Sim from './sim.js';
import { World, setup, steer, WPN, LOADS, arm, stores, bandits, Plane, RWY, rwyLocal, tti, clamp, rnd, lead, groundMargin, ccip } from './sim.js';
import { buildEnv, ground, classAt, SUN, SKY, SIZE, cloudFrag, cloudAt, CLOUD } from './env.js';
import { makeF16, makeMig, makeUnit, makeCockpit, store, facade, houseGeo, treeGeo } from './models.js';
import { FX } from './fx.js';
import { HUD, radar, rwr, hdgOf } from './hud.js';
import * as A from './audio.js';
const V3=THREE.Vector3,Q=THREE.Quaternion,$=s=>document.querySelector(s),damp=(k,dt)=>1-Math.exp(-k*dt),UP=new V3(0,1,0),D=Math.PI/180;
let touch=matchMedia('(pointer:coarse)').matches;if(touch)document.body.classList.add('touch');
let renderer;try{renderer=new THREE.WebGLRenderer({canvas:$('#c'),antialias:false,powerPreference:'high-performance'});}catch(e){$('#ld').textContent='This game needs WebGL 2, which is off or unavailable in this browser.';throw e;}
renderer.autoClear=false;renderer.toneMapping=THREE.NoToneMapping;
const NEAR=3,FAR=150000,scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(58,1,NEAR,FAR),own=new THREE.Scene(),ocam=new THREE.PerspectiveCamera(58,1,.04,120);
const S={mode:'load',P:null,W:null,wpn:'gun',tgt:null,lock:0,assist:true,inv:false,load:'strike',view:0,maxG:1,camInv:new Q(),aimDir:null,showHud:true,look:false,over:false,stats:null,done:{},t:0};
const inp={x:0,y:0,mouse:false,keys:new Set(),gun:false,tid:null,sx:0,sy:0,up:false,dn:false};
let env,fx,hud,W=null,P=null,f16,cockpit,world3={},qual=touch?2:0,autoQ=true,dpr=1,fr=0,avg=16,needSize=true;
const LEV=[{d:1.5,s:44,c:.5},{d:1.15,s:38,c:.45},{d:1,s:30,c:.36},{d:.8,s:24,c:.3},{d:.65,s:18,c:.25}];

// ---------- lights ----------
const mkSun=()=>new THREE.DirectionalLight(0xfff0d8,3.6);const sunW=mkSun();sunW.position.copy(SUN);scene.add(sunW,new THREE.HemisphereLight(0x9dbfe8,0x6a5f45,1.15));
const sunO=mkSun();sunO.position.copy(SUN).multiplyScalar(30);sunO.castShadow=true;sunO.shadow.mapSize.set(2048,2048);Object.assign(sunO.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:10,far:50});sunO.shadow.bias=-.0004;sunO.shadow.normalBias=.02;own.add(sunO,sunO.target,new THREE.HemisphereLight(0x9dbfe8,0x6a5f45,.75));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
{const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 d;${SKY}void main(){vec3 v=normalize(d);vec3 c=v.y>0.?skyC(v,2000.):mix(skyC(vec3(v.x,.01,v.z),2000.)*.8,vec3(.16,.15,.10),smoothstep(0.,-.25,v.y));c+=SUNC*3.*pow(max(dot(v,SUN),0.),260.);gl_FragColor=vec4(c,1.);}`})));const e=new THREE.PMREMGenerator(renderer).fromScene(s,.01).texture;own.environment=scene.environment=e;own.environmentIntensity=.8;scene.environmentIntensity=.45;}

// ---------- frame: world, clouds, own jet, bloom, film ----------
class WorldPass extends Pass{constructor(){super();this.needsSwap=false;this.rt=null;
    this.cm=new THREE.ShaderMaterial({fragmentShader:cloudFrag,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',uniforms:{uDepth:{value:null},uCov:{value:null},u3:{value:null},uCam:{value:new V3()},uInv:{value:new THREE.Matrix4()},uT:{value:0},uNear:{value:NEAR},uFar:{value:FAR},uSteps:{value:40}},depthTest:false,depthWrite:false});this.cq=new FullScreenQuad(this.cm);
    this.mm=new THREE.ShaderMaterial({uniforms:{a:{value:null},b:{value:null},px:{value:new THREE.Vector2()}},vertexShader:this.cm.vertexShader,fragmentShader:'varying vec2 vUv;uniform sampler2D a,b;uniform vec2 px;void main(){vec4 c=texture2D(b,vUv)*.28;c+=(texture2D(b,vUv+px*vec2(1.,.4))+texture2D(b,vUv+px*vec2(-1.,-.4))+texture2D(b,vUv+px*vec2(-.4,1.))+texture2D(b,vUv+px*vec2(.4,-1.)))*.18;gl_FragColor=vec4(texture2D(a,vUv).rgb*c.a+c.rgb,1.);}',depthTest:false,depthWrite:false});this.mq=new FullScreenQuad(this.mm);}
  setSize(w,h){this.rt?.dispose();this.ct?.dispose();const L=LEV[qual];this.rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:qual<3?4:0,depthTexture:new THREE.DepthTexture(w,h,THREE.UnsignedIntType)});this.ct=new THREE.WebGLRenderTarget(Math.max(8,w*L.c|0),Math.max(8,h*L.c|0),{type:THREE.HalfFloatType,depthBuffer:false});this.cm.uniforms.uSteps.value=L.s;this.mm.uniforms.px.value.set(1.1/this.ct.width,1.1/this.ct.height);}
  render(r,_,rb){r.setRenderTarget(this.rt);r.clear();r.render(scene,cam);const u=this.cm.uniforms;u.uDepth.value=this.rt.depthTexture;u.uCam.value.copy(cam.position);u.uInv.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);u.uT.value=S.t;r.setRenderTarget(this.ct);this.cq.render(r);
    this.mm.uniforms.a.value=this.rt.texture;this.mm.uniforms.b.value=this.ct.texture;r.setRenderTarget(rb);r.clear();this.mq.render(r);r.clearDepth();r.render(own,ocam);}}
const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4}));const wp=new WorldPass(),bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.26,.55,2.2);
const film=new ShaderPass(new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null},uT:{value:0},uE:{value:1},uB:{value:new THREE.Vector2()}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uT,uE;uniform vec2 uB;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec2 d=vUv-.5;vec3 c=texture2D(tDiffuse,vUv).rgb;float k=dot(d,d);if(uB.x>.001){vec3 s=c;for(int i=1;i<7;i++)s+=texture2D(tDiffuse,vUv-d*uB.x*k*float(i)/6.).rgb;c=s/7.;}c*=1.-.42*k;c=aces(c*uE);c=pow(c,vec3(1./2.2));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.06);c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;gl_FragColor=vec4(c,1.);}`}));
composer.addPass(wp);composer.addPass(bloom);composer.addPass(film);
function resize(){needSize=false;const w=innerWidth,h=innerHeight;dpr=Math.min(devicePixelRatio||1,LEV[qual].d);if(LEV[qual].d<1)dpr=LEV[qual].d;renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);composer.setPixelRatio(dpr);composer.setSize(w,h);cam.aspect=ocam.aspect=w/h;hud?.size(w,h,Math.min(devicePixelRatio||1,1.5));}
addEventListener('resize',()=>{needSize=true;if(S.mode==='pause'||S.mode==='map')frameOnce();});

// ---------- scenery near the player ----------
const chunks=new Map(),CH=800;let hGeo,tGeo,hMat,tMat,queue=[];
const hash=(x,y)=>{let n=(x*374761393+y*668265263)|0;n=(n^(n>>>13))*1274126177;return ((n^(n>>>16))>>>0)/4294967296;};
function makeChunk(i,j,trees){const x0=i*CH,z0=j*CH,B=[],T=[];let s=(hash(i,j)*2147483646|0)+1;const R=()=>(s=(s*16807)%2147483647)/2147483647;const [bl,bw]=[(a,b)=>rwyLocal(a,b),0];
  const nB=trees?0:150,nT=trees?430:0;for(let k=0;k<nB;k++){const x=x0+R()*CH,z=z0+R()*CH,c=classAt(x,z),q=R();if(!(c===2||(c!==3&&q<.018)))continue;const [l,w]=bl(x,z);if(l>-600&&l<RWY.len+600&&Math.abs(w)<440)continue;if(x<-1000&&x>-5000&&Math.abs(z-11000)<1200&&q<.7)continue;B.push([x,ground(x,z)-.6,z,8+R()*11,c===2?6+R()*R()*16:5,8+R()*13,Math.floor(hash(i>>1,j>>1)*6)*.26+(R()<.5?0:Math.PI/2),R()]);}
  for(let k=0;k<nT;k++){const x=x0+R()*CH,z=z0+R()*CH,c=classAt(x,z),q=R();if(!(c===1||(c===2&&q<.18)||(c!==3&&c!==5&&q<.055)))continue;const [l,w]=bl(x,z);if(l>-600&&l<RWY.len+600&&Math.abs(w)<440)continue;T.push([x,ground(x,z)-.4,z,3+R()*5,4+R()*7,R()]);}
  const L=trees?T:B;if(!L.length)return null;const m=new THREE.InstancedMesh(trees?tGeo:hGeo,trees?tMat:hMat,L.length),M=new THREE.Matrix4(),q=new Q(),c=new THREE.Color();L.forEach((b,k)=>{if(trees){M.compose(new V3(b[0],b[1],b[2]),q.setFromAxisAngle(UP,b[5]*6),new V3(b[3],b[4],b[3]));c.setRGB(.10+b[5]*.07,.15+b[5]*.07,.055);}else{M.compose(new V3(b[0],b[1],b[2]),q.setFromAxisAngle(UP,b[6]),new V3(b[3],b[4],b[5]));const v=.42+b[7]*.38;c.setRGB(v,v*(.86+b[7]*.08),v*(.68+b[7]*.14));}m.setMatrixAt(k,M);m.setColorAt(k,c);});m.computeBoundingSphere();scene.add(m);return m;}
function scenery(cp){const ci=Math.floor(cp.x/CH),cj=Math.floor(cp.z/CH),lo=cp.y-ground(cp.x,cp.z);const rb=lo>5000?0:qual>2?4:7,rt=lo>2200?0:qual>2?2:4;
  if(scenery.k!==ci+','+cj+rb+rt){scenery.k=ci+','+cj+rb+rt;queue=[];for(const [k,c] of chunks){const r=c.t?rt:rb;if(Math.hypot(c.i-ci,c.j-cj)>r+1){if(c.m){scene.remove(c.m);c.m.dispose();}chunks.delete(k);}}
    for(const t of [0,1]){const r=t?rt:rb;for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const d=Math.hypot(a,b);if(d<=r&&!chunks.has(`${ci+a},${cj+b},${t}`))queue.push([d+t*.5,ci+a,cj+b,t]);}}queue.sort((x,y)=>y[0]-x[0]);}
  const n=queue.length>120?6:3;for(let k=0;k<n&&queue.length;k++){const [,i,j,t]=queue.pop();chunks.set(`${i},${j},${t}`,{i,j,t,m:makeChunk(i,j,t)});}}

function buildBase(){const rl=(l,w,y=0)=>new V3(RWY.ax+RWY.dir.x*l+RWY.side.x*w,RWY.y+y,RWY.az+RWY.dir.z*l+RWY.side.z*w),hd=Math.atan2(RWY.dir.x,-RWY.dir.z);const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.9,...o});
  const g=new THREE.Group();const box=(w,h,d,l,s,c)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c));o.position.copy(rl(l,s,h/2));o.rotation.y=-hd;g.add(o);return o;};
  for(let i=0;i<7;i++){const q=new THREE.Mesh(new THREE.CylinderGeometry(11,11,32,20,1,false,0,Math.PI).rotateZ(Math.PI/2).rotateY(Math.PI/2),M(i%2?0x6f7564:0x7b7d70,{side:THREE.DoubleSide}));q.geometry.rotateX(0);q.position.copy(rl(600+i*140,-352));q.rotation.y=-hd;q.geometry=new THREE.CylinderGeometry(11,11,32,20,1,false,-Math.PI/2,Math.PI).rotateX(Math.PI/2).rotateY(Math.PI/2);g.add(q);const dr=box(.3,8.5,15,600+i*140,-334,0x2a2c29);}
  box(9,26,9,1620,-300,0xc9c2b2);const t=new THREE.Mesh(new THREE.CylinderGeometry(8.5,6.5,5.5,8),M(0x1d2b33,{metalness:.6,roughness:.15}));t.position.copy(rl(1620,-300,28.5));g.add(t);const r=new THREE.Mesh(new THREE.CylinderGeometry(9,9,.7,8),M(0xd8d3c6));r.position.copy(rl(1620,-300,31.6));g.add(r);box(46,9,18,1700,-320,0xb8ad98);box(34,7,16,1500,-345,0xb8ad98);
  for(let i=0;i<8;i++){const p=makeF16();p.userData.load({aim120:2,aim9:2,mk82:i%2?6:0});p.userData.anim({gear:1,cmd:{nz:1,roll:0},nz:1,alpha:0,rpm:0,ab:0,wp:{aim120:2,aim9:2,mk82:i%2?6:0}},0);p.position.copy(rl(620+i*56,-262,1.95));p.rotation.y=-hd-Math.PI/2;p.traverse(o=>o.castShadow=false);g.add(p);}
  scene.add(g);
  const pt=[],cl=[];const li=(l,w,c)=>{const p=rl(l,w,.6);pt.push(p.x,p.y,p.z);cl.push(...c);};for(let l=0;l<=RWY.len;l+=60){li(l,-25,[.8,.7,.5]);li(l,25,[.8,.7,.5]);}for(let w=-22;w<=22;w+=4){li(-3,w,[.3,3,.8]);li(RWY.len+3,w,[.3,3,.8]);}for(let l=-60;l>=-840;l-=60)for(let w=-6;w<=6;w+=3){li(l,w,[.7,.65,.55]);li(RWY.len-l,w,[.7,.65,.55]);}
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(pt,3));pg.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));scene.add(new THREE.Points(pg,new THREE.PointsMaterial({size:2.2,sizeAttenuation:false,vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false})));}
let shadowM;function planeShadow(){const s=new THREE.Shape();[[0,-8],[.6,-4],[1,-1.5],[4.8,1.6],[4.8,2.9],[1,2.9],[1,4.5],[2.8,6],[2.8,6.8],[.5,6.2],[-.5,6.2],[-2.8,6.8],[-2.8,6],[-1,4.5],[-1,2.9],[-4.8,2.9],[-4.8,1.6],[-1,-1.5],[-.6,-4]].forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));shadowM=new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-40}));shadowM.renderOrder=20;scene.add(shadowM);}

// ---------- radio and messages ----------
let rq=[],rT=0;function radio(who,t,voice=true){rq.push([who,t,voice]);if(rq.length>4)rq.shift();}
let nT=0;function note(t,d=3,w=false){$('#ms').innerHTML=`<div class="${w?'w':''}">${t}</div>`;nT=S.t+d;note.w=w;}
const brg=o=>{const d=o.pos.distanceTo(P.pos);return `bearing ${String(Math.round(hdgOf(o.pos.clone().sub(P.pos))/10)*10%360).padStart(3,'0').split('').join(' ')}, ${Math.round(d/1852)} miles, ${o.pos.y>7000?'high':o.pos.y<2500?'low':'medium'}`;};

// ---------- events from the simulation ----------
const meshes=new Map();
function clearWorld(){for(const [,m] of meshes)scene.remove(m);meshes.clear();if(fx){fx.em=[];fx.P.p.length=0;fx.trails.clear();}}
function emit(e,d){const cp=cam.position;
  if(e==='boom'){fx.boom(d.pos,d.size,d.ground);A.boom(d.pos.distanceTo(cp),d.size);const q=d.pos.distanceTo(cp);if(q<900)shake=Math.max(shake,1.4*d.size*(1-q/900));}
  else if(e==='crash'){fx.boom(d.p.pos,2.4,true);fx.fire(d.p.pos.clone(),1.5,160);A.boom(d.p.pos.distanceTo(cp),2.4);if(d.p===P)lose('You hit the ground.');}
  else if(e==='spark'){for(let i=0;i<3;i++)fx.P.add(d.pos.clone().add(new V3(rnd(-3,3),rnd(-1,1),rnd(-4,4))),{kind:.4,life:.12,s0:1.5,s1:4,a:2,r:6,g:4,b:2,fi:.01});}
  else if(e==='dirt'){fx.P.add(d.pos,{life:1.6,s0:1,s1:5,a:.55,r:.4,g:.33,b:.24,vy:7});}
  else if(e==='launch'){const mine=d.from===P;if(mine){A.whoosh(.7);S.stats.shots++;}else if(d.pos.distanceTo(cp)<4000)A.whoosh(.25);if(d.site){for(let i=0;i<9;i++)fx.P.add(d.pos,{life:rnd(3,6),s0:3,s1:rnd(12,22),a:.7,r:.75,g:.72,b:.68,vx:rnd(-14,14),vy:rnd(0,5),vz:rnd(-14,14),drag:1.5});if(d.tgt===P)radio('Magic','Viper 1, S A 11 launch. Defend.');}
    if(d.tgt===P&&!d.site)radio('Viper 2','Viper 1, missile inbound. Break and flare.');if(mine)radio('You',d.sp.seek==='ir'?'Fox two.':d.sp.seek==='rad'?'Fox three.':d.sp===WPN.agm88?'Magnum.':'Rifle.');else if(d.from.team==='blue'&&Math.random()<.5)radio(d.from.name,d.sp.seek==='ir'?'Fox two.':'Fox three.');}
  else if(e==='flare'){if(d.vel&&d.pos.distanceTo(cp)<9000)fx.flares=1;}
  else if(e==='spoof'){if(d.p===P)note('Missile decoyed',2);}
  else if(e==='hit'){if(d.o===P){dmg=1;shake=Math.max(shake,1.2);A.boom(20,.6);if(d.d>15)A.every('dam',4,()=>A.say(P.hp<45?'Engine damage':'Caution','betty'));}else if(d.by===P&&d.o.kind==='plane'&&d.how==='gun')S.stats.hits++;}
  else if(e==='aaa'){const q=d.pos.distanceTo(cp);if(q<5000)A.boom(q,.12);}
  else if(e==='touch'){if(d.p===P){fx.P.add(P.pos.clone().setY(P.pos.y-1.8),{life:1.8,s0:1,s1:7,a:.5,r:.8,g:.8,b:.8});A.boom(40,.25);shake=Math.min(1,d.vs*.15);note(d.vs<2?'Smooth touchdown. Hold B to brake':'Touchdown. Hold B to brake',4);}}
  else if(e==='kill')onKill(d);}
function onKill({v,by,how}){
  if(v.kind==='plane'){if(!v.dead){fx.boom(v.pos,1.7,false);A.boom(v.pos.distanceTo(cam.position),1.7);fx.fire(v.pos,1.1,60,v);}if(v===P){lose(by?`You were shot down by ${by.name==='SAM launcher'?'a surface-to-air missile':by.name==='AA gun'?'anti-aircraft fire':'an enemy '+by.sp.name}.`:'Your jet was lost.');return;}
    if(v.team==='red'){if(by===P){S.stats.air++;note('Enemy fighter destroyed',4);radio('Magic',`Splash one, Viper 1. Good kill.`);}else if(by)radio(by.name,'Splash one bandit.');}else radio('Magic',`${v.name} is down. ${Math.random()<.5?'Good chute.':'No chute seen.'}`);}
  else{fx.boom(v.pos,1.9,true);fx.fire(v.pos.clone(),v.type==='tank'?.8:1,420);A.boom(v.pos.distanceTo(cam.position),1.9);if(v.team==='red'&&by===P){S.stats.gnd++;note(v.name+' destroyed',3);if(v.type==='radar')radio('Magic','S A 11 radar is off the air. Outstanding work.');else if(Math.random()<.5)radio('Hammer','Good hit, good hit.');}}
  if(S.tgt===v)S.tgt=null;}
function lose(t){if(S.over)return;S.over=true;S.wreckPos=P.pos.clone();A.quiet();const w0=W;setTimeout(()=>w0===W&&S.mode!=='title'&&finish('Jet lost',t+' You ejected and were picked up by a rescue helicopter.',false),4200);}
function finish(h,t,keep){const s=S.stats,m=Math.round(W.t/60);$('#en h2').textContent=h;$('#en p').textContent=t;$('#en table').innerHTML=[['Fighters shot down',s.air],['Ground targets destroyed',s.gnd],['Missiles fired',s.shots],['Highest G',S.maxG.toFixed(1)],['Time',m+' min']].map(([a,b])=>`<tr><td>${a}</td><td>${b}</td></tr>`).join('');$('#kf').style.display=keep?'':'none';$('#en').classList.add('on');S.mode='end';A.quiet();}

// ---------- mission ----------
const OBJ=[['air','Shoot down 2 enemy fighters',()=>`${Math.min(2,S.stats.air)}/2`,()=>S.stats.air>=2],['sam','Destroy the SAM radar',()=>'',()=>!W.radar.alive],['col','Destroy 5 vehicles in the armoured column',()=>`${Math.min(5,W.gnd.filter(g=>g.col&&!g.alive).length)}/5`,()=>W.gnd.filter(g=>g.col&&!g.alive).length>=5],['rtb','Land back at base',()=>'',()=>false]];
const WAY={air:{name:'',pos:new V3()},sam:{name:'SAM site',pos:new V3()},col:{name:'Armoured column',pos:new V3()},rtb:{name:'Runway',pos:new V3(RWY.ax,RWY.y+6,RWY.az)}};
function mission(dt){let txt='<h2>Objectives</h2>',cur=null;for(const [k,t,n,f] of OBJ){if(!S.done[k]&&f()){S.done[k]=true;A.beep([880,1320],.12,.13,'sine',.09);}if(!S.done[k]&&!cur&&k!=='rtb')cur=k;txt+=`<div class="${S.done[k]?'ok':''}">${t}${n()&&!S.done[k]?' '+n():''}</div>`;}
  const all=S.done.air&&S.done.sam&&S.done.col;if(all&&!S.told){S.told=true;radio('Magic','Viper 1, all targets down. Return to base.');}if(all)cur='rtb';
  // the marker follows what the chosen weapon is good for
  if(!all){if(S.wpn==='agm88'&&!S.done.sam)cur='sam';else if((S.wpn==='mk82'||S.wpn==='agm65')&&!S.done.col)cur='col';}
  S.way=null;if(cur==='sam')WAY.sam.pos.copy(W.radar.pos);if(cur==='col'){const c=W.gnd.find(g=>g.col&&g.alive);if(c)WAY.col.pos.copy(c.pos);}if(cur&&cur!=='air')S.way=WAY[cur];if(P.fuel+P.tank<900&&!P.ground){S.way=WAY.rtb;}
  if($('#ob').innerHTML!==txt)$('#ob').innerHTML=txt;
  // reinforcements keep the fight going
  const red=W.planes.filter(p=>p.team==='red'&&p.alive).length,blue=W.planes.filter(p=>p.ai&&p.team==='blue'&&p.alive).length;
  if(red===0){W.nextWave+=dt;if(W.nextWave>(S.done.air?150:45)){W.nextWave=0;const b=bandits(W,-39000,rnd(3500,7000),rnd(-6000,20000),2);radio('Magic',`New group, two bandits, ${brg(b[0])}.`);}}else W.nextWave=0;
  if(blue<2){S.reB=(S.reB||0)+dt;if(S.reB>70){S.reB=0;const a=new Plane('f16','blue','Dagger '+(1+((W.t/70|0)%4))).place(9000,4500,14000,-Math.PI/2,240);a.wp={gun:500,ir:2,ra:3};a.ai={skill:.75,g:7.5,cap:new V3(-9000,4500,11000)};W.planes.push(a);radio(a.name,'On station from the south east.');}}
  // rearm on the ground
  if(P.ground&&P.vel.length()<1.5&&P.alive){const [l,w]=rwyLocal(P.pos.x,P.pos.z);if(W.t>25&&l>-150&&l<RWY.len+150&&Math.abs(w)<120){if(all&&!S.won){S.won=true;S.done.rtb=true;finish('Mission complete','Every target is down and the jet is home in one piece. The front line holds.',true);}else if(P.hp<100||P.fuel<3000||Object.entries(LOADS[P.load].w).some(([k,n])=>P.wp[k]<n)){S.rearm=(S.rearm||0)+dt;note(`Ground crew rearming and refuelling, ${Math.ceil(7-S.rearm)} s`,.4);if(S.rearm>7){S.rearm=0;arm(P,P.load);f16.userData.load(P.wp);note('Rearmed and refuelled. Cleared for takeoff.',4);}}}}else S.rearm=0;
  // the wider war: shelling along the front
  S.art=(S.art||0)-dt;if(S.art<0){S.art=rnd(.5,3.2);const x=rnd(-16500,-9800),z=rnd(8600,12400),p=new V3(x,ground(x,z)+1,z);if(p.distanceTo(P.pos)>500){fx.boom(p,rnd(.8,1.7),true);A.boom(p.distanceTo(cam.position),1.2);}}
  if(!S.ammo0&&!P.ground&&P.fuel+P.tank<900){S.ammo0=1;radio('You','Viper 1 is bingo fuel.');A.say('Bingo, bingo','betty');}}

// ---------- weapons ----------
const cands=()=>{const w=WPN[S.wpn];if(w.gnd&&S.wpn!=='gun')return W.gnd.filter(g=>g.alive&&g.team==='red'&&(!w.emit||g.type==='radar')&&g.pos.distanceTo(P.pos)<45000);return W.planes.filter(p=>p.alive&&p.team==='red'&&p.seen);};
const offA=o=>Math.acos(clamp(new V3().subVectors(o.pos,P.pos).normalize().dot(P.fwd),-1,1));
function nextTarget(first){const l=cands().sort((a,b)=>(offA(a)*9000+a.pos.distanceTo(P.pos))-(offA(b)*9000+b.pos.distanceTo(P.pos)));if(!l.length){if(!first)note('Nothing on sensors for this weapon',2);S.tgt=null;return;}if(first){S.tgt=l[0];}else{S.cyc=S.cycT===S.tgt&&S.t-(S.cycAt||0)<4?(S.cyc+1)%l.length:(l[0]===S.tgt?1%l.length:0);S.tgt=l[S.cyc];S.cycT=S.tgt;S.cycAt=S.t;A.beep([1200],.04);}S.lock=0;}
const wl=()=>['gun',...Object.keys(LOADS[P.load].w)];
function setW(k){if(!k||S.wpn===k)return;S.wpn=k;S.lock=0;A.beep([700],.04);note(`${WPN[k].name}${k==='gun'?'':`, ${P.wp[k]} left`}`,2);if(!S.tgt||!cands().includes(S.tgt))nextTarget(true);}
function cycleW(){const l=wl();let i=l.indexOf(S.wpn);for(let n=0;n<l.length;n++){i=(i+1)%l.length;if(P.wp[l[i]]>0)break;}setW(l[i]);}
function fire(){if(S.mode!=='fly'||S.over)return;const k=S.wpn,w=WPN[k];if(k==='gun')return;if(P.ground)return note('Weapons are safe on the ground',2);if(!(P.wp[k]>0)){note(`No ${w.name.split(',')[0]} left. Press R for another weapon`,2.5);return;}
  if(w.bomb){W.fire(P,k,S.tgt);S.pair=.16;stores(P);A.boom(12,.1);return;}
  if(!S.tgt)return note('No target. Press Tab to pick one',2);const d=S.tgt.pos.distanceTo(P.pos);if(S.lock<1)return note(d>w.rmax?'Too far away. Get closer':'No lock yet. Point the jet at the target',2);
  W.fire(P,k,S.tgt);stores(P);}
const tv=new V3(),av=new V3();
function sensors(dt){for(const o of W.planes){if(o.team==='blue'||!o.alive)continue;o.chk=(o.chk||0)-dt;if(o.chk<=0){o.chk=.5;const d=o.pos.distanceTo(P.pos);o.seen=d<9000||(d<65000&&W.los(P.pos,o.pos));}}
  if(S.tgt&&(!S.tgt.alive||(S.tgt.kind==='plane'&&!S.tgt.seen)))S.tgt=null;if(!S.tgt){S.at=(S.at||0)-dt;if(S.at<=0){S.at=1;nextTarget(true);}}
  const w=WPN[S.wpn],t=S.tgt;let ok=false;if(t&&w.fov){const d=t.pos.distanceTo(P.pos);ok=d<w.rmax&&d>w.rmin*.7&&offA(t)<w.fov*D*.95&&(t.kind==='plane'?W.los(P.pos,t.pos):W.los(P.pos,tv.copy(t.pos).setY(t.pos.y+6)));if(w.bomb)ok=false;}
  S.lock=ok?Math.min(1,S.lock+dt*1.1):Math.max(0,S.lock-dt*2);if(S.lock>=1&&!S.lk){A.beep([1500,1900],.05,.06);}S.lk=S.lock>=1;}

// ---------- flying ----------
const ref=new V3(0,1,0);let sx=0,sy=0,shake=0,dmg=0,gs=1;
function control(dt){const k=inp.keys,on=(...c)=>c.some(x=>k.has(x)),dz=v=>{const a=Math.abs(v);return a<.045?0:Math.sign(v)*(a-.045)/.955;};
  if(on('KeyW')||inp.up)P.thr=Math.min(1,P.thr+dt*(P.thr>=.8?.34:.5));if(on('KeyS')||inp.dn)P.thr=Math.max(0,P.thr-dt*.55);if(on('ShiftLeft','ShiftRight')){P.thr=Math.min(1,P.thr+dt*1.2);}
  const br=on('KeyB');P.brake+=((br&&!P.ground?1:br?1:0)-P.brake)*damp(4,dt);P.wbrake=br;
  let kx=(on('ArrowRight')?1:0)-(on('ArrowLeft')?1:0),ky=(on('ArrowUp')?1:0)-(on('ArrowDown')?1:0);if(kx||ky)inp.mouse=false;
  let x=kx*.8||(inp.mouse?dz(inp.x):0),y=ky*.8||(inp.mouse?-dz(inp.y):0);const roll=(on('KeyD')?1:0)-(on('KeyA')?1:0),yaw=(on('KeyE')?1:0)-(on('KeyQ')?1:0);
  sx+=(x-sx)*damp(kx||!inp.mouse?4:14,dt);sy+=(y-sy)*damp(ky||!inp.mouse?4:14,dt);S.aimDir=null;
  if(P.ground){P.cmd.yaw=clamp(yaw||kx||sx*1.2,-1,1);P.cmd.roll=0;P.cmd.nz=1+Math.max(0,(S.assist?sy:-sy*(S.inv?-1:1))*3.4+(ky>0&&S.assist?1:0));return;}
  if(S.assist){ // steer toward a point around the flight path, in a level frame
    const vh=tv.copy(P.vel).normalize();ref.addScaledVector(vh,-ref.dot(vh));if(ref.lengthSq()<1e-4)ref.copy(P.up);ref.normalize();const lvl=av.copy(UP).addScaledVector(vh,-vh.y);if(lvl.lengthSq()>.03&&!(Math.abs(sy)>.55&&ref.y<.3))ref.lerp(lvl.normalize(),damp(2.2,dt)).normalize();
    const rt=new V3().crossVectors(vh,ref);const a=S.aimDir=vh.clone();const lo=P.gearCmd?clamp((P.agl-4)/70,.12,1):1;const ax=lo*Math.sign(sx)*Math.pow(Math.abs(sx),1.35)*55*D,ay=Math.sign(sy)*Math.pow(Math.abs(sy),1.35)*50*D;a.multiplyScalar(Math.cos(ax)*Math.cos(ay)).addScaledVector(rt,Math.sin(ax)).addScaledVector(ref,Math.sin(ay)).normalize();
    // with hands off, hold altitude
    if(Math.abs(sy)<.02&&Math.abs(vh.y)<.12){a.y-=vh.y*.9;a.normalize();}steer(P,a,clamp((P.V-92)/11,1.25,9),1.7);
    const m=P.gearCmd||P.V<75?99:groundMargin(P,W);if(m<(S.gcas?95:32)){S.gcas=true;const u=a.copy(vh);u.y=0;u.normalize();u.y=.65;u.normalize();steer(P,u,9,3.2);S.aimDir=null;if(S.gcT!==1){S.gcT=1;note('Auto recovery: ground ahead',1.2,true);A.beep([900,900,900],.07,.1);}return;}S.gcas=false;if(m>300)S.gcT=0;if(roll){P.cmd.roll=roll;P.cmd.nz=1+Math.max(0,sy)*7;}P.cmd.yaw=yaw;
  }else{const py=-sy*(S.inv?-1:1);P.cmd.roll=clamp((roll||sx)*1.05,-1,1);P.cmd.nz=1*clamp(P.up.y,-.2,1)+(py>0?py*8.4:py*3.6);P.cmd.yaw=yaw;}}
function warnings(dt){const P0=P.pos;S.pull=false;if(!P.ground&&P.gear<.5){const vs=P.vel.y;let hit=false;for(const s of [2,4,6]){if(P0.y+vs*s-ground(P0.x+P.vel.x*s,P0.z+P.vel.z*s)<10)hit=s<=4||vs<-60||hit;}if(hit&&(P.agl<1500)&&(vs<-12||P.agl>25)){S.pull=true;A.every('pu',1.7,()=>A.say('Pull up, pull up','betty'));A.every('pb',.5,()=>A.beep([620,420],.12,.12));}}
  let m=null,mt=99;for(const q of W.msl)if(q.tgt===P){const t=tti(q,P);if(t<mt){mt=t;m=q;}}S.inc=m;if(m&&mt<22){A.every('ms',mt<5?.22:.5,()=>A.beep([1650,1250],.05,.055));A.every('mv',6,()=>A.say('Missile, missile','betty'));if(!note.w||S.t>nT-.2)note(mt<7?(touch?'Missile! Turn hard, tap Flares':'Missile! Turn hard and press F'):'Missile inbound. Turn so it is off your wing',.5,true);}
  else if(W.gnd.some(g=>g.type==='radar'&&g.alive&&g.track===P)&&!P.ground)A.every('rw',2.6,()=>{A.beep([980,980],.05,.1);if(!S.t0sam){S.t0sam=1;note('A SAM radar has locked you. Fly low or behind hills to break it',5);}});
  if(P.alpha>24*D&&P.V<110&&!P.ground)A.every('sp',.9,()=>A.beep([300],.3,.3));}
function hints(){if(S.t<nT||S.inc)return;let t='';const near=P.ground;const K=x=>touch?`<b>${x[1]}</b>`:`<kbd>${x[0]}</kbd>`;
  if(near&&P.V<30)t=P.thr<.9?`Hold ${K(['W','Faster'])} for full afterburner`:'Accelerating. Keep straight';else if(near)t=P.V*1.944<150?'Keep straight':`${S.assist?'Point up':'Pull back'} gently to lift off`;
  else if(P.gearCmd&&P.agl>25&&P.V>90&&!S.landing)t=`Raise the landing gear with ${K(['G','Gear'])}`;
  else if(S.way===WAY.rtb&&S.way.pos.distanceTo(P.pos)<9000&&!P.gearCmd)t=`Slow below 250 knots and press ${K(['G','Gear'])} for landing gear`;
  else if(S.lock>=1&&P.wp[S.wpn]>0)t=`Locked. Press ${K(['Space','Fire'])} to fire`;
  else if(S.wpn==='mk82'&&S.tgt&&S.tgt.pos.distanceTo(P.pos)<7000)t=`Dive, put the dot on the vehicles and press ${K(['Space','Fire'])}`;
  else if(!P.ground&&!S.tgt&&W.t>60&&Object.keys(LOADS[P.load].w).every(k=>!P.wp[k]))t='Out of weapons. Land at base to rearm';
  else if(W.t<16)t=touch?'Drag anywhere to steer':'Move the mouse to steer';else if(W.t<26&&S.view===0)t=touch?'':`${K(['V','View'])} switches between cockpit and outside`;
  else if(S.tgt&&S.tgt.kind==='plane'&&S.wpn==='gun'&&P.wp.aim120>0&&S.tgt.pos.distanceTo(P.pos)>3000)t=`${K(['2','Weapon'])} selects AIM-120 radar missiles`;
  if($('#ms').innerHTML!==t)$('#ms').innerHTML=t;}

// ---------- drawing ----------
const tmp=new V3(),t2=new V3(),cq=new Q(),m4=new THREE.Matrix4(),cdir=new V3(0,0,-1),cup=new V3(0,1,0);let vv=0;
function modelFor(o){let m=meshes.get(o);if(!m){m=o.kind==='plane'?(o.type==='f16'?makeF16():makeMig()):o.kind==='gnd'?makeUnit(o.type,o.team):store(o.sp===WPN.aim9?'aim9':o.sp===WPN.aim120?'aim120':o.sp===WPN.agm88?'agm88':o.sp===WPN.agm65?'agm65':o.sp.bomb?'mk82':o.sp.seek==='cmd'?'sam':'r77');if(o.kind==='plane'&&o.type==='f16')m.userData.load({aim120:2,aim9:2});m.traverse(q=>{if(q.isMesh)q.castShadow=false;});meshes.set(o,m);scene.add(m);}return m;}
function drawWorld(dt){const seen=new Set();
  for(const p of W.planes){if(p===P||p.removed)continue;const m=modelFor(p);seen.add(p);m.position.copy(p.pos);m.quaternion.copy(p.q);m.userData.anim(p.wp.aim9===undefined?Object.assign(p,{}):p,S.t);}
  for(const g of W.gnd){const d=g.pos.distanceTo(cam.position);if(d>16000&&!meshes.has(g))continue;const m=modelFor(g);seen.add(g);m.visible=d<16000;m.position.copy(g.pos);m.rotation.y=-g.hdg;if(g.dead&&!g.burnt){g.burnt=true;m.traverse(o=>{if(o.isMesh)o.material=BURN;});m.rotation.z=.08;}if(m.userData.spin&&g.alive)m.userData.spin.rotation.y=S.t*1.4;if(m.userData.turret&&g.track)m.userData.turret.rotation.y=g.hdg-Math.atan2(g.track.pos.x-g.pos.x,-(g.track.pos.z-g.pos.z));}
  for(const o of [...W.msl,...W.bombs]){const m=modelFor(o);seen.add(o);m.position.copy(o.pos);m.quaternion.setFromUnitVectors(tmp.set(0,0,-1),o.dir);
    if(o.kind==='msl'){const big=o.sp.seek==='cmd';if(o.burn){fx.P.add(o.pos,{kind:.4,life:.05,s0:big?7:3.6,s1:3,a:3,r:9,g:6,b:3,fi:.001});}if(o.burn||o.t<o.sp.boost+.4)fx.trail(o.id,o.pos,{step:big?9:7,make:()=>({life:rnd(6,11),s0:big?1.6:.9,s1:rnd(5,9)*(big?1.5:1),a:.5,r:.82,g:.82,b:.84,drag:.5,fi:.04})});}}
  for(const f of W.flares){fx.P.add(f.pos,{kind:.4,life:.06,s0:9,s1:7,a:Math.max(0,1-f.t/4.5)*4,r:9,g:6.4,b:4,fi:.001});fx.trail('f'+(f.id||(f.id=Math.random())),f.pos,{step:7,make:()=>({life:rnd(2,4),s0:.8,s1:4,a:.35,r:.85,g:.85,b:.85,fi:.03})});}
  for(const p of W.planes){if(p.removed||!p.V)continue;if(p.alive&&p.pos.y>7600)for(const s of p.type==='mig'?[1,-1]:[0])fx.trail(p.id+'c'+s,tmp.copy(p.pos).addScaledVector(p.fwd,-14).addScaledVector(p.right,s).clone(),{step:26,make:()=>({life:22,s0:1.4,s1:14,a:.4,r:.95,g:.97,b:1,drag:3,fi:.6})});
    if(p.hp<60&&p.alive)fx.trail(p.id+'s',tmp.copy(p.pos).addScaledVector(p.fwd,-7).clone(),{step:9,make:()=>({life:rnd(3,6),s0:1.2,s1:8,a:.5,r:.13,g:.13,b:.14,h:p.hp<30?.8:0})});
    if(p.alive&&p.nz>5.6&&p.pos.y<5500&&p.pos.distanceTo(cam.position)<6000)for(const s of [1,-1])fx.trail(p.id+'w'+s,tmp.copy(p.pos).addScaledVector(p.right,s*4.8).addScaledVector(p.fwd,-3).clone(),{step:3.2,make:()=>({life:.55,s0:.12,s1:.4,a:.5*clamp((p.nz-5.6)/2,0,1),r:1,g:1,b:1,drag:5,fi:.02})});}
  if(P.alive&&P.nz>6.3&&P.pos.y<4500&&P.V>120)for(let i=0;i<2;i++){const s=Math.random()<.5?1:-1;fx.P.add(tmp.copy(P.pos).addScaledVector(P.right,s*rnd(.8,3.4)).addScaledVector(P.up,.45).addScaledVector(P.fwd,-rnd(-1,2)),{life:.14,s0:.6,s1:1.9,a:.22*clamp((P.nz-6.3)/2,0,1),r:1,g:1,b:1,vx:P.vel.x*.8,vy:P.vel.y*.8,vz:P.vel.z*.8,drag:0,fi:.03});}
  for(const [o,m] of meshes)if(!seen.has(o)&&!(o.kind==='gnd')){scene.remove(m);meshes.delete(o);}
  // our shadow on the ground
  const k=(P.pos.y-ground(P.pos.x,P.pos.z))/SUN.y;shadowM.visible=!P.dead&&P.agl<900;if(shadowM.visible){const x=P.pos.x-SUN.x*k,z=P.pos.z-SUN.z*k;shadowM.position.set(x,ground(x,z)+.12,z);shadowM.rotation.y=-Math.atan2(P.fwd.x,-P.fwd.z);shadowM.scale.set(Math.max(.25,Math.abs(P.up.y)),1,Math.max(.3,Math.hypot(P.fwd.x,P.fwd.z)));shadowM.material.opacity=.55*(1-P.agl/900);}}
const BURN=new THREE.MeshStandardMaterial({color:0x0d0c0b,roughness:1});
function camera(dt){const title=S.mode==='title';shake*=1-damp(3.2,dt);const V=P.V||0;const look=inp.keys.has('KeyC')&&S.tgt?S.tgt.pos:null,back=inp.keys.has('KeyX');S.look=!!(look||back)&&!title;
  const buf=clamp((Math.abs(P.alpha||0)-.27)*2.5,0,1)*(V>70?1:0);const j=shake*.55+buf*.12+P.ab*.018+(gunOn?.09:0)+(P.brake>.3&&V>60&&!P.ground?.05:0)+(P.ground?Math.min(.06,V*.0007):0);const js=new V3(rnd(-j,j),rnd(-j,j),rnd(-j,j));let fov=S.view?68:58;const nar=innerWidth<innerHeight;
  if(title){const a=S.t*.07+2.2;cam.position.copy(P.pos).add(tmp.set(Math.cos(a)*17,3.2+Math.sin(S.t*.11)*2.2,Math.sin(a)*17));const tgt=tmp.copy(P.pos);cam.up.copy(UP);cam.lookAt(tgt);const s=new V3(1,0,0).applyQuaternion(cam.quaternion);if(!nar){cam.position.addScaledVector(s,-6.5);}else cam.position.addScaledVector(UP,-3);f16.visible=true;cockpit.visible=false;fov=50;}
  else if(S.over){const a=S.t*.12;tmp.copy(P.dead?S.wreckPos:P.pos);cam.position.lerp(t2.copy(P.pos).add(new V3(Math.cos(a)*70,32,Math.sin(a)*70)),damp(1.6,dt));cam.position.y=Math.max(cam.position.y,ground(cam.position.x,cam.position.z)+8);cam.up.copy(UP);cam.lookAt(P.pos);f16.visible=!P.dead;cockpit.visible=false;S.view=0;}
  else if(S.view===1){f16.visible=false;cockpit.visible=true;cam.position.copy(P.pos).addScaledVector(P.up,.93).addScaledVector(P.fwd,3.95).addScaledVector(js,.06);
    if(look){cam.up.copy(P.up);cam.lookAt(look);cam.quaternion.slerp(P.q,0);}else if(back){cam.quaternion.copy(P.q).multiply(cq.setFromAxisAngle(UP,Math.PI*.86));}else{cam.quaternion.copy(P.q).multiply(cq.setFromAxisAngle(tmp.set(1,0,0),-4.5*D));cam.quaternion.multiply(cq.setFromAxisAngle(tmp.set(js.x,js.y,js.z).normalize(),j*.02));}}
  else{f16.visible=true;cockpit.visible=false;const f=tmp.copy(V>40?P.vel:P.fwd).normalize().lerp(P.fwd,.45).normalize();if(P.ground)f.y=Math.max(f.y,-.02);cdir.lerp(f,damp(7,dt)).normalize();const u=t2.copy(UP).lerp(P.up,S.assist?.32:.72);if(u.lengthSq()<.02)u.copy(P.up);cup.lerp(u.normalize(),damp(3.6,dt)).normalize();
    let dirv=cdir;if(look)dirv=new V3().subVectors(look,P.pos).normalize();if(back)dirv=cdir.clone().negate();vv+=((P.thr>.82?1.6:0)+clamp((P.T/P.mass-P.nz*0)*.06,0,1.2)-vv)*damp(2,dt);
    const r=new V3().crossVectors(dirv,cup).normalize(),up=new V3().crossVectors(r,dirv);const ds=(nar?25:20)+vv;cam.position.copy(P.pos).addScaledVector(dirv,-ds).addScaledVector(up,look?5:5.4).addScaledVector(js,.7);const gh=ground(cam.position.x,cam.position.z)+1.2;if(cam.position.y<gh)cam.position.y=gh;cam.up.copy(up);cam.lookAt(tmp.copy(P.pos).addScaledVector(dirv,90).addScaledVector(up,6.6));}
  fov+=P.ab*2.5+clamp((V-260)*.02,0,5)+(nar?10:0);cam.fov+=(fov-cam.fov)*damp(4,dt);cam.updateProjectionMatrix();cam.updateMatrixWorld();S.camInv.copy(cam.quaternion).invert();
  ocam.fov=cam.fov;ocam.position.subVectors(cam.position,P.pos);ocam.quaternion.copy(cam.quaternion);ocam.updateProjectionMatrix();f16.quaternion.copy(P.q);cockpit.quaternion.copy(P.q);cockpit.position.copy(P.up).multiplyScalar(.93).addScaledVector(P.fwd,3.95);sunO.shadow.radius=2;
  const cs=cloudAt(P.pos.x+SUN.x/SUN.y*(2400-P.pos.y),P.pos.z+SUN.z/SUN.y*(2400-P.pos.y)),sh=P.pos.y<2300?1-.75*clamp((cs-.3)/.32,0,1):1;sunO.intensity+=(3.6*sh-sunO.intensity)*damp(3,dt);
  const inC=P.pos.y>CLOUD.lo&&P.pos.y<CLOUD.hi;film.uniforms.uE.value+=((inC?.62:.68)-film.uniforms.uE.value)*damp(1,dt);film.uniforms.uT.value=S.t%10;film.uniforms.uB.value.x=clamp((V-230)/600,0,.35)*(S.mode==='fly'?.4:0);}
let gunOn=false;const el={};
function ui(dt){hud.draw(S,cam,W);el.t=(el.t||0)+dt;if(el.t>.07){el.t=0;radar($('#rd'),S,W,S.tgt&&S.tgt.pos.distanceTo(P.pos)<18000?20000:60000);rwr($('#rw'),S,W);
    const f=P.fuel+P.tank;$('#st').innerHTML=`Throttle <b>${P.thr>.8?'afterburner '+Math.round((P.thr-.8)*500)+'%':Math.round(P.thr*125)+'%'}</b><br><span class="${f<900?'lo':''}">Fuel <b>${Math.round(f*2.2046/100)*100} lb</b></span><br><span class="${P.hp<60?'lo':''}">Airframe <b>${Math.max(0,Math.round(P.hp))}%</b></span>${P.gearCmd?'<br>Gear <b>'+(P.gear>.98?'down':'moving')+'</b>':''}${P.brake>.3?'<br><b>Brakes</b>':''}`;}
  rT-=dt;if(rT<=0&&rq.length){const [w,t,v]=rq.shift();$('#rx').innerHTML=`<b>${w}:</b> ${t}`;rT=2+t.length*.045;if(v&&w!=='You')A.say(t,'radio');}else if(rT<-3)$('#rx').textContent='';
  const g=P.nz;gs+=((g>7?-1.05:g<-1.5?-.6:.5)*(g>7?(g-6.2)*.05:.35)*dt*5);gs=clamp(gs,.12,1);$('#gl').style.opacity=(1-gs)*.95;dmg*=1-damp(2.2,dt);$('#dm').style.opacity=Math.max(dmg*.7,P.hp<30?.25:0);if(!S.over)S.maxG=Math.max(S.maxG,g);}

// ---------- map ----------
function drawMap(){const c=$('#mp canvas'),g=c.getContext('2d'),n=c.width,X=v=>(v/SIZE+.5)*n;g.drawImage(env.sat,0,0,n,n);g.fillStyle='rgba(8,12,14,.34)';g.fillRect(0,0,n,n);g.font='600 21px Helvetica,Arial,sans-serif';g.textBaseline='middle';
  const lab=(x,z,t,col)=>{g.fillStyle=g.strokeStyle=col;g.lineWidth=5;g.save();g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(t,X(x)+17,X(z));g.restore();g.fillText(t,X(x)+17,X(z));};
  if(W.radar.alive){g.strokeStyle='rgba(255,106,77,.8)';g.lineWidth=2.5;g.setLineDash([12,9]);g.beginPath();g.arc(X(W.radar.pos.x),X(W.radar.pos.z),W.radar.range/SIZE*n,0,7);g.stroke();g.setLineDash([]);}
  g.strokeStyle='#eef';g.lineWidth=5;g.beginPath();g.moveTo(X(RWY.ax),X(RWY.az));g.lineTo(X(RWY.bx),X(RWY.bz));g.stroke();lab(RWY.bx,RWY.bz,'Air base','#fff');
  for(const u of W.gnd)if(u.alive){g.fillStyle=u.team==='red'?'#ff6a4d':'#6db4ff';g.fillRect(X(u.pos.x)-4,X(u.pos.z)-4,8,8);}if(W.radar.alive)lab(W.radar.pos.x,W.radar.pos.z,'SAM battery','#ff8f76');const cc=W.gnd.find(u=>u.col&&u.alive);if(cc)lab(cc.pos.x,cc.pos.z,'Armoured column','#ff8f76');
  for(const p of W.planes)if(p.alive&&(p.team==='blue'||p.seen)){g.save();g.translate(X(p.pos.x),X(p.pos.z));g.rotate(Math.atan2(p.vel.x,-p.vel.z));g.fillStyle=p===P?'#ffc95c':p.team==='red'?'#ff6a4d':'#6db4ff';g.strokeStyle='#000';g.lineWidth=2;g.beginPath();g.moveTo(0,-14);g.lineTo(9,10);g.lineTo(0,5);g.lineTo(-9,10);g.closePath();g.stroke();g.fill();g.restore();if(p!==P)lab(p.pos.x,p.pos.z,p.team==='red'?'Bandit':p.name,p.team==='red'?'#ff8f76':'#a9d2ff');else lab(p.pos.x,p.pos.z,'You','#ffc95c');}}
const tMap=(v=S.mode!=='map')=>{if(v&&S.mode!=='fly')return;S.mode=v?'map':'fly';$('#mp').classList.toggle('on',v);inp.keys.clear();if(v){A.quiet();drawMap();}};
const pause=(v=S.mode==='fly')=>{if(v&&(S.mode!=='fly'||S.over))return;if(!v&&S.mode!=='pause')return;S.mode=v?'pause':'fly';$('#pz').classList.toggle('on',v);inp.keys.clear();inp.gun=false;if(v)A.quiet();};

// ---------- input ----------
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const c=e.code;if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(c)&&S.mode==='fly')e.preventDefault();if(e.repeat)return;
  if(c==='Escape'||c==='KeyP'){if(S.mode==='map')tMap(false);else pause(S.mode==='fly');return;}if(c==='KeyM'){tMap();return;}if(S.mode!=='fly')return;inp.keys.add(c);
  if(c==='Space')fire();if(c==='KeyF'&&!P.ground&&!S.over)W.counter(P);if(c==='Tab'||c==='KeyT')nextTarget();if(c==='KeyR')cycleW();if(c==='KeyV')S.view^=1;if(c==='KeyG')gear();if(c==='KeyH')S.showHud=!S.showHud;if(c==='KeyN')mute();const n=+c.replace('Digit','');if(n>0){const l=wl();if(l[n-1])setW(l[n-1]);}});
function gear(){if(P.ground)return;if(!P.gearCmd&&P.V>170)return note('Too fast for landing gear. Slow below 330 knots',2.5);P.gearCmd=P.gearCmd?0:1;S.landing=!!P.gearCmd;A.boom(15,.12);}
addEventListener('keyup',e=>inp.keys.delete(e.code));addEventListener('blur',()=>{inp.keys.clear();inp.gun=inp.up=inp.dn=false;});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true);});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){if(touch)return;const R=Math.min(innerWidth,innerHeight)*.46;inp.x=clamp((e.clientX-innerWidth/2)/R,-1,1);inp.y=clamp((e.clientY-innerHeight/2)/R,-1,1);inp.mouse=true;}else if(e.pointerId===inp.tid){inp.x=clamp((e.clientX-inp.sx)/75,-1,1);inp.y=clamp((e.clientY-inp.sy)/75,-1,1);}});
$('#c').addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){if(S.mode==='fly'){if(e.button===0)inp.gun=true;if(e.button===2)fire();}return;}if(!touch){touch=true;document.body.classList.add('touch');}if(inp.tid!==null)return;inp.tid=e.pointerId;inp.sx=e.clientX;inp.sy=e.clientY;inp.x=inp.y=0;inp.mouse=true;});
const up=e=>{if(e.pointerType==='mouse')inp.gun=false;if(e.pointerId===inp.tid){inp.tid=null;inp.mouse=false;inp.x=inp.y=0;}};addEventListener('pointerup',up);addEventListener('pointercancel',up);addEventListener('contextmenu',e=>e.preventDefault());
const hold=(id,f)=>{const b=$(id);b.addEventListener('pointerdown',()=>{f(true);b.classList.add('on');});for(const t of ['pointerup','pointercancel','pointerleave'])b.addEventListener(t,()=>{f(false);b.classList.remove('on');});};
hold('#bG',v=>inp.gun=v);hold('#bC',v=>v?(!P.ground&&W.counter(P),inp.keys.add('KeyF')):inp.keys.delete('KeyF'));hold('#bU',v=>inp.up=v);hold('#bD',v=>{inp.dn=v;if(P&&P.ground)v?inp.keys.add('KeyB'):inp.keys.delete('KeyB');if(!v)inp.keys.delete('KeyB');});$('#bF').onclick=fire;$('#bW').onclick=cycleW;$('#bT').onclick=()=>nextTarget();$('#bE').onclick=gear;$('#bV').onclick=()=>S.view^=1;
const mute=()=>$('#mu').textContent='Sound: '+(A.toggle()?'on':'off');$('#mu').onclick=mute;$('#re').onclick=()=>pause(false);$('#bp').onclick=()=>pause(true);$('#bm').onclick=()=>tMap(true);$('#mc').onclick=()=>tMap(false);
const asst=v=>{S.assist=v;$('#as').textContent='Controls: '+(v?'assisted':'stick');document.querySelectorAll('#mo .op').forEach(b=>b.classList.toggle('on',(b.dataset.m==='1')===v));};document.querySelectorAll('#mo .op').forEach(b=>b.onclick=()=>asst(b.dataset.m==='1'));$('#as').onclick=()=>asst(!S.assist);$('#iv').onclick=e=>{S.inv=!S.inv;e.target.textContent='Invert stick: '+(S.inv?'on':'off');};
const QN=['auto','high','medium','low'];let qi=0;$('#ql').onclick=e=>{qi=(qi+1)%4;autoQ=qi===0;if(qi)qual=[0,0,2,4][qi];needSize=true;fr=0;e.target.textContent='Quality: '+QN[qi];};
$('#qt').onclick=()=>{$('#pz').classList.remove('on');toTitle();};$('#ag').onclick=()=>{$('#en').classList.remove('on');toTitle();};$('#kf').onclick=()=>{$('#en').classList.remove('on');S.mode='fly';};
for(const [k,l] of Object.entries(LOADS)){const b=document.createElement('button');b.className='op'+(k===S.load?' on':'');b.innerHTML=`<b>${l.name}</b>${l.desc}`;b.onclick=()=>{S.load=k;document.querySelectorAll('#lo .op').forEach(o=>o.classList.toggle('on',o===b));if(S.mode==='title'){arm(P,k);f16.userData.load(P.wp);}};$('#lo').append(b);}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)b.blur();});
$('#k1').innerHTML=$('#k2').innerHTML=`<div class="to" style="grid-column:1/-1">Drag anywhere to steer. Faster and Slower set the throttle. Weapon picks a weapon, Target picks a target, Fire launches it. Hold Slower to brake on the ground.</div>`+[['Mouse / arrows','Steer'],['W / S','Throttle'],['Shift','Full afterburner'],['A / D','Roll'],['Left click','Gun'],['Space','Fire weapon'],['1 to 5, R','Choose weapon'],['Tab','Next target'],['F','Flares and chaff'],['B','Air brake, wheel brakes'],['G','Landing gear'],['V','Cockpit or outside'],['C (hold)','Look at target'],['X (hold)','Look behind'],['M','Map'],['Q / E','Rudder']].map(([a,b])=>`<div class="ko"><kbd>${a}</kbd></div><div class="ko">${b}</div>`).join('');

// ---------- start and loop ----------
function newWorld(mode){clearWorld();W=S.W=new World(ground,emit);P=S.P=setup(W,mode,S.load);S.wreckPos=P.pos.clone();Object.assign(S,{tgt:null,lock:0,over:false,done:{},told:false,won:false,maxG:1,stats:{air:0,gnd:0,shots:0,hits:0},wpn:'gun',t0sam:0,ammo0:0,landing:mode==='runway',reB:0,look:false});W.gnd.forEach(()=>{});ref.set(0,1,0);cdir.copy(P.fwd);cup.set(0,1,0);gs=1;dmg=shake=0;rq=[];f16.userData.load(P.wp);nT=0;
  for(const [x,z,s] of [[-15800,10700,1],[-13200,12300,.8],[-12300,8300,1.25],[-20500,4200,.9],[-9900,13800,.7]])fx.column(new V3(x,ground(x,z),z),s);
  fx.em.push({pos:new V3(3440,ground(3440,-27460)-20,-27460),t:0,life:1e6,every:1.1,acc:0,f:q=>fx.P.add(q.clone().add(new V3(rnd(-60,60),0,rnd(-60,60))),{life:150,s0:90,s1:rnd(700,1100),a:.4,r:.72,g:.72,b:.74,vx:32,vy:9,vz:14,drag:.02,rise:3,fi:4})});for(let i=0;i<140;i++)fx.update(1,P.pos,[],P.vel);for(const p of W.planes)p.axes();}
function toTitle(){newWorld('air');S.mode='title';document.body.classList.remove('fly');$('#ti').classList.add('on');A.quiet();cam.position.copy(P.pos);}
function go(mode){A.start();newWorld(mode);S.mode='fly';S.view=0;cam.position.copy(P.pos);inp.mouse=false;inp.x=inp.y=0;document.body.classList.add('fly');$('#ti').classList.remove('on');
  if(mode==='air'){radio('Magic',`Viper 1, Magic. Two groups of bandits, ${brg(W.planes.find(p=>p.team==='red'))}. Cleared to engage.`);radio('Viper 2','Viper 2 is on your wing.');}else radio('Tower','Viper 1, wind calm, runway one zero, cleared for takeoff.');}
$('#g1').onclick=()=>go('air');$('#g2').onclick=()=>go('runway');
function step(dt){S.t+=dt;if(S.mode==='title'){W.t+=dt;steer(P,tmp.set(-1,(3600-P.pos.y)*.0006,.05).normalize().clone(),3,1);P.thr=.76;P.step(dt,W);return;}
  if(!S.over){control(dt);gunOn=(inp.gun||(S.wpn==='gun'&&inp.keys.has('Space')))&&!P.ground&&P.wp.gun>0;if(gunOn){P.gunDir=null;const t=S.tgt;if(S.assist&&t&&t.kind==='plane'&&t.pos.distanceTo(P.pos)<1500){lead(P,t,tv);tv.sub(P.pos).normalize();if(tv.dot(P.fwd)>Math.cos(1.6*D))P.gunDir=tv.clone();}W.gun(P,dt);}if(inp.keys.has('KeyF')&&!P.ground)W.counter(P);if(S.pair>0){S.pair-=dt;if(S.pair<=0&&P.wp.mk82>0){W.fire(P,'mk82',S.tgt);stores(P);}}}else gunOn=false;
  W.soft=S.assist?.6:1;W.step(dt);if(!S.over){sensors(dt);mission(dt);warnings(dt);hints();}
  const R=Math.max(Math.abs(P.pos.x),Math.abs(P.pos.z));if(R>47000&&!S.over){note('Leaving the combat zone. Turn back',.4,true);if(R>56000)lose('You left the combat zone and were recalled.');}}
function draw(dt){f16.userData.anim(P,S.t);camera(dt);env.update(cam.position,S.t);scenery(cam.position);drawWorld(dt);fx.update(S.mode==='map'||S.mode==='pause'?0:dt,cam.position,W.bul,P.vel);if(gunOn&&Math.random()<.7)fx.P.add(tmp.copy(P.pos).addScaledVector(P.fwd,3.6).addScaledVector(P.right,-.85).addScaledVector(P.up,.35),{kind:.4,life:.04,s0:1,s1:2,a:2.5,r:8,g:5,b:2,vx:P.vel.x,vy:P.vel.y,vz:P.vel.z,drag:0,fi:.001});if(needSize)resize();composer.render(dt);}
function frameOnce(){if(env&&P){draw(.001);if(S.mode!=='title')ui(.001);}}
let last=0;function loop(now){requestAnimationFrame(loop);const raw=now-last;last=now;const dt=clamp(raw/1000,.001,.05);if(window.__hold||S.mode==='pause'||S.mode==='map'||S.mode==='end')return;
  const n=Math.ceil(dt/.0168);for(let i=0;i<n;i++)step(dt/n);draw(dt);if(S.mode==='fly'){ui(dt);A.engine(P,S.view,gunOn,S.wpn==='aim9'&&S.tgt&&P.wp.aim9>0?(S.lock>=1?1:offA(S.tgt)<.7?.5:0):0);}
  if(raw<500&&autoQ){avg+=(raw-avg)*.05;if(++fr>110&&avg>27&&qual<LEV.length-1){qual++;fr=0;avg=18;needSize=true;}}}
(async()=>{const pg=t=>$('#ld').textContent=t;env=await buildEnv(renderer,scene,pg);const u=wp.cm.uniforms;u.uCov.value=env.cov;u.u3.value=env.c3;fx=new FX(scene);hud=new HUD($('#h'));hGeo=houseGeo();tGeo=treeGeo();hMat=new THREE.MeshStandardMaterial({map:facade(),vertexColors:true,roughness:.95});tMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
  f16=makeF16(true);own.add(f16);cockpit=makeCockpit();own.add(cockpit);buildBase();planeShadow();newWorld('air');cam.position.copy(P.pos);S.mode='title';resize();pg('');$('#ld').style.display='none';$('#g1').disabled=$('#g2').disabled=false;requestAnimationFrame(loop);})().catch(e=>{$('#ld').textContent='Loading failed: '+e.message;console.error(e);});
Object.assign(window,{game:{S,lead,ccip:o=>ccip(P,W,o),inp,step,draw,ui,go,cam,setW,fire,nextTarget,scenery,note,get W(){return W},get P(){return P},get chunks(){return chunks},get queue(){return queue},setQ:q=>{autoQ=false;qual=q;needSize=true;}}});
