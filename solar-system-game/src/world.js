import * as THREE from 'three';
import { BODIES } from './data.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as S from './shaders.js';
import STARS from './stars.json';
import earthMap from '../assets/earth.jpg'; import cloudMap from '../assets/clouds.jpg'; import lightMap from '../assets/lights.jpg';
import specMap from '../assets/spec.jpg'; import moonMap from '../assets/moon.jpg';

export const DAYS_PER_SEC = .06;
const clampN=(x,a,b)=>Math.min(b,Math.max(a,x));
const D2R = Math.PI/180, V3 = THREE.Vector3;
const J2000 = Date.UTC(2000,0,1,12), DAY = 864e5;
export const START_DAY = (Date.now()-J2000)/DAY;
export const dateAt = t => new Date(J2000+(START_DAY+t*DAYS_PER_SEC)*DAY);

const col = h => { const c=new THREE.Color(); c.setStyle(h, THREE.LinearSRGBColorSpace); return new V3(c.r,c.g,c.b); }; // raw values, shader linearises
const loader = new THREE.TextureLoader(); let aniso=4;
const tex = src => { const t=loader.load(src); t.wrapS=THREE.RepeatWrapping; t.anisotropy=aniso; return t; };

export function orbitPos(a, lonDeg, inc=0, node=0, out=new V3()){
  const l=lonDeg*D2R, n=node*D2R, i=inc*D2R, u=l-n;
  const x=Math.cos(n)*Math.cos(u)-Math.sin(n)*Math.sin(u)*Math.cos(i), y=Math.sin(n)*Math.cos(u)+Math.cos(n)*Math.sin(u)*Math.cos(i), z=Math.sin(u)*Math.sin(i);
  return out.set(x*a, z*a, -y*a);
}
// real AU -> compressed game distance
const AU=[[0,700],[.387,900],[.723,1350],[1,1900],[1.52,2600],[2.77,3600],[5.2,5000]];
const auToGame = r => { for(let i=1;i<AU.length;i++) if(r<=AU[i][0]){const [a,b]=AU[i-1],[c,d]=AU[i];return b+(d-b)*(r-a)/(c-a);} return 5000; };
const PERI=(Date.UTC(2027,1,10)-J2000)/DAY;
function cometPos(day,out){
  const e=.848,a=2.219,M=((day-PERI)/1207*2*Math.PI)%(2*Math.PI); let E=M+Math.sign(M)*.85*e;
  for(let i=0;i<12;i++) E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  const r=a*(1-e*Math.cos(E)), v=2*Math.atan2(Math.sqrt(1+e)*Math.sin(E/2),Math.sqrt(1-e)*Math.cos(E/2));
  return orbitPos(auToGame(r), 161.1+v/D2R, 11.8, 334.6, out);
}

export function buildWorld(scene, renderer){
  aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const sphere=new THREE.SphereGeometry(1,192,96), lowSphere=new THREE.SphereGeometry(1,64,32);
  const list=[], byId={};
  for(const d of BODIES){
    const b={...d, pos:new V3(), prev:new V3(), delta:new V3(), found:false, scan:0, avoid:d.avoid||1.35, mats:[], spinA:0};
    b.group=new THREE.Group(); scene.add(b.group);
    b.tiltG=new THREE.Group(); b.tiltG.rotation.set((d.tilt||0)*D2R*.92,0,(d.tilt||0)*D2R*.38); b.group.add(b.tiltG);
    if(d.type!=='PROBE'){
      const defs={}; for(const t of ['SUN','ROCK','MOON','EARTH','MARS','IO','EUROPA','TRITON','PLUTO','VENUS','TITAN','JUPITER','SATURN','URANUS','NEPTUNE']) defs['T_'+t]=d.type===t?1:0;
      if(d.ring){defs.HAS_RING=1;defs['RING_'+d.ring]=1;} if(d.spots)defs.SPOTS=1; if(d.bright)defs.BRIGHT=1;
      const c=d.c||['#777777','#888888','#999999'];
      const u={uSun:{value:new V3(1,0,0)},uCam:{value:new V3()},uTime:{value:0},uCrater:{value:d.crater||0},uC0:{value:col(c[0])},uC1:{value:col(c[1])},uC2:{value:col(c[2])},
        uAtm:{value:col(d.atm?d.atm[0]:'#000000')},uAtmK:{value:d.atm?d.atm[2]:0},uMap:{value:null},uOcc:{value:[0,1,2,3].map(()=>new THREE.Vector4())},uClouds:{value:null},uLights:{value:null},uSpec:{value:null}};
      if(d.type==='EARTH'){u.uMap.value=tex(earthMap);u.uClouds.value=tex(cloudMap);u.uLights.value=tex(lightMap);u.uSpec.value=tex(specMap);}
      if(d.type==='MOON')u.uMap.value=tex(moonMap);
      b.mesh=new THREE.Mesh(sphere,new THREE.ShaderMaterial({vertexShader:S.planetVert,fragmentShader:S.planetFrag,uniforms:u,defines:defs}));
      b.mesh.scale.setScalar(d.R); b.tiltG.add(b.mesh); b.mats.push([b.mesh,u]);
      if(d.atm){
        const au={uSun:{value:new V3()},uCam:{value:new V3()},uAtm:u.uAtm,uAtmK:u.uAtmK,uH:{value:d.atm[1]*2}};
        const m=new THREE.Mesh(lowSphere,new THREE.ShaderMaterial({vertexShader:S.ringVert,fragmentShader:S.atmoFrag,uniforms:au,side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
        // vP must be in planet radii, so the geometry is pre-scaled rather than the mesh
        m.geometry=lowSphere.clone().scale(1+d.atm[1]*2.05,1+d.atm[1]*2.05,1+d.atm[1]*2.05); m.scale.setScalar(d.R); b.tiltG.add(m); b.mats.push([m,au]);
      }
      if(d.ring){
        const g=new THREE.RingGeometry(d.ring==='SATURN'?1.22:1.6,d.ring==='SATURN'?2.29:2.03,256,1).rotateX(-Math.PI/2);
        const ru={uSun:{value:new V3()},uCam:{value:new V3()},uR:{value:d.R}};
        const m=new THREE.Mesh(g,new THREE.ShaderMaterial({vertexShader:S.ringVert,fragmentShader:S.ringFrag,uniforms:ru,defines:{['RING_'+d.ring]:1},side:THREE.DoubleSide,transparent:true,depthWrite:false}));
        m.scale.setScalar(d.R); m.renderOrder=2; b.tiltG.add(m); b.mats.push([m,ru]);
      }
      if(d.type==='SUN') addSunGlow(b);
      if(d.comet) addComet(b);
    } else { b.group.add(makeProbe()); }
    if(d.a){
      const pts=[]; for(let i=0;i<=360;i++) pts.push(orbitPos(d.a,i,d.inc,d.node));
      b.orbit=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x7f8aa3,transparent:true,opacity:.2,depthWrite:false,toneMapped:false}));
      scene.add(b.orbit);
    }
    list.push(b); byId[d.id]=b;
  }
  for(const b of list) if(b.parent) b.parentB=byId[b.parent];

  function place(t){
    const day=START_DAY+t*DAYS_PER_SEC;
    for(const b of list){
      b.prev.copy(b.pos);
      if(b.a) orbitPos(b.a,b.L0+b.rate*day,b.inc,b.node,b.pos);
      else if(b.comet) cometPos(day,b.pos);
      else if(b.fixed) orbitPos(b.fixed[2],b.fixed[0],0,0,b.pos).setY(b.fixed[2]*Math.sin(b.fixed[1]*D2R)).setLength(b.fixed[2]);
      else if(b.parentB){ const a=b.ph+b.w*t*.35; b.pos.set(Math.cos(a)*b.d,Math.sin(a+1)*b.d*.06,-Math.sin(a)*b.d).add(b.parentB.pos); }
      b.delta.subVectors(b.pos,b.prev);
      b.group.position.copy(b.pos);
    }
  }
  const q=new THREE.Quaternion(), v=new V3();
  function updateShaders(cam,t){
    for(const b of list){
      if(b.mesh) b.mesh.rotation.y=b.type==='EARTH'?2.6+t*b.spin*.4:t*(b.spin||.01)*.4;
      b.group.updateMatrixWorld();
      for(const [m,u] of b.mats){
        m.getWorldQuaternion(q).invert();
        u.uSun.value.copy(b.pos).negate().normalize().applyQuaternion(q); if(b.type==='SUN')u.uSun.value.set(0,1,0);
        u.uCam.value.subVectors(cam,b.pos).applyQuaternion(q).divideScalar(b.R);
        if(u.uTime) u.uTime.value=t;
        if(u.uOcc) b.occ.forEach((o,i)=>{v.subVectors(o.pos,b.pos).applyQuaternion(q).divideScalar(b.R);u.uOcc.value[i].set(v.x,v.y,v.z,o.R/b.R);});
      }
      if(b.tail){ b.tail.quaternion.setFromUnitVectors(v.set(0,1,0),b.pos.clone().normalize()); }
    }
  }
  // which bodies can cast a shadow on which
  for(const b of list) b.occ=b.type==='SUN'?[]:b.parentB?[b.parentB]:list.filter(o=>o.parentB===b).slice(0,4);
  return {list,byId,place,updateShaders};
}

function radial(stops,size=256){
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),r=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  stops.forEach(([o,s])=>r.addColorStop(o,s));g.fillStyle=r;g.fillRect(0,0,size,size);return new THREE.CanvasTexture(c);
}
export const softDot=()=>radial([[0,'rgba(255,255,255,1)'],[.35,'rgba(255,255,255,.5)'],[1,'rgba(255,255,255,0)']],64);
function glowSprite(tex,scale,color=0xffffff,op=1){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));s.scale.setScalar(scale);return s;
}
function addSunGlow(b){
  b.group.add(glowSprite(radial([[0,'rgba(255,214,150,1)'],[.33,'rgba(255,200,130,.5)'],[.42,'rgba(255,170,90,.12)'],[.65,'rgba(255,150,80,.03)'],[1,'rgba(255,100,30,0)']],512),b.R*5.6));
  b.group.add(glowSprite(radial([[0,'rgba(255,220,170,.5)'],[.15,'rgba(255,190,120,.16)'],[.45,'rgba(255,160,90,.035)'],[1,'rgba(255,140,80,0)']],512),b.R*16));
}
function addComet(b){
  b.group.add(glowSprite(radial([[0,'rgba(200,255,230,.8)'],[.12,'rgba(150,240,220,.13)'],[.5,'rgba(110,190,220,.025)'],[1,'rgba(90,150,220,0)']]),70));
  b.tail=new THREE.Group(); b.group.add(b.tail);
  const mk=(len,r,c,k,rx)=>{ const g=new THREE.CylinderGeometry(r,1.5,len,48,32,true).translate(0,len/2,0);
    const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{c:{value:col(c)},k:{value:k},L:{value:len}},
      vertexShader:'varying float t;varying vec3 n,v,o;uniform float L;void main(){o=position;t=position.y/L;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader:'varying float t;varying vec3 n,v,o;uniform vec3 c;uniform float k;'+S.NOISE+'void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.6);float a=atan(o.z,o.x);float s=.55+.6*vn(vec3(cos(a)*5.,sin(a)*5.,t*2.));gl_FragColor=vec4(c*f*k*s*pow(1.-t,1.7)*smoothstep(0.,.02,t),1.);}'}));
    m.rotation.x=rx; b.tail.add(m); };
  mk(620,34,'#6fb4ff',.16,0); mk(420,60,'#ffe9c4',.10,.14);
}
function makeProbe(){
  const g=new THREE.Group(), mat=(c,e=.25)=>new THREE.MeshStandardMaterial({color:c,roughness:.6,metalness:.2,emissive:c,emissiveIntensity:e,side:THREE.DoubleSide,flatShading:false});
  const dish=[]; for(let i=0;i<=14;i++){const r=i/14*1.05;dish.push(new THREE.Vector2(r,r*r*.36));}
  g.add(new THREE.Mesh(new THREE.LatheGeometry(dish,48),mat(0xe9e6df)));
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.26,10),mat(0x8b8272));hub.position.y=-.2;g.add(hub);
  const rec=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.03,32),mat(0xe0a92c,.5));rec.rotation.z=Math.PI/2;rec.position.set(.42,-.2,0);g.add(rec);
  const feed=new THREE.Mesh(new THREE.ConeGeometry(.1,.2,16),mat(0xbbb4a6));feed.position.y=.62;g.add(feed);
  const rod=(a,b,r,c)=>{const d=new V3().subVectors(b,a),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),6),mat(c));m.position.addVectors(a,b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize());g.add(m);};
  for(let i=0;i<3;i++){const a=i*2.094;rod(new V3(Math.cos(a)*.8,.23,Math.sin(a)*.8),new V3(0,.6,0),.012,0xcfcabd);}
  rod(new V3(-.3,-.2,0),new V3(-3.6,-.5,.3),.02,0xb7b1a4); rod(new V3(.3,-.25,.2),new V3(1.5,-.45,.9),.03,0xb7b1a4); rod(new V3(.2,-.25,-.3),new V3(1.3,-.5,-1.1),.03,0xb7b1a4);
  rod(new V3(0,-.3,.2),new V3(-1.6,-1.6,2.4),.01,0xd9d4c8); rod(new V3(0,-.3,-.2),new V3(-1.6,-1.6,-2.4),.01,0xd9d4c8);
  for(let i=0;i<3;i++){const m=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.32,12),mat(0x4a4a4e));m.position.set(1.2+i*.28,-.42-i*.02,-1-i*.24);m.rotation.set(1.2,0,.9);g.add(m);}
  const cam=new THREE.Mesh(new THREE.BoxGeometry(.3,.22,.2),mat(0x77706a));cam.position.set(1.55,-.42,.92);g.add(cam);
  g.rotation.set(.5,.4,-.6); g.scale.setScalar(1.1); return g;
}

// real sky directions (right ascension, declination in degrees) in the game's ecliptic frame
const eq=(ra,de,out=new V3())=>{const a=ra*D2R,d=de*D2R,e=23.4393*D2R,x=Math.cos(d)*Math.cos(a),y=Math.cos(d)*Math.sin(a),z=Math.sin(d);return out.set(x,-y*Math.sin(e)+z*Math.cos(e),-(y*Math.cos(e)+z*Math.sin(e)));};
const GAL={n:eq(192.859,27.128),c:eq(266.405,-28.936)};
const glv=v=>`vec3(${v.toArray().map(x=>x.toFixed(5)).join(',')})`;
export function buildSky(scene,renderer){
  const rt=new THREE.WebGLCubeRenderTarget(1024,{type:THREE.HalfFloatType}), s=new THREE.Scene(), cc=new THREE.CubeCamera(.1,10,rt);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5,48,24),new THREE.ShaderMaterial({vertexShader:S.ringVert,fragmentShader:S.skyFrag,defines:{GAL_N:glv(GAL.n),GAL_C:glv(GAL.c)},side:THREE.BackSide})));
  cc.update(renderer,s); scene.background=rt.texture;
  // naked-eye stars from a real catalogue, then faint filler along the Milky Way
  const R=STARS.length/4,F=9000,N=R+F,p=new Float32Array(N*3),c=new Float32Array(N*3),z=new Float32Array(N),v=new V3();
  const tint=bv=>{const t=clampN((bv+.3)/2,0,1);return t<.3?[.68+t*.95,.79+t*.6,1]:[1,.985-(t-.3)*.55,.95-(t-.3)*.95];};
  for(let i=0;i<N;i++){ let m,bv;
    if(i<R){eq(STARS[i*4],STARS[i*4+1],v);m=STARS[i*4+2];bv=STARS[i*4+3];}
    else{do{v.randomDirection();}while(Math.random()>.2+.8*Math.exp(-((v.dot(GAL.n)/.2)**2)));m=6.2+Math.random()*1.6;bv=Math.random()*1.4;}
    p.set([v.x,v.y,v.z],i*3); const fl=Math.pow(10,-.4*(m-2)*.62); z[i]=clampN(1.15+1.5*Math.pow(fl,.45),1.2,5.5);
    const k=clampN(.62*fl,.018,5); c.set(tint(bv).map(x=>x*k),i*3); }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('color',new THREE.BufferAttribute(c,3));g.setAttribute('sz',new THREE.BufferAttribute(z,1));
  const pr={value:1},ex={value:1};
  const stars=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:{pr,ex},depthWrite:false,depthTest:false,transparent:false,blending:THREE.AdditiveBlending,
    vertexShader:'attribute vec3 color;attribute float sz;varying vec3 c;uniform float pr;void main(){c=color;gl_PointSize=sz*pr*1.25;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=q;}',
    fragmentShader:'varying vec3 c;uniform float ex;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*ex*exp(-d*d*3.2)*smoothstep(1.,.7,d)*1.6,1.);}'}));
  stars.frustumCulled=false;stars.renderOrder=-10;scene.add(stars);
  return {pr,ex,cube:rt.texture};
}

function rockGeo(seed,detail){
  let g=new THREE.IcosahedronGeometry(1,detail);g.deleteAttribute('normal');g.deleteAttribute('uv');g=mergeVertices(g);const p=g.attributes.position,v=new V3();
  const dirs=[...Array(9)].map((_,i)=>[new V3(Math.sin(seed*7+i*2.1),Math.cos(seed*3+i*4.7),Math.sin(seed*5+i*1.3)).normalize(),.55+.3*Math.abs(Math.sin(seed+i*9))]);
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);let r=1;for(const [d,c] of dirs){const k=v.dot(d);if(k>c)r=Math.min(r,c/k*1.04);}
    r*=1+.06*Math.sin(v.x*7+seed)*Math.sin(v.y*8+1)*Math.sin(v.z*6+2)+.022*Math.sin(v.x*19+v.y*7)*Math.sin(v.y*23+seed)*Math.sin(v.z*17+v.x*5)+.012*Math.sin(v.x*41+v.z*9)*Math.sin(v.y*37+v.x*11);v.multiplyScalar(r);v.y*=.78;p.setXYZ(i,v.x,v.y,v.z);}
  g.computeVertexNormals();return g;
}
// A cloud of rocks that tiles endlessly around the ship, thinned out by mask(position)
export class RockField{
  constructor(scene,{n,box,min,max,color,mask,emissive=0,detail=8}){
    Object.assign(this,{n,box,mask}); this.items=[]; this.meshes=[0,1,2].map(k=>{const m=new THREE.InstancedMesh(rockGeo(k*3+1,detail),new THREE.MeshStandardMaterial({color,roughness:1,flatShading:detail<4,emissive:color,emissiveIntensity:emissive}),Math.ceil(n/3));m.frustumCulled=false;scene.add(m);return m;});
    for(let i=0;i<n;i++)this.items.push({b:new V3(Math.random(),Math.random(),Math.random()).multiplyScalar(box),s:min+(max-min)*Math.pow(Math.random(),4),ax:new V3().randomDirection(),w:(Math.random()-.5)*.5,p:new V3(),r:0});
    this.m=new THREE.Matrix4();this.q=new THREE.Quaternion();this.sc=new V3();
  }
  update(c,t,origin,on){ // c: ship position relative to origin
    this.meshes.forEach(m=>m.visible=on); this.active=on; if(!on)return;
    const L=this.box;
    this.items.forEach((o,i)=>{
      for(const k of ['x','y','z'])o.p[k]=o.b[k]+Math.round((c[k]-o.b[k])/L)*L;
      const e=Math.max(Math.abs(o.p.x-c.x),Math.abs(o.p.y-c.y),Math.abs(o.p.z-c.z))/(L/2);
      o.r=o.s*this.mask(o.p)*Math.min(1,(1-e)*5); if(o.r<.02)o.r=0;
      o.p.add(origin); this.m.compose(o.p,this.q.setFromAxisAngle(o.ax,t*o.w),this.sc.setScalar(o.r||1e-6));
      this.meshes[i%3].setMatrixAt(i/3|0,this.m);
    });
    this.meshes.forEach(m=>m.instanceMatrix.needsUpdate=true);
  }
}
export function beltDust(scene){
  const N=14000,p=new Float32Array(N*3);
  for(let i=0;i<N;i++){const a=Math.random()*6.2832,r=3600+(Math.random()+Math.random()+Math.random()-1.5)*420,y=(Math.random()+Math.random()-1)*170;p.set([Math.cos(a)*r,y,Math.sin(a)*r],i*3);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const m=new THREE.Points(g,new THREE.PointsMaterial({color:0xa99a86,size:1.3,sizeAttenuation:false,transparent:true,opacity:.4,depthWrite:false}));m.frustumCulled=false;scene.add(m);return m;
}
