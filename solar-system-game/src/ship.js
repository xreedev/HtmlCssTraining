import * as THREE from 'three';
const V3=THREE.Vector3;
// painted-panel texture: seams, slightly different tiles, grime streaks
function panels(seed,base){
  const mk=()=>{const c=document.createElement('canvas');c.width=c.height=512;return [c,c.getContext('2d')];},[c,g]=mk(),[b,h]=mk(),[r,q]=mk();let s=seed;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  g.fillStyle='#fff';g.fillRect(0,0,512,512);h.fillStyle='#888';h.fillRect(0,0,512,512);q.fillStyle='#8c8c8c';q.fillRect(0,0,512,512);
  const cut=(x,y,w,d,n)=>{if(n&&(w>70||d>70)){const k=.3+rnd()*.4;if(w>d*(.6+rnd()*.8)){cut(x,y,w*k,d,n-1);cut(x+w*k,y,w*(1-k),d,n-1);}else{cut(x,y,w,d*k,n-1);cut(x,y+d*k,w,d*(1-k),n-1);}return;}
    const v=226+rnd()*29|0;g.fillStyle=`rgb(${v},${v},${v-3})`;g.fillRect(x,y,w,d);const f=110+rnd()*70|0;q.fillStyle=`rgb(${f},${f},${f})`;q.fillRect(x,y,w,d);
    g.strokeStyle='rgba(30,32,38,.55)';g.lineWidth=1.4;g.strokeRect(x,y,w,d);h.strokeStyle='#1c1c1c';h.lineWidth=2.4;h.strokeRect(x,y,w,d);
    g.fillStyle='rgba(40,40,46,.4)';for(let i=8;i<w-4;i+=13){g.fillRect(x+i,y+4,1.3,1.3);g.fillRect(x+i,y+d-5,1.3,1.3);}
    if(rnd()<.12&&w>26&&d>20){g.fillStyle='rgba(38,41,48,.85)';g.fillRect(x+7,y+7,w*.4,Math.min(12,d*.3));}};
  cut(0,0,512,512,6);for(let i=0;i<70;i++){const x=rnd()*512,y=rnd()*512,l=30+rnd()*110,k=g.createLinearGradient(x,y,x,y+l);k.addColorStop(0,'rgba(50,44,38,.16)');k.addColorStop(1,'rgba(50,44,38,0)');g.fillStyle=k;g.fillRect(x,y,2+rnd()*7,l);}
  const t=(x,cs)=>{const o=new THREE.CanvasTexture(x);o.wrapS=o.wrapT=THREE.RepeatWrapping;o.anisotropy=8;if(cs)o.colorSpace=THREE.SRGBColorSpace;return o;};
  return {map:t(c,1),bumpMap:t(b),bumpScale:1.2,roughnessMap:t(r)};
}
export function makeShip(){
  const g=new THREE.Group(), body=new THREE.Group(); g.add(body);
  const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.5,metalness:.25,...o});
  const P1=panels(7),P2=panels(91),hull=M(0xc9c7c1,{...P1,roughness:.95,metalness:.35}), dark=M(0x2b2d32,{...P2,roughness:1,metalness:.6}), accent=M(0xa8431c,{...P2,roughness:1,metalness:.2}), glass=M(0x14202e,{roughness:.12,metalness:.7,emissive:0x1b3550,emissiveIntensity:.5});
  const add=(geo,mat,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;m.position.set(...p);m.rotation.set(...r);m.scale.set(...s);body.add(m);return m;};
  // fuselage: lathe along z, nose toward -z
  const lathe=pts=>new THREE.LatheGeometry(pts.map(([r,z])=>new THREE.Vector2(r,-z)),28).rotateX(-Math.PI/2);
  add(lathe([[.0,-.78],[.035,-.74],[.085,-.6],[.13,-.36],[.16,-.05],[.165,.2],[.14,.42],[.12,.46],[0,.46]].reverse()),hull,[0,0,0],[0,0,0],[1.1,.72,1]);
  add(lathe([[.0,-.785],[.037,-.74],[.07,-.645],[0,-.645]].reverse()),accent,[0,0,-.003],[0,0,0],[1.12,.74,1]);
  add(new THREE.SphereGeometry(1,24,16),glass,[0,.066,-.27],[.1,0,0],[.075,.062,.2]);
  add(new THREE.BoxGeometry(.09,.05,.5),dark,[0,.105,.17]);
  const wing=(s)=>{ const sh=new THREE.Shape();sh.moveTo(0,-.12);sh.lineTo(.62,.24);sh.lineTo(.62,.4);sh.lineTo(.3,.34);sh.lineTo(0,.38);sh.closePath();
    const geo=new THREE.ExtrudeGeometry(sh,{depth:.022,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1}).rotateX(Math.PI/2); if(s<0)geo.scale(-1,1,1);
    const m=add(geo,hull,[s*.12,.01,0],[0,0,-s*.09]); m.material=hull.clone();m.material.side=THREE.DoubleSide;
    const st=new THREE.Shape();st.moveTo(.47,.153);st.lineTo(.56,.205);st.lineTo(.56,.392);st.lineTo(.47,.376);st.closePath();
    const g2=new THREE.ExtrudeGeometry(st,{depth:.045,bevelEnabled:false}).rotateX(Math.PI/2);if(s<0)g2.scale(-1,1,1);
    const a=add(g2,accent.clone(),[s*.12,.0205,0],[0,0,-s*.09]);a.material.side=THREE.DoubleSide;
    // engine pod
    const x=s*.27; add(lathe([[.0,-.2],[.04,-.19],[.066,-.1],[.074,.1],[.066,.34],[.05,.36],[0,.33]].reverse()),dark,[x,.0,.14]);
    add(new THREE.TorusGeometry(.066,.011,10,28),accent,[x,0,.0]);
    add(new THREE.TorusGeometry(.056,.012,10,28),hull,[x,0,.49]);
    // fin
    const f=new THREE.Shape();f.moveTo(0,0);f.lineTo(.2,.24);f.lineTo(.3,.24);f.lineTo(.27,0);f.closePath();
    const fg=new THREE.ExtrudeGeometry(f,{depth:.014,bevelEnabled:false}).rotateY(-Math.PI/2);add(fg,hull,[x+s*.01,.055,.18],[0,0,-s*.3]);
    return x; };
  const xs=[wing(-1),wing(1)];
  const plumes=xs.map(x=>{
    const u={k:{value:.3},t:{value:0},w:{value:0}};
    const geo=new THREE.CylinderGeometry(.048,.004,1,24,12,true).translate(0,-.5,0).rotateX(-Math.PI/2);
    const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
      vertexShader:'varying float z;varying vec3 n,v;void main(){z=position.z;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader:'varying float z;varying vec3 n,v;uniform float k,t,w;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.5);float a=pow(1.-z,2.)*(.85+.15*sin(z*40.-t*50.));vec3 c=mix(vec3(1.,.55,.22),vec3(.5,.7,1.),w);gl_FragColor=vec4((c+vec3(.7)*pow(1.-z,6.))*a*f*(.2+k*1.5)*1.6,1.);}'}));
    m.position.set(x,0,.49);body.add(m);
    const disc=add(new THREE.CircleGeometry(.052,24),new THREE.MeshBasicMaterial({color:0xffc890}),[x,0,.495]);
    return {m,u,disc};});
  const blink=add(new THREE.SphereGeometry(.012,8,8),new THREE.MeshBasicMaterial({color:0xff2a1c}),[0,.14,.38]);
  g.userData={body,update(t,power,warp){
    plumes.forEach(({m,u,disc})=>{u.k.value=power;u.t.value=t;u.w.value=warp;const l=.08+power*.6+warp*.9;m.scale.set(1,1,l*(1+.05*Math.sin(t*61)));disc.material.color.setRGB(.3+power*4+warp*1,.12+power*2.2+warp*2.5,.04+power*1.1+warp*6);});
    blink.visible=(t%1.4)<.12;}};
  return g;
}
