/* ---------- the ring ----------
   Every ring is drawn per pixel by one shader, at whatever size is asked for. The preview, the
   small previews, the tray and the saved file all come from this same code. */
const FRAG = `
precision highp float;
uniform float uMat, uMatB, uWipe, uShape, uT, uRot, uPh, uPx;
uniform sampler2D uCamo;
const float PI = 3.14159265, TAU = 6.2831853;

float h1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2  h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*ns(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return r; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }

/* Distance to the outer edge: negative inside. Same three outlines as the 2D paths in app.js. */
float sd(vec2 p){
  if(uShape<.5) return length(p)-1.;
  if(uShape<1.5){ const float R=.10; const vec3 k=vec3(-.8660254,.5,.5773503); float r=.8660254-R; p=abs(p);
    p-=2.*min(dot(k.xy,p),0.)*k.xy; p-=vec2(clamp(p.x,-k.z*r,k.z*r),r); return length(p)*sign(p.y)-R; }
  const float Q=.16; vec2 q=abs(p)-(1.-Q); return length(max(q,0.))+min(max(q.x,q.y),0.)-Q;
}
/* How far round the outline a point is, 0 to 1, even along straight sides as well as curves. */
float along(vec2 p){
  float a=atan(p.y,p.x);
  if(uShape<.5) return fract(a/TAU);
  float n=uShape<1.5?6.:4., off=uShape<1.5?PI/6.:0., sec=TAU/n, b=a-off+sec*.5, k=floor(b/sec), u=b-k*sec-sec*.5;
  return fract((k+.5+.5*tan(u)/tan(sec*.5))/n);
}
vec3 voro(vec2 p, out vec2 id){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; id=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(i+g),r=g+o-f; float d=dot(r,r);
    if(d<a){b=a;a=d;id=i+g;}else if(d<b)b=d; } return vec3(sqrt(a),sqrt(b),sqrt(b)-sqrt(a)); }
vec3 light(){ return normalize(vec3(-.55,-.75,.62)); }
float spec(vec3 n,float k){ vec3 h=normalize(light()+vec3(0,0,1)); return pow(max(dot(n,h),0.),k); }
float gap(float a,float b){ float d=abs(fract(a-b+.5)-.5); return d; }

/* p: position turned with the ring. s: 0-1 along the ring. v: 0 inner edge, 1 outer edge, below 0 over the picture.
   n: outward direction on screen. m: the same, turned with the ring. w: ring width. Returns colour and cover. */
vec4 wick(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5), N=max(8.,floor(per/(w*.60)));
  float x=clamp(v*2.-1.,-1.,1.), q=s*N+x*.62+.10*sin(x*3.), id=mod(floor(q),N), c=fract(q)*2.-1.;
  vec2 t=vec2(-n.y,n.x); float z=sqrt(max(0.,1.-x*x*.92))*(.45+.55*sqrt(max(0.,1.-c*c)));
  vec3 nn=normalize(vec3(n*x*.85+t*c*.62,z*.95+.12));
  float fib=.5+.5*sin((c*2.6+x*1.1)*9.+ns(vec2(q*3.,x*4.))*5.); fib=mix(fib,ns(vec2(c*9.+id*3.,x*2.5+id)),.45);
  float k=h1(id+3.); vec3 col=mix(vec3(.015,.27,.07),vec3(.03,.60,.17),k); col=mix(col,vec3(.13,.78,.32),step(.66,h1(id+9.)));
  float lam=max(dot(nn,light()),0.); col*=(.26+1.05*lam)*(.70+.42*fib); col+=vec3(.55,1.,.62)*spec(nn,18.)*.30;
  col*=smoothstep(1.,.80,abs(c))*.72+.28;
  float at=fract(.86+uPh), ds=(fract(at-s+.5)-.5)*per, dx=(v-.5)*w, r2=ds*ds+dx*dx, rr=sqrt(r2);
  float burn=smoothstep(0.,.02,ds)*exp(-ds*1.9); col=mix(col,col*.35+vec3(.45,1.,.22)*(.35+.65*fib)*.95,burn*.85);
  float core=exp(-r2/(w*w*.045)), halo=exp(-rr/(w*.55)); 
  vec3 hot=vec3(.55,1.,.30)*halo*1.5+vec3(1.,1.,.82)*core*2.2;
  float sp=0.; for(int i=0;i<9;i++){ float fi=float(i),a=h1(fi+1.)*TAU,ph=fract(uPh*3.+h1(fi+20.)),l=w*(.35+1.5*h1(fi+40.))*ph;
    vec2 o=vec2(ds+cos(a)*l,dx+sin(a)*l); sp+=(1.-ph)*exp(-dot(o,o)/(w*w*.0030)); }
  hot+=vec3(.9,1.,.55)*sp*1.6;
  if(v>=0.) return vec4(col+hot,1.);
  float a=clamp(max(max(hot.r,hot.g),hot.b),0.,1.); return vec4(hot/max(a,.001),a);
}
vec4 camo(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  if(v<0.) return vec4(0);
  vec3 col=texture2D(uCamo,p/2.9+.5).rgb; col*=1.12;
  float x=v*2.-1.; vec2 g=p*(3.4/w)*4.; float we=sin(g.x*TAU*.5)*sin(g.y*TAU*.5);
  float edge=smoothstep(.0,.07,v)*smoothstep(1.,.93,v);
  vec3 nn=normalize(vec3(n*pow(abs(x),3.)*sign(x)*1.1,.9)); col*=.45+.80*max(dot(nn,light()),0.);
  col*=1.+.10*we+.07*(ns(g*2.7)-.5); col*=.55+.45*edge;
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5), N=max(12.,floor(per/(w*.34)));
  for(int i=0;i<2;i++){ float vv=i==0?.155:.845, c=fract(s*N+float(i)*.5), dv=(v-vv)*w, dc=max(abs(c-.5)-.27,0.)*per/N, e=length(vec2(dv,dc)), r=w*.026;
    float sh=smoothstep(r*2.4,r*.6,length(vec2(dv-r*.5,dc))); col*=1.-.45*sh;
    col=mix(col,vec3(.80,.73,.50)*(.72+.45*clamp(1.-dv/r,0.,1.)),smoothstep(r*1.15,r*.75,e)); }
  return vec4(col,1.);
}
float flame(vec2 p,float k,float t){ vec2 q=p*k; q.y+=t; q+=.55*vec2(ns(q*1.3+3.),ns(q*1.3+9.)); return fbm(q); }
vec4 fire(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  float k=1.15/w, sp=3.2, a=flame(p,k,uPh*sp), b=flame(p+vec2(31.7,0.),k,(uPh-1.)*sp);
  float f=mix(a,b,smoothstep(0.,1.,uPh)); float cr=uPh*(1.-uPh)*4.; f=(f-.48)*(1.+.42*cr)+.48;
  float reach=.42+1.15*pow(max(m.y,0.),1.3);
  float base=v>=0.?mix(.74,.52,smoothstep(.35,1.,v)):.74-.92*(-v)/reach;
  float hh=base+(f-.48)*2.1; hh=clamp(hh,0.,1.35);
  vec3 col=vec3(1.25*smoothstep(.0,.55,hh),1.05*smoothstep(.36,1.05,hh),.85*smoothstep(.86,1.35,hh));
  col+=vec3(.16,.012,.0);
  if(v>=0.) return vec4(col,1.);
  float al=smoothstep(.22,.62,hh)*smoothstep(-2.0,-1.0,v); return vec4(col,al);
}
vec4 ice(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  vec2 id,id2; vec3 a=voro(p*(1.55/w)+4.,id), b=voro(p*(3.6/w)+17.,id2);
  vec2 r=h22(id)*2.-1., r2=h22(id2)*2.-1.; float x=clamp(v*2.-1.,-1.,1.);
  vec3 nn=normalize(vec3(n*x*.75+r*.60+r2*.24,.78)); float l=max(dot(nn,light()),0.);
  float dp=ns(p*(1.1/w)+8.); vec3 col=mix(vec3(.015,.20,.62),vec3(.06,.62,.98),clamp(l*1.15,0.,1.)); col=mix(col,vec3(.62,.95,1.),smoothstep(.62,1.,l)*.85);
  col=mix(col,col*.55,smoothstep(.55,.9,dp)*.5);
  col+=vec3(.80,.97,1.)*smoothstep(.075,.0,a.z)*.62+vec3(.7,.95,1.)*smoothstep(.05,.0,b.z)*.16;
  float tw=.5+.5*sin(TAU*(uPh*2.+h2(id2))); col+=vec3(1.)*pow(l,14.)*(.35+1.2*tw);
  col+=vec3(.75,.96,1.)*(smoothstep(.10,.0,v)+smoothstep(.93,1.,v))*.42;
  if(v>=0.) return vec4(col,1.);
  float u=-v; vec2 id3; vec3 c=voro(p*(2.7/w)+vec2(ns(p*6./w),ns(p*6./w+5.))*.7,id3); float g=fbm(p*(2.0/w)+2.);
  float reach=.35+1.25*smoothstep(.30,.72,g); float fr=smoothstep(reach,0.,u);
  float al=fr*fr*(.30+.85*smoothstep(.16,.0,c.z)); return vec4(mix(vec3(.55,.88,1.),vec3(1.),smoothstep(.2,.0,c.z)),clamp(al,0.,.94));
}
vec4 tang(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  float x=clamp((v-.13)/.87,0.,1.)*2.-1.; vec2 id; vec2 g=p*(5.2/w); vec3 a=voro(g,id);
  vec2 o=h22(id)+id-g; float pit=smoothstep(.42,.05,a.x);
  vec3 nn=normalize(vec3(n*x*.92-o*pit*1.0,sqrt(max(0.,1.-x*x*.88))+.10)); float l=max(dot(nn,light()),0.);
  float big=fbm(p*(.7/w)+3.);
  vec3 col=mix(vec3(.93,.27,.0),vec3(1.,.55,.03),clamp(l*.95+big*.45-.22,0.,1.)); col*=.46+.72*l; col*=1.-.20*pit;
  col+=vec3(1.,.88,.62)*(spec(nn,26.)*.75+spec(normalize(vec3(n*x*.92,sqrt(max(0.,1.-x*x*.88))+.1)),7.)*.16);
  float pith=smoothstep(.155,.115,v); vec3 pc=vec3(1.,.90,.70)*(.82+.22*ns(p*(16./w))); pc*=.80+.25*smoothstep(0.,.10,v); col=mix(col,pc,pith);
  /* one leaf, resting on the peel */
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5); float L=w*1.25;
  for(int i=0;i<2;i++){ float c0=i==0?.873:.858, dir=i==0?1.:-1.; float u=(fract(s-c0+.5)-.5)*per*dir, y=(v-.52)*w*dir, U=u/L;
    float len=i==0?1.:.72; U/=len; float bend=y-.10*w*sin(U*3.)-(i==0?-.05:.10)*w; float hw=w*.36*len*pow(max(0.,sin(clamp(U,0.,1.)*PI)),.8)*(1.-.35*U);
    float in_=(U>0.&&U<1.)?smoothstep(.0,.03*w,hw-abs(bend)):0.; float shd=(U>-.05&&U<1.08)?smoothstep(.16*w,-.02*w,abs(bend-.05*w)-hw):0.;
    col*=1.-.42*shd*(1.-in_); float side=sign(bend); float vein=smoothstep(.030*w,.0,abs(bend))+.45*smoothstep(.12,.0,abs(fract(U*7.-abs(bend)/w*2.4)-.5));
    vec3 lc=mix(vec3(.05,.36,.08),vec3(.22,.66,.16),.5+.38*side*dir); lc+=vec3(.25,.42,.14)*vein*.55; lc+=.18*smoothstep(.5,0.,abs(U-.4)); col=mix(col,lc,in_); }
  if(v<0.) return vec4(0); return vec4(col,1.);
}
float beat(float u){ return .10*exp(-pow((u-.26)/.045,2.))-.20*exp(-pow((u-.415)/.016,2.))+.98*exp(-pow((u-.455)/.021,2.))-.46*exp(-pow((u-.50)/.020,2.))+.20*exp(-pow((u-.70)/.060,2.)); }
vec4 pulse(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5), B=max(4.,floor(per/(w*3.1)+.5)), u=fract(s*B), x=v*2.-1.;
  float k=.5-.5*cos(TAU*(s+.62)); vec3 c1=vec3(0.,.80,1.), c2=vec3(.10,.22,1.), c3=vec3(.52,.08,.98), c4=vec3(1.,.05,.66);
  vec3 g=k<.33?mix(c1,c2,k/.33):k<.66?mix(c2,c3,(k-.33)/.33):mix(c3,c4,(k-.66)/.34);
  float xx=clamp(x,-1.,1.); vec3 nn=normalize(vec3(n*xx*.95,sqrt(max(0.,1.-xx*xx*.96))+.05)); float l=max(dot(nn,light()),0.);
  vec3 col=g*(.10+.46*l*l+.55*pow(abs(xx),5.)); 
  float e=1.6/ (per/B/w), f=beat(u)*1.25-.12, df=(beat(u+.004)-beat(u-.004))/.008*1.25*w*.5/(per/B);
  float dd=abs(x-f)*.5*w/sqrt(1.+df*df); float head=fract(uPh*1.-s), tr=exp(-head*2.6)*.95+.16+.10*smoothstep(.0,1.,k);
  float line=smoothstep(w*.040,w*.018,dd), gl=exp(-dd/(w*.075));
  col+=(g*1.5+.12)*gl*tr*1.35+vec3(.92,.98,1.)*line*clamp(tr*1.35,.42,1.); 
  float hd=gap(uPh,s)*per; col+=mix(g,vec3(1.),.6)*exp(-(hd*hd+dd*dd)/(w*w*.030))*1.3;
  col+=vec3(.85,.92,1.)*(smoothstep(.055,.0,abs(x-.62-.02*sin(s*TAU)))*.30*max(dot(n,light().xy),0.)+spec(nn,30.)*.40);
  if(v<0.){ float a=exp(v*3.6)*.55*(.45+.55*tr); return vec4(g*1.15,a*step(-1.6,v)); }
  return vec4(col,1.);
}
vec3 hexRamp(float k){ vec3 a=vec3(1.,.0,.86),b=vec3(1.,.02,.24),c=vec3(1.,.42,.0),d=vec3(1.,.84,.04); return k<.33?mix(a,b,k/.33):k<.66?mix(b,c,(k-.33)/.33):mix(c,d,(k-.66)/.34); }
vec4 hexx(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  vec2 g=p*(2.55/w), r=vec2(1.,1.7320508), h=r*.5, a=mod(g,r)-h, b=mod(g-h,r)-h, q=dot(a,a)<dot(b,b)?a:b, id=g-q; vec2 aq=abs(q);
  float d=.5-max(dot(aq,vec2(.5,.8660254)),aq.x); vec2 cell=id*(w/2.55); float cs=fract(atan(cell.y,cell.x)/TAU+.12);
  float k=abs(cs*2.-1.); vec3 col=hexRamp(k); float rn=h2(floor(id*4.+.5)); 
  vec2 bn=aq.x>dot(aq,vec2(.5,.8660254))?vec2(sign(q.x),0.):vec2(.5,.8660254)*sign(q); float bev=smoothstep(.17,.13,d);
  mat2 back=rot(-uRot); vec3 nn=normalize(vec3((back*bn)*bev*.95+(h22(id)*2.-1.)*.16,1.)); float l=max(dot(nn,light()),0.);
  float wave=pow(.5+.5*cos(TAU*(cs*2.-uPh*2.+rn*.18)),6.);
  col*=.34+.98*l*(.80+.36*rn); col+=(col*.55+.10)*wave*.75; col+=vec3(1.,.93,.86)*spec(nn,24.)*.55*bev+vec3(1.)*spec(nn,6.)*.06;
  float x=clamp(v,0.,1.)*2.-1.; col*=1.-.30*pow(abs(x),4.)*step(0.,v); col*=smoothstep(.012,.050,d)*.90+.10;
  if(v>=0.) return vec4(col,1.);
  /* loose tiles break up over the picture */
  float vc=(-( sd(rot(-uRot)*cell) )); vc=1.-vc/w; float keep=step(h2(floor(id*4.+.5)+9.),.62*smoothstep(-1.15,-.02,vc))*step(-1.2,vc);
  float al=keep*smoothstep(.02,.06,d); return vec4(col,al);
}
vec3 goldRamp(float k){ vec3 a=vec3(.42,.235,.05),b=vec3(.72,.47,.06),c=vec3(.93,.70,.19),d=vec3(1.,.88,.52),e=vec3(1.,.97,.84);
  return k<.25?mix(a,b,k*4.):k<.5?mix(b,c,k*4.-1.):k<.75?mix(c,d,k*4.-2.):mix(d,e,k*4.-3.); }
vec4 gold(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  if(v<0.) return vec4(0);
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5); float an=atan(m.y,m.x); float sway=.22*sin(TAU*uPh);
  float br=ns(vec2(v*46.,3.))*.5+ns(vec2(v*120.,8.))*.5;
  float x=clamp((v-.24)/.52,0.,1.)*2.-1.; float env=.5+.5*cos(2.*(an+PI*.5)+x*.85+sway); env=pow(env,1.35);
  float k=.17+.74*env+.10*(br-.5); k+=.20*pow(.5+.5*cos(6.*an+x*2.2-sway*3.),5.)*(1.-env);
  float rim=1.;
  if(v>.76){ float N=floor(per/(w*.115)); float c=fract(s*N)*2.-1.; float y=(v-.88)/.12; k=k*.50+.36*sqrt(max(0.,1.-c*c))+.22*max(0.,-c)-.10; k-=.18*y*y; rim=smoothstep(.76,.785,v); }
  else if(v<.24){ float N=floor(per/(w*.215)); float c=(fract(s*N)-.5)*per/N, y=(v-.125)*w; vec2 t=vec2(-n.y,n.x); vec2 q=(n*y+t*c)/(w*.098); float r=length(q);
    float z=sqrt(max(0.,1.-r*r)); float l=max(dot(normalize(vec3(q,z+.05)),light()),0.); k=mix(.10+.18*env,.20+.80*l+.35*pow(l,12.),smoothstep(1.,.86,r)); rim=1.-smoothstep(.215,.24,v)*.5; }
  else { k+=.16*smoothstep(.86,1.,abs(x))*sign(-dot(n,light().xy)*x+.2); }
  vec3 col=goldRamp(clamp(k,0.,1.))*(.62+.38*rim);
  float gl=gap(s,fract(uPh*1.+.62))*per; col+=vec3(1.,.95,.78)*exp(-pow((gl+(v-.5)*w*.8)/(w*.42),2.))*.42;
  return vec4(col,1.);
}
vec4 pick(float k,vec2 p,float s,float v,vec2 n,vec2 m,float w){
  if(k<.5) return wick(p,s,v,n,m,w); if(k<1.5) return camo(p,s,v,n,m,w); if(k<2.5) return fire(p,s,v,n,m,w); if(k<3.5) return ice(p,s,v,n,m,w);
  if(k<4.5) return tang(p,s,v,n,m,w); if(k<5.5) return pulse(p,s,v,n,m,w); if(k<6.5) return hexx(p,s,v,n,m,w); return gold(p,s,v,n,m,w);
}
void main(){
  vec2 q=gl_FragCoord.xy/uPx*2.-1.; q.y=-q.y; float w=2.*uT, d=sd(q), aa=2./uPx;
  float v=1.+d/w; if(d>aa||v<-2.4){ gl_FragColor=vec4(0); return; }
  vec2 e=vec2(.004,0.), n=vec2(sd(q+e.xy)-sd(q-e.xy),sd(q+e.yx)-sd(q-e.yx)); n/=max(length(n),1e-5);
  mat2 R=rot(uRot); vec2 p=R*q, m=R*n; float s=fract(along(q)-uRot/TAU);
  float cw=fract(atan(q.x,-q.y)/TAU); bool useB=cw<uWipe; float which=useB?uMatB:uMat;
  vec4 c=pick(which,p,s,min(v,1.),n,m,w);
  if(v<0.&&v>-aa/w){ vec4 o=pick(which,p,s,0.,n,m,w); float k=1.+v*w/aa; c=mix(vec4(c.rgb*c.a,c.a),vec4(o.rgb,1.),k); c.rgb/=max(c.a,.001); }
  c.rgb=clamp(c.rgb,0.,1.);
  if(uWipe>0.&&uWipe<1.){ float g=min(abs(cw-uWipe),1.-abs(cw-uWipe))*TAU; float b=exp(-g*g/.004)*(v>=0.?1.:exp(v*3.)); c.rgb=mix(c.rgb,vec3(1.),b); c.a=max(c.a,b); }
  /* the ring sits above the picture, so it throws a soft shadow on it */
  if(v<0.){ float u=-v*w; float sh=(.62*exp(-u/.022)+.22*exp(-u/.075))*(.45+.55*max(dot(n,normalize(vec2(-.55,-.75))),0.)); 
    float a=c.a+sh*(1.-c.a); c.rgb=c.rgb*c.a/max(a,.001); c.a=a; }
  c.a*=1.-smoothstep(-aa,0.,d);
  gl_FragColor=vec4(c.rgb*c.a,c.a);
}`;

const TAU = Math.PI * 2;
const MATS = ['wick', 'warlord', 'fire', 'ice', 'tang', 'pulse', 'hex', 'gold'];
const SHAPES = ['circle', 'hexagon', 'square'];

/* The WARTIME pattern keeps its look: the same seeded blobs, colours and slight blur as before.
   Painted once per thickness and shape, then the shader wraps it round the ring as cloth. */
function paintCamo(T, shape) {
  const S = 1024, k = S / 2.9, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), oc = document.createElement('canvas'); oc.width = oc.height = S;
  const o = oc.getContext('2d'); o.fillStyle = '#4b5320'; o.fillRect(0, 0, S, S);
  const P = ['#2f3517', '#3e2a1d', '#8b7a52', '#1f2410', '#5b6a3a'];
  const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const w = 2 * T, inner = (shape === 'hexagon' ? .866 : 1) - w, outer = shape === 'square' ? 1.38 : 1;
  const unit = Math.max(w * .42, .04), band = outer - inner;
  const N = Math.min(420, Math.max(24, Math.round(Math.PI * (outer * outer - inner * inner) / (unit * unit * 2.4))));
  const list = [];
  for (let i = 0; i < N; i++) {
    const s = i * 17, size = unit * (.4 + 2.4 * Math.pow(rnd(s), 3) + rnd(s + 1) * .5);
    list.push({ s, size, a: rnd(s + 2) * TAU, r: inner - size * .25 + rnd(s + 3) * (band + size * .5) });
  }
  list.sort((a, b) => b.size - a.size);
  for (const { s, size, a, r } of list) {
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    const t = rnd(s + 5) < .6 ? a + Math.PI / 2 + (rnd(s + 6) - .5) * 1.1 : rnd(s + 6) * TAU;
    const asp = 1.05 + rnd(s + 7) * .45, ct = Math.cos(t), st = Math.sin(t), K = 7 + Math.floor(rnd(s + 8) * 4), raw = [], pts = [];
    for (let j = 0; j < K; j++) raw.push(size * (.6 + rnd(s + 9 + j) * .55));
    for (let j = 0; j < K; j++) {
      const b = j / K * TAU, q = (raw[(j + K - 1) % K] + 2 * raw[j] + raw[(j + 1) % K]) / 4;
      const lx = Math.cos(b) * q * asp, ly = Math.sin(b) * q / asp;
      pts.push([S / 2 + k * (cx + lx * ct - ly * st), S / 2 + k * (cy + lx * st + ly * ct)]);
    }
    o.beginPath(); o.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    for (let j = 1; j <= K; j++) { const p = pts[j % K], q = pts[(j + 1) % K]; o.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    o.closePath(); o.fillStyle = P[Math.floor(rnd(s + 4) * P.length)]; o.fill();
  }
  g.filter = 'blur(2.4px)'; g.drawImage(oc, 0, 0);
  return c;
}

/* Flat colours for the rare browser with no WebGL: the page still works, the ring is just simpler. */
const FLAT = {
  wick: ['#0a5c1a', '#10b840', '#1a4d2e', '#22c55e', '#15803d'], warlord: ['#4b5320', '#2f3517', '#8b7a52', '#3e2a1d', '#5b6a3a'],
  fire: ['#ff8800', '#ff0000', '#ffcc00', '#ff4400'], ice: ['#00aaff', '#0088ff', '#8ff4ff', '#44aaff'],
  tang: ['#ff6b00', '#ff8c00', '#ffa500', '#ff4500'], pulse: ['#00a8ff', '#0055ff', '#5500ff', '#c026ff'],
  hex: ['#ff00ff', '#ff0033', '#ff6600', '#ffcc00'], gold: ['#fff5d0', '#e8b234', '#8a5a12', '#e8b234', '#fff5d0', '#e8b234', '#8a5a12', '#e8b234'],
};

const Ring = (() => {
  const cv = document.createElement('canvas');
  let gl = null, U = {}, camoKey = '';
  function init() {
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); } catch (e) { gl = null; }
    if (!gl) return;
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); return x; };
    try {
      const pr = gl.createProgram();
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const u of ['uMat', 'uMatB', 'uWipe', 'uShape', 'uT', 'uRot', 'uPh', 'uPx']) U[u] = gl.getUniformLocation(pr, u);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([75, 83, 32, 255]));
      camoKey = '';
    } catch (e) { console.warn('ring shader unavailable, using flat colours', e.message); gl = null; }
  }
  init();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  cv.addEventListener('webglcontextrestored', () => { init(); cv.dispatchEvent(new Event('back')); });

  /* Draw one ring, px by px. Returns a canvas to copy from straight away, or null with no WebGL. */
  function draw(px, o) {
    if (!gl || gl.isContextLost()) return null;
    if (cv.width !== px) { cv.width = cv.height = px; }
    const from = o.from && o.wipe < 1 ? o.from : o.ring;
    gl.viewport(0, 0, px, px);
    if (o.ring === 'warlord' || from === 'warlord') {
      const key = o.shape + o.thick.toFixed(4);
      if (key !== camoKey) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintCamo(o.thick, o.shape)); camoKey = key; }
    }
    gl.uniform1f(U.uMat, MATS.indexOf(from)); gl.uniform1f(U.uMatB, MATS.indexOf(o.ring));
    gl.uniform1f(U.uWipe, from === o.ring ? 0 : o.wipe); gl.uniform1f(U.uShape, SHAPES.indexOf(o.shape));
    gl.uniform1f(U.uT, o.thick); gl.uniform1f(U.uRot, o.turn * Math.PI / 180); gl.uniform1f(U.uPh, o.phase); gl.uniform1f(U.uPx, px);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv;
  }
  return { draw, canvas: cv, get ok() { return !!gl && !gl.isContextLost(); } };
})();
