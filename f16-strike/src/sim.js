// Flight physics, weapons, sensors and AI. No graphics in here, so it can be tested in Node.
import { Vector3 as V3, Quaternion as Q } from 'three';
export const G=9.81, clamp=(x,a,b)=>x<a?a:x>b?b:x, rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a), DEG=Math.PI/180;
export const atm=h=>{const T=Math.max(216.65,288.15-.0065*Math.max(0,h)),r=T/288.15;return {rho:h<11000?1.225*Math.pow(r,4.256):.3639*Math.exp(-(h-11000)/6342),a:340.3*Math.sqrt(r)};};
const UP=new V3(0,1,0),t1=new V3(),t2=new V3(),t3=new V3(),t4=new V3(),t5=new V3(),tq=new Q();

// The real runway: threshold positions in game metres (x east, z south, origin at map centre)
export const RWY={ax:-4048,az:11435,bx:-1610,bz:11785,y:24,len:2463,w:46};
RWY.dir=new V3(RWY.bx-RWY.ax,0,RWY.bz-RWY.az).normalize(); RWY.side=new V3(-RWY.dir.z,0,RWY.dir.x);
export const rwyLocal=(x,z)=>{const dx=x-RWY.ax,dz=z-RWY.az;return [dx*RWY.dir.x+dz*RWY.dir.z,dx*RWY.side.x+dz*RWY.side.z];};

export const TYPES={
  f16:{name:'F-16',S:27.87,empty:9100,fuel:3200,CD0:.0185,K:.125,CLa:3.5,aMax:25.5*DEG,g:9,dry:71000,ab:122000,roll:5.0,gearH:1.95,ab_ff:6.6,ff:.95},
  mig:{name:'MiG-29',S:38,empty:11500,fuel:3500,CD0:.0215,K:.135,CLa:3.4,aMax:26*DEG,g:8.5,dry:96000,ab:158000,roll:4.2,gearH:2,ab_ff:9,ff:1.6},
};
export const WPN={
  gun:{n:'GUN',name:'M61 20 mm gun',air:1,gnd:1},
  aim9:{n:'9X',name:'AIM-9X, heat-seeking',air:1,seek:'ir',boost:5,acc:150,k:.000075,g:45,life:26,prox:9,dmg:105,fov:60,rmax:9000,rmin:500,m:85},
  aim120:{n:'120C',name:'AIM-120C, radar-guided',air:1,seek:'rad',boost:8,acc:125,k:.00005,g:32,life:60,prox:11,dmg:120,fov:55,rmax:34000,rmin:1200,m:152},
  agm88:{n:'HARM',name:'AGM-88 HARM, homes on radar',gnd:1,emit:1,seek:'gnd',boost:10,acc:75,k:.00005,g:14,life:90,prox:7,dmg:160,blast:22,fov:60,rmax:40000,rmin:2500,m:355},
  agm65:{n:'AGM65',name:'AGM-65 Maverick, guided',gnd:1,seek:'gnd',boost:4,acc:62,k:.0001,g:16,life:60,prox:3,dmg:260,blast:12,fov:24,rmax:14000,rmin:900,m:300},
  mk82:{n:'GBU54',name:'GBU-54 laser-guided bombs, put the dot near a target',gnd:1,bomb:1,dmg:260,blast:40,zone:170,m:240},
};
const RED={
  r73:{name:'R-73',seek:'ir',boost:4,acc:155,k:.00009,g:32,life:20,prox:8,dmg:50,fov:45},
  r77:{name:'R-77',seek:'rad',boost:7,acc:115,k:.00006,g:24,life:45,prox:10,dmg:58,fov:50},
  sam:{name:'SA-11',seek:'cmd',boost:13,acc:72,k:.00004,g:20,life:42,prox:16,dmg:62,fov:180},
};
export const LOADS={
  strike:{name:'Strike',desc:'2 AIM-120, 2 AIM-9X, 2 HARM, 6 guided bombs',w:{aim120:2,aim9:2,agm88:2,mk82:6}},
  cas:{name:'Tank killer',desc:'2 AIM-120, 2 AIM-9X, 6 Maverick, 6 guided bombs',w:{aim120:2,aim9:2,agm65:6,mk82:6}},
  air:{name:'Air superiority',desc:'6 AIM-120, 2 AIM-9X',w:{aim120:6,aim9:2}},
};
let ID=1;

export class Plane{
  constructor(type,team,name){Object.assign(this,{id:ID++,kind:'plane',type,team,name,sp:TYPES[type],pos:new V3(),vel:new V3(),q:new Q(),w:new V3(),hp:100,fuel:TYPES[type].fuel,tank:0,thr:.7,rpm:.7,ab:0,alpha:0,beta:0,nz:1,mach:0,gear:0,gearCmd:0,brake:0,ground:false,alive:true,wreck:false,storeM:0,storeD:0,flares:60,chaff:60,cmd:{nz:1,roll:0,yaw:0},wp:{},fireT:0,gunHeat:0,shots:[]});
    this.fwd=new V3(0,0,-1);this.up=new V3(0,1,0);this.right=new V3(1,0,0);this.acc=new V3();}
  axes(){this.fwd.set(0,0,-1).applyQuaternion(this.q);this.up.set(0,1,0).applyQuaternion(this.q);this.right.set(1,0,0).applyQuaternion(this.q);}
  place(x,y,z,hdg,spd){this.pos.set(x,y,z);this.q.setFromAxisAngle(UP,-hdg);this.axes();this.vel.copy(this.fwd).multiplyScalar(spd);this.w.set(0,0,0);this.V=spd;this.alpha=0;this.nz=1;this.agl=1e4;this.mach=spd/330;return this;}
  get mass(){return this.sp.empty+this.fuel+this.tank+this.storeM;}
  step(dt,W){
    const s=this.sp,{rho,a}=atm(this.pos.y),V=Math.max(1,this.vel.length()),m=this.mass; this.axes();
    const vb=t1.copy(this.vel).applyQuaternion(tq.copy(this.q).conjugate()); this.alpha=Math.atan2(-vb.y,-vb.z);this.beta=Math.atan2(vb.x,Math.abs(vb.z)+1);
    this.mach=V/a;this.V=V;const M=this.mach,qb=.5*rho*V*V;this.qb=qb;
    // engine: spools with lag; above 80% throttle the afterburner lights
    this.rpm+=clamp(this.thr-this.rpm,-dt*.28,dt*.24);const mil=clamp(this.rpm/.8,0,1),abT=clamp((this.rpm-.8)/.2,0,1);this.ab=this.fuel>0?abT:0;const rr=rho/1.225;
    let T=this.fuel>0?(s.dry*(.05+.95*mil*mil)*Math.pow(rr,.72)*(1-.12*M+.1*M*M)+(s.ab-s.dry)*abT*Math.pow(rr,.68)*(1+.38*Math.min(M,1.7))):0;if(this.hp<45)T*=.62;this.T=T;
    const burn=(.12+s.ff*mil*Math.pow(rr,.7)+(s.ab_ff-s.ff)*abT*Math.pow(rr,.7))*dt;if(this.tank>0)this.tank=Math.max(0,this.tank-burn);else this.fuel=Math.max(0,this.fuel-burn);
    // aerodynamics
    const al=this.alpha,am=s.aMax;let CL=s.CLa*clamp(al,-am,am);if(Math.abs(al)>am)CL*=Math.max(.25,1-(Math.abs(al)-am)*2.2);
    const Mw=M<.86?0:M<1.08?.027*(M-.86)/.22:.027-.009*Math.min(1,(M-1.08)/.8);
    const CD=s.CD0+Mw+this.storeD+s.K*CL*CL*(1+.5*Math.max(0,M-.9))+(Math.abs(al)>am?.5*(Math.abs(al)-am)*2:0)+this.brake*.055+this.gear*.028+(this.hp<60?.008:0);
    const L=qb*s.S*CL,D=qb*s.S*CD,vh=t2.copy(this.vel).divideScalar(V),ld=t3.crossVectors(this.right,vh).normalize();
    const A=this.acc.copy(vh).multiplyScalar(-D/m).addScaledVector(ld,L/m).addScaledVector(this.fwd,T/m).addScaledVector(this.right,-qb*s.S*1.1*clamp(this.beta,-.4,.4)/m);
    this.nz=A.dot(this.up)/G+(this.ground?1:0);A.y-=G;
    if(this.wreck){this.w.lerp(t4.set(.25,.12,this.spin||1.8),dt*.8);}
    else{
      // fly-by-wire: commands G and roll rate, limits angle of attack and load
      const c=this.cmd,gl=s.g*(this.hp<45?.7:1),nz=clamp(c.nz,-3,gl),ac=clamp(nz*m*G/(Math.max(qb,300)*s.S*s.CLa),-10*DEG,am);
      const gd=(L/m-G*ld.y+T/m*Math.sin(al))/V;
      const wx=clamp(gd+4.2*(ac-al),-.8,1.15),au=clamp(qb/9000,.12,1),rr2=clamp(c.roll,-1,1)*s.roll*au*(1-.62*clamp(Math.abs(al)/am,0,1));
      const wy=G*this.right.y/V-2.6*this.beta-(c.yaw||0)*.22*au; // turn with gravity's side pull, null sideslip, rudder
      const roll=rr2;t4.set(wx,wy-roll*Math.sin(al),-roll*Math.cos(al));
      this.w.x+=(t4.x-this.w.x)*Math.min(1,dt*9);this.w.y+=(t4.y-this.w.y)*Math.min(1,dt*7);this.w.z+=(t4.z-this.w.z)*Math.min(1,dt*8);
    }
    if(this.ground)this.w.set(0,0,0);const wl=this.w.length();if(wl>1e-6)this.q.multiply(tq.setFromAxisAngle(t4.copy(this.w).divideScalar(wl),wl*dt)).normalize();
    this.gear+=clamp(this.gearCmd-this.gear,-dt/3.5,dt/3.5);
    this.vel.addScaledVector(A,dt);this.pos.addScaledVector(this.vel,dt);
    // ground
    const gh=W.ground(this.pos.x,this.pos.z),h=this.pos.y-gh;this.agl=h;const gy=s.gearH;
    if(h<gy+.05||this.ground){
      const [rl,rw]=rwyLocal(this.pos.x,this.pos.z),onR=rl>-250&&rl<RWY.len+250&&Math.abs(rw)<130;
      if(this.wreck||this.gear<.95||!onR||(!this.ground&&(this.vel.y<-7.5||Math.abs(this.right.y)>.3||this.fwd.y<-.09))){if(h<(this.gear>.95?gy:1)||this.wreck){if(h<gy)W.crash(this);}return;}
      if(!this.ground&&h<gy){this.ground=true;W.emit('touch',{p:this,vs:-this.vel.y});}
      if(this.ground){
        const lift=L/m+T/m*this.fwd.y;if(lift>G*1.02&&this.vel.y>.05&&h>gy+.02){this.ground=false;return;}
        if(h<=gy){this.pos.y=gh+gy;if(this.vel.y<0)this.vel.y=0;}
        else if(this.vel.y<=0||h>gy+3){if(h>gy+.6)this.ground=false;}
        // wheels: rolling and braking friction, sideways grip, nosewheel steering
        this.axes();const f=t4.copy(this.fwd).setY(0).normalize(),sp=this.vel.dot(f),side=t5.set(-f.z,0,f.x),ss=this.vel.dot(side),N=clamp(1-L/m/G,0,1);
        const fr=(this.wbrake?.42:.018)*G*N*dt;const nsp=sp>0?Math.max(0,sp-fr):Math.min(0,sp+fr);const vy=this.vel.y;
        const steer=-(this.cmd.yaw||0)*clamp(12/Math.max(12,Math.abs(sp)),.06,1)*.7*clamp(Math.abs(sp)/3,0,1);
        this.vel.copy(f).multiplyScalar(nsp).addScaledVector(side,ss*Math.exp(-6*dt));this.vel.y=vy;
        const pit=Math.asin(clamp(this.fwd.y,-1,1)),want=c2p(this,qb,m),np=clamp(pit+clamp(want-pit,-.12*dt,.14*dt),0,13*DEG),hd=Math.atan2(f.x,-f.z)-steer*dt;
        this.q.setFromAxisAngle(UP,-hd).multiply(tq.setFromAxisAngle(t4.set(1,0,0),np));this.w.set(0,0,0);this.axes();
      }
    }
  }
}
// on the ground, pulling back lifts the nose once there is enough airflow
const c2p=(p,qb,m)=>p.cmd.nz>1.15&&qb>2100?clamp((p.cmd.nz-1)*.09,0,.21):0;

// Turn "fly toward this direction" into bank and pull, like a pilot does
export function steer(p,aim,gl=9,gain=1.5){
  const V=Math.max(60,p.vel.length()),vh=t1.copy(p.vel).normalize(),d=clamp(aim.dot(vh),-1,1),th=Math.acos(d);
  const e=t2.copy(aim).addScaledVector(vh,-d);if(e.lengthSq()<1e-8)e.set(0,0,0);else e.normalize();
  const om=Math.min(th*gain,gl*G/V*1.15),L=e.multiplyScalar(V*om);L.y+=G;L.addScaledVector(vh,-L.dot(vh));
  const lx=L.dot(p.right),ly=L.dot(p.up);let re=Math.atan2(lx,ly),nz=L.length()/G;
  if(th<.26&&ly<0&&Math.abs(lx)<-ly*2.2){re=clamp(lx/G*.4,-.4,.4);nz=Math.max(ly/G,-1.6);}
  else{if(nz<.22)re=0;nz*=Math.max(0,Math.cos(re));}
  p.cmd.roll=clamp(re*.75+p.w.z*.04,-1,1);p.cmd.nz=clamp(nz,-2,gl);p.cmd.yaw=0;return th;
}

// automatic ground collision avoidance: height left over if a full recovery started now
export function groundMargin(p,W){const V=p.vel.length(),tr=Math.acos(clamp(p.up.y,-1,1))/2.6+.4,r=V*V/(G*6),hv=Math.hypot(p.vel.x,p.vel.z)||1;let y=p.pos.y,x=p.pos.x,z=p.pos.z,g=Math.asin(clamp(p.vel.y/V,-1,1)),m=y-W.ground(x,z);const ux=p.vel.x/hv,uz=p.vel.z/hv;
  for(let t=0;t<9;t+=.3){if(t>tr)g=Math.min(.75,g+V/r*.3);y+=V*Math.sin(g)*.3;x+=ux*V*Math.cos(g)*.3;z+=uz*V*Math.cos(g)*.3;m=Math.min(m,y-W.ground(x,z));if(g>.7&&m<y-W.ground(x,z)-600)break;}return m;}
export class Missile{
  constructor(spec,from,pos,vel,dir,tgt,team){Object.assign(this,{id:ID++,kind:'msl',sp:spec,from,team,pos:pos.clone(),vel:vel.clone(),dir:dir.clone(),tgt,t:0,alive:true,lost:0,los:0,mind:1e9});}
  step(dt,W){
    const s=this.sp;this.t+=dt;const V=Math.max(1,this.vel.length()),{rho}=atm(this.pos.y),vh=t1.copy(this.vel).divideScalar(V);
    const burn=this.t>.25&&this.t<s.boost;this.burn=burn;let a=(burn?s.acc:0)-s.k*rho*V*V*1.15;
    const lat=t2.set(0,0,0),T=this.tgt;
    if(T&&this.t>.45){
      if((!T.alive&&T.kind!=='pt')||T.ground){this.tgt=null;}
      else{
        const r=t3.subVectors(T.pos,this.pos),R=r.length(),tv=T.vel||t5.set(0,0,0),vr=t4.subVectors(tv,this.vel),rh=r.dot(this.vel)/R/V;
        if(T.kind==='plane'||T.kind==='flare'){
          if(R<s.prox||(R<s.prox*3.2&&R>this.mind)){W.detonate(this,R);return;}this.mind=Math.min(this.mind,R);
          if(rh<Math.cos(Math.min(170,s.fov*1.35)*DEG)&&this.t>1.5){this.lost+=dt;}
          this.los-=dt;if(this.los<=0){this.los=.3;this.blind=s.seek!=='ir'&&T.kind==='plane'&&!W.los(s.seek==='cmd'&&this.site?this.site.pos:this.pos,T.pos)||(this.site&&!this.site.alive);}
          this.lost=this.blind?this.lost+dt:Math.max(0,this.lost-dt*.5);if(this.lost>1.6)this.tgt=null;
        }
        if(this.tgt){
          if(s.seek==='gnd'){ // fly an arc onto the target
            const h=Math.hypot(r.x,r.z),aimy=T.pos.y+(h>2500?Math.min(h*.16,1400):0);r.y=aimy-this.pos.y;r.normalize();lat.copy(r).addScaledVector(vh,-r.dot(vh)).multiplyScalar(V*2.2);
          }else{const om=t5.crossVectors(r,vr).divideScalar(R*R),Vc=Math.max(150,-r.dot(vr)/R);lat.crossVectors(om,vh).multiplyScalar(4*Vc);}
          lat.y+=G;lat.addScaledVector(vh,-lat.dot(vh));
        }
      }
    }
    const gm=s.g*G*clamp(rho*V*V/(this.t<s.boost?52000:62000),.12,1),ll=lat.length();if(ll>gm)lat.multiplyScalar(gm/ll);
    a-=Math.min(ll,gm)*.028; // turning costs energy
    this.vel.addScaledVector(vh,a*dt).addScaledVector(lat,dt);this.vel.y-=G*dt;this.pos.addScaledVector(this.vel,dt);this.dir.copy(this.vel).normalize();
    if(s.seek==='gnd'&&T&&this.tgt&&this.pos.distanceTo(T.pos)<Math.max(s.prox,V*dt*1.1)){W.detonate(this,2);return;}
    if(this.pos.y<W.ground(this.pos.x,this.pos.z)){W.detonate(this,99);return;}
    if(this.t>s.life||(this.t>s.boost+2&&V<170)){this.alive=false;W.emit('fizzle',this);}
  }
}

export class World{
  constructor(ground,emit=()=>{}){Object.assign(this,{ground,emit,t:0,planes:[],msl:[],gnd:[],bul:[],bombs:[],flares:[],waves:0,nextWave:0});}
  los(a,b){const d=t5.subVectors(b,a),n=clamp(d.length()/350|0,3,48);const ax=a.x,ay=a.y,az=a.z,dx=d.x,dy=d.y,dz=d.z;for(let i=1;i<n;i++){const k=i/n;if(this.ground(ax+dx*k,az+dz*k)>ay+dy*k+4)return false;}return true;}
  crash(p){if(p.dead)return;p.dead=true;p.alive=false;p.removed=true;this.emit('crash',{p});if(!p.wreck)this.emit('kill',{v:p,by:p.lastHit&&this.t-p.lastHitT<25?p.lastHit:null,how:'crash'});}
  hurt(o,d,by,how){if(!o.alive)return;if(o.player)d*=this.soft||1;o.hp-=d;o.lastHit=by;o.lastHitT=this.t;this.emit('hit',{o,d,by,how});
    if(o.hp<=0){o.alive=false;if(o.kind==='plane'){o.wreck=true;o.spin=rnd(-2.6,2.6);o.thr=0;}else o.dead=true;this.emit('kill',{v:o,by,how});}}
  detonate(m,R){m.alive=false;const s=m.sp;this.emit('boom',{pos:m.pos.clone(),size:s.blast?1.6:1,ground:R===99||!!s.blast,m});
    if(m.tgt&&m.tgt.kind==='plane'&&R<s.prox*3.3)this.hurt(m.tgt,s.dmg*clamp(1.25-R/(s.prox*3),.12,1)*rnd(.85,1.1),m.from,s.name);
    if(s.blast)this.blast(m.pos,s.blast,s.dmg,m.from,s.name);}
  blast(p,r,d,by,how){for(const g of this.gnd)if(g.alive){const x=g.pos.distanceTo(p);if(x<r)this.hurt(g,d*Math.pow(1-x/r,1.1)*(g.type==='tank'?.8:1.4),by,how);}
    for(const a of this.planes)if(a.alive){const x=a.pos.distanceTo(p);if(x<r*1.5)this.hurt(a,55*(1-x/(r*1.5)),by,how);}}
  gun(p,dt,spread=.0022){if(!(p.wp.gun>0))return false;p.gunAcc=(p.gunAcc||0)+dt*50;while(p.gunAcc>1&&p.wp.gun>0){p.gunAcc--;p.wp.gun-=2;
      const d=t1.copy(p.gunDir||p.fwd).addScaledVector(p.right,rnd(-spread,spread)).addScaledVector(p.up,rnd(-spread,spread)).normalize();
      this.bul.push({pos:p.pos.clone().addScaledVector(p.fwd,7).addScaledVector(p.right,-.9),vel:p.vel.clone().addScaledVector(d,1035),t:0,from:p,team:p.team,dmg:13,tr:(p.trN=(p.trN||0)+1)%3===0});}return true;}
  bullets(dt){
    for(const b of this.bul){b.t+=dt;const o=b.pos,ox=o.x,oy=o.y,oz=o.z;const v=b.vel.length();b.vel.multiplyScalar(1-dt*.00042*v);b.vel.y-=G*dt;o.addScaledVector(b.vel,dt);
      const dx=o.x-ox,dy=o.y-oy,dz=o.z-oz,L2=dx*dx+dy*dy+dz*dz;
      for(const p of this.planes){if(!p.alive||p.team===b.team)continue;const rx=p.pos.x-p.vel.x*dt-ox,ry=p.pos.y-p.vel.y*dt-oy,rz=p.pos.z-p.vel.z*dt-oz;if(rx*rx+ry*ry+rz*rz>9e4)continue;
        const ex=dx-p.vel.x*dt,ey=dy-p.vel.y*dt,ez=dz-p.vel.z*dt,e2=ex*ex+ey*ey+ez*ez,k=clamp((rx*ex+ry*ey+rz*ez)/e2,0,1),q=Math.hypot(rx-ex*k,ry-ey*k,rz-ez*k);
        if(q<(b.aaa?5:7)){b.t=99;this.emit('spark',{pos:p.pos.clone()});this.hurt(p,b.dmg*rnd(.7,1.3),b.from,'gun');break;}}
      if(b.t<9&&o.y<this.ground(o.x,o.z)){b.t=99;if(b.dmg>6||Math.random()<.2)this.emit('dirt',{pos:o.clone(),aaa:b.aaa});if(b.team==='blue')for(const g of this.gnd)if(g.alive&&g.team!==b.team&&g.pos.distanceToSquared(o)<64)this.hurt(g,g.type==='tank'?5:16,b.from,'gun');}
    }this.bul=this.bul.filter(b=>b.t<(b.life||2.6));}
  fire(p,w,tgt){const s=WPN[w];if(!(p.wp[w]>0))return null;p.wp[w]--;p.side=-(p.side||1);const pos=p.pos.clone().addScaledVector(p.right,p.side*(w==='mk82'?1.9:w==='agm88'||w==='agm65'?3:4.4)).addScaledVector(p.up,-1);
    if(s.bomb){const b={pos,vel:p.vel.clone().addScaledVector(p.up,-3),from:p,t:0,sp:s,alive:true,dir:p.fwd.clone()};this.bombs.push(b);this.emit('drop',b);
      const im=new V3();if(ccip(p,this,im)>0){let best=null,bd=s.zone||150;for(const g of this.gnd)if(g.alive&&g.team!==p.team&&!this.bombs.some(o=>o.tgt===g)){const d=g.pos.distanceTo(im)*(g===tgt?.5:1);if(d<bd){bd=d;best=g;}}b.tgt=best;}return b;}
    const m=new Missile(s,p,pos,p.vel,p.fwd,tgt,p.team);this.msl.push(m);this.emit('launch',m);return m;}
  counter(p){if(p.flares<=0||this.t-(p.cmT||-9)<.22)return;p.cmT=this.t;p.flares--;p.chaff--;const f={kind:'flare',alive:true,pos:p.pos.clone().addScaledVector(p.up,-1.2),vel:p.vel.clone().multiplyScalar(.82).addScaledVector(p.up,-22).addScaledVector(p.right,rnd(-14,14)),t:0};this.flares.push(f);this.emit('flare',f);
    for(const m of this.msl)if(m.alive&&m.tgt===p){const d=m.pos.distanceTo(p.pos);if(d>5200)continue;const asp=Math.abs(t1.subVectors(p.pos,m.pos).normalize().dot(t2.copy(p.vel).normalize()));
      const c=m.sp.seek==='ir'?.13*(1-.35*p.ab):.045+.13*(1-asp);if(Math.random()<c*(m.from&&m.from.player?.45:1)){m.tgt=m.sp.seek==='ir'?f:null;this.emit('spoof',{m,p});}}}
  step(dt){
    this.t+=dt;
    for(const p of this.planes){if(p.removed)continue;if(p.ai&&p.alive)think(p,dt,this);p.step(dt,this);if(p.wreck&&p.alive===false&&!p.removed&&this.t-(p.lastHitT||0)>25)this.crash(p);}
    for(const m of this.msl)if(m.alive)m.step(dt,this);this.msl=this.msl.filter(m=>m.alive);
    for(const f of this.flares){f.t+=dt;f.vel.multiplyScalar(1-dt*.9);f.vel.y-=G*dt*.7;f.pos.addScaledVector(f.vel,dt);if(f.t>4.5)f.alive=false;}this.flares=this.flares.filter(f=>f.alive);
    for(const b of this.bombs){b.t+=dt;if(b.tgt&&b.t>.6){const im=b.im||(b.im=new V3());b.n=(b.n||0)-dt;if(b.n<=0){b.n=.25;b.tf=ccip(b,this,im,0);}
        const tf=Math.max(.35,b.tf-(.25-b.n)),g=b.tgt,ex=g.pos.x+g.vel.x*tf-im.x,ez=g.pos.z+g.vel.z*tf-im.z,e=Math.hypot(ex,ez),k=Math.min(16,2.4*e/(tf*tf)*1.2)/Math.max(e,.1);b.vel.x+=ex*k*dt;b.vel.z+=ez*k*dt;}fallStep(b,dt);if(b.pos.y<this.ground(b.pos.x,b.pos.z)){b.alive=false;this.emit('boom',{pos:b.pos.clone(),size:2.6,ground:true,bomb:true});this.blast(b.pos,b.sp.blast,b.sp.dmg,b.from,'Mk 82');}}this.bombs=this.bombs.filter(b=>b.alive);
    this.bullets(dt);for(const g of this.gnd)if(g.alive)groundThink(g,dt,this);
  }
  foes(team){return this.planes.filter(p=>p.alive&&p.team!==team);}
}
const fallStep=(b,dt)=>{const v=b.vel.length(),{rho}=atm(b.pos.y);b.vel.multiplyScalar(1-dt*.000085*rho*v);b.vel.y-=G*dt;b.pos.addScaledVector(b.vel,dt);b.dir&&b.dir.copy(b.vel).normalize();};
// where a bomb released now would land
export function ccip(p,W,out,kick=3){const b={pos:p.pos.clone(),vel:p.vel.clone()};if(kick)b.vel.addScaledVector(p.up,-kick);for(let i=0;i<500;i++){fallStep(b,.08);if(b.pos.y<=W.ground(b.pos.x,b.pos.z)){out.copy(b.pos);return i*.08;}}return -1;}
export const tti=(m,p)=>{const r=t1.subVectors(p.pos,m.pos),R=r.length(),c=-r.dot(t2.subVectors(p.vel,m.vel))/R;return c>30?R/c:99;};
// lead point for a gun shot
export function lead(p,t,out){let T=0;for(let i=0;i<4;i++){out.copy(t.pos).addScaledVector(t.vel,T).addScaledVector(p.vel,-T);T=out.distanceTo(p.pos)/960;}out.y+=.5*G*T*T;if(t.acc)out.addScaledVector(t.acc,.5*T*T*.8);return T;}

function think(p,dt,W){
  const A=p.ai;A.t=(A.t||0)-dt;const aim=A.aim||(A.aim=p.fwd.clone()),gl=A.g||7;p.thr=.9;
  if(p.ground){return;}
  if(A.t<=0){A.t=.25+rnd(.12);
    // choose a target: nearest, but do not let everyone gang up on the player
    let best=null,bd=(A.see||42000);for(const f of W.foes(p.team)){if(f.ground||Math.hypot(f.pos.x,f.pos.z)>37000)continue;let d=f.pos.distanceTo(p.pos);if(f.player&&W.planes.filter(o=>o!==p&&o.ai&&o.ai.tgt===f&&o.alive).length>=2)d*=2.4;if(A.tgt===f)d*=.75;if(d<bd){bd=d;best=f;}}
    if(A.hold&&W.t<A.hold)best=bd<9000?best:null;A.tgt=best;
    A.thr=null;let bt=11;for(const m of W.msl)if(m.tgt===p){const q=tti(m,p);if(m.seen===undefined&&q<(p.team==='red'?4.5+(A.skill||.6)*6:11))m.seen=p.team==='blue'||rnd()<.45+(A.skill||.6)*.6;if(m.seen&&q<bt){bt=q;A.thr=m;}}
  }
  const T=A.tgt&&A.tgt.alive?A.tgt:null;let gain=1.5;A.gun=false;
  if(A.thr&&A.thr.alive&&A.thr.tgt===p){ // defend: put the missile on the beam, dive a little, dump flares
    t3.subVectors(p.pos,A.thr.pos).normalize();t4.crossVectors(t3,UP).normalize();if(t4.dot(p.vel)<0)t4.negate();aim.copy(t4);aim.y=p.pos.y-W.ground(p.pos.x,p.pos.z)>1200?-.35:.03;aim.normalize();gain=2.4;p.thr=.95;
    A.cm=(A.cm||0)-dt;if(A.cm<=0&&tti(A.thr,p)<6){W.counter(p);A.cm=rnd(.35,.9)/(A.skill||.6);}
  }else if(T){
    const d=T.pos.distanceTo(p.pos);t3.subVectors(T.pos,p.pos).normalize();const off=Math.acos(clamp(t3.dot(p.fwd),-1,1));
    A.cool=(A.cool||0)-dt;
    if(d<1400){lead(p,T,aim);aim.sub(p.pos).normalize();gain=2.2;
      if(off<.35&&d<1000){const la=t4.copy(aim),e=Math.acos(clamp(la.dot(p.fwd),-1,1));A.gun=e<.03;if(A.gun){p.gunDir=(p.gunDir||new V3()).copy(p.fwd);W.gun(p,dt,.011-.006*(A.skill||.6));}}
    }else{const k=clamp(d/900,0,9);aim.copy(T.pos).addScaledVector(T.vel,Math.min(k,d>8000?8:2.2)).sub(p.pos).normalize();gain=1.7;}
    if(d>6000)p.thr=.86;else p.thr=1;if(p.V>330&&d<5000)p.thr=.6;
    if(A.cool<=0&&W.t>(A.hold||0)&&(!T.player||W.t>(W.grace||0))){const red=p.team==='red';
      if(d>900&&d<5200&&off<.5&&(p.wp.ir||0)>0){p.wp.ir--;shootAI(p,red?RED.r73:WPN.aim9,T,W);A.cool=rnd(13,22);}
      else if(d>5200&&d<(red?17000:20000)&&off<.6&&(p.wp.ra||0)>0&&W.los(p.pos,T.pos)){p.wp.ra--;shootAI(p,red?RED.r77:WPN.aim120,T,W);A.cool=rnd(22,36);}}
  }else{const c=A.cap||(A.cap=p.pos.clone());const an=W.t*.018+p.id;t3.set(c.x+Math.cos(an)*6000,c.y,c.z+Math.sin(an)*6000);if(A.lead&&A.lead.alive){t3.copy(A.lead.pos).addScaledVector(A.lead.right,A.off||300).addScaledVector(A.lead.vel,3);p.thr=clamp(.72+(t3.distanceTo(p.pos)-A.lead.vel.length()*3)*.0006,.4,1);}else p.thr=.74;aim.subVectors(t3,p.pos).normalize();gain=.9;}
  // energy and terrain sense
  if(p.V<150&&!A.gun){aim.y=Math.min(aim.y,-.05);p.thr=1;aim.normalize();}
  let low=1e9;for(const s of [1.5,4,7]){const x=p.pos.x+p.vel.x*s,z=p.pos.z+p.vel.z*s;low=Math.min(low,p.pos.y+p.vel.y*s-W.ground(x,z));}
  if(low<320){aim.y=Math.max(aim.y,clamp((420-low)/420,.12,1.6));if(p.right.y>.9||p.up.y<0)gain=3;aim.normalize();gain=3;}
  if(p.pos.y>9500)aim.y=Math.min(aim.y,-.05);
  const R=Math.hypot(p.pos.x,p.pos.z);if(R>36000&&!(A.thr&&A.thr.alive)){aim.set(-p.pos.x,0,-p.pos.z).normalize();}
  steer(p,aim,Math.min(gl,low<320?9:gl),gain);
}
function shootAI(p,s,T,W){const m=new Missile(s,p,p.pos.clone().addScaledVector(p.right,rnd()<.5?3:-3).addScaledVector(p.up,-1),p.vel,p.fwd,T,p.team);W.msl.push(m);W.emit('launch',m);}

export class Unit{constructor(type,team,x,z,W,o={}){Object.assign(this,{id:ID++,kind:'gnd',type,team,alive:true,hp:type==='tank'?100:60,pos:new V3(x,W.ground(x,z)+1.2,z),vel:new V3(),hdg:rnd(6.28),cool:rnd(4,9)},o);this.name={tank:'T-72 tank',truck:'Supply truck',radar:'SAM radar',tel:'SAM launcher',aaa:'AA gun'}[type];}}
function groundThink(g,dt,W){
  if(g.path){const q=g.path[0];if(q){const dx=q[0]-g.pos.x,dz=q[1]-g.pos.z,d=Math.hypot(dx,dz);if(d<30)g.path.shift();else{g.hdg=Math.atan2(dx,-dz);const s=g.spd||8;g.vel.set(dx/d*s,0,dz/d*s);g.pos.x+=g.vel.x*dt;g.pos.z+=g.vel.z*dt;g.pos.y=W.ground(g.pos.x,g.pos.z)+1.2;}}else g.vel.set(0,0,0);}
  if(g.type==='radar'){g.chk=(g.chk||0)-dt;if(g.chk<=0){g.chk=.5;let b=null,bd=g.range||21000;for(const f of W.foes(g.team)){const d=f.pos.distanceTo(g.pos);if(d<bd&&!f.ground&&f.agl>45&&W.los(t4.copy(g.pos).setY(g.pos.y+14).clone(),f.pos)){bd=d;b=f;}}
      if(b!==g.track){g.track=b;g.lockT=0;}else if(b)g.lockT+=.5;}
    g.cool-=dt;const act=W.msl.filter(m=>m.site===g).length;
    if(g.track&&g.lockT>7&&g.cool<=0&&act<2&&W.t>(W.grace||0)){const l=W.gnd.filter(u=>u.site===g&&u.alive&&u.ammo>0);if(l.length){const L=l[rnd(l.length)|0];L.ammo--;const dir=t4.subVectors(g.track.pos,L.pos).normalize().clone();dir.y=Math.max(.5,dir.y);dir.normalize();const m=new Missile(RED.sam,L,L.pos.clone().setY(L.pos.y+4),dir.clone().multiplyScalar(45),dir,g.track,g.team);m.site=g;W.msl.push(m);W.emit('launch',m);g.cool=rnd(14,20);}}}
  if(g.type==='aaa'){g.chk=(g.chk||0)-dt;if(g.chk<=0){g.chk=.4;g.track=null;let bd=3600;for(const f of W.foes(g.team)){const d=f.pos.distanceTo(g.pos);if(d<bd&&!f.ground){bd=d;g.track=f;}}if(g.track&&!g.burst&&rnd()<.35)g.burst=rnd(.7,1.6);}
    if(g.burst>0){g.burst-=dt;if(g.burst<=0)g.burst=0;const f=g.track;if(f){g.acc=(g.acc||0)+dt*22;while(g.acc>1){g.acc--;const d=f.pos.distanceTo(g.pos),T=d/850;const dir=t4.copy(f.pos).addScaledVector(f.vel,T).sub(g.pos);dir.y+=.5*G*T*T;dir.normalize();dir.x+=rnd(-.023,.023);dir.y+=rnd(-.023,.023);dir.z+=rnd(-.023,.023);W.bul.push({pos:g.pos.clone().setY(g.pos.y+2),vel:dir.clone().multiplyScalar(930),t:0,from:g,team:g.team,dmg:4.5,tr:true,aaa:1,life:4.5});}if(!g.snd||W.t-g.snd>.3){g.snd=W.t;W.emit('aaa',g);}}}}
}

// The scenario
export function setup(W,mode,load){
  const P=new Plane('f16','blue','Viper 1');P.player=true;W.planes.push(P);W.player=P;arm(P,load);
  if(mode==='runway'){const h=Math.atan2(RWY.dir.x,-RWY.dir.z);P.place(RWY.ax+RWY.dir.x*90,RWY.y+1.95,RWY.az+RWY.dir.z*90,h,0);P.ground=true;P.gear=P.gearCmd=1;P.thr=0;P.rpm=.05;}
  else{P.place(3000,3600,9800,-Math.PI/2,235);P.thr=.76;P.rpm=.76;}
  const ally=(n,x,y,z,o)=>{const a=new Plane('f16','blue',n).place(x,y,z,-Math.PI/2,235);a.wp={gun:500,ir:2,ra:3};a.ai={skill:.75,g:7.5,...o};a.storeM=600;a.storeD=.003;W.planes.push(a);return a;};
  if(mode==='runway'){ally('Viper 2',3000,3500,12500,{cap:new V3(-3000,3500,9000)});}else ally('Viper 2',3240,3600,9950,{lead:P,off:260,hold:0});
  ally('Cobra 1',-9000,5200,16000,{cap:new V3(-11000,5200,14000)});ally('Cobra 2',-8700,5200,16500,{cap:new V3(-11000,5400,15500)});
  W.grace=mode==='runway'?120:35;
  bandits(W,-36000,4800,2000,2,mode==='runway'?70:0);bandits(W,-34000,6200,16000,2,mode==='runway'?140:75);
  // SAM battery in the hills west of the volcano
  const site=[-17500,-2500];const r=new Unit('radar','red',site[0],site[1],W,{range:21000});W.gnd.push(r);W.radar=r;
  for(let i=0;i<3;i++){const a=i*2.1+.4;W.gnd.push(new Unit('tel','red',site[0]+Math.cos(a)*170,site[1]+Math.sin(a)*170,W,{site:r,ammo:4}));}
  for(const [x,z] of [[-17900,-1900],[-17100,-3000]])W.gnd.push(new Unit('aaa','red',x,z,W));
  // armoured column on the plain, heading for the air base
  const path=[[-19500,8700],[-15500,9700],[-11800,10600],[-8600,11000]];
  for(let i=0;i<10;i++){const back=i*62;W.gnd.push(new Unit(i%5===4?'truck':'tank','red',-20800-back,8450-back*.12,W,{path:path.map(p=>[p[0],p[1]]),spd:7.5,col:1,hdg:Math.PI/2}));}
  for(const [x,z] of [[-20300,8000],[-21400,9000]])W.gnd.push(new Unit('aaa','red',x,z,W,{path:path.map(p=>[p[0]-200,p[1]-260]),spd:7}));
  for(let i=0;i<6;i++)W.gnd.push(new Unit('tank','blue',-8600+rnd(-150,150),10300+i*190,W,{hdg:-Math.PI/2}));
  return P;
}
export function arm(P,load){const w=LOADS[load].w;P.wp={gun:510,...w};P.load=load;P.flares=60;P.chaff=60;P.tank=1100;P.fuel=P.sp.fuel;P.hp=100;stores(P);}
export function stores(P){let m=0;for(const k in P.wp)if(WPN[k]&&WPN[k].m)m+=WPN[k].m*P.wp[k];P.storeM=m;P.storeD=.0016+m*1.9e-6;}
export function bandits(W,x,y,z,n,delay=0){W.waves++;const out=[];for(let i=0;i<n;i++){const b=new Plane('mig','red','Bandit').place(x-i*250,y+i*60,z+i*400,Math.PI/2,240);b.wp={gun:150,ir:2,ra:2};b.ai={skill:.42+rnd(.2),g:6.8,hold:W.t+delay,cap:new V3(-30000,y,z*.6+3000)};b.wave=W.waves;b.storeM=500;b.storeD=.003;W.planes.push(b);out.push(b);}return out;}
