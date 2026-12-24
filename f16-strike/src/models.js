import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V3=THREE.Vector3, lerp=(a,b,t)=>a+(b-a)*t;
// ---- paint: panel lines, rivets, wear, two-tone grey ----
// make sure faces point outward (needed for correct shadows)
function out(g){const p=g.attributes.position,i=g.index.array;let v=0;const a=new V3(),b=new V3(),c=new V3();for(let k=0;k<i.length;k+=3){a.fromBufferAttribute(p,i[k]);b.fromBufferAttribute(p,i[k+1]);c.fromBufferAttribute(p,i[k+2]);v+=a.dot(b.cross(c));}
  if(v<0){for(let k=0;k<i.length;k+=3){const t=i[k];i[k]=i[k+1];i[k+1]=t;}const n=g.attributes.normal;for(let k=0;k<n.array.length;k++)n.array[k]*=-1;}return g;}
function skin(base,alt,seed,o={}){
  const n=1024,mk=()=>{const c=document.createElement('canvas');c.width=c.height=n;return [c,c.getContext('2d')];},[c,g]=mk(),[b,h]=mk(),[r,q]=mk();let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  g.fillStyle=base;g.fillRect(0,0,n,n);h.fillStyle='#808080';h.fillRect(0,0,n,n);q.fillStyle='#909090';q.fillRect(0,0,n,n);
  if(alt){g.fillStyle=alt;for(let i=0;i<7;i++){g.beginPath();const x=R()*n,y=R()*n,w=90+R()*170;for(let a=0;a<=12;a++){const t=a/12*6.283,k=w*(.7+.5*Math.sin(t*2+i)*.5+R()*.12);g.lineTo(x+Math.cos(t)*k,y+Math.sin(t)*k*.8);}g.fill();}}
  for(let i=0;i<900;i++){g.fillStyle=`rgba(${R()<.5?'255,255,255':'20,24,30'},${R()*.035})`;g.fillRect(R()*n,R()*n,20+R()*90,8+R()*50);}
  const line=(x,y,w,d)=>{g.fillRect(x,y,w,d);h.fillRect(x,y,w,d);};
  g.fillStyle='rgba(18,22,28,.42)';h.fillStyle='#202020';
  const cut=(x,y,w,d,k)=>{if(!k||(w<60&&d<60)){const v=100+R()*70|0;q.fillStyle=`rgb(${v},${v},${v})`;q.fillRect(x,y,w,d);g.save();g.fillStyle='rgba(20,24,30,.22)';for(let i=6;i<w-3;i+=9){g.fillRect(x+i,y+3,1,1);g.fillRect(x+i,y+d-4,1,1);}g.restore();return;}const t=.3+R()*.4;if(w>d){line(x+w*t,y,1.3,d);cut(x,y,w*t,d,k-1);cut(x+w*t,y,w*(1-t),d,k-1);}else{line(x,y+d*t,w,1.3);cut(x,y,w,d*t,k-1);cut(x,y+d*t,w,d*(1-t),k-1);}};cut(0,0,n,n,8);
  for(let i=0;i<130;i++){const x=R()*n,y=R()*n,l=20+R()*90,k=g.createLinearGradient(x,y,x,y+l);k.addColorStop(0,'rgba(30,28,26,.20)');k.addColorStop(1,'rgba(30,28,26,0)');g.fillStyle=k;g.fillRect(x,y,1+R()*4,l);}
  const t=(x,cs)=>{const z=new THREE.CanvasTexture(x);z.wrapS=z.wrapT=THREE.RepeatWrapping;z.anisotropy=8;if(cs)z.colorSpace=THREE.SRGBColorSpace;return z;};
  return new THREE.MeshStandardMaterial({map:t(c,1),bumpMap:t(b),bumpScale:.7,roughnessMap:t(r),roughness:.92,metalness:.22,side:THREE.DoubleSide,...o});
}
// ---- body from cross-sections: [z, centreY, halfWidth, top, bottom, squareness] ----
function loft(st,seg=36){const p=[],ix=[],uv=[];st.forEach(([z,y,w,t,b,e=2])=>{for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a),k=2/e,x=Math.sign(c)*Math.pow(Math.abs(c),k)*w,yy=y+Math.sign(s)*Math.pow(Math.abs(s),k)*(s>0?t:b);p.push(x,yy,z);uv.push((z+8)/9,(x*.6+yy*.8)/5+.5);}});
  const m=seg+1;for(let j=0;j<st.length-1;j++)for(let i=0;i<seg;i++){const a=j*m+i;ix.push(a,a+1,a+m,a+1,a+m+1,a+m);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  const n=g.attributes.normal;for(let j=0;j<st.length;j++){const a=j*m,b=a+seg,v=new V3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);}return out(g);}
// smooth interpolation between hand-placed sections
function fine(st,k=5){st=st.map(q=>q.length<6?[...q,2]:q);const o=[];for(let i=0;i<st.length-1;i++){const a=st[Math.max(0,i-1)],b=st[i],c=st[i+1],d=st[Math.min(st.length-1,i+2)];for(let j=0;j<k;j++){const t=j/k;o.push(b.map((_,m)=>m===0?lerp(b[0],c[0],t):(()=>{const m1=(c[m]-a[m])/((c[0]-a[0])||1)*(c[0]-b[0]),m2=(d[m]-b[m])/((d[0]-b[0])||1)*(c[0]-b[0]),t2=t*t,t3=t2*t;const v=(2*t3-3*t2+1)*b[m]+(t3-2*t2+t)*m1+(-2*t3+3*t2)*c[m]+(t3-t2)*m2;const lo=Math.min(b[m],c[m]),hi=Math.max(b[m],c[m]);return Math.min(hi+.02,Math.max(lo-.02,v));})()));}}o.push(st[st.length-1]);return o;}
// ---- lifting surface: list of sections [x, y, leadingEdgeZ, chord, thickness] ----
const AF=[[0,0],[.02,.35],[.08,.68],[.2,.93],[.4,1],[.6,.83],[.8,.47],[1,.03]];
function surf(sec,vert){const p=[],uv=[],ix=[],m=AF.length*2-1;for(const [x,y,z,c,th] of sec){const pt=(f,t)=>{const o=t*th*c/2;p.push(vert?x+o:x,vert?y:y+o,z+f*c);uv.push((z+f*c+8)/9,(vert?y:x)/5.3+.1);};for(let i=AF.length-1;i>=0;i--)pt(AF[i][0],AF[i][1]);for(let i=1;i<AF.length;i++)pt(AF[i][0],-AF[i][1]);}
  for(let j=0;j<sec.length-1;j++)for(let i=0;i<m-1;i++){const a=j*m+i;ix.push(a,a+m,a+1,a+1,a+m,a+m+1);}const e=(sec.length-1)*m;for(let i=0;i<AF.length-1;i++){const a=e+i,b=e+m-1-i;ix.push(a,a+1,b,a+1,b-1,b);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return out(g);}
const mirror=s=>s.map(q=>[-q[0],...q.slice(1)]);
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.6,metalness:.2,...o});
let mats;
function getMats(){return mats||(mats={grey:skin('#7f8890','#69727b',5),light:skin('#959da4',null,17),red:skin('#7d8c97','#5c6d7c',31),dark:M(0x24272b,{roughness:.8}),metal:M(0x4c4a48,{metalness:.85,roughness:.42}),burnt:M(0x2a2624,{metalness:.8,roughness:.5,side:THREE.DoubleSide}),radome:M(0x5b636b,{roughness:.75}),
  glass:new THREE.MeshPhysicalMaterial({color:0x2c2413,metalness:.55,roughness:.06,transparent:true,opacity:.62,envMapIntensity:1.6}),white:M(0xd6d6d2),olive:M(0x4b503a),tyre:M(0x141414,{roughness:.95}),cockpit:M(0x1c1e21,{roughness:.9}),pilot:M(0x3b4032,{roughness:.9}),helmet:M(0xb9bcc0,{roughness:.35})});}
function shadeAll(g){g.traverse(o=>{if(o.isMesh&&!o.userData.fx)o.castShadow=o.receiveShadow=true;});return g;}
function plume(r,L){const u={k:{value:0},t:{value:0}};const g=new THREE.CylinderGeometry(r,r*.35,1,28,30,true).translate(0,-.5,0).rotateX(-Math.PI/2);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:'uniform float k,t;varying float z;varying vec3 n,v;void main(){vec3 p=position;z=p.z;p.xy*=1.+.10*sin(z*26.)*(1.-z)+.02*sin(t*90.+z*30.);n=normalMatrix*vec3(normal.xy,0.);vec4 m=modelViewMatrix*vec4(p,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}',
    fragmentShader:'uniform float k,t;varying float z;varying vec3 n,v;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.7);float d=pow(max(0.,sin(z*26.+1.2)),5.)*(1.-z);vec3 c=mix(vec3(2.2,1.0,2.6),vec3(3.2,1.1,.35),smoothstep(0.,.55,z));c+=vec3(5.,4.2,4.)*d;gl_FragColor=vec4(c*f*pow(1.-z,1.5)*k*(.85+.15*sin(t*70.)),1.);}'}));m.userData.fx=1;m.scale.z=L;m.visible=false;return {m,u};}
let gT;function glowTex(){if(gT)return gT;const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const r=g.createRadialGradient(64,64,4,64,64,64);r.addColorStop(0,'#5a5a5a');r.addColorStop(.35,'#3a3a3a');r.addColorStop(.6,'#ffffff');r.addColorStop(.8,'#777');r.addColorStop(1,'#111');g.fillStyle=r;g.fillRect(0,0,128,128);g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=2;for(let i=0;i<16;i++){const a=i*Math.PI/8;g.beginPath();g.moveTo(64,64);g.lineTo(64+Math.cos(a)*64,64+Math.sin(a)*64);g.stroke();}for(const q of [20,34,48]){g.beginPath();g.arc(64,64,q,0,7);g.stroke();}return gT=new THREE.CanvasTexture(c);}
function nozzle(G,x,y,z,r,len,m){const p=[[r,0],[r*.98,len*.35],[r*.8,len]].map(([a,b])=>new THREE.Vector2(a,b));const o=new THREE.Mesh(new THREE.LatheGeometry(p,24).rotateX(Math.PI/2),m.metal);o.material.side=THREE.DoubleSide;o.position.set(x,y,z);G.add(o);const n=20;for(let i=0;i<n;i++){const a=i/n*6.283;const b=new THREE.Mesh(new THREE.BoxGeometry(r*.05,.012,len*.95),m.burnt);b.position.set(x+Math.cos(a)*r*.9,y+Math.sin(a)*r*.9,z+len*.52);b.rotation.z=a+Math.PI/2;G.add(b);}
  const gl=new THREE.Mesh(new THREE.CircleGeometry(r*.78,24),new THREE.MeshBasicMaterial({color:0x000000,fog:false,map:glowTex()}));gl.position.set(x,y,z+len*.3);gl.userData.fx=1;G.add(gl);const pl=plume(r*.74,6);pl.m.position.set(x,y,z+len*.9);G.add(pl.m);return {gl,pl};}
export function store(k){const m=getMats(),g=new THREE.Group();const S={aim9:[.064,3.0,.22,m.white],aim120:[.09,3.65,.30,m.white],agm88:[.127,4.1,.55,m.white],agm65:[.15,2.5,.36,m.white],mk82:[.137,2.2,.28,m.olive],r73:[.085,2.9,.28,m.white],r77:[.1,3.6,.35,m.white],sam:[.2,5.5,.6,m.white],tank:[.33,5,.0,m.light]}[k]||[.1,3,.3,m.white];const [r,L,f,mt]=S;
  const pr=k==='mk82'?[[0,0],[.45,.08],[.85,.2],[1,.38],[.95,.58],[.6,.8],[.42,1]]:k==='tank'?[[0,0],[.45,.08],[.85,.2],[1,.4],[1,.65],[.7,.85],[0,1]]:[[0,0],[.5,.03],[.85,.08],[1,.14],[1,.97],[.8,1],[0,1]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pr.map(([a,b])=>new THREE.Vector2(a*r,-b*L)).reverse(),14).rotateX(-Math.PI/2).translate(0,0,-L/2),mt));
  if(f)for(const z of k==='mk82'?[L*.4]:[L*.42,-L*.12])for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const q=new THREE.Mesh(new THREE.BoxGeometry(f,.012,L*.1),mt);q.position.set(Math.cos(a)*(r+f*.4),Math.sin(a)*(r+f*.4),z);q.rotation.z=a;g.add(q);}
  return g;}

export function makeF16(player){
  const m=getMats(),G=new THREE.Group(),add=(g,mt,p)=>{const o=new THREE.Mesh(g,mt);if(p)o.position.set(...p);G.add(o);return o;};
  // fuselage: nose, forebody, spine, tail
  add(loft(fine([[-8.35,-.12,.012,.012,.012],[-8.0,-.12,.09,.09,.09],[-7.2,-.09,.27,.25,.25],[-6.3,-.03,.42,.38,.38]])),m.radome);
  add(loft(fine([[-6.3,-.03,.42,.38,.38],[-5.4,.02,.52,.46,.46],[-4.4,.06,.60,.50,.52],[-3.4,.08,.66,.60,.58,2.2],[-2.2,.08,.76,.70,.66,2.4],[-.8,.05,.88,.70,.78,2.5],[.8,.02,.92,.64,.84,2.5],[2.4,.0,.88,.60,.80,2.4],[3.8,.0,.76,.58,.72,2.2],[5.0,.02,.62,.58,.62],[5.75,.03,.57,.56,.57]])),m.grey);
  // chin intake and its duct blending back into the belly
  add(loft(fine([[-3.55,-.86,.60,.30,.36,2.7],[-3.0,-.88,.66,.36,.40,2.7],[-1.6,-.84,.72,.46,.42,2.7],[.4,-.70,.72,.46,.40,2.6],[2.4,-.48,.66,.40,.36,2.4],[3.9,-.30,.5,.3,.3]])),m.light);
  add(loft([[-3.5,-.86,.54,.25,.30,2.7],[-2.6,-.86,.50,.24,.28,2.6],[-1.5,-.8,.3,.15,.15]]),m.dark);
  {const l=loft([[-3.62,-.86,.605,.30,.37,2.7],[-3.52,-.86,.625,.32,.385,2.7]]);add(l,m.radome);}
  // strakes and wings (40 degree swept leading edge, clipped tips)
  for(const s of [1,-1]){const X=q=>s>0?q:mirror(q);
    add(surf(X([[.42,.10,-4.7,3.4,.02],[.62,.11,-4.0,3.6,.03],[.86,.12,-2.9,4.2,.035],[1.05,.12,-1.75,4.65,.04],[1.4,.12,-1.2,4.1,.042],[4.72,.10,1.60,1.18,.04]])),m.grey);
    const rail=add(loft([[.35,.10,.02,.02,.02],[.6,.10,.06,.05,.05],[3.05,.10,.06,.05,.05],[3.25,.10,.02,.02,.02]],10),m.light);rail.position.x=s*4.8;
    // tail shelf, all-moving stabilators, ventral fins
    add(loft(fine([[1.8,.0,.1,.12,.12],[2.8,.02,.34,.17,.17,2.6],[5.1,.02,.32,.14,.14,2.6],[5.9,.02,.24,.04,.04]],3),14),m.grey).position.x=s*.82;
    const st=new THREE.Group();st.add(new THREE.Mesh(surf(X([[0,0,-1.3,2.55,.035],[1.85,-.30,.32,1.05,.03]])),m.grey));st.position.set(s*1.05,.0,4.75);G.add(st);G.userData[s>0?'sr':'sl']=st;
    const v=add(surf([[0,0,0,1.5,.03],[s*.34,-.72,.55,.8,.03]],true),m.grey,[s*.55,-.55,3.6]);
    for(const [x,z] of [[2.0,.4],[3.0,.9],[3.95,1.35]]){const p=add(new THREE.BoxGeometry(.09,.34,x>3.5?1.2:2.0),m.light,[s*x,-.12,z+.35]);}
  }
  // fin with its base fairing and rudder line
  add(surf([[0,.48,.9,4.4,.05],[0,.95,2.15,3.15,.045],[0,3.28,4.35,1.32,.035]],true),m.grey);
  add(loft(fine([[1.0,.6,.05,.05,.1],[2.6,.72,.16,.2,.2],[5.0,.70,.17,.2,.2],[6.25,.68,.12,.13,.13]],3),14),m.grey);
  // bubble canopy, seat, pilot
  if(!player||player!=='cockpit'){add(loft(fine([[-5.75,.32,.05,.04,.04],[-5.2,.34,.34,.34,.1],[-4.5,.38,.45,.60,.1],[-3.8,.42,.46,.66,.1],[-3.1,.45,.42,.52,.1],[-2.35,.5,.25,.28,.1]])),m.glass).renderOrder=5;
    add(new THREE.BoxGeometry(.5,.75,.18),m.cockpit,[0,.5,-3.45]).rotation.x=-.5;add(new THREE.BoxGeometry(.75,.12,1.9),m.cockpit,[0,.32,-4.3]);add(new THREE.SphereGeometry(.155,16,12),m.helmet,[0,.86,-3.85]);add(new THREE.BoxGeometry(.42,.42,.25),m.pilot,[0,.52,-3.75]);add(loft([[-2.9,.55,.3,.38,.3],[-1.6,.5,.26,.28,.3],[.5,.45,.2,.2,.3],[2.6,.45,.12,.16,.3]],18),m.grey);}
  const nz=nozzle(G,0,.03,5.7,.56,.95,m);
  // speed brakes line, landing lights, nav lights
  const nav=(c,p)=>{const o=add(new THREE.SphereGeometry(.045,8,8),new THREE.MeshBasicMaterial({color:c,fog:false}),p);o.userData.fx=1;return o;};nav(new THREE.Color(6,.4,.3),[-4.85,.1,1.5]);nav(new THREE.Color(.3,6,1),[4.85,.1,1.5]);
  // landing gear
  const gear=new THREE.Group();const wh=(x,z,r,w)=>{const a=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,20).rotateZ(Math.PI/2),m.tyre);a.position.set(x,-1.95+r,z);gear.add(a);const h=new THREE.Mesh(new THREE.CylinderGeometry(r*.5,r*.5,w*1.06,14).rotateZ(Math.PI/2),m.white);h.position.copy(a.position);gear.add(h);};
  const rod=(a,b,r)=>{const d=new V3().subVectors(b,a),o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),10),m.white);o.position.addVectors(a,b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize());gear.add(o);};
  wh(0,-2.6,.24,.16);rod(new V3(0,-1.7,-2.6),new V3(0,-.95,-2.75),.055);for(const s of [1,-1]){wh(s*1.18,1.25,.33,.22);rod(new V3(s*1.05,-1.6,1.25),new V3(s*.55,-.6,1.0),.07);rod(new V3(s*1.0,-1.55,1.2),new V3(s*.6,-.85,.1),.04);const d=new THREE.Mesh(new THREE.BoxGeometry(.03,.55,1.3),m.light);d.position.set(s*.85,-1.05,1.1);d.rotation.z=s*.5;gear.add(d);}G.add(gear);
  // weapons on their stations
  const st={};const put=(k,x,y,z)=>{const o=store(k);o.position.set(x,y,z);G.add(o);(st[k]=st[k]||[]).push(o);};
  G.userData.load=wp=>{for(const k in st){st[k].forEach(o=>G.remove(o));}for(const k in st)delete st[k];const has=k=>wp[k]>0||wp[k]===0;
    const S=wp;if(S.aim120>=2||has('aim120')){put('aim120',4.8,-.08,1.5);put('aim120',-4.8,-.08,1.5);}if(S.aim120>2)for(const x of [2,-2,3,-3])put('aim120',x,-.42,1.1);
    if(has('aim9')){put('aim9',3.95,-.36,1.6);put('aim9',-3.95,-.36,1.6);}if(S.agm88>0){put('agm88',3,-.46,1.1);put('agm88',-3,-.46,1.1);}
    if(S.agm65>0)for(const s of [1,-1]){put('agm65',s*3,-.62,1);put('agm65',s*2.7,-.42,1);put('agm65',s*3.3,-.42,1);}
    if(S.mk82>0)for(const s of [1,-1]){put('mk82',s*2,-.66,.7);put('mk82',s*1.75,-.42,.7);put('mk82',s*2.25,-.42,.7);}shadeAll(G);};
  const tk=store('tank');tk.position.set(0,-1.45,.2);tk.scale.setScalar(.95);G.add(tk);
  Object.assign(G.userData,{gear,stores:st,anim(p,t){gear.visible=p.gear>.02;gear.scale.y=Math.max(.05,p.gear);gear.position.y=-(1-p.gear)*.9;const e=clampS(-(p.cmd.nz-p.nz)*.03+p.alpha*-.25),r=(p.cmd.roll||0)*.14;this.sr.rotation.x=e+r;this.sl.rotation.x=e-r;setNoz(nz,p,t);for(const k in st)st[k].forEach((o,i)=>o.visible=i<(p.wp[k]??0));}});
  return shadeAll(G);
}
const clampS=x=>Math.max(-.4,Math.min(.4,x));
function setNoz(n,p,t){const k=p.ab||0,h=Math.max(0,p.rpm-.35);n.gl.material.color.setRGB(h*.8+k*8,h*.18+k*4,h*.04+k*2.2);n.pl.m.visible=k>.02;n.pl.u.k.value=.35+k*.85;n.pl.u.t.value=t;n.pl.m.scale.z=2.5+k*5.5;}
export function makeMig(){const m=getMats(),G=new THREE.Group(),add=(g,mt,p)=>{const o=new THREE.Mesh(g,mt);if(p)o.position.set(...p);G.add(o);return o;};
  add(loft(fine([[-9.2,-.1,.02,.02,.02],[-8.3,-.05,.3,.28,.28],[-7.2,.05,.46,.44,.44]])),m.radome);
  add(loft(fine([[-7.2,.05,.46,.44,.44],[-6,.15,.56,.52,.55],[-4.4,.25,.62,.66,.6],[-2.6,.2,.8,.66,.5],[0,.1,1.3,.5,.4,2.6],[3,.05,1.5,.38,.3,2.8],[6.2,.0,.7,.14,.14],[7.2,0,.2,.05,.05]])),m.red);
  const nz=[];for(const s of [1,-1]){const X=q=>s>0?q:mirror(q);
    add(loft(fine([[-3.1,-.62,.44,.28,.42,3.2],[-1.6,-.6,.5,.4,.46,3],[1.6,-.35,.56,.5,.52,2.5],[4.6,-.12,.56,.54,.54],[6.4,-.08,.5,.5,.5]])),m.red).position.x=s*.98;add(loft([[-3.05,-.62,.38,.23,.36,3.2],[-1.8,-.6,.2,.2,.2]]),m.dark).position.x=s*.98;
    add(surf(X([[.5,.28,-5.4,5,.02],[1.1,.25,-3.4,5.4,.03],[1.75,.22,-1.55,5.0,.04],[5.68,.02,1.75,1.5,.04]])),m.red);
    add(surf([[0,0,0,2.6,.04],[s*.32,2.45,2.35,1.15,.03]],true),m.red,[s*1.62,.25,3.3]);
    const st=add(surf(X([[0,0,0,2.5,.035],[2.2,-.12,1.9,1.05,.03]])),m.red,[s*1.6,-.08,5]);
    nz.push(nozzle(G,s*.98,-.08,6.3,.48,.8,m));for(const x of [2.6,3.6,4.5]){const o=store(x<3?'r77':'r73');o.position.set(s*x,-.35,1.2);o.scale.setScalar(.95);G.add(o);}}
  add(loft(fine([[-6.4,.5,.05,.04,.04],[-5.7,.52,.36,.38,.1],[-4.9,.58,.42,.52,.1],[-4,.65,.36,.36,.1],[-3.2,.68,.2,.16,.1]])),m.glass).renderOrder=5;add(new THREE.SphereGeometry(.15,12,10),m.helmet,[0,.86,-4.9]);
  G.userData.anim=(p,t)=>nz.forEach(n=>setNoz(n,p,t));G.userData.load=()=>{};return shadeAll(G);}

// ---- ground vehicles and buildings ----
const vm={};const VC=(c)=>vm[c]||(vm[c]=M(c,{roughness:.92,metalness:.05}));
export function makeUnit(type,team){const G=new THREE.Group(),b=(c,w,h,d,x,y,z,rx=0,ry=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),VC(c));o.position.set(x,y,z);o.rotation.set(rx,ry,0);G.add(o);return o;},cy=(c,r,h,x,y,z,rz=0,rx=0,n=14)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,n),VC(c));o.position.set(x,y,z);o.rotation.set(rx,0,rz);G.add(o);return o;};
  const c=team==='red'?0x4d5238:0x9a8c6a,d=0x1d1e1b;
  if(type==='tank'){b(c,2.1,.75,6.6,0,.1,0);b(c,3.5,.22,6.4,0,.42,0);for(const s of [1,-1]){b(d,.55,.75,6.3,s*1.45,-.55,0);for(let i=0;i<6;i++)cy(0x3a3d2e,.36,.6,s*1.45,-.72,-2.5+i,Math.PI/2);}cy(c,1.35,.55,0,.8,.1,0,0,18).scale.set(1,1,1.1);cy(c,.07,5.2,0,.9,-3.3,0,Math.PI/2);cy(d,.1,.6,0,.9,-3.6,0,Math.PI/2);b(c,.7,.25,.7,.5,1.15,.3);}
  else if(type==='truck'){b(0x42452f,2.4,.3,7,0,-.2,0);b(0x4a4e36,2.4,1.5,1.9,0,.65,-2.4);b(0x10161a,2.2,.6,.1,0,1,-3.36);b(0x5b5f45,2.5,1.9,4.4,0,1,1.1);for(const s of [1,-1])for(const z of [-2.4,.8,2.2])cy(d,.55,.4,s*1.05,-.65,z,Math.PI/2);}
  else{for(const s of [1,-1]){b(d,.5,.7,8,s*1.4,-.55,0);}b(c,3.1,.9,8.4,0,.15,0);b(c,2.9,.8,1.8,0,.9,-3);
    if(type==='tel')for(let i=0;i<4;i++){const s=store('sam');s.scale.setScalar(1.05);s.position.set(-1.05+i*.7,2.5,.6);s.rotation.x=.45;G.add(s);}
    else if(type==='radar'){const p=new THREE.Group();const a=new THREE.Mesh(new THREE.BoxGeometry(4.6,2.6,.35),VC(0x5c6148));a.position.y=5.4;p.add(a);const e=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,4,10),VC(c));e.position.y=2.6;p.add(e);G.add(p);G.userData.spin=p;}
    else{const t=new THREE.Group();const a=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.1,2.8),VC(c));t.add(a);for(const [x,y] of [[-.9,.1],[-.9,.4],[.9,.1],[.9,.4]]){const q=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,2.6,6).rotateX(Math.PI/2),VC(d));q.position.set(x,y,-2.2);t.add(q);}t.position.y=1.4;G.add(t);G.userData.turret=t;}}
  return shadeAll(G);}
export function facade(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,128,128);for(let y=0;y<3;y++)for(let x=0;x<4;x++){g.fillStyle='#50565c';g.fillRect(9+x*31,14+y*41,13,20);g.fillStyle='#b9b2a4';g.fillRect(6+x*31,35+y*41,19,3);}g.fillStyle='rgba(60,50,40,.18)';for(let i=0;i<50;i++)g.fillRect(Math.random()*128,Math.random()*128,2,Math.random()*30);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
export function houseGeo(){ // unit box walls + hipped roof, vertex colour separates them
  const w=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),p=w.toNonIndexed();const n=p.attributes.position.count,c=new Float32Array(n*3).fill(1);p.setAttribute('color',new THREE.BufferAttribute(c,3));
  const v=[[-.54,1,-.54],[.54,1,-.54],[.54,1,.54],[-.54,1,.54],[0,1.3,-.2],[0,1.3,.2]],f=[[0,4,1],[1,4,5],[1,5,2],[2,5,3],[3,5,4],[3,4,0]],q=[],u=[],k=[];for(const t of f)for(const i of t){q.push(...v[i]);u.push(.02,.02);k.push(.95,.44,.27);}const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.Float32BufferAttribute(q,3));r.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));r.setAttribute('color',new THREE.Float32BufferAttribute(k,3));r.computeVertexNormals();return mergeGeometries([p,r]);}
export function treeGeo(){const a=new THREE.IcosahedronGeometry(.5,1),p=a.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.22*Math.sin(x*17+y*9)*Math.cos(z*15);p.setXYZ(i,x*k,y*k+.62,z*k);}a.computeVertexNormals();const n=a.attributes.normal,c=[];for(let i=0;i<p.count;i++){const s=.45+.75*Math.max(0,p.getY(i)-.1);c.push(s,s,s);n.setXYZ(i,p.getX(i),p.getY(i)-.4,p.getZ(i));}a.setAttribute('color',new THREE.Float32BufferAttribute(c,3));a.deleteAttribute('uv');a.normalizeNormals();return a;}
// ---- cockpit interior ----
export function makeCockpit(){const m=getMats(),G=new THREE.Group(),blk=M(0x121315,{roughness:.95,metalness:0}),gry=M(0x34383c,{roughness:.85}),add=(g,mt,p,r)=>{const o=new THREE.Mesh(g,mt);if(p)o.position.set(...p);if(r)o.rotation.set(...r);G.add(o);return o;};
  // eye is at the origin, looking along -z
  const cm=new THREE.SphereGeometry(1,40,16,0,Math.PI*2,0,Math.PI/2);add(cm,blk,[0,-.40,-.78],[0,0,0]).scale.set(.43,.17,.36);
  add(new THREE.BoxGeometry(.86,.44,.05),gry,[0,-.60,-.52],[-.12,0,0]);
  add(new THREE.BoxGeometry(.17,.13,.26),blk,[0,-.285,-.66]);add(new THREE.BoxGeometry(.155,.05,.02),gry,[0,-.315,-.525]);
  for(const s of [1,-1]){add(new THREE.BoxGeometry(.008,.17,.02),blk,[s*.082,-.135,-.70],[-.35,0,0]);
    add(loft([[-1.5,-.36,.02,.02,.1,3],[-.7,-.30,.045,.035,.25,3],[.5,-.26,.06,.04,.35,3]],14),gry).position.x=s*.44;}
  const gl=add(new THREE.PlaneGeometry(.165,.185),new THREE.MeshPhysicalMaterial({color:0x9fd8b0,transparent:true,opacity:.055,roughness:.02,metalness:0,side:THREE.DoubleSide,depthWrite:false}),[0,-.125,-.71],[-.35,0,0]);gl.userData.fx=1;
  for(let i=0;i<5;i++)for(let j=0;j<2;j++)add(new THREE.BoxGeometry(.02,.012,.01),m.radome,[-.056+i*.028,-.30-j*.022,-.512]);
  // forward fuselage seen over the nose
  add(loft(fine([[-4.2,-1.12,.03,.03,.03],[-3.0,-1.05,.28,.26,.26],[-2.0,-.99,.42,.38,.38],[-1.0,-.93,.5,.42,.4]])),m.grey);
  return shadeAll(G);}
