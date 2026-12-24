import { Vector3 as V3 } from 'three';
import { WPN, ccip, lead, tti, clamp, RWY, atm } from './sim.js';
const D=Math.PI/180,a=new V3(),b=new V3(),q=new V3();const KT=1.94384,FT=3.28084,NM=1852;
export const hdgOf=v=>((Math.atan2(v.x,-v.z)/D)+360)%360;
export class HUD{
  constructor(cv){this.c=cv;this.g=cv.getContext('2d');}
  size(w,h,r){this.w=w;this.h=h;this.r=r;this.c.width=w*r;this.c.height=h*r;}
  draw(S,cam,W){
    const g=this.g,{w,h,r}=this,P=S.P,s=clamp(h/820,.62,1.25)*(w<620?.8:1);g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);if(!S.showHud)return;
    const G='#6dff8e',f=h/2/Math.tan(cam.fov*D/2),cx=w/2,cy=h/2;
    const pr=(v,dir)=>{a.copy(v);if(!dir)a.sub(cam.position);a.applyQuaternion(S.camInv);if(a.z>-.01)return null;return [cx-a.x/a.z*f,cy+a.y/a.z*f];};
    g.strokeStyle=G;g.fillStyle=G;g.lineWidth=1.6*Math.max(1,s);g.shadowColor='rgba(20,255,90,.55)';g.shadowBlur=5;g.lineJoin='round';const font=(k,w2=600)=>{g.font=`${w2} ${Math.round(k*s)}px "B612 Mono","DejaVu Sans Mono",Menlo,Consolas,monospace`;};
    const T=(t,x,y,al='left')=>{g.textAlign=al;g.textBaseline='middle';g.lineWidth=3;g.strokeStyle='rgba(0,22,8,.55)';g.shadowBlur=0;g.strokeText(t,x,y);g.shadowBlur=5;g.strokeStyle=G;g.lineWidth=1.6*Math.max(1,s);g.fillText(t,x,y);};
    const L=(...p)=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.stroke();};
    // pilot aids that are not part of the real HUD come first, in white and red
    g.save();
    if(S.assist&&S.aimDir&&!S.look){const m=pr(S.aimDir,1);if(m){g.shadowBlur=0;g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1.6;g.beginPath();g.arc(m[0],m[1],9*s,0,7);g.stroke();g.beginPath();g.arc(m[0],m[1],1.5,0,7);g.stroke();}}
    const tag=(p,col,t1,t2,sz=9)=>{g.shadowBlur=0;g.strokeStyle=g.fillStyle=col;g.lineWidth=1.4;L4(g,p[0],p[1],sz*s);font(11);g.textAlign='center';g.textBaseline='middle';if(t1)g.fillText(t1,p[0],p[1]-sz*s-9*s);if(t2)g.fillText(t2,p[0],p[1]+sz*s+9*s);};
    for(const o of W.planes){if(o===P||!o.alive)continue;const d=o.pos.distanceTo(P.pos),m=pr(o.pos);if(!m||d>30000||(o.team==='red'&&!o.seen))continue;if(o.team==='blue'){if(d<16000)tag(m,'rgba(120,190,255,.85)',o.name,'',6);}else if(o!==S.tgt)tag(m,'rgba(255,120,95,.9)','',(d/1000).toFixed(1)+' km',7);}
    if(WPN[S.wpn].gnd)for(const o of W.gnd){if(!o.alive||o.team!=='red'||o===S.tgt)continue;const d=o.pos.distanceTo(P.pos);if(d>14000)continue;const m=pr(o.pos);if(m)tag(m,'rgba(255,150,95,.8)','','',4);}
    for(const m of W.msl)if(m.tgt===P){const p=pr(m.pos),t=tti(m,P);if(p)tag(p,'#ff4b36','MISSILE',t<60?t.toFixed(1)+' s':'',10);}
    if(S.way){const m=pr(S.way.pos);if(m){g.shadowBlur=0;g.strokeStyle=g.fillStyle='rgba(255,214,110,.95)';g.lineWidth=1.8;const k=8*s;g.beginPath();g.moveTo(m[0],m[1]-k);g.lineTo(m[0]+k,m[1]);g.lineTo(m[0],m[1]+k);g.lineTo(m[0]-k,m[1]);g.closePath();g.stroke();font(11);g.textAlign='center';g.fillText(`${S.way.name}, ${(S.way.pos.distanceTo(P.pos)/1000).toFixed(0)} km`,m[0],m[1]-16*s);}
      else edge(g,a,w,h,'rgba(255,214,110,.95)',s);}
    g.restore();
    const V=P.vel.length(),bore=pr(P.fwd,1);const HW=Math.min(w*.34,235*s),HH=Math.min(h*.31,215*s);
    const hx=bore&&!S.look?clamp(bore[0],cx-60,cx+60):cx,hy=(bore&&!S.look?clamp(bore[1],cy-90*s,cy+50*s):cy)+38*s;
    if(!S.look){
      // boresight cross
      if(bore){L(bore[0]-9*s,bore[1],bore[0]-3*s,bore[1]);L(bore[0]+3*s,bore[1],bore[0]+9*s,bore[1]);L(bore[0],bore[1]-9*s,bore[0],bore[1]-3*s);L(bore[0],bore[1]+3*s,bore[0],bore[1]+9*s);}
      // pitch ladder, truly lined up with the world
      g.save();g.beginPath();g.rect(hx-HW*.62,hy-HH,HW*1.24,HH*2.05);g.clip();
      const vh=q.copy(V>5?P.vel:P.fwd).normalize().clone(),hz=Math.atan2(vh.x,-vh.z);
      const cp=Math.asin(clamp(P.fwd.y,-1,1))/D;for(let p=-90;p<=90;p+=5){if(Math.abs(p-cp)>24)continue;const at=(dh)=>{const e=p*D,z=hz+dh*D/Math.max(.2,Math.cos(e));return pr(b.set(Math.sin(z)*Math.cos(e),Math.sin(e),-Math.cos(z)*Math.cos(e)),1);};
        const k=p===0?9:3.6,i=p===0?1.5:1.3,l1=at(-k),l2=at(-i),r1=at(i),r2=at(k);if(!l1||!r2||!l2||!r1)continue;g.setLineDash(p<0?[7*s,5*s]:[]);L(...l1,...l2);L(...r1,...r2);g.setLineDash([]);
        if(p){const ux=(l2[1]-r1[1]),uy=(r1[0]-l2[0]),n=Math.hypot(ux,uy)||1,sg=(p>0?1:-1)*7*s;L(...l1,l1[0]+ux/n*sg,l1[1]+uy/n*sg);L(...r2,r2[0]+ux/n*sg,r2[1]+uy/n*sg);font(11);g.save();g.translate(...r2);g.rotate(Math.atan2(r2[1]-r1[1],r2[0]-r1[0]));T(String(Math.abs(p)),6*s,0);g.restore();}}
      g.restore();
      // flight path marker: where the jet is really going
      const fp=V>25?pr(vh,1):null;if(fp){const k=7*s;g.beginPath();g.arc(...fp,k,0,7);g.stroke();L(fp[0]-k,fp[1],fp[0]-k*2.3,fp[1]);L(fp[0]+k,fp[1],fp[0]+k*2.3,fp[1]);L(fp[0],fp[1]-k,fp[0],fp[1]-k*1.9);
        if(P.gearCmd){const e=clamp((P.alpha/D-13)/4,-1,1)*18*s;L(fp[0]-k*2.6,fp[1]-13*s+e,fp[0]-k*3.3,fp[1]-13*s+e,fp[0]-k*3.3,fp[1]+13*s+e,fp[0]-k*2.6,fp[1]+13*s+e);}}
    }
    // speed and altitude tapes
    const kias=V*Math.sqrt(atm(P.pos.y).rho/1.225)*KT,alt=P.pos.y*FT,TH=HH*.78,ty=hy-6*s;const tape=(x,v,st,ppu,sd,lab)=>{g.save();g.beginPath();g.rect(x-70*s,ty-TH,140*s,TH*2);g.clip();font(11);for(let k=Math.floor((v-TH/ppu)/st)*st;k<=v+TH/ppu;k+=st){if(k<0)continue;const y=ty+(v-k)*ppu,M=Math.round(k/st)%5===0;L(x,y,x+sd*(M?10:6)*s,y);if(M&&Math.abs(y-ty)>13*s)T(lab(k),x+sd*14*s,y,sd>0?'left':'right');}g.restore();};
    const xl=hx-HW*.80,xr=hx+HW*.80;tape(xl,kias,10,1.5*s,-1,k=>String(k/10|0));tape(xr,alt,100,.105*s,1,k=>(k/1000).toFixed(1));
    font(15);const box=(x,t,sd)=>{const ww=58*s,x0=sd<0?x-ww-8*s:x+8*s;g.save();g.shadowBlur=0;g.fillStyle='rgba(0,20,6,.45)';g.fillRect(x0,ty-10*s,ww,20*s);g.restore();g.strokeRect(x0,ty-10*s,ww,20*s);L(x,ty,sd<0?x-8*s:x+8*s,ty);T(t,sd<0?x-12*s:x+ww+4*s,ty,'right');};box(xl,String(Math.round(kias)),-1);box(xr,Math.round(alt/10)*10+'',1);
    font(12);T('C',xl+5*s,ty-14*s);T(P.nz.toFixed(1)+' G',xl-8*s,hy-HH-4*s,'right');
    const agl=(P.agl||0)*FT;if(agl<5000)T('R '+Math.max(0,Math.round(agl/10)*10),xr+70*s,ty+TH+14*s,'right');
    let y=hy+HH*.80;font(12);T('ARM',xl-62*s,y);T(P.mach.toFixed(2),xl-62*s,y+15*s);T((S.maxG||1).toFixed(1),xl-62*s,y+30*s);const wn=WPN[S.wpn].n;T(S.wpn==='gun'?'GUN '+(P.wp.gun|0):wn+' '+(P.wp[S.wpn]||0),xl-62*s,y+45*s);
    // heading tape
    const hd=hdgOf(P.fwd),yy=hy+HH*1.12;g.save();g.beginPath();g.rect(hx-HW*.46,yy-16*s,HW*.92,46*s);g.clip();font(11);for(let k=Math.floor((hd-20)/5)*5;k<hd+20;k+=5){const x=hx+(k-hd)*6.6*s,M=k%10===0;L(x,yy,x,yy+(M?9:5)*s);if(M)T(String(((k+360)%360)/10|0).padStart(2,'0'),x,yy+17*s,'center');}g.restore();L(hx-5*s,yy-8*s,hx,yy-1,hx+5*s,yy-8*s);
    // weapon symbology
    const w0=WPN[S.wpn],t=S.tgt&&S.tgt.alive?S.tgt:null;
    if(t){const m=pr(t.pos),d=t.pos.distanceTo(P.pos),cl=-q.subVectors(t.pos,P.pos).normalize().dot(b.subVectors(t.vel||b.set(0,0,0),P.vel));
      if(m&&m[0]>8&&m[0]<w-8&&m[1]>8&&m[1]<h-8){const k=clamp(9*f/d,12*s,44*s);g.strokeRect(m[0]-k,m[1]-k,k*2,k*2);font(11);T(`${t.name}  ${d<18520?(d/1000).toFixed(1)+' km':(d/1000).toFixed(0)+' km'}`,m[0],m[1]+k+11*s,'center');if(S.lock>=1){g.beginPath();g.moveTo(m[0],m[1]-k-6*s);g.lineTo(m[0]-6*s,m[1]-k-15*s);g.lineTo(m[0]+6*s,m[1]-k-15*s);g.closePath();g.fill();}}
      else{pr(t.pos);edge(g,a,w,h,G,s);}
      if(w0.rmax&&!S.look){ // launch zone scale
        const x=xr-26*s,y0=ty+TH*.8,y1=ty-TH*.8,Y=v=>y0+(y1-y0)*clamp(v/(w0.rmax*1.3),0,1);L(x,y0,x,y1);const asp=t.kind==='plane'?clamp(.55+cl/1500,.35,1):1,R=w0.rmax*asp;L(x-7*s,Y(R),x+7*s,Y(R));L(x-7*s,Y(w0.rmin),x+7*s,Y(w0.rmin));L(x-7*s,Y(R*.6),x,Y(R*.6));const yc=Y(d);L(x-3*s,yc,x-11*s,yc-5*s,x-11*s,yc+5*s,x-3*s,yc);font(10);T(Math.round(cl*KT)+'',x-15*s,yc,'right');
        if(bore){const rad=(S.wpn==='aim9'?92:S.wpn==='aim120'?74:52)*s;g.setLineDash(S.lock>=1?[]:[8*s,7*s]);g.beginPath();g.arc(bore[0],bore[1],rad,0,7);g.stroke();g.setLineDash([]);}
        if(S.lock>=1&&d<R*.85&&d>w0.rmin&&(performance.now()/160|0)%3){font(17);T('SHOOT',hx,hy+HH*.52,'center');}}}
    if(!S.look){
      if(S.wpn==='gun'&&P.agl>15){const o=t&&t.kind==='plane'&&t.pos.distanceTo(P.pos)<2600?t:null;let p;if(o){lead(P,o,b);p=pr(b);}else{b.copy(P.pos).addScaledVector(P.fwd,900);b.y-=3.7;p=bore;}if(p){g.beginPath();g.arc(...p,20*s,0,7);g.stroke();g.beginPath();g.arc(...p,1.8,0,7);g.fill();if(o){const d=o.pos.distanceTo(P.pos);g.lineWidth=3*s;g.beginPath();g.arc(...p,20*s,-Math.PI/2,-Math.PI/2+6.283*clamp(d/1800,0,1));g.stroke();g.lineWidth=1.6;}}}
      if(w0.bomb){const tt=ccip(P,W,b);if(tt>0){let p=pr(b);const fpv=pr(q.copy(P.vel).normalize(),1);if(p&&fpv){const off=p[1]>h*.86;if(off){const k=(h*.84-fpv[1])/(p[1]-fpv[1]);p=[fpv[0]+(p[0]-fpv[0])*k,h*.84];g.setLineDash([5,5]);}L(...fpv,...p);g.setLineDash([]);g.beginPath();g.arc(...p,11*s,0,7);g.stroke();if(!off){g.beginPath();g.arc(...p,2,0,7);g.fill();}else{font(11);T('DIVE',p[0]+16*s,p[1]);}S.impact=S.impact||new V3();S.impact.copy(b);}}}
    }
    if(S.pull){g.lineWidth=5*s;L(cx-90*s,cy-90*s,cx+90*s,cy+90*s);L(cx+90*s,cy-90*s,cx-90*s,cy+90*s);}
    g.shadowBlur=0;
  }
}
function L4(g,x,y,k){g.beginPath();for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){g.moveTo(x+i*k,y+j*k*.45);g.lineTo(x+i*k,y+j*k);g.lineTo(x+i*k*.45,y+j*k);}g.stroke();}
function edge(g,v,w,h,col,s){const an=Math.atan2(-v.y,v.x),R=Math.min(w,h)*.40,x=w/2+Math.cos(an)*R,y=h/2+Math.sin(an)*R;g.save();g.translate(x,y);g.rotate(an);g.fillStyle=col;g.beginPath();g.moveTo(13*s,0);g.lineTo(-6*s,-8*s);g.lineTo(-2*s,0);g.lineTo(-6*s,8*s);g.closePath();g.fill();g.restore();}
// ---- multi-function displays ----
const setup=(c)=>{const g=c.getContext('2d'),n=c.width;g.setTransform(1,0,0,1,0,0);g.fillStyle='#04090a';g.fillRect(0,0,n,n);g.font=`600 ${n*.052|0}px Menlo,Consolas,monospace`;g.textBaseline='middle';return [g,n];};
export function radar(c,S,W,rng){const [g,n]=setup(c),P=S.P,x0=n/2,y0=n*.9,sc=n*.8/rng;g.strokeStyle='#1c5a36';g.lineWidth=1.5;for(let i=1;i<=3;i++){g.beginPath();g.arc(x0,y0,n*.8*i/3,-Math.PI/2-1.05,-Math.PI/2+1.05);g.stroke();}for(const k of [-1.05,1.05]){g.beginPath();g.moveTo(x0,y0);g.lineTo(x0+Math.sin(k)*n*.8,y0-Math.cos(k)*n*.8);g.stroke();}
  const sw=Math.sin(W.t*2.2)*1.05;g.strokeStyle='#3fe07f';g.globalAlpha=.5;g.beginPath();g.moveTo(x0,y0);g.lineTo(x0+Math.sin(sw)*n*.8,y0-Math.cos(sw)*n*.8);g.stroke();g.globalAlpha=1;
  const hd=Math.atan2(P.fwd.x,-P.fwd.z);const pt=o=>{const dx=o.pos.x-P.pos.x,dz=o.pos.z-P.pos.z,d=Math.hypot(dx,dz);let an=Math.atan2(dx,-dz)-hd;an=Math.atan2(Math.sin(an),Math.cos(an));return [d,an,x0+Math.sin(an)*d*sc,y0-Math.cos(an)*d*sc];};
  const gm=WPN[S.wpn].gnd&&S.wpn!=='gun';for(const o of gm?W.gnd:W.planes){if(!o.alive||o===P||(o.team==='red'&&o.kind==='plane'&&!o.seen))continue;const [d,an,x,y]=pt(o);if(d>rng||Math.abs(an)>1.05)continue;g.fillStyle=g.strokeStyle=o.team==='blue'?'#58a8ff':'#ffb14a';if(o.kind==='plane'){g.fillRect(x-4,y-4,8,8);const v=Math.atan2(o.vel.x,-o.vel.z)-hd;g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.sin(v)*16,y-Math.cos(v)*16);g.stroke();}else g.fillRect(x-3,y-3,6,6);if(o===S.tgt){g.strokeStyle='#eaffee';g.lineWidth=2;g.beginPath();g.arc(x,y,11,0,7);g.stroke();}}
  g.fillStyle='#6dff8e';g.textAlign='left';g.fillText(gm?'GMT':'CRM',n*.04,n*.05);g.textAlign='right';g.fillText((rng/1000)+' km',n*.96,n*.05);}
export function rwr(c,S,W){const [g,n]=setup(c),P=S.P,x0=n/2,R=n*.42;g.strokeStyle='#1c5a36';g.lineWidth=1.5;for(const k of [1,.6,.2]){g.beginPath();g.arc(x0,x0,R*k,0,7);g.stroke();}const hd=Math.atan2(P.fwd.x,-P.fwd.z);g.textAlign='center';
  const put=(o,t,near,hot)=>{const an=Math.atan2(o.pos.x-P.pos.x,-(o.pos.z-P.pos.z))-hd,r=R*(near?.38:.76),x=x0+Math.sin(an)*r,y=x0-Math.cos(an)*r;const bl=(performance.now()/140|0)%2;g.fillStyle=g.strokeStyle=hot?(bl?'#ff5238':'#ffd0c0'):'#6dff8e';g.fillText(t,x,y);if(near){g.lineWidth=2;g.beginPath();g.arc(x,y,n*.055,0,7);g.stroke();}};
  for(const o of W.planes)if(o.alive&&o.team==='red'&&o.ai&&o.ai.tgt===P){const d=o.pos.distanceTo(P.pos);if(d<38000)put(o,'29',d<15000,false);}
  for(const o of W.gnd)if(o.alive&&o.team==='red'){const d=o.pos.distanceTo(P.pos);if(o.type==='radar'&&d<42000)put(o,'11',o.track===P,W.msl.some(m=>m.site===o&&m.tgt===P));if(o.type==='aaa'&&d<9000)put(o,'A',o.track===P,false);}
  for(const m of W.msl)if(m.tgt===P)put(m,'M',tti(m,P)<8,true);
  g.fillStyle='#6dff8e';g.fillRect(x0-1.5,x0-7,3,14);g.fillRect(x0-7,x0-1,14,2);g.textAlign='left';g.fillText('RWR',n*.04,n*.05);g.fillText('FL '+P.flares,n*.04,n*.95);g.textAlign='right';g.fillText('CH '+P.chaff,n*.96,n*.95);}
