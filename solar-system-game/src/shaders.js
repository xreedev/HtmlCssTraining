export const NOISE = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
// fbm that fades out octaves smaller than a pixel (fw = pixel footprint), result about -1..1
float fbm(vec3 p,int n,float fw){float a=.5,s=0.,f=1.;p+=17.3;
 for(int i=0;i<n;i++){float k=1.-smoothstep(.35,.9,f*fw);if(k<=0.)break;s+=a*k*(vn(p)*2.-1.);p=p.yzx*2.03+vec3(3.1,7.7,1.3);f*=2.03;a*=.5;}return s;}
float ridge(vec3 p,int n,float fw){float a=.5,s=0.,f=1.;p+=9.1;
 for(int i=0;i<n;i++){float k=1.-smoothstep(.35,.9,f*fw);if(k<=0.)break;float v=1.-abs(vn(p)*2.-1.);s+=a*k*v*v;p=p.yzx*2.1+5.2;f*=2.1;a*=.5;}return s;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
`;
const RINGFN = /* glsl */`
float ringA(float r){
#ifdef RING_SATURN
 float n=vn(vec3(r*60.,1.,1.))*.5+vn(vec3(r*210.,2.,1.))*.3+vn(vec3(r*17.,3.,1.))*.2;
 float a=0.;
 a+=smoothstep(1.235,1.27,r)*(1.-smoothstep(1.5,1.53,r))*(.12+.2*n);
 a+=smoothstep(1.51,1.55,r)*(1.-smoothstep(1.94,1.955,r))*(.62+.5*n);
 a+=smoothstep(2.02,2.035,r)*(1.-smoothstep(2.26,2.275,r))*(.42+.4*n);
 a*=1.-.9*smoothstep(.006,.002,abs(r-2.214));
 a+=.05*step(1.955,r)*step(r,2.03);
 return clamp(a,0.,1.);
#else
 float a=0.;
 a+=.7*smoothstep(.012,.004,abs(r-2.0));a+=.3*smoothstep(.006,.002,abs(r-1.9));a+=.25*smoothstep(.006,.002,abs(r-1.79));
 a+=.25*smoothstep(.006,.002,abs(r-1.68));a+=.2*smoothstep(.005,.002,abs(r-1.64));
 return a*.6;
#endif
}`;

export const planetVert = /* glsl */`
varying vec3 vP;varying vec2 vUv2;
void main(){vP=position;vUv2=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

// Everything is computed in the planet's own unit-sphere space.
export const planetFrag = /* glsl */`
precision highp float;
varying vec3 vP;varying vec2 vUv2;
uniform vec3 uSun,uCam;uniform float uTime,uCrater;uniform vec3 uC0,uC1,uC2,uAtm;uniform float uAtmK;
uniform vec4 uOcc[4];uniform sampler2D uMap,uClouds,uLights,uSpec;
${NOISE}
#ifdef HAS_RING
${RINGFN}
#endif
// 2x2x2 crater cells: returns height
float craters(vec3 p,float f,float fw,float dens){
 float k=1.-smoothstep(.12,.35,f*fw);if(k<=0.)return 0.;
 p*=f;vec3 b=floor(p-.5);float h=0.;
 for(int i=0;i<8;i++){vec3 c=b+vec3(i&1,(i>>1)&1,(i>>2)&1);vec3 r=h33(c+f);
  if(r.x*1.0>dens)continue;
  vec3 o=c+.5+(r-.5)*.5;float R=.14+.28*r.y*r.z;float t=length(p-o)/R;
  float ag=.35+.65*r.x/dens;h+=ag*(R*(t<1.?(t*t-1.)*.42:0.)+R*.13*exp(-pow((t-1.04)*3.6,2.)));}
 return h/f*k;}
void main(){
 vec3 P=normalize(vP),N=P;float fw=length(fwidth(vP));
 vec3 V=normalize(uCam-vP);vec3 col=vec3(.5);float h=0.,bump=0.,spec=0.,wrap=0.,night=0.;vec3 glow=vec3(0.);
#if T_SUN
 float t=uTime*.03;
 float g=fbm(P*9.+t,6,fw*9.);float g2=ridge(P*26.+vec3(t*2.,0.,g*2.),5,fw*26.);
 float sp=smoothstep(.34,.55,fbm(P*3.2+vec3(0.,t*.2,4.),3,fw*3.));
 float mu=max(dot(N,V),0.);
 float e=.72+.55*g+.42*g2;e*=mix(.42,1.08,pow(mu,.55));e*=1.-.72*sp;
 col=mix(vec3(.75,.12,.005),vec3(1.9,.72,.12),smoothstep(.1,.75,e));
 col=mix(col,vec3(3.2,2.3,1.1),smoothstep(.65,1.35,e));
 float far=smoothstep(2.6,9.,length(uCam));
 col=mix(col*.5,vec3(1.,.93,.82)*(.55+.45*mu)*14.,far);gl_FragColor=vec4(col,1.);return;
#elif T_ROCK
 float n=fbm(P*2.3,9,fw*2.3);float m=fbm(P*7.+4.,7,fw*7.);
 h=craters(P,2.2,fw,.55*uCrater)+craters(P+3.,5.,fw,.6*uCrater)+craters(P+5.,12.,fw,.7*uCrater)+craters(P+1.,31.,fw,.75*uCrater)+craters(P+2.,90.,fw,.8*uCrater);
 float tone=.5+n*.75+m*.3+h*4.;
 col=mix(lin(uC0),lin(uC1),smoothstep(.1,.55,tone));col=mix(col,lin(uC2),smoothstep(.55,1.,tone));
 h+=m*.006+fbm(P*40.,6,fw*40.)*.0018;bump=1.;
#ifdef SPOTS
 col+=1.1*smoothstep(.07,.02,length(P-normalize(vec3(.75,.35,-.55)))+.03*m);
#endif
#elif T_MOON
 vec3 tx=lin(texture2D(uMap,vUv2).rgb);float m=fbm(P*22.,7,fw*22.);
 h=dot(tx,vec3(.33))*.007+craters(P,20.,fw,.4)*.6+craters(P+5.,55.,fw,.55)*.7+craters(P+2.,150.,fw,.7)*.8+m*.0012;
 col=tx*.95*(1.+m*.35);bump=1.;
#elif T_EARTH
 vec3 tx=lin(texture2D(uMap,vUv2).rgb);float sea=texture2D(uSpec,vUv2).r;
 float n=fbm(P*36.,7,fw*36.);
 col=tx*1.9*(1.+n*.55*(1.-sea));col=mix(col,col*vec3(.75,.95,1.15),sea);
 h=(1.-sea)*(dot(tx,vec3(.33))*.01+n*.003);bump=1.;
 vec3 wq=vec3(fbm(P*9.+uTime*.004,4,fw*9.),fbm(P*9.+7.,4,fw*9.),0.);
 vec2 cu=vUv2+wq.xy*.004+vec2(uTime*.0004,0.);
 float cl=texture2D(uClouds,cu).r;float cn=fbm(P*28.+wq*1.5,7,fw*28.);
 cl=smoothstep(.1,.95,cl*(1.25+cn*1.)+cn*.17);
 vec3 T=normalize(vec3(-P.z,0.,P.x)+1e-5),Bt=cross(P,T);float cs=texture2D(uClouds,cu+vec2(-dot(uSun,T)*.0035,dot(uSun,Bt)*.006)).r;
 float wv=fbm(P*160.+uTime*.05,4,fw*160.);spec=sea*(1.-cl)*(1.+wv*.9);col*=1.-.45*smoothstep(.2,.8,cs)*(1.-cl);col=mix(col,vec3(.9),cl);h*=1.-cl;h+=cl*.0025;
 night=texture2D(uLights,vUv2).r*(1.-cl*.8);glow=vec3(1.,.62,.26)*pow(night,1.6)*1.6;
#elif T_MARS
 float n=fbm(P*1.9+vec3(2.,0.,5.),9,fw*1.9);float m=fbm(P*8.,8,fw*8.);
 float dk=smoothstep(.02,.32,fbm(P*1.5+vec3(7.,3.,1.),7,fw*1.5)+m*.12)*smoothstep(.9,.3,abs(P.y));
 col=mix(lin(vec3(.64,.42,.29)),lin(vec3(.82,.63,.47)),smoothstep(-.3,.35,n+m*.3));
 col=mix(col,lin(vec3(.36,.27,.23)),dk*.75);
 float lon=atan(P.z,P.x);float vy=P.y+.12+.025*sin(lon*5.)+m*.03;
 float can=smoothstep(.028,.004,abs(vy))*smoothstep(.75,.45,abs(lon-.6));
 col*=1.-.55*can;h=n*.02+m*.007+craters(P,7.,fw,.18)*.6+craters(P+4.,22.,fw,.35)*.8+craters(P+8.,70.,fw,.5)+fbm(P*50.,5,fw*50.)*.0015-can*.012;
 float cap=smoothstep(.0,.03,P.y-.94+m*.05)+smoothstep(.0,.03,-P.y-.965+m*.05);
 col=mix(col,vec3(.88,.9,.93),clamp(cap,0.,1.));bump=1.;
#elif T_IO
 float n=fbm(P*2.6,8,fw*2.6);float m=fbm(P*9.,7,fw*9.);
 col=mix(lin(vec3(.93,.83,.42)),lin(vec3(.96,.93,.74)),smoothstep(-.25,.3,n+m*.3));
 col=mix(col,lin(vec3(.78,.46,.2)),smoothstep(.1,.4,m+abs(P.y)*.35-.05));
 vec3 q=P*4.;vec3 b=floor(q-.5);
 for(int i=0;i<8;i++){vec3 c=b+vec3(i&1,(i>>1)&1,(i>>2)&1);vec3 r=h33(c+2.);if(r.z>.55)continue;
  float t=length(q-(c+.5+(r-.5)*.5))/(.1+.22*r.y)+m*.35;
  col=mix(col,lin(vec3(.72,.27,.12)),.65*exp(-pow((t-1.6)*2.6,2.)));
  float ca=smoothstep(.62,.4,t);col=mix(col,vec3(.03,.02,.02),ca);glow+=vec3(1.6,.4,.05)*smoothstep(.2,.05,t);h-=ca*.006;}
 h+=n*.008+m*.004;bump=1.;
#elif T_EUROPA
 float n=fbm(P*2.2,7,fw*2.2);vec3 w=P+.12*vec3(fbm(P*2.,4,fw*2.),fbm(P*2.+5.,4,fw*2.),fbm(P*2.+9.,4,fw*2.));
 float l=0.;float fr=2.3;
 for(int i=0;i<5;i++){float v=abs(vn(w*fr+float(i)*7.)*2.-1.);float wd=max(.03,fr*fw*1.5);l=max(l,smoothstep(wd,wd*.2,v)*min(1.,.03/wd)*(1.-float(i)*.13));fr*=1.75;w=w.yzx;}
 col=mix(lin(vec3(.80,.76,.70)),lin(vec3(.95,.95,.94)),smoothstep(-.25,.3,n));
#ifdef BRIGHT
 col=mix(col,vec3(.93,.96,1.),.75);col=mix(col,lin(vec3(.55,.74,.82)),l*.55);
 float st=smoothstep(.75,.9,-P.y);col=mix(col,lin(vec3(.25,.6,.72)),st*smoothstep(.12,.02,abs(fract(P.x*7.+n*.6)-.5)));
#else
 col=mix(col,lin(vec3(.52,.30,.20)),l*.8);col=mix(col,lin(vec3(.66,.5,.38)),.5*smoothstep(.05,.4,n));
#endif
 h=-l*.004+n*.004+fbm(P*30.,6,fw*30.)*.0018+craters(P,14.,fw,.12);bump=1.;spec=.15;
#elif T_TRITON
 float n=fbm(P*2.,8,fw*2.);float m=fbm(P*12.,7,fw*12.);float ct=ridge(P*13.,5,fw*13.);
 float s=smoothstep(-.1,.12,P.y+n*.35);
 col=mix(lin(vec3(.93,.83,.80)),lin(vec3(.60,.62,.62)),s);col*=1.+m*.4;
 float stk=smoothstep(.15,.45,fbm(P*vec3(5.,14.,5.)+3.,5,fw*14.));col*=1.-.45*stk*(1.-s);
 h=mix(m*.004,ct*.014,s)+fbm(P*50.,5,fw*50.)*.001;bump=1.;
#elif T_PLUTO
 float n=fbm(P*2.,9,fw*2.);float m=fbm(P*9.,7,fw*9.);
 col=mix(lin(vec3(.66,.52,.42)),lin(vec3(.86,.77,.66)),smoothstep(-.25,.25,n));
 col=mix(col,lin(vec3(.25,.13,.09)),smoothstep(.1,.28,n*.6+m*.2-abs(P.y+.18)*1.1+.28)*.9);
 vec3 c=normalize(vec3(.8,.12,.55));vec3 ux=normalize(cross(vec3(0,1,0),c)),uy=cross(c,ux);
 vec2 q=vec2(dot(P,ux),dot(P,uy))*2.1+m*.05;q.y-=.12;float ax=abs(q.x);
 float hr=q.x*q.x+pow(q.y*1.15-.62*sqrt(ax),2.)-.62;float in1=smoothstep(.04,-.04,hr)*step(0.,dot(P,c));
 col=mix(col,lin(vec3(.96,.92,.85)),in1);
 vec3 cq=P*24.;float cells=smoothstep(.12,.0,abs(vn(cq)-.5));col*=1.-.1*cells*in1;
 h=(1.-in1)*(m*.009+n*.01+craters(P,6.,fw,.4)+craters(P+3.,18.,fw,.5)+craters(P+9.,60.,fw,.5))-in1*.004*cells;bump=1.;
#elif T_VENUS
 vec3 q=P*vec3(1.6,3.4,1.6);q.xz+=P.y*P.y*2.2;float w=fbm(q+uTime*.004,6,fw*3.);
 float n=fbm(q*1.7+vec3(w*2.2,w*1.2,-w*2.),8,fw*6.);
 col=mix(lin(vec3(.84,.72,.50)),lin(vec3(.95,.89,.75)),smoothstep(-.35,.35,n+w*.3));wrap=.12;
#elif T_TITAN
 float n=fbm(P*vec3(2.,5.,2.),6,fw*5.);
 col=mix(lin(vec3(.80,.50,.17)),lin(vec3(.93,.68,.30)),.5+n*.8);col*=1.-.3*smoothstep(.5,1.,P.y);wrap=.15;
#elif T_JUPITER
 float la=asin(clamp(P.y,-1.,1.));float lo=atan(P.z,P.x);
 vec2 g=vec2((lo-.9)*cos(.38)/.24,(la+.38)/.125);float gr=length(g);
 vec3 sq=P;float inS=smoothstep(1.35,.6,gr);
 float ang=inS*(3.2-gr*2.);vec2 rg=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*g;
 float t=uTime*.004;
 float w1=fbm(P*vec3(7.,20.,7.)+vec3(t,0.,0.),6,fw*20.);float w2=fbm(P*vec3(18.,46.,18.)+w1*2.5+vec3(0.,0.,t*2.),7,fw*46.);
 float y=la+w1*.035+w2*.018;
 y+=.05*exp(-gr*gr*.5)*sign(g.y+.001)*(1.-inS);
 #define BAND(a,b) (smoothstep(a-.02,a+.02,y)*(1.-smoothstep(b-.02,b+.02,y)))
 float belt=BAND(.11,.31)*1.+BAND(-.34,-.13)*.92+BAND(.44,.52)*.6+BAND(-.62,-.52)*.55+BAND(.64,.7)*.45+BAND(-.02,.012)*.22;
 float s1=vn(vec3(3.,y*34.,1.)),s2=vn(vec3(7.,y*90.,2.));
 vec3 zone=mix(lin(vec3(.93,.87,.76)),lin(vec3(.84,.74,.60)),s1*.8);
 vec3 bl=mix(lin(vec3(.62,.40,.26)),lin(vec3(.78,.57,.39)),s2);
 col=mix(zone,bl,clamp(belt*(.8+w2*.7),0.,1.));
 col=mix(col,lin(vec3(.56,.52,.48)),smoothstep(.72,1.25,abs(la))*.8);col*=1.+w2*.42+w1*.18;
 float sw=fbm(vec3(rg*2.2,1.),6,fw*18.);
 vec3 red=mix(lin(vec3(.74,.32,.18)),lin(vec3(.88,.55,.38)),.5+sw);
 col=mix(col,lin(vec3(.93,.86,.76)),.7*smoothstep(1.5,1.1,gr)*smoothstep(.75,1.,gr));col=mix(col,red,smoothstep(1.02,.85,gr));
 wrap=.06;
#elif T_SATURN
 float w=fbm(P*vec3(5.,16.,5.),6,fw*16.);float y=P.y+w*.012;
 float s1=vn(vec3(1.,y*13.,1.)),s2=vn(vec3(2.,y*42.,1.)),s3=vn(vec3(2.,y*130.,4.));
 col=mix(lin(vec3(.80,.66,.44)),lin(vec3(.95,.86,.67)),s1*.65+s2*.25+s3*.1);
 float px=max(abs(P.x*.5+P.z*.866),abs(P.x))*1.;float pr=length(P.xz);
 col=mix(col,lin(vec3(.58,.60,.55)),smoothstep(.86,.98,abs(P.y))*.7);col*=1.+w*.12;wrap=.06;
#elif T_URANUS
 float s=vn(vec3(1.,P.y*7.,1.));float w=fbm(P*vec3(3.,12.,3.),5,fw*12.);
 col=mix(lin(vec3(.56,.80,.84)),lin(vec3(.74,.91,.92)),smoothstep(.1,.95,P.y*.6+.4+s*.15));col*=1.+w*.06;wrap=.08;
#elif T_NEPTUNE
 float la=asin(clamp(P.y,-1.,1.)),lo=atan(P.z,P.x);float w=fbm(P*vec3(4.,18.,4.),6,fw*18.);
 float s=vn(vec3(1.,(P.y+w*.03)*9.,1.));
 col=mix(lin(vec3(.42,.62,.80)),lin(vec3(.58,.77,.90)),s*.7+.15+w*.3);
 vec2 g=vec2((lo-.8)/.26,(la+.36)/.11);float gr=length(g)+w*.2;col=mix(col,lin(vec3(.30,.48,.68)),smoothstep(1.1,.6,gr)*.8);
 float ci=smoothstep(.34,.72,fbm(P*vec3(3.,34.,3.)+9.,6,fw*34.)+.15*smoothstep(.35,.1,abs(abs(la)-.5)));
 col=mix(col,vec3(.9,.95,1.),ci*.55);col=mix(col,vec3(.9,.95,1.),.6*smoothstep(.13,.0,abs(gr-1.25))*step(g.y,0.));wrap=.08;
#endif
 if(bump>0.){vec3 dx=dFdx(vP),dy=dFdy(vP);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);
  vec3 gd=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);float ad=max(abs(det),1e-14);vec3 gs=gd/ad;float gl=length(gs);gs*=min(1.,1.3/max(gl,1e-5));
  N=normalize(N-gs*1.25);}
 float gd0=dot(P,uSun);float nl=dot(N,uSun);
 float li=clamp((nl+wrap)/(1.+wrap),0.,1.)*smoothstep(-.06-wrap,.1,gd0);
// eclipses: other bodies block the Sun, with a soft penumbra
 for(int i=0;i<4;i++){vec4 o=uOcc[i];if(o.w<=0.)continue;vec3 d=o.xyz-P;float t=dot(d,uSun);if(t<=0.)continue;
  float q=length(d-uSun*t);float pen=o.w*.12+t*.02;li*=1.-.88*(1.-smoothstep(o.w-pen,o.w+pen,q));}
#ifdef HAS_RING
 {float t=-P.y/uSun.y;if(t>0.){float r=length((P+uSun*t).xz);li*=1.-.85*ringA(r);}}
#endif
 {vec3 c=col*(li*1.2+.010);
 vec3 H=normalize(uSun+V);
 c+=spec*vec3(1.,.9,.75)*(pow(max(dot(P,H),0.),420.)*.4+pow(max(dot(P,H),0.),30.)*.05)*smoothstep(0.,.2,gd0);
 float dk=smoothstep(.08,-.12,gd0);c+=glow*max(dk,.25*float(T_IO));
 float mu=max(dot(P,V),0.);
 if(uAtmK>0.){float rim=pow(1.-mu,3.2);float d=smoothstep(-.22,.35,gd0);
  c+=lin(uAtm)*.045*uAtmK*clamp(gd0,0.,1.);
  c=mix(c,lin(uAtm)*1.25*d,clamp(rim*.85*uAtmK,0.,.92));
  c+=vec3(1.,.42,.16)*.2*uAtmK*rim*smoothstep(-.2,0.,gd0)*smoothstep(.25,0.,gd0);}
 gl_FragColor=vec4(c*1.25,1.);}
}`;

// Halo outside the disc: brightness from how close the view ray passes to the planet
export const atmoFrag = /* glsl */`
precision highp float;varying vec3 vP;uniform vec3 uSun,uCam,uAtm;uniform float uAtmK,uH;
void main(){vec3 d=normalize(vP-uCam);float t=dot(-uCam,d);vec3 c=uCam+d*max(t,0.);float b=length(c);
 float x=clamp((b-1.)/uH,0.,1.);float a=exp(-x*4.5)*(1.-x);float s=dot(normalize(c),uSun);
 a*=smoothstep(-.3,.4,s);vec3 k=mix(vec3(1.,.5,.25),uAtm,smoothstep(-.25,.15,s));
 gl_FragColor=vec4(pow(k*min(a,1.),vec3(1.8))*uAtmK*1.1,1.);}`;

export const ringVert = /* glsl */`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const ringFrag = /* glsl */`
precision highp float;varying vec3 vP;uniform vec3 uSun,uCam;uniform float uR;
${NOISE}${RINGFN}
void main(){float r=length(vP.xz);float a=ringA(r);
 float b=dot(vP,uSun);float q=length(vP-uSun*b);float sh=b<0.?smoothstep(.985,1.015,q):1.;
 vec3 V=uCam-vP;float side=sign(V.y)*sign(uSun.y);float lit=side>0.?1.:.42;
 float dist=length(V)*uR;float gr=vn(vP*uR*1.6)*.6+vn(vP*uR*5.)*.4;a*=mix(mix(.35,1.3,gr),1.,smoothstep(8.,70.,dist));
 a*=smoothstep(1.,9.,dist)*.9+.1;
#ifdef RING_SATURN
 vec3 c=mix(vec3(.70,.60,.47),vec3(.93,.86,.74),smoothstep(1.35,1.8,r)*(.55+.45*vn(vec3(r*80.,5.,5.))));c=mix(c,vec3(.80,.77,.72),smoothstep(1.98,2.05,r));
#else
 vec3 c=vec3(.55,.58,.6);
#endif
 gl_FragColor=vec4(pow(c,vec3(2.2))*1.25*lit*(sh*.985+.015),clamp(a,0.,1.));}`;

export const skyFrag = /* glsl */`
precision highp float;varying vec3 vP;${NOISE}
void main(){vec3 d=normalize(vP);vec3 n=GAL_N;float b=dot(d,n);
 vec3 core=GAL_C;float cd=dot(d,core)*.5+.5;
 float w=fbm(d*3.,6,.002);float band=exp(-pow((b+w*.10)/mix(.13,.26,cd),2.));
 float dust=smoothstep(-.05,.42,fbm(d*5.+w,7,.002)+.32*exp(-pow((b+w*.08)/.05,2.)));
 float cl=.55+.9*fbm(d*8.+3.,7,.002);
 vec3 c=mix(vec3(.10,.12,.17),vec3(.30,.235,.18),cd*cd)*band*cl*(1.-.82*dust)*(.35+.9*cd);
 c+=vec3(.016,.018,.028);
 gl_FragColor=vec4(pow(max(c,0.),vec3(2.2)),1.);}`;

export const finalFrag = /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uT,uAsp;uniform vec3 uGlare;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 p=(vUv-.5)*vec2(uAsp,1.);
 // lens glare when the Sun is in view
 vec2 s=uGlare.xy*vec2(uAsp,1.)*.5;vec2 d=p-s;float r=length(d);float g=uGlare.z;
 if(g>0.){c+=vec3(1.,.86,.66)*g*(.035/(r+.09)+.0035/(r*r+.012));float a=atan(d.y,d.x);c+=vec3(1.,.9,.75)*g*.10*pow(abs(cos(a*3.+.4)),70.)/(1.+r*7.);
  vec2 q=p+s*.55;c+=vec3(.25,.5,.35)*g*.022*smoothstep(.085,.07,length(q));q=p+s*1.05;c+=vec3(.3,.3,.7)*g*.018*smoothstep(.15,.12,length(q));}
 c*=1.-.32*dot(p,p)/(uAsp*uAsp*.25+.25);
 c=aces(c*.62);c=pow(c,vec3(1./2.2));
 c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
 gl_FragColor=vec4(c,1.);}`;
