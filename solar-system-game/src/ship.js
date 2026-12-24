import * as THREE from 'three';
const V3=THREE.Vector3;
export function makeShip(){
  const g=new THREE.Group(), body=new THREE.Group(); g.add(body);
  const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.5,metalness:.25,...o});
  const hull=M(0xe4e0d6), dark=M(0x3a3d44,{roughness:.7}), accent=M(0xd9662b), glass=M(0x14202e,{roughness:.12,metalness:.7,emissive:0x1b3550,emissiveIntensity:.5});
  const add=(geo,mat,p=[0,0,0],r=[0,0,0],s=[1,1,1])=>{const m=new THREE.Mesh(geo,mat);m.position.set(...p);m.rotation.set(...r);m.scale.set(...s);body.add(m);return m;};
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
    const geo=new THREE.CylinderGeometry(.05,.006,1,24,12,true).translate(0,-.5,0).rotateX(-Math.PI/2);
    const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
      vertexShader:'varying float z;varying vec3 n,v;void main(){z=position.z;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader:'varying float z;varying vec3 n,v;uniform float k,t,w;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.5);float a=pow(1.-z,2.)*(.85+.15*sin(z*40.-t*50.));vec3 c=mix(vec3(1.,.55,.22),vec3(.5,.7,1.),w);gl_FragColor=vec4((c+vec3(.7)*pow(1.-z,6.))*a*f*(.25+k*1.3),1.);}'}));
    m.position.set(x,0,.49);body.add(m);
    const disc=add(new THREE.CircleGeometry(.052,24),new THREE.MeshBasicMaterial({color:0xffc890}),[x,0,.495]);
    return {m,u,disc};});
  const blink=add(new THREE.SphereGeometry(.012,8,8),new THREE.MeshBasicMaterial({color:0xff3b30}),[0,.14,.38]);
  g.userData={body,update(t,power,warp){
    plumes.forEach(({m,u,disc})=>{u.k.value=power;u.t.value=t;u.w.value=warp;const l=.08+power*.6+warp*.9;m.scale.set(1,1,l*(1+.05*Math.sin(t*61)));disc.material.color.setRGB(.35+power*.65+warp*.1,.2+power*.55+warp*.2,.1+power*.35+warp*.6);});
    blink.visible=(t%1.4)<.12;}};
  return g;
}
