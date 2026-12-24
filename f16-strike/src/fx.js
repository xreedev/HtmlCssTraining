import * as THREE from 'three';
import { SKY, SUN } from './env.js';
const V3=THREE.Vector3;
// Smoke, fire and dust: one instanced quad cloud, sorted back to front
export class Particles{
  constructor(scene,max=5200){this.max=max;this.p=[];const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    const A=(n,k)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(max*k),k).setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,a);return a;};this.a=A('aP',4);this.b=A('aC',4);this.c=A('aR',4);this.g=g;
    const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,premultipliedAlpha:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{tx:{value:puff()}},
      vertexShader:'attribute vec4 aP,aC,aR;varying vec2 u;varying vec4 c;varying vec4 r;varying vec3 w;varying vec3 sl;void main(){u=position.xy;c=aC;r=aR;float a=aR.x,s=sin(a),k=cos(a);vec2 q=mat2(k,s,-s,k)*position.xy*aP.w;vec4 v=viewMatrix*vec4(aP.xyz,1.);v.xy+=q;w=aP.xyz;sl=mat3(viewMatrix)*'+`vec3(${SUN.toArray().map(x=>x.toFixed(4))})`+';sl.xy=transpose(mat2(k,s,-s,k))*sl.xy;gl_Position=projectionMatrix*v;}',
      fragmentShader:'varying vec2 u;varying vec4 c;varying vec4 r;varying vec3 w;varying vec3 sl;uniform sampler2D tx;'+SKY+`void main(){float d=length(u);if(d>1.)discard;vec4 t=texture2D(tx,u*.25+.25+vec2(step(.5,r.w)*.5,step(.5,fract(r.w*2.))*.5));float a=t.r*c.a;
       if(r.y>.5){float h=r.z;vec3 f=mix(vec3(1.4,.16,.02),vec3(7.,2.6,.5),smoothstep(.15,.75,t.r*h));f=mix(f,vec3(12.,9.,5.),smoothstep(.75,1.1,t.r*h));gl_FragColor=vec4(f*a*h,a*(1.-h)*.9);return;}
       if(r.y>.25){gl_FragColor=vec4(c.rgb*exp(-d*d*5.)*(1.-d)*c.a,0.);return;}
       vec3 n=normalize(vec3(u*.9+(t.gb-.5)*1.1,sqrt(max(.05,1.-d*d))));float l=max(dot(n,normalize(sl)),0.);vec3 k=c.rgb*(SUNC*(.16+.42*l)+vec3(.24,.31,.42));k+=vec3(3.,.7,.1)*r.z*t.r;k=haze(k,w,cameraPosition);gl_FragColor=vec4(k*a,a);}`});
    this.m=new THREE.Mesh(g,m);this.m.frustumCulled=false;this.m.renderOrder=50;scene.add(this.m);}
  // kind: 0 smoke, 1 fire, .4 glow. s0->s1 size, a alpha, h heat
  add(pos,o){if(this.p.length>=this.max)this.p.splice((Math.random()*this.p.length*.3)|0,1);const q={x:pos.x,y:pos.y,z:pos.z,vx:0,vy:0,vz:0,t:0,life:2,s0:2,s1:6,a:.6,r:.5,g:.5,b:.5,kind:0,h:0,drag:.8,rise:0,rot:Math.random()*6.28,vr:(Math.random()-.5)*.5,sd:Math.random(),fi:.06,...o};this.p.push(q);return q;}
  update(dt,cam){const p=this.p;let n=0;for(let i=0;i<p.length;i++){const q=p[i];q.t+=dt;if(q.t>=q.life)continue;const k=Math.exp(-q.drag*dt);q.vx*=k;q.vy*=k;q.vz*=k;q.x+=(q.vx+(q.kind===0?3.2:0))*dt;q.y+=(q.vy+q.rise)*dt;q.z+=(q.vz+(q.kind===0?1.4:0))*dt;q.rot+=q.vr*dt;q.d=(q.x-cam.x)**2+(q.y-cam.y)**2+(q.z-cam.z)**2;p[n++]=q;}p.length=n;
    p.sort((a,b)=>b.d-a.d);const A=this.a.array,B=this.b.array,C=this.c.array;for(let i=0;i<n;i++){const q=p[i],f=q.t/q.life,j=i*4,e=1-(1-f)*(1-f);A[j]=q.x;A[j+1]=q.y;A[j+2]=q.z;A[j+3]=q.s0+(q.s1-q.s0)*e;const al=q.a*Math.min(1,q.t/q.fi)*Math.pow(1-f,q.kind?1:1.3);B[j]=q.r;B[j+1]=q.g;B[j+2]=q.b;B[j+3]=al;C[j]=q.rot;C[j+1]=q.kind;C[j+2]=q.kind===1?Math.max(0,1-f*1.5):q.h*Math.max(0,1-f*3);C[j+3]=q.sd;}
    this.g.instanceCount=n;for(const x of [this.a,this.b,this.c]){x.clearUpdateRanges();x.addUpdateRange(0,n*4);x.needsUpdate=true;}}
}
function puff(){const n=256,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),im=g.createImageData(n,n);const G=[8,16,32,64].map(f=>{const a=new Float32Array((f+1)*(f+1)*3).map(Math.random);return (x,y,k)=>{const u=x*f,v=y*f,i=Math.floor(u),j=Math.floor(v);let p=u-i,q=v-j;p=p*p*(3-2*p);q=q*q*(3-2*q);const z=(a1,b1)=>a[(Math.min(b1,f)*(f+1)+Math.min(a1,f))*3+k];return (z(i,j)*(1-p)+z(i+1,j)*p)*(1-q)+(z(i,j+1)*(1-p)+z(i+1,j+1)*p)*q;};});
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x%128)/64-1,v=(y%128)/64-1,r=Math.hypot(u,v),o=(y*n+x)*4,f=k=>G[0](x/n,y/n,k)*.42+G[1](x/n,y/n,k)*.29+G[2](x/n,y/n,k)*.18+G[3](x/n,y/n,k)*.11;const e=Math.max(0,Math.min(1,(1-r)*1.9-(.62-f(0))*1.7+.12));im.data[o]=255*e*e*(3-2*e)*Math.max(0,Math.min(1,(1-r)*6));im.data[o+1]=255*f(1);im.data[o+2]=255*f(2);im.data[o+3]=255;}
  g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.flipY=false;return t;}
export class Lines{ // tracers
  constructor(scene,max=700){this.max=max;const g=this.g=new THREE.BufferGeometry();this.p=new THREE.BufferAttribute(new Float32Array(max*6),3).setUsage(THREE.DynamicDrawUsage);this.c=new THREE.BufferAttribute(new Float32Array(max*6),3).setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',this.p);g.setAttribute('color',this.c);
    this.m=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false}));this.m.frustumCulled=false;this.m.renderOrder=60;scene.add(this.m);}
  update(bul,rel){let n=0;const P=this.p.array,C=this.c.array;for(const b of bul){if(!b.tr||n>=this.max)continue;const j=n*6,l=.022;P[j]=b.pos.x;P[j+1]=b.pos.y;P[j+2]=b.pos.z;P[j+3]=b.pos.x-(b.vel.x-rel.x)*l;P[j+4]=b.pos.y-(b.vel.y-rel.y)*l;P[j+5]=b.pos.z-(b.vel.z-rel.z)*l;const k=b.team==='red'?[5,9,2.4]:[12,5,1.4];for(let i=0;i<3;i++){C[j+i]=k[i];C[j+3+i]=k[i]*.12;}n++;}
    this.g.setDrawRange(0,n*2);this.p.needsUpdate=this.c.needsUpdate=true;}
}
const R=(a,b)=>a+Math.random()*(b-a);
export class FX{
  constructor(scene){this.P=new Particles(scene);this.L=new Lines(scene);this.em=[];this.trails=new Map();this.shocks=[];}
  boom(p,size,ground){const P=this.P,n=ground?16:12;P.add(p,{kind:.4,life:.22,s0:26*size,s1:46*size,a:3,r:7,g:5,b:2.6,fi:.01});
    for(let i=0;i<n;i++)P.add(p,{kind:1,life:R(.5,1.2)*(.7+size*.35),s0:R(2,4)*size,s1:R(7,13)*size,a:1,vx:R(-16,16)*size,vy:R(ground?4:-14,20)*size,vz:R(-16,16)*size,drag:2.4,fi:.02});
    for(let i=0;i<n;i++){const k=R(.05,.13);P.add(p,{life:R(3.5,8)*(.6+size*.3),s0:R(3,6)*size,s1:R(14,26)*size,a:.75,r:k,g:k*.95,b:k*.9,h:1,vx:R(-13,13)*size,vy:R(ground?5:-9,17)*size,vz:R(-13,13)*size,drag:1.7,rise:R(1.5,4),fi:.12});}
    if(ground)for(let i=0;i<12;i++){const a=R(0,6.28),s=R(16,34)*size;P.add(p,{life:R(2.2,5),s0:3*size,s1:R(10,18)*size,a:.5,r:.42,g:.34,b:.25,vx:Math.cos(a)*s,vy:R(1,9),vz:Math.sin(a)*s,drag:2.6,fi:.08});}
    for(let i=0;i<9;i++){const d=new V3(R(-1,1),R(ground?.1:-1,1),R(-1,1)).multiplyScalar(R(50,95)*Math.sqrt(size));this.em.push({pos:p.clone(),vel:d,t:0,life:R(.7,1.7),every:.035,acc:0,g:9,f:(q)=>P.add(q,{life:R(.7,1.6),s0:.6,s1:R(2,4)*size,a:.5,r:.1,g:.09,b:.08,h:1.2,fi:.02})});}}
  fire(pos,size,life,fol){const P=this.P;this.em.push({pos,t:0,life,every:.22,acc:0,fol,f:(q,e)=>{const k=1-e.t/e.life;if(k>.25)P.add(q,{kind:1,life:R(.5,1),s0:1.3*size,s1:3.4*size,a:.9,vx:R(-1,1),vy:R(2,6),vz:R(-1,1)});const c=R(.035,.09);P.add(q,{life:R(9,17),s0:2.2*size,s1:R(20,36)*size,a:.55*Math.min(1,k*2),r:c,g:c,b:c*1.05,h:.7,vy:R(5,9),drag:.12,rise:R(1,2.5),fi:.5});}});}
  // tall battlefield smoke, visible from many kilometres away
  column(pos,size){this.em.push({pos,t:0,life:1e6,every:.75,acc:0,f:q=>{const c=R(.03,.075);this.P.add(q,{life:R(48,62),s0:7*size,s1:R(75,120)*size,a:.62,r:c,g:c,b:c*1.08,h:.9,vx:R(1,4),vy:R(7,11),vz:R(-1,2),drag:.012,rise:.8,fi:1.5});if(Math.random()<.8)this.P.add(q,{kind:1,life:R(.8,1.4),s0:3*size,s1:8*size,a:.9,vy:R(4,9)});}});}
  trail(id,pos,o){let t=this.trails.get(id);if(!t)this.trails.set(id,t={p:pos.clone(),seen:0});t.seen=2;const d=pos.distanceTo(t.p),step=o.step;let k=0;if(d>step*60){t.p.copy(pos);return;}const dir=pos.clone().sub(t.p).divideScalar(d||1);while(k+step<=d){k+=step;this.P.add(t.p.addScaledVector(dir,step),o.make());}}
  update(dt,cam,bul,rel){for(const e of this.em){e.t+=dt;if(e.vel){e.vel.y-=e.g*dt;e.vel.multiplyScalar(1-dt*.8);e.pos.addScaledVector(e.vel,dt);}e.acc+=dt;while(e.acc>e.every){e.acc-=e.every;e.f(e.fol?e.fol.pos:e.pos,e);}}this.em=this.em.filter(e=>e.t<e.life&&!(e.fol&&e.fol.removed));
    for(const [k,t] of this.trails)if(--t.seen<-40)this.trails.delete(k);this.P.update(dt,cam);this.L.update(bul,rel);}
}
