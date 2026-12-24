// Terrain from real elevation and satellite data, atmosphere, volumetric clouds
import * as THREE from 'three';
import { RWY, rwyLocal, clamp } from './sim.js';
import satURL from '../assets/sat.webp'; import insURL from '../assets/inset.webp'; import terURL from '../assets/terrain.png';
export const SIZE=81920, N=2048, CELL=SIZE/N;
export const SUN=new THREE.Vector3(.52,.56,.64).normalize();
const v3=v=>`vec3(${v.toArray().map(x=>x.toFixed(4)).join(',')})`;

// One sky function shared by the dome, the haze, the sea and the clouds, so everything matches
export const SKY=/* glsl */`
const vec3 SUN=${v3(SUN)};const vec3 SUNC=vec3(1.,.93,.82)*3.3;
vec3 skyC(vec3 d,float alt){float y=max(d.y,0.),mu=dot(d,SUN),hi=clamp(alt/16000.,0.,1.);
 vec3 zen=mix(vec3(.085,.215,.56),vec3(.018,.05,.21),hi),hor=mix(vec3(.60,.74,.90),vec3(.42,.60,.86),hi);
 float t=exp(-y*mix(5.2,8.5,hi));vec3 c=mix(zen,hor,t);
 c+=vec3(1.,.78,.52)*(.16*pow(max(mu,0.),5.)*t+.10*pow(max(mu,0.),48.))*1.4;c*=1.+.22*mu*t;return c;}
vec3 haze(vec3 c,vec3 p,vec3 cam){vec3 r=p-cam;float D=length(r);vec3 d=r/max(D,.01);const float H=1700.;
 float ya=max(cam.y,0.),yb=max(p.y,0.),dy=yb-ya;float av=abs(dy)<2.?exp(-ya/H):H*(exp(-ya/H)-exp(-yb/H))/dy;
 float od=D*av/43000.+D*3.5e-6;vec3 T=exp(-od*vec3(.72,1.,1.42));return c*T+skyC(normalize(vec3(d.x,max(d.y,.012),d.z)),cam.y)*.92*(1.-T);}
`;
// make every built-in material use the same haze
THREE.ShaderChunk.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vWp;\n#endif';
THREE.ShaderChunk.fog_vertex='#ifdef USE_FOG\nvWp=(inverse(viewMatrix)*mvPosition).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vWp;'+SKY+'\n#endif';
THREE.ShaderChunk.fog_fragment='#ifdef USE_FOG\ngl_FragColor.rgb=haze(gl_FragColor.rgb,vWp,cameraPosition);\n#endif';

const img=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u;});
const tick=()=>new Promise(r=>setTimeout(r,0));
export const H=new Float32Array(N*N), CLS=new Uint8Array(N*N);
const mir=i=>{i=((i%(2*N))+2*N)%(2*N);return i<N?i:2*N-1-i;};
const hAt=(i,j)=>H[mir(j)*N+mir(i)];
export function ground(x,z){const u=x/CELL+N/2-.5,v=z/CELL+N/2-.5,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
  if(i>=0&&j>=0&&i<N-1&&j<N-1){const k=j*N+i;return (H[k]*(1-f)+H[k+1]*f)*(1-g)+(H[k+N]*(1-f)+H[k+N+1]*f)*g;}
  return (hAt(i,j)*(1-f)+hAt(i+1,j)*f)*(1-g)+(hAt(i,j+1)*(1-f)+hAt(i+1,j+1)*f)*g;}
export const classAt=(x,z)=>CLS[mir(Math.floor(z/CELL+N/2))*N+mir(Math.floor(x/CELL+N/2))];

function noiseTex(size,seed){ // tileable value-noise fbm: rgba = three octave bands + a normal-ish term
  let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;const out=new Uint8Array(size*size*4);
  const layer=f=>{const g=new Float32Array(f*f).map(R);return (x,y)=>{const u=x/size*f,v=y/size*f,i=Math.floor(u),j=Math.floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const q=(p,r)=>g[((r%f+f)%f)*f+(p%f+f)%f];return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b;};};
  const A=[4,8,16,32,64,128].map(layer),B=[16,32,64,128,256].map(layer),C=[64,128,256].map(layer);
  const fb=(L,x,y)=>{let k=.5,t=0,w=0;for(const l of L){t+=l(x,y)*k;w+=k;k*=.58;}return t/w;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const o=(y*size+x)*4;out[o]=clamp((fb(A,x,y)-.5)*2.2+.5,0,1)*255;out[o+1]=clamp((fb(B,x,y)-.5)*2+.5,0,1)*255;out[o+2]=clamp((fb(C,x,y)-.5)*1.7+.5,0,1)*255;out[o+3]=255;}
  const t=new THREE.DataTexture(out,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;}
function cloudTex3D(n){ // inverted Worley fbm for cloud erosion
  const d=new Uint8Array(n*n*n);let s=77;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  const wor=f=>{const p=new Float32Array(f*f*f*3).map(R),c=n/f;return (x,y,z)=>{const X=x/c,Y=y/c,Z=z/c,i=X|0,j=Y|0,k=Z|0;let m=9;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let e=-1;e<2;e++){const q=((((k+e+f)%f)*f+(j+b+f)%f)*f+(i+a+f)%f)*3,u=i+a+p[q]-X,v=j+b+p[q+1]-Y,w=k+e+p[q+2]-Z,r=u*u+v*v+w*w;if(r<m)m=r;}return 1-Math.min(1,Math.sqrt(m));};};
  const a=wor(4),b=wor(8),c=wor(16);for(let z=0,o=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)d[o++]=clamp((a(x,y,z)*.55+b(x,y,z)*.3+c(x,y,z)*.15-.12)*1.35,0,1)*255;
  const t=new THREE.Data3DTexture(d,n,n,n);t.format=THREE.RedFormat;t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.magFilter=t.minFilter=THREE.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return t;}
export const CLOUD={tile:27000,lo:1650,hi:3500};
let covD;const covN=512;
function coverTex(){let s=4243;const R=()=>(s=(s*16807)%2147483647)/2147483647,n=covN,d=covD=new Uint8Array(n*n);const layer=f=>{const g=new Float32Array(f*f).map(R);return (x,y)=>{const u=x/n*f,v=y/n*f,i=Math.floor(u),j=Math.floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const q=(p,r)=>g[(r%f)*f+p%f];return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b;};};
  const L=[3,7,15,31,62].map(layer),cells=[];for(let i=0;i<170;i++)cells.push([R()*n,R()*n,9+R()*R()*32]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let w=0,k=1,t=0;for(const l of L){t+=l(x,y)*k;w+=k;k*=.55;}t/=w;let b=0;for(const c of cells){let dx=Math.abs(x-c[0]),dy=Math.abs(y-c[1]);dx=Math.min(dx,n-dx);dy=Math.min(dy,n-dy);const r=Math.hypot(dx,dy)/c[2];if(r<1)b=Math.max(b,1-r*r);}
    d[y*n+x]=clamp((b*.9+(t-.5)*1.5-.05)*(.25+1.5*clamp((L[0](x,y)-.3)*2,0,1)),0,1)*255;}
  const T=new THREE.DataTexture(d,n,n,THREE.RedFormat);T.wrapS=T.wrapT=THREE.RepeatWrapping;T.magFilter=T.minFilter=THREE.LinearFilter;T.unpackAlignment=1;T.needsUpdate=true;return T;}
export const cloudAt=(x,z)=>{const n=covN,f=v=>(((v/CLOUD.tile*n)%n)+n)%n|0;return covD[f(z)*n+f(x)]/255;};

export async function buildEnv(renderer,scene,progress){
  progress('Loading elevation data');const im=await img(terURL);
  const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d',{willReadFrequently:true,colorSpace:'srgb'});g.drawImage(im,0,0);const px=g.getImageData(0,0,N,N).data,raw=new Float32Array(N*N);
  for(let i=0;i<N*N;i++){raw[i]=px[i*4]*256+px[i*4+1];CLS[i]=Math.round(px[i*4+2]/40);}
  c.width=c.height=1;await tick();
  // smooth away the 1 m steps, keep the coast crisp
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i;if(raw[k]===0){H[k]=0;continue;}let t=0,w=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const x=clamp(i+a,0,N-1),y=clamp(j+b,0,N-1),h=raw[y*N+x],q=(2-Math.abs(a))*(2-Math.abs(b));t+=h*q;w+=q;}H[k]=t/w;}
  // level ground at the air base
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=(i+.5-N/2)*CELL,z=(j+.5-N/2)*CELL;if(Math.abs(x+2800)>4000||Math.abs(z-11500)>3000)continue;const [l,s]=rwyLocal(x,z),d=Math.max(0,-500-l,l-RWY.len-500,Math.abs(s)-420);if(d<700){const k=d/700,q=k*k*(3-2*k);H[j*N+i]=RWY.y*(1-q)+H[j*N+i]*q;}}
  await tick();progress('Shaping terrain');
  const nd=new Uint8Array(N*N*4);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i,l=H[j*N+Math.max(0,i-1)],r=H[j*N+Math.min(N-1,i+1)],u=H[Math.max(0,j-1)*N+i],d=H[Math.min(N-1,j+1)*N+i];let nx=(l-r)/(2*CELL),nz=(u-d)/(2*CELL);const m=1/Math.sqrt(nx*nx+nz*nz+1);nd[k*4]=(nx*m*.5+.5)*255;nd[k*4+1]=(nz*m*.5+.5)*255;nd[k*4+2]=CLS[k]===3?255:0;nd[k*4+3]=CLS[k]===1?255:CLS[k]===2?128:0;}
  const hT=new THREE.DataTexture(H,N,N,THREE.RedFormat,THREE.FloatType);hT.needsUpdate=true;
  const nT=new THREE.DataTexture(nd,N,N);nT.magFilter=THREE.LinearFilter;nT.minFilter=THREE.LinearMipmapLinearFilter;nT.generateMipmaps=true;nT.wrapS=nT.wrapT=THREE.MirroredRepeatWrapping;nT.anisotropy=8;nT.needsUpdate=true;
  await tick();progress('Loading satellite imagery');
  const [si,ii]=await Promise.all([img(satURL),img(insURL)]);const mk=(i,w)=>{const t=new THREE.Texture(i);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=w;t.flipY=false;t.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t;};
  const sat=mk(si,THREE.MirroredRepeatWrapping),ins=mk(ii,THREE.ClampToEdgeWrapping);await tick();progress('Growing clouds');
  const nz=noiseTex(512,911);await tick();const cov=coverTex();await tick();const c3=cloudTex3D(64);await tick();progress('Preparing aircraft');

  const M=128,geo=new THREE.BufferGeometry(),pos=new Float32Array((M+1)*(M+1)*3),idx=[];
  for(let j=0,o=0;j<=M;j++)for(let i=0;i<=M;i++){pos[o++]=i-M/2;pos[o++]=0;pos[o++]=j-M/2;}
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){const a=j*(M+1)+i;if((i+j)&1)idx.push(a,a+M+1,a+1,a+1,a+M+1,a+M+2);else idx.push(a,a+M+2,a+1,a,a+M+1,a+M+2);}
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setIndex(idx);
  const U={uH:{value:hT},uN:{value:nT},uSat:{value:sat},uIns:{value:ins},uNz:{value:nz},uCov:{value:cov},uT:{value:0}};
  const vs=/* glsl */`precision highp sampler2D;uniform sampler2D uH;uniform vec2 uC;uniform float uS;varying vec3 vW;
  int mir(int i){int m=${2*N};i=((i%m)+m)%m;return i<${N}?i:m-1-i;}
  float hh(vec2 p){vec2 u=p/${CELL.toFixed(1)}+${(N/2-.5).toFixed(1)};ivec2 i=ivec2(floor(u));vec2 f=u-floor(u);
   float a=texelFetch(uH,ivec2(mir(i.x),mir(i.y)),0).r,b=texelFetch(uH,ivec2(mir(i.x+1),mir(i.y)),0).r,c=texelFetch(uH,ivec2(mir(i.x),mir(i.y+1)),0).r,d=texelFetch(uH,ivec2(mir(i.x+1),mir(i.y+1)),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
  void main(){vec2 p=position.xz;float d=max(abs(p.x),abs(p.y))/${(M/2).toFixed(1)};float m=clamp((d-.7)/.25,0.,1.);p-=mod(p,2.)*m;vec2 w=uC+p*uS;vW=vec3(w.x,hh(w),w.y);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
  const fs=/* glsl */`precision highp float;varying vec3 vW;uniform sampler2D uN,uSat,uIns,uNz,uCov;uniform vec3 uIn;uniform float uT;${SKY}
  float bx(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
  void main(){if(max(abs(vW.x-uIn.x),abs(vW.z-uIn.y))<uIn.z)discard;
   vec2 uv=vW.xz/${SIZE.toFixed(1)}+.5;vec4 nm=texture2D(uN,uv);vec3 n;n.xz=nm.xy*2.-1.;n.y=sqrt(max(.05,1.-dot(n.xz,n.xz)));
   float D=distance(vW,cameraPosition);vec3 c=texture2D(uSat,uv).rgb;
   vec2 iu=(vW.xz+vec2(${(SIZE/2-27000).toFixed(1)},${(SIZE/2-41000).toFixed(1)}))/20480.;vec2 ie=min(iu,1.-iu);float ik=smoothstep(0.,.03,min(ie.x,ie.y));if(ik>0.)c=mix(c,texture2D(uIns,iu).rgb,ik);
   float sh=1.-smoothstep(.30,.62,texture2D(uCov,(vW.xz+SUN.xz/SUN.y*(${((CLOUD.lo+CLOUD.hi)/2-300).toFixed(1)}-vW.y))/${CLOUD.tile.toFixed(1)}).r)*.72*step(vW.y,2300.);
   vec3 V=normalize(cameraPosition-vW);float water=smoothstep(.45,.6,nm.b);
   // ground detail finer than the satellite can see
   vec3 a=texture2D(uNz,vW.xz/310.).rgb,b=texture2D(uNz,vW.zx/47.).rgb,e=texture2D(uNz,vW.xz/7.3).rgb;
   float k1=1.-smoothstep(2500.,9000.,D),k2=1.-smoothstep(500.,2500.,D),k3=1.-smoothstep(60.,420.,D);
   float tree=smoothstep(.6,.95,nm.a);float grn=smoothstep(.0,.05,c.g-max(c.r,c.b));
   float det=(a.g-.5)*.55*k1+(b.g-.5)*.6*k2+(e.b-.5)*.55*k3;c*=1.+det*(1.+.5*tree);c=mix(c,c*vec3(.86,1.06,.8),(b.r-.5)*k2*grn);
   n=normalize(n+vec3((b.r-.5)*.35*k2+(e.r-.5)*.3*k3,0.,(b.b-.5)*.35*k2+(e.b-.5)*.3*k3)*(.6+tree));
   vec3 al=c*1.5;al*=min(1.,.5/max(.001,max(al.r,max(al.g,al.b))))*.35+.65;al=min(al,vec3(.62));
   // the air base, painted at full sharpness in runway coordinates
   vec2 rd=vec2(${RWY.dir.x.toFixed(6)},${RWY.dir.z.toFixed(6)}),q=vW.xz-vec2(${RWY.ax.toFixed(1)},${RWY.az.toFixed(1)});float L=dot(q,rd),W=dot(q,vec2(-rd.y,rd.x));
   if(L>-420.&&L<${(RWY.len+420).toFixed(1)}&&abs(W)<420.){float aw=max(.12,fwidth(W)*.8),al2=max(.2,fwidth(L)*.8);float RL=${RWY.len.toFixed(1)};
    vec3 tar=vec3(.105,.107,.112)*(1.+(b.g-.5)*.5*k2+(e.b-.5)*.7*k3);float rub=exp(-pow(W/7.,2.))*(bx(L,150.,800.,140.)+bx(L,RL-800.,RL-150.,140.));tar*=1.-.45*rub;
    float slab=max(smoothstep(.1,.0,abs(fract(L/7.5)-.5)*7.5-3.65+.05),0.);
    float on=bx(W,-23.,23.,aw)*bx(L,-60.,RL+60.,al2),shd=bx(W,-31.,31.,aw)*bx(L,-90.,RL+90.,al2);al=mix(al,vec3(.17,.16,.14)*(1.+det),shd);al=mix(al,tar,on);
    float wp=bx(abs(W),21.6,22.5,aw);wp=max(wp,bx(W,-.45,.45,aw)*step(fract(L/61.),.6)*bx(L,300.,RL-300.,al2));
    for(int s=0;s<2;s++){float l=s==0?L:RL-L;wp=max(wp,bx(l,8.,54.,al2)*bx(abs(W),2.,20.,aw)*step(.5,fract(abs(W)/3.6)));wp=max(wp,bx(l,305.,350.,al2)*bx(abs(W),6.,14.,aw));for(int m=0;m<3;m++){float z0=155.+float(m)*150.+(m>0?150.:0.);wp=max(wp,bx(l,z0,z0+22.5,al2)*bx(abs(W),7.,13.,aw)*(m==0?1.:step(.45,fract(abs(W)/3.))));}}
    al=mix(al,vec3(.74),wp*on*(.86-.3*(b.r-.3)*k2-.5*rub));
    // parallel taxiway and links
    float tx=bx(W,-196.,-173.,aw)*bx(L,-40.,RL+40.,al2);float lk=0.;for(int i=0;i<4;i++){float x=20.+float(i)*(RL-40.)/3.;lk=max(lk,bx(L,x-13.,x+13.,al2)*bx(W,-190.,-22.,aw));}
    float ap=bx(W,-330.,-215.,aw)*bx(L,560.,1500.,al2);for(int i=0;i<3;i++){float x=650.+float(i)*380.;ap=max(ap,bx(L,x-12.,x+12.,al2)*bx(W,-220.,-190.,aw));}
    vec3 con=vec3(.36,.35,.325)*(1.+(b.g-.5)*.35*k2+(e.b-.5)*.3*k3)*(1.-.22*k3*max(step(.985,fract(L/6.)),step(.985,fract(W/6.))));float pv=max(max(tx,lk),ap)*(1.-on);al=mix(al,con,pv);
    float yl=max(bx(W,-184.8,-184.2,aw)*tx,ap*bx(W,-236.5,-236.,aw));for(int i=0;i<4;i++){float x=20.+float(i)*(RL-40.)/3.;yl=max(yl,bx(L,x-.3,x+.3,al2)*lk);}al=mix(al,vec3(.75,.5,.06),yl*pv);
    n=normalize(mix(n,vec3(0.,1.,0.),max(max(on,shd),pv)));}
   vec3 r;
   if(water>.5){mat2 r1=mat2(.8,.6,-.6,.8),r2=mat2(.28,.96,-.96,.28);vec2 w1=r1*vW.xz/73.+uT*vec2(.03,.022),w2=r2*vW.xz/19.-uT*vec2(.055,.03),w3=r2*vW.xz/1130.+uT*.002;vec3 s1=(texture2D(uNz,w1).rgb-.5)*(1.-.75*smoothstep(400.,3500.,D))+(texture2D(uNz,r2*vW.xz/337.-uT*.005).gbr-.5)*.55*(1.-.9*smoothstep(1500.,9000.,D)),s2=texture2D(uNz,w2).rgb-.5,s3=texture2D(uNz,w3).rgb-.5;
    float rg=1./(1.+D*.00035);s3*=1.-.85*smoothstep(5000.,20000.,D);vec3 wn=normalize(vec3((s1.r*.5+s2.g*.4*k1)*rg+s3.r*.14,1.,(s1.g*.5+s2.r*.4*k1)*rg+s3.g*.14));
    float F=.02+.98*pow(1.-max(dot(wn,V),0.),5.);F=min(F,.75);vec3 R=reflect(-V,wn);R.y=abs(R.y);vec3 deep=mix(vec3(.012,.045,.075),c*c*1.6,.28);
    float gl=pow(max(dot(normalize(mix(vec3(0.,1.,0.),wn,.75)),normalize(SUN+V)),0.),mix(420.,90.,smoothstep(500.,20000.,D)));
    r=deep*(.7+.9*sh)*(1.-F)+skyC(R,0.)*F+SUNC*gl*1.7*sh;float foam=smoothstep(.62,.8,s1.g+.5+s2.r*.5)*.12*k1;r+=foam;
   }else{float nl=max(dot(n,SUN),0.);float rough=mix(1.,.9,tree);r=al*(SUNC*nl*sh*.62*rough+skyC(vec3(0.,1.,0.),0.)*1.15*(.55+.45*n.y)+vec3(.09,.075,.05));
    r+=al*SUNC*.06*pow(max(dot(-V,SUN),0.),3.)*grn;}
   gl_FragColor=vec4(haze(r,vW,cameraPosition),1.);}`;
  const rings=[];for(let l=0;l<8;l++){const u={...U,uC:{value:new THREE.Vector2()},uS:{value:20*2**l},uIn:{value:new THREE.Vector3(0,0,-1)}};const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:u}));m.frustumCulled=false;m.renderOrder=l;scene.add(m);rings.push(u);}
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader:`varying vec3 d;${SKY}void main(){vec3 v=normalize(d);vec3 c=skyC(vec3(v.x,max(v.y,.012),v.z),cameraPosition.y);if(v.y<.012)c*=.92;float m=dot(v,SUN);c+=vec3(1.,.95,.86)*(smoothstep(.99994,.99998,m)*60.+pow(max(m,0.),1800.)*5.);gl_FragColor=vec4(c,1.);}`}));
  sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky);scene.fog=new THREE.Fog(0xffffff,1,2);
  const update=(cam,t)=>{U.uT.value=t;let px=0,pz=0,ph=-1;rings.forEach((u,l)=>{const s=20*2**l,k=2*s;const x=Math.round(cam.x/k)*k,z=Math.round(cam.z/k)*k;u.uC.value.set(x,z);u.uIn.value.set(px,pz,ph);px=x;pz=z;ph=M/2*s-.01;});};
  return {update,sat:si,cov,c3,nz};
}

// ---- volumetric clouds, marched at reduced resolution ----
export const cloudFrag=/* glsl */`precision highp float;precision highp sampler3D;varying vec2 vUv;uniform sampler2D uDepth,uCov;uniform sampler3D u3;uniform vec3 uCam;uniform mat4 uInv;uniform float uT,uNear,uFar;uniform int uSteps;${SKY}
const float LO=${CLOUD.lo.toFixed(1)},HI=${CLOUD.hi.toFixed(1)};
float dens(vec3 p,bool fine){float h=(p.y-LO)/(HI-LO);if(h<0.||h>1.)return 0.;vec2 u=p.xz/${CLOUD.tile.toFixed(1)};if(textureLod(uCov,u,0.).r<.08)return 0.;
 vec3 q=p+vec3(uT*6.,0.,uT*3.);float n=texture(u3,q/2300.).r,n2=texture(u3,q.zxy/1010.).r;float c=texture2D(uCov,u+vec2(n-.5,n2-.5)*.034).r;
 float tw=.22+.78*smoothstep(.35,.75,texture(u3,vec3(p.x/11000.,.37,p.z/11000.)).r);float hh=h/tw;float d=(c-.24)*1.35-.62*hh*hh;if(d<=0.)return 0.;d=min(d,.62);
 d-=(1.-n2)*.42*(.45+.55*min(hh*1.4,1.));if(d<=0.)return 0.;
 if(fine){float m=texture(u3,q/390.).r,m2=texture(u3,q.yzx/137.).r;d-=(1.-m)*.17+(1.-m2)*.07;}return clamp(d*3.4,0.,1.)*smoothstep(0.,.05,h);}
float hg(float m,float g){return (1.-g*g)/(4.*3.14159*pow(1.+g*g-2.*g*m,1.5));}
void main(){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 rd=normalize(f.xyz/f.w-uCam);
 float z=texture2D(uDepth,vUv).r;vec4 q=uInv*vec4(vec3(vUv,z)*2.-1.,1.);float md=z>=1.?1e9:length(q.xyz/q.w-uCam);
 float a=(LO-uCam.y)/rd.y,b=(HI-uCam.y)/rd.y;float t0=min(a,b),t1=max(a,b);if(uCam.y>LO&&uCam.y<HI){t0=0.;}t0=max(t0,0.);t1=min(min(t1,md),t0+26000.);
 if(t1<=t0||t0>60000.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 float mu=dot(rd,SUN);float ph=mix(hg(mu,.72),hg(mu,-.18),.45)*4.2+.35;
 float N=float(uSteps);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+fract(uT*7.13));
 float base=(t1-t0)/N;float t=t0;float T=1.;vec3 S=vec3(0.);float zd=0.,zw=0.;vec3 amb=skyC(vec3(0.,1.,0.),uCam.y);float dt=clamp(base,38.,260.);t+=dt*j;
 for(int i=0;i<110;i++){if(i>=uSteps*2||t>t1||T<.02)break;vec3 p=uCam+rd*t;float grow=1.+t/14000.;float d=dens(p,t<9000.);
  if(d>0.){float od=0.;float s=70.;vec3 lp=p;for(int k=0;k<4;k++){lp+=SUN*s;od+=dens(lp,false)*s;s*=1.9;}
   float be=.011;float li=exp(-od*be*.75)*.72+exp(-od*be*.16)*.28;float h=(p.y-LO)/(HI-LO);float pw=1.-.72*exp(-d*7.);
   vec3 L=SUNC*li*pw*ph*.62+amb*(.75+1.15*h)+vec3(.10,.09,.075)*(1.-h);
   float st=dt*grow*.55;float ex=exp(-d*be*1.15*st);S+=T*(1.-ex)*L;zd+=t*T*(1.-ex);zw+=T*(1.-ex);T*=ex;t+=st;}
  else t+=dt*grow;}
 if(zw>0.){float D=zd/zw;float A=1.-T;S=haze(S/max(A,1e-3),uCam+rd*D,uCam)*A;}
 gl_FragColor=vec4(S,T);}`;
