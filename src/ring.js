/* ---------- the ring ----------
   Every ring is drawn per pixel by one shader, at whatever size is asked for. The preview, the
   small previews, the tray and the saved file all come from this same code. */
const FRAG = `
precision highp float;
uniform float uMat, uMatB, uWipe, uShape, uT, uRot, uPh, uPx;
uniform sampler2D uCamo, uSign;
const float SIGNW = 5.3;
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
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5), x=clamp(v*2.-1.,-1.,1.), a=s*TAU;
  vec3 nn=normalize(vec3(n*x*.96,sqrt(max(0.,1.-x*x*.96))+.06));
  /* long soft folds, like green satin poured round the ring */
  float g=asin(x*.98), q=a*5.+g*1.15+.55*sin(a*3.+1.3)+.35*sin(a*2.-g*1.4);
  float f=.5+.5*sin(q), f2=.5+.5*sin(q*2.+1.1+.8*sin(a*4.+g));
  vec2 t=vec2(-n.y,n.x); nn=normalize(nn+vec3(t*cos(q)*.26+n*cos(q)*.10,0.));
  float l=dot(nn,light()), lam=max(l*.80+.20,0.);
  vec3 col=mix(vec3(.004,.20,.085),vec3(.03,.62,.22),smoothstep(.05,.95,f)); col=mix(col,vec3(.24,.90,.42),smoothstep(.55,1.,f)*.34+smoothstep(.75,1.,f2)*.10);
  col*=.34+.92*lam; col+=vec3(.05,.30,.12)*pow(1.-abs(nn.z),2.)*smoothstep(.15,-.75,l);
  col+=vec3(.86,1.,.90)*(smoothstep(.955,.995,dot(nn,normalize(light()+vec3(0,0,1))))*.52+spec(nn,16.)*.20);
  float at=fract(.86+uPh), ds=(fract(at-s+.5)-.5)*per, dx=(v-.5)*w, r2=ds*ds+dx*dx, rr=sqrt(r2);
  float burn=smoothstep(0.,.03,ds)*exp(-ds*1.9); col=mix(col,col*.55+vec3(.42,1.,.22)*(.50+.35*f),burn*.72);
  float core=exp(-r2/(w*w*.045)), halo=exp(-rr/(w*.55)); 
  vec3 hot=vec3(.55,1.,.30)*halo*1.5+vec3(1.,1.,.82)*core*2.2;
  float sp=0.; for(int i=0;i<9;i++){ float fi=float(i),b=h1(fi+1.)*TAU,ph=fract(uPh*3.+h1(fi+20.)),e=w*(.35+1.5*h1(fi+40.))*ph;
    vec2 o=vec2(ds+cos(b)*e,dx+sin(b)*e); sp+=(1.-ph)*exp(-dot(o,o)/(w*w*.0030)); }
  hot+=vec3(.9,1.,.55)*sp*1.6;
  if(v>=0.) return vec4(col+hot,1.);
  float al=clamp(max(max(hot.r,hot.g),hot.b),0.,1.); return vec4(hot/max(al,.001),al);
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
/* a hairline fracture sheet inside the block: x is the line itself, y the cloudy fan on one side of it */
float soft(vec2 q){ return ns(q)*.68+ns(q*2.1+7.)*.32; }
vec2 crack(vec2 p,float k,float seed){ vec2 q=p*k+seed; q+=(vec2(ns(q*1.6),ns(q*1.6+31.))-.5)*1.1; q+=(vec2(ns(q*8.),ns(q*8.+13.))-.5)*.05;
  vec2 id; vec3 c=voro(q,id); float on=smoothstep(.40,.62,ns(p*k*.8+seed*2.)); return vec2(smoothstep(.022,.0,c.z),exp(-c.z*5.5)*(.45+.55*ns(q*5.)))*on; }
vec4 ice(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  float x=clamp(v*2.-1.,-1.,1.); mat2 bk=rot(-uRot);
  if(v>=0.){
    /* a wet, melted surface over a clear block with cloud, cracks and air in it */
    vec2 g=p*(1.25/w), e=vec2(.09,0.); float h0=soft(g); vec2 dh=vec2(h0-soft(g+e.xy),h0-soft(g+e.yx))/e.x;
    float edge=x*x*x; vec3 nn=normalize(vec3(n*edge*1.35+(bk*dh)*.62,.90)); vec2 r=p+dh*w*.16-m*edge*w*.14;
    float l=dot(nn,light()), deep=soft(r*(.95/w)+5.), cloud=smoothstep(.50,.85,fbm(r*(1.5/w)+21.)+.10*(1.-abs(x)));
    vec3 col=mix(vec3(.66,.89,.97),vec3(.20,.58,.79),smoothstep(.28,.60,deep)); col=mix(col,vec3(.03,.27,.48),smoothstep(.54,.80,deep)*.85);
    col=mix(col,vec3(.90,.97,1.),cloud*.55); col*=.70+.42*clamp(l+.25,0.,1.);
    vec2 c1=crack(r,.62/w,3.), c2=crack(r+dh*w*.08,1.25/w,40.); col=mix(col,vec3(.93,.985,1.),clamp(c1.y*.70+c2.y*.36,0.,.88)); col+=vec3(.9,1.,1.)*(c1.x*.60+c2.x*.26);
    /* air bubbles, drawn out into small clusters */
    vec2 bg=r*(4.4/w), id; vec3 b=voro(bg,id); float br=.09+.19*h2(id+3.), bon=step(.52,h2(id+9.))*smoothstep(.46,.62,ns(r*(.9/w)+60.)), bd=b.x/br; vec2 bo=bk*(bg-h22(id)-id)/br;
    col=mix(col,col*.78,smoothstep(1.,.75,bd)*bon*.6); col+=vec3(.85,.97,1.)*(smoothstep(.60,.92,bd)*smoothstep(1.10,.96,bd)*.55+smoothstep(.42,.12,length(bo-vec2(-.34,-.40)))*.95)*bon;
    /* sheen that slides over the lumps, bright cut edges, and the dark line just inside them */
    float sp=dot(nn,normalize(light()+vec3(0,0,1))); col+=vec3(1.)*(smoothstep(.962,.985,sp)*.70+smoothstep(.84,.98,sp)*.16);
    col=mix(col,vec3(.05,.31,.52),(smoothstep(.07,.13,v)*smoothstep(.30,.13,v)+smoothstep(.93,.87,v)*smoothstep(.70,.87,v))*.42);
    col+=vec3(.82,.95,1.)*(smoothstep(.085,.015,v)*.62+smoothstep(.915,.985,v)*.52);
    col+=vec3(1.)*pow(.5+.5*sin(TAU*(uPh-s*2.)+x*.9),40.)*.14;
    return vec4(col,1.); }
  /* icicles hang from the top of the ring, and frost creeps in round the rest */
  float u=-v, up=max(-m.y,0.); vec2 id; vec3 c=voro(p*(5./w)+(vec2(ns(p*(9./w)),ns(p*(9./w)+5.))-.5)*.5,id);
  float reach=.10+.62*smoothstep(.34,.70,fbm(p*(2.4/w)+2.)), f=smoothstep(reach,reach*.15,u), fine=.45+.55*smoothstep(.22,.0,c.z);
  vec4 o=vec4(mix(vec3(.74,.92,1.),vec3(.99,1.,1.),fine),f*fine*.86);
  if(up>.10){ float t=u/max(up,.34);
    for(int k=0;k<2;k++){ float fk=float(k), sc=w*(k==0?.36:.62), cx=p.x/sc+fk*.5, i=floor(cx), r0=h1(i+fk*57.+5.), r1=h1(i+fk*57.+77.);
      float len=(k==0?.22+.55*r0:.55+1.15*r0)*smoothstep(.10,.60,up)*step(k==0?.0:.22,r1), q=clamp(1.-t/max(len,.01),0.,1.), hw=.50*pow(q,.72)*(.80+.20*r1)*(1.+.07*sin(t*13.+r0*9.));
      float d=(fract(cx)-.5-(r1-.5)*.10)/max(hw,.001); if(len>.08&&t<len&&abs(d)<1.){ float z=sqrt(1.-d*d);
        vec3 ic=mix(vec3(.80,.95,1.),vec3(.10,.46,.70),smoothstep(.35,1.,z)*(.55+.45*q)); ic=mix(ic,vec3(.90,.98,1.),smoothstep(.50,.80,ns(vec2(d*1.3+i*3.,t*4.5)))*.55);
        ic+=vec3(1.)*(smoothstep(.17,.05,abs(d+.40))*.85+smoothstep(.10,.03,abs(d-.62))*.40)*smoothstep(.02,.16,q); float al=smoothstep(1.,.70,abs(d))*(.80+.16*(1.-z)); o.rgb=mix(o.rgb,ic,al); o.a=max(o.a,al); } } }
  return vec4(o.rgb,clamp(o.a,0.,1.));
}
/* pores of the peel: xy is the slope of the surface, z how deep the pore is */
vec3 pores(vec2 g,float seed){ vec2 i=floor(g),f=fract(g); vec3 o=vec3(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y), k=i+c+seed, d=f-c-h22(k); float r=.17+.24*h2(k+5.), a=(.45+.55*h2(k+8.))*exp(-dot(d,d)/(r*r)); o+=vec3(d*a*2./(r*r)*.17,a); } return o; }
vec4 tang(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  if(v<0.) return vec4(0);
  float cut=.150+.030*(ns(p*(3.4/w))-.5)+.018*(ns(p*(13./w))-.5);
  float x=clamp((v-cut)/(1.-cut),0.,1.)*2.-1., den=uPx*w*.5, lo=smoothstep(14.,46.,den), hi=smoothstep(40.,95.,den); mat2 bk=rot(-uRot);
  vec2 g=p*(8.6/w); g+=(vec2(ns(g*.35),ns(g*.35+9.))-.5)*1.2; vec3 a=pores(g,0.), b=pores(p*(19./w),70.);
  vec2 e=vec2(.06,0.), q=p*(2.4/w); float h0=ns(q); vec2 lump=vec2(h0-ns(q+e.xy),h0-ns(q+e.yx))/e.x;
  float dome=sqrt(max(0.,1.-x*x*.90)); vec3 n0=vec3(n*x*.95,dome+.10);
  vec3 nn=normalize(n0+vec3(bk*(a.xy*.60*lo+b.xy*.20*hi+lump*.16),0.)); float l=dot(nn,light()), lam=clamp(l*.78+.22,0.,1.);
  float tone=fbm(p*(.9/w)+3.), pit=clamp(a.z*lo,0.,1.);
  vec3 col=mix(vec3(.90,.21,.0),vec3(1.,.47,.0),lam); col=mix(col,vec3(1.,.63,.07),smoothstep(.55,1.,lam)*.62); col*=.66+.42*lam;
  col=mix(col,col*vec3(1.02,.86,.70),smoothstep(.40,.62,tone)*.55); col=mix(col,col*vec3(.93,.66,.40),pit*.55); col=mix(col,vec3(1.,.70,.20),smoothstep(.35,.8,b.z)*hi*.10*(1.-pit));
  /* waxy shine: broad, then broken up by the pores */
  float sh=dot(nn,normalize(light()+vec3(0,0,1))); col+=vec3(1.,.90,.72)*(smoothstep(.90,.995,sh)*.44+pow(max(sh,0.),9.)*.12)*(1.-pit*.55);
  /* the cut inner edge: a thin glassy oil layer, then white spongy pith */
  float pi=smoothstep(cut+.012,cut-.012,v), pn=ns(p*(11./w))*.5+ns(p*(27./w))*.5; vec3 pc=mix(vec3(.97,.83,.60),vec3(1.,.965,.87),pn); pc*=.74+.30*smoothstep(0.,.07,v); pc=mix(pc,vec3(1.,.74,.34),smoothstep(cut-.05,cut,v)*.55);
  col*=1.-.30*smoothstep(cut+.075,cut,v); col=mix(col,pc,pi);
  /* two leaves, resting on the peel */
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5); float L=w*1.55;
  for(int i=0;i<2;i++){ float c0=i==0?.873:.862, dir=i==0?1.:-1.; float u=(fract(s-c0+.5)-.5)*per*dir, y=(v-.55)*w*dir, U=u/L;
    float len=i==0?1.:.74; U/=len; float bend=y-.10*w*sin(U*3.)-(i==0?-.03:.08)*w; float hw=w*.35*len*pow(max(0.,sin(clamp(U,0.,1.)*PI)),.72)*(1.-.38*U);
    float in_=(U>0.&&U<1.)?smoothstep(.0,.03*w,hw-abs(bend)):0.; float shd=(U>-.05&&U<1.08)?smoothstep(.16*w,-.02*w,abs(bend-.05*w)-hw):0.;
    col*=1.-.46*shd*(1.-in_); float side=sign(bend), ab=abs(bend)/w; float rib=abs(fract(U*7.-ab*2.6)-.5), vein=smoothstep(.026,.0,ab)+.38*smoothstep(.11,.0,rib);
    vec3 lc=mix(vec3(.02,.24,.05),vec3(.15,.52,.11),.5+.34*side*dir+.30*(rib-.25)); lc+=vec3(.30,.42,.14)*vein*.50; lc+=vec3(.70,.90,.60)*smoothstep(.22,.0,abs(U-.42+ab*.6))*.24*(.6+.4*side*dir); lc*=.90+.20*ns(p*(20./w)); col=mix(col,lc,in_); }
  return vec4(col,1.);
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
float sign3(vec2 g,vec2 d){ return texture2D(uSign,g+d,.6).r; }
vec4 gold(vec2 p,float s,float v,vec2 n,vec2 m,float w){
  if(v<0.) return vec4(0);
  /* a solid gold band with a raised royal inscription between two plain polished rims */
  float per=(uShape<.5?TAU:uShape<1.5?6.:8.)*(1.-w*.5), bh=.69*w, gx, in_=1.;
  if(uShape<.5) gx=s*max(1.,floor(per/(bh*SIGNW)+.5));
  else { /* on straight sides the signs stand upright and whole phrases fit between the corners */
    vec2 q=rot(-uRot)*p; float sec=uShape<1.5?TAU/6.:TAU/4., off=uShape<1.5?PI/6.:0., ac=off+floor((atan(q.y,q.x)-off)/sec+.5)*sec, side=2.*((uShape<1.5?.8660254:1.)-w)*tan(sec*.5);
    bh=min(bh,side/(SIGNW*.80)); float N=max(1.,floor(side/(bh*SIGNW)+.35)), u=dot(q,vec2(-sin(ac),cos(ac)))/side+.5; gx=u*N-uRot/sec*N; in_=smoothstep(-.004,.004,u)*smoothstep(1.004,.996,u); }
  float lo=.5-.5*bh/w, hi=1.-lo;
  float an=atan(m.y,m.x), sway=.22*sin(TAU*uPh); vec2 t=vec2(-n.y,n.x), lt=normalize(light().xy); 
  float env=pow(.5+.5*cos(2.*(an+PI*.5)+(v-.5)*1.1+sway),1.35), env2=pow(.5+.5*cos(6.*an+v*3.-sway*3.),5.)*(1.-env);
  vec3 nn=vec3(0.,0.,1.); float k, ao=1., br=ns(vec2(v*90.,s*per/w*3.))*.6+ns(p*(34./w))*.4;
  if(v>hi||v<lo){ float c=v>hi?(v-hi)/(1.-hi):v/lo, y=c*2.-1.; nn=normalize(vec3(n*y,sqrt(max(0.,1.-y*y*.94))+.06)); ao=smoothstep(1.02,.78,abs(y)); 
    float l=dot(nn,light()); k=.20+.52*max(l,0.)+.30*env+.10*env2+.42*pow(max(dot(nn,normalize(light()+vec3(0,0,1))),0.),22.); }
  else { float y=(v-lo)/(hi-lo); vec2 g=vec2(gx,1.-y), e=vec2(1./512.,1./64.)*max(.55,64./(uPx*bh*.5)); float h=sign3(g,vec2(0.))*in_;
    float du=(sign3(g,vec2(e.x,0.))-sign3(g,vec2(-e.x,0.)))*in_, dv=(sign3(g,vec2(0.,-e.y))-sign3(g,vec2(0.,e.y)))*in_;
    float face=(y-.5)*.34; nn=normalize(vec3(n*face-(t*du+n*dv)*1.15,1.)); float tilt=dot(nn.xy,lt);
    float grd=.20+.16*env+.13*(ns(p*(30./w))-.5), top=.58+.32*env+.16*env2+.07*(br-.5); k=mix(grd,top,smoothstep(.25,.75,h))+tilt*.66;
    /* shade cast by the rims and by the raised signs */
    float shd=sign3(g,vec2(dot(t,lt)*.012,-dot(n,lt)*.075)); ao=1.-.42*max(shd*in_-h,0.); ao*=mix(1.,smoothstep(-.02,.13,min(y,1.-y)),.55); }
  vec3 col=goldRamp(clamp(k,0.,1.))*(.40+.60*ao);
  float gl=gap(s,fract(uPh*1.+.62))*per; col+=vec3(1.,.95,.78)*exp(-pow((gl+(v-.5)*w*.8)/(w*.42),2.))*.34*(.35+.65*k);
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
  float cw=fract(atan(q.x,-q.y)/TAU); bool useB=cw<uWipe; 
#ifdef ONE
  float which=ONE;
#else
  float which=useB?uMatB:uMat;
#endif
 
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

/* The inscription on the Golden Crumpets ring, in real hieroglyphs. In the oval: sun, gold, scarab, which is
   Nubkheperre, a king's name of about 1600 BC. After it, as Egyptian scribes wrote after a king's name: ankh, wedja, seneb,
   "life, prosperity, health". Outlines are from Noto Sans Egyptian Hieroglyphs (SIL Open Font License). */
const SIGNS = {"sun":{"w":141,"h":141,"d":"M70 141Q56 141 43 135Q30 130 21 120Q11 110 6 98Q0 85 0 70Q0 56 6 43Q11 30 21 21Q30 11 43 6Q56 0 70 0Q85 0 98 6Q110 11 120 21Q130 30 135 43Q141 56 141 70Q141 85 135 98Q130 110 120 120Q110 130 98 135Q85 141 70 141ZM70 137Q84 137 96 132Q108 127 117 118Q126 108 132 96Q137 84 137 70Q137 57 132 45Q126 33 117 23Q108 14 96 9Q84 4 70 4Q57 4 45 9Q32 14 23 23Q14 33 9 45Q4 57 4 70Q4 84 9 96Q14 108 23 118Q32 127 45 132Q57 137 70 137ZM70 85Q64 85 60 81Q56 77 56 70Q56 64 60 60Q64 56 70 56Q76 56 81 60Q85 64 85 70Q85 77 81 81Q76 85 70 85ZM70 81Q75 81 78 78Q81 75 81 70Q81 66 78 63Q75 60 70 60Q66 60 63 63Q60 66 60 70Q60 75 63 78Q66 81 70 81Z"},"nub":{"w":242,"h":141,"d":"M0 141V23Q0 15 4 10Q7 5 13 2Q18 0 23 0H218Q224 0 229 2Q234 5 238 10Q242 15 242 23V141H218V42Q218 35 215 29Q213 23 206 23Q201 23 197 26Q193 29 189 33Q186 35 184 37Q181 39 179 42Q179 42 180 42Q180 43 181 44Q185 46 190 50Q195 54 197 57Q201 61 200 66Q200 70 197 72Q193 75 189 74Q185 73 182 69Q179 66 177 60Q174 55 172 50L171 47Q169 48 167 50Q165 51 163 52L165 54Q168 58 172 62Q176 67 178 71Q180 75 179 79Q178 83 174 85Q170 87 166 86Q162 84 160 79Q158 76 157 70Q156 64 155 59L154 56Q150 58 145 59L146 61Q149 65 152 71Q155 76 156 80Q157 85 156 89Q154 92 149 94Q145 95 142 92Q138 90 137 85Q136 81 136 75Q136 69 136 64V61Q133 61 131 62Q128 62 125 62L126 65Q128 70 129 76Q131 82 131 86Q131 91 128 94Q125 98 121 98Q116 98 114 94Q111 91 111 86Q111 82 112 76Q114 70 115 65Q116 64 116 64Q116 63 116 62Q114 62 111 62Q108 61 106 61L106 64Q106 69 106 75Q106 81 105 85Q103 90 100 92Q96 95 92 94Q88 92 86 89Q84 85 86 80Q87 76 90 71Q93 65 96 61L97 59Q92 58 87 56L87 58Q86 63 85 70Q83 76 82 79Q79 84 76 86Q72 87 68 85Q64 83 63 79Q62 75 64 71Q66 67 70 62Q74 58 77 54Q77 53 78 53Q78 52 78 52Q76 51 74 50Q72 48 70 47L69 50Q67 55 65 60Q62 66 60 69Q57 73 53 74Q48 75 45 72Q41 70 41 66Q41 61 44 57Q46 54 52 50Q57 46 61 44Q61 43 63 42Q60 39 58 37Q55 35 53 33Q48 29 44 26Q40 23 35 23Q29 23 26 29Q24 35 24 42V141ZM4 137H20V42Q20 37 21 31Q23 26 26 23Q30 19 36 19Q42 19 47 22Q51 25 56 30Q62 36 71 42Q80 49 92 53Q105 58 121 58Q137 58 149 53Q162 49 171 42Q180 36 186 30Q191 25 195 22Q199 19 205 19Q212 19 215 23Q219 26 220 31Q222 37 222 42V137H238V23Q238 16 235 12Q232 8 227 6Q223 4 218 4H23Q19 4 14 6Q10 8 7 12Q4 16 4 23ZM47 69Q52 73 57 67Q59 64 61 59Q64 53 65 49L67 45L66 44L63 47Q59 49 54 53Q49 57 47 60Q45 62 45 65Q45 68 47 69ZM194 69Q197 68 197 65Q197 62 194 60Q192 57 188 53Q183 49 179 47L175 44L175 45L176 49Q178 53 180 59Q183 64 185 67Q187 70 190 70Q192 71 194 69ZM69 82Q75 84 78 77Q80 75 81 69Q82 63 83 58L83 55L82 54L80 56Q77 60 73 65Q69 69 67 72Q66 76 66 78Q67 81 69 82ZM172 82Q175 81 175 78Q176 76 174 72Q173 69 169 65Q165 60 162 56L159 54L158 55L159 58Q159 63 161 69Q162 75 163 77Q165 81 167 82Q170 83 172 82ZM93 90Q96 91 98 89Q100 87 101 84Q102 81 102 75Q102 69 102 64V60L101 60L99 63Q96 67 93 72Q90 78 89 81Q89 84 90 87Q91 89 93 90ZM148 90Q151 89 152 87Q153 84 152 81Q151 78 148 72Q145 67 143 63L141 60L140 60V64Q139 69 140 75Q140 81 140 84Q143 91 148 90ZM121 94Q124 94 125 92Q127 89 127 86Q127 82 125 77Q124 71 122 66L121 62H120L119 66Q118 71 116 77Q115 82 115 86Q115 89 116 92Q118 94 121 94Z"},"scarab":{"w":159,"h":240,"d":"M19 240 16 235Q19 232 22 228Q25 225 27 221L25 222L23 220L25 209L22 212L20 210L24 200L20 203L18 201Q19 197 21 190Q23 184 26 177Q29 170 33 167Q32 164 32 161Q31 157 31 154Q31 146 32 139Q26 145 24 151Q21 158 19 165L17 164Q15 168 12 171Q9 173 5 176L0 170Q4 168 6 164Q9 161 10 158Q8 158 6 158Q5 158 4 158L13 148Q12 148 12 147Q11 147 10 147L16 142Q14 141 13 141Q12 141 11 141Q14 138 19 135Q23 131 28 129Q32 126 36 125Q37 119 39 118Q40 117 41 117Q42 116 45 116Q43 114 43 110Q43 107 44 104Q44 101 45 98H29Q25 98 23 96Q21 94 21 91Q21 87 23 82L34 47L36 46L38 49L41 31L43 31L46 37Q47 33 48 29Q49 24 50 21L52 20L56 26Q57 22 57 18Q57 15 55 11Q53 7 51 4L57 0Q58 1 60 3Q63 6 64 9Q66 13 66 16Q66 20 66 22Q66 23 66 24Q67 24 68 24Q69 23 70 23L71 27Q68 31 64 36Q59 41 55 46Q51 52 47 57Q44 61 42 67Q39 72 37 77Q34 83 33 87H48Q49 84 50 81Q51 79 51 79L51 79Q52 77 53 76Q55 75 56 75V71Q56 66 57 61Q59 56 61 52Q63 49 67 45Q70 42 73 42Q74 42 76 44Q77 46 78 47H81Q82 46 83 44Q85 42 86 42Q89 42 92 45Q96 49 98 52Q100 56 102 61Q103 66 103 71V75Q104 75 106 76Q107 77 108 79V79Q108 79 109 81Q110 84 111 87H126Q125 83 122 77Q120 72 118 67Q115 61 112 57Q109 52 104 46Q100 41 95 36Q91 31 88 27L89 23Q90 23 91 24Q92 24 93 24Q93 23 93 22Q93 20 93 16Q93 13 94 9Q96 6 99 3Q101 1 102 0L108 4Q106 7 104 11Q102 15 102 18Q102 20 102 22Q103 24 103 26L107 20L109 21Q110 24 111 29Q112 33 113 37L116 31L118 31L121 49L123 46L125 47L136 82Q138 87 138 91Q138 94 136 96Q134 98 130 98H114Q115 101 115 104Q116 107 116 110Q116 114 114 116Q117 116 118 117Q119 117 120 118Q121 118 122 120Q123 122 123 125Q127 126 131 129Q136 131 140 135Q145 138 148 141Q147 141 146 141Q145 141 143 142L149 147Q148 147 148 147Q147 148 146 148L155 158Q154 158 152 158Q151 158 149 158Q150 161 153 164Q155 168 159 170L154 176Q150 173 147 171Q144 168 142 164L140 165Q138 158 135 151Q133 145 126 139Q127 142 127 146Q128 150 128 154Q128 157 127 161Q127 164 126 167Q130 170 133 177Q136 184 138 190Q140 197 141 201L139 203L135 200L139 210L137 212L134 209L136 220L134 222L132 221Q134 225 137 228Q140 232 143 235L140 240Q134 236 129 233Q125 229 120 224L115 225L113 224Q115 220 118 214Q120 209 122 204Q124 198 124 194Q124 190 123 187Q122 184 121 181Q115 190 108 196Q100 201 93 203Q92 206 89 209Q87 212 84 214Q82 217 79 217Q77 217 74 214Q72 212 70 209Q67 206 66 203Q59 201 51 196Q44 190 38 182Q37 184 36 187Q35 191 35 194Q35 198 37 204Q39 209 41 214Q44 220 46 224L44 225L39 224Q34 229 30 233Q25 236 19 240ZM113 95H130Q135 95 135 91Q135 88 133 83Q131 76 128 67Q125 59 123 52L121 56L119 55L116 39L114 45L112 45Q111 41 110 35Q108 30 107 26L103 32L101 31Q101 29 100 25Q98 21 98 18Q98 15 100 11Q102 7 103 5L102 4Q100 6 98 9Q96 13 96 16Q96 19 96 23Q97 27 97 29Q96 29 95 28Q93 28 91 27Q95 31 99 36Q103 41 108 46Q112 51 115 55Q118 61 122 67Q125 73 127 80Q129 86 131 90H111Q112 91 112 92Q112 93 113 95ZM29 95H46Q46 93 47 92Q47 91 47 90H28Q30 86 32 80Q34 73 38 67Q41 61 44 55Q47 51 51 46Q56 41 60 36Q64 31 68 27Q66 28 64 28Q63 29 62 29Q62 27 63 23Q63 19 63 16Q63 13 61 9Q59 6 57 4L56 5Q57 7 59 11Q61 15 61 18Q61 21 60 25Q59 29 58 31L56 32L52 26Q51 30 50 35Q48 41 47 45L45 45L43 39L40 55L38 56L36 52Q34 59 31 67Q28 76 26 83Q24 88 24 91Q24 95 29 95ZM79 63Q83 63 88 61Q93 59 96 57Q95 56 94 54Q93 52 90 49Q88 46 86 46Q86 46 85 48Q84 49 84 51H75Q75 49 74 48Q73 46 73 46Q71 46 69 49Q66 52 65 54Q64 55 64 55Q63 56 63 57Q66 59 71 61Q76 63 79 63ZM60 76Q63 74 68 73Q72 72 79 72Q87 72 91 73Q96 74 99 76V71Q99 68 99 66Q98 63 97 61Q94 63 88 65Q83 67 79 67Q76 67 71 65Q65 63 61 61Q60 66 60 71ZM66 72Q64 72 63 71Q62 70 62 68Q62 66 63 65Q64 64 66 64Q67 64 69 65Q70 66 70 68Q70 70 69 71Q67 72 66 72ZM93 72Q89 72 89 68Q89 66 90 65Q91 64 93 64Q95 64 96 65Q97 66 97 68Q97 70 96 71Q95 72 93 72ZM66 69Q67 69 67 68Q67 66 66 66Q64 66 64 68Q64 69 66 69ZM93 69Q95 69 95 68Q95 66 93 66Q92 66 92 68Q92 69 93 69ZM79 79Q82 79 87 79Q91 79 96 78Q93 76 89 76Q85 75 79 75Q74 75 70 76Q66 76 63 78Q68 79 72 79Q77 79 79 79ZM79 120Q84 120 90 119Q95 119 100 118Q105 117 108 115Q112 113 112 110Q112 107 111 102Q110 98 108 93Q107 88 106 84Q105 81 104 80Q104 79 103 79Q96 82 90 83Q83 83 79 83Q75 83 69 83Q63 82 56 79Q55 80 54 80Q54 81 53 84Q52 88 50 93Q49 98 48 102Q47 107 47 110Q47 113 50 115Q54 117 59 118Q64 119 70 119Q75 120 79 120ZM82 202Q87 201 94 199Q101 196 108 190Q115 185 119 176Q124 167 124 154Q124 145 123 138Q121 131 120 126Q119 122 118 121Q117 121 115 120Q112 119 108 120Q102 121 96 123Q90 126 86 130Q82 134 82 140ZM77 202V140Q77 134 73 130Q69 126 63 123Q57 121 51 120Q47 119 44 120Q42 121 41 121Q41 122 39 126Q38 131 36 138Q35 145 35 154Q35 167 40 176Q44 185 51 190Q58 196 65 199Q72 201 77 202ZM79 132Q82 127 87 124Q85 124 83 124Q81 124 79 124Q77 124 76 124Q74 124 72 124Q75 125 76 127Q78 129 79 132ZM6 172Q10 169 12 166Q15 162 16 159L18 160Q20 152 23 145Q27 139 33 133Q34 131 34 129Q31 131 26 134Q21 137 18 139L21 140L15 146Q16 147 17 147L10 155Q11 155 12 155Q13 155 14 155Q13 158 11 162Q8 167 4 170ZM153 172 155 170Q151 167 148 162Q146 158 145 155Q146 155 147 155Q148 155 149 155L142 147Q143 147 144 146L138 140L141 139Q138 137 133 134Q128 131 124 129Q125 130 125 131Q125 132 126 134V133Q132 139 136 145Q139 152 141 160L143 159Q144 162 147 166Q149 169 153 172ZM21 236Q26 233 30 229Q33 225 37 220L41 221Q38 215 35 208Q32 201 32 194Q32 189 34 184Q35 179 36 178Q35 174 34 171Q31 173 29 178Q27 183 25 188Q23 194 22 198L25 196L27 197L24 207L28 204L30 205L27 219L32 216L33 217Q31 222 28 227Q25 231 20 235ZM138 236 139 235Q134 231 131 227Q128 222 126 217L127 216L132 219L129 205L131 204L135 207L132 197L134 196L137 198Q136 194 134 188Q132 183 130 178Q128 173 125 171Q125 173 124 174Q123 176 123 178Q123 179 125 184Q127 189 127 194Q127 201 124 208Q121 215 118 221L122 220Q126 225 129 229Q133 233 138 236ZM79 213Q81 213 84 211Q87 208 88 205Q83 206 79 206Q76 206 70 205Q72 208 75 211Q77 213 79 213Z"},"ankh":{"w":92,"h":207,"d":"M33 207 42 120Q32 120 20 122Q9 124 0 126V103Q5 104 11 105Q18 107 25 108Q32 108 38 109Q36 105 32 99Q29 93 24 84Q20 76 16 67Q12 58 9 50Q7 41 7 34Q7 22 12 14Q18 7 27 3Q36 0 46 0Q56 0 65 3Q74 7 80 14Q85 22 85 34Q85 41 83 50Q80 58 76 67Q72 76 68 84Q63 93 60 99Q56 105 54 109Q60 108 67 108Q74 107 81 105Q87 104 92 103V126Q82 124 71 122Q60 120 50 120L59 207ZM43 109H49Q46 104 42 96Q38 89 34 81Q29 72 25 64Q22 55 19 48Q17 40 17 34Q17 25 22 20Q26 14 33 12Q40 10 46 10Q52 10 59 12Q66 14 70 20Q75 25 75 34Q75 40 72 49Q70 57 66 66Q61 75 57 84Q52 93 48 100L51 105Q53 101 57 95Q61 89 65 81Q69 73 73 65Q77 56 79 48Q81 41 81 34Q81 23 76 17Q71 10 63 7Q55 4 46 4Q37 4 29 7Q21 10 16 17Q11 23 11 34Q11 42 14 51Q17 61 22 70Q27 80 31 89Q36 98 39 103Q43 109 43 109ZM46 96Q50 89 54 80Q59 71 63 63Q66 54 69 47Q71 39 71 34Q71 26 67 22Q63 18 57 16Q51 14 46 14Q41 14 35 16Q29 18 25 22Q21 26 21 34Q21 39 23 47Q25 54 29 63Q33 71 38 80Q42 89 46 96ZM4 121Q8 120 15 119Q22 118 30 117Q38 116 46 116Q53 116 62 117Q70 118 77 119Q84 120 88 121V108Q85 109 78 110Q71 111 62 112Q54 113 46 113Q40 113 33 112Q25 111 17 110Q10 109 4 108ZM37 203H55Q52 183 50 162Q49 141 46 120Z"},"wedja":{"w":81,"h":193,"d":"M40 173Q35 173 29 171Q23 168 20 163Q16 158 17 151L32 23Q33 13 34 6Q35 0 40 0Q46 0 47 6Q48 13 49 23L64 150Q65 158 61 163Q58 168 52 171Q46 173 40 173ZM40 170Q45 170 50 167Q55 165 58 161Q61 156 60 150L45 23Q44 14 43 9Q43 4 40 4Q38 4 37 9Q37 14 36 23L21 150Q20 156 23 161Q26 165 31 167Q36 170 40 170ZM0 193V161Q0 157 2 155Q4 154 6 154Q9 154 11 156Q12 158 12 160Q13 163 16 168Q19 172 25 176Q31 179 40 179Q50 179 56 176Q62 173 65 168Q68 163 69 160Q69 158 70 156Q71 154 75 154Q77 154 79 155Q81 157 81 161V193ZM4 189H77V161Q77 158 75 158Q73 158 72 161Q71 165 68 170Q65 175 58 179Q52 183 40 183Q29 183 23 179Q16 175 13 170Q10 164 9 161Q8 158 6 158Q4 158 4 161Z"},"seneb":{"w":64,"h":251,"d":"M0 251V37Q0 30 1 24Q2 17 5 12Q8 6 14 3Q21 0 32 0Q44 0 50 4Q57 7 60 13Q63 18 63 25Q64 32 64 38V184H48V37Q48 32 47 27Q46 22 43 19Q40 16 32 16Q25 16 21 19Q18 23 17 28Q16 33 16 37V251ZM4 247H12V37Q12 34 13 29Q13 25 15 21Q17 17 21 14Q25 12 32 12Q41 12 46 16Q50 19 51 25Q52 31 52 37V180H60V38Q60 32 60 26Q59 20 56 15Q54 10 48 7Q42 4 32 4Q22 4 16 7Q11 10 8 14Q5 19 4 25Q4 31 4 37Z"}};
const SIGNW = 5.3;
function paintSigns() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.scale(1024 / SIGNW, 128);
  g.lineJoin = 'round';
  const oval = [.10, .09, 2.98, .82]; g.strokeStyle = '#fff'; g.lineWidth = .075;
  g.beginPath(); const [x, y, w, h] = oval, r = h / 2; g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(x + r, y + h); g.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); g.closePath(); g.stroke();
  g.fillStyle = '#fff'; g.fillRect(x + w + .035, y, .075, h);
  /* solid shape first, then the drawn lines cut into it */
  const put = (k, cx, tall, holes = []) => {
    const d = SIGNS[k].d, W = SIGNS[k].w, H = SIGNS[k].h, q = tall / H; g.save(); g.translate(cx - W * q / 2, .5 - tall / 2); g.scale(q, q);
    const parts = d.split(/(?=M)/); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 7; parts.forEach((t, i) => { if (!holes.includes(i)) { const o = new Path2D(t); g.fill(o); g.stroke(o); } });
    g.fillStyle = '#000'; holes.forEach(i => g.fill(new Path2D(parts[i]))); g.fillStyle = 'rgb(0 0 0/.62)'; g.fill(new Path2D(d)); g.restore();
  };
  put('sun', .62, .50); put('nub', 1.46, .47); put('scarab', 2.42, .66);
  put('ankh', 3.66, .84, [2]); put('wedja', 4.27, .80); put('seneb', 4.86, .84);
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
  let gl = null, U = {}, P = {}, use, camoKey = '';
  function init() {
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); } catch (e) { gl = null; }
    if (!gl) return;
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); return x; };
    /* 'all' holds every ring, for the tray and the change from one ring to another. The big preview and the
       saved file use a program with only their own ring in it, which is several times quicker on a slow phone. */
    P = {};
    use = k => {
      if (!P[k]) {
        const pr = gl.createProgram();
        gl.attachShader(pr, mk(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
        gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, (k === 'all' ? '' : '#define ONE ' + MATS.indexOf(k) + '.\n') + FRAG));
        gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        const u = {}; for (const n of ['uMat', 'uMatB', 'uWipe', 'uShape', 'uT', 'uRot', 'uPh', 'uPx']) u[n] = gl.getUniformLocation(pr, n);
        gl.useProgram(pr); gl.uniform1i(gl.getUniformLocation(pr, 'uSign'), 1); P[k] = { pr, u };
      }
      gl.useProgram(P[k].pr); U = P[k].u;
    };
    try {
      use('all');
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([75, 83, 32, 255]));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintSigns()); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.activeTexture(gl.TEXTURE0);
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
    const one = px > 200 && from === o.ring;
    try { use(one ? o.ring : 'all'); } catch (e) { if (gl.isContextLost()) return null; use('all'); }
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
