/* The air is computed, the clouds and the Earth are photographs. Sunlight is followed through the atmosphere of the Earth, so the colour of the sky depends
   on two numbers only: how high you are and where the Sun stands. At 3 km it is blue, at 26 km nearly black,
   and from 408 km there is a thin bright line. After Hillaire 2020, with single scattering and a small
   constant for the light that scatters more than once. Kilometres everywhere.
   Below it lie real clouds, photographed from space by Sentinel-2 at 20 metres to the pixel and turned so that the Sun
   in the picture stands where the Sun of the page stands. A second picture says how high each cloud is, and every
   ray walks over that relief, so near clouds move in front of far ones. */
export const ATMO = /* glsl */`
#define PI 3.14159265
const float Rg=6360.,Rt=6460.;
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3; const float bM=3.996e-3,eM=4.44e-3; const vec3 bO=vec3(.65,1.881,.085)*1e-3;
vec2 ray(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 q){return bR*q.x+eM*q.y+bO*q.z;}
`;
export const TRANS = /* glsl */`
uniform sampler2D tTrans;
vec3 sunT(float r,float mu){float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(r*r-Rg*Rg,0.)),d=r*mu,D=max(0.,-d+sqrt(max(0.,d*d-r*r+Rt*Rt))),a=Rt-r,b=rho+H;vec2 uv=vec2((D-a)/(b-a),rho/H);
 float hz=-sqrt(max(0.,1.-(Rg/r)*(Rg/r)));return texture(tTrans,clamp(uv,.002,.998)).rgb*smoothstep(hz-.012,hz+.012,mu);}
`;
export const FS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}`;

export const transFrag = ATMO + /* glsl */`varying vec2 vUv;void main(){float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUv.y,r=sqrt(rho*rho+Rg*Rg),a=Rt-r,b=rho+H,D=a+vUv.x*(b-a),mu=D==0.?1.:clamp((H*H-rho*rho-D*D)/(2.*r*D),-1.,1.);
 vec3 s=vec3(0.);const int N=40;for(int i=0;i<N;i++){float t=(float(i)+.5)/float(N)*D,h=sqrt(r*r+t*t+2.*r*mu*t)-Rg;s+=ext(dens(max(h,0.)));}gl_FragColor=vec4(exp(-s*D/float(N)),1.);}`;

/* one map of the whole sky for this height and this Sun: across is the angle from the Sun, up is the height, finest at the horizon */
export const skyFrag = ATMO + TRANS + /* glsl */`varying vec2 vUv;uniform float uAlt,uSunY;
void main(){float r=Rg+uAlt,beta=PI-asin(clamp(Rg/r,0.,1.)),el;/* beta: from straight up down to the horizon */
 if(vUv.y<.5){float c=1.-2.*vUv.y;el=beta+(PI-beta)*(c*c);}else{float c=2.*vUv.y-1.;el=beta-beta*(c*c);}
 float az=vUv.x*PI;vec3 d=vec3(sin(el)*cos(az),cos(el),sin(el)*sin(az)),L=normalize(vec3(sqrt(max(0.,1.-uSunY*uSunY)),uSunY,0.)),o=vec3(0.,r,0.);
 vec2 A=ray(o,d,Rt),G=ray(o,d,Rg-.2);float t0=max(0.,A.x),t1=A.y;if(A.y<0.||A.x>A.y){gl_FragColor=vec4(0.,0.,0.,1.);return;}bool hit=G.x>0.&&G.x<1e8;if(hit)t1=G.x;
 vec3 S=vec3(0.),T=vec3(1.);float mu=dot(d,L),pR=.0596831*(1.+mu*mu),g=.78,pM=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(max(1e-3,1.+g*g-2.*g*mu),1.5));
 const int N=32;float tp=t0;for(int i=0;i<N;i++){float k=(float(i)+1.)/float(N),t=t0+(t1-t0)*k*k,dt=t-tp;vec3 p=o+d*(t-dt*.5);tp=t;float R=length(p),h=max(0.,R-Rg);vec3 q=dens(h),e=ext(q),st=exp(-e*dt);
  vec3 s=sunT(R,dot(p,L)/R),sc=bR*q.x*pR+bM*q.y*pM;vec3 ms=(bR*q.x+bM*q.y)*.052*(.35+.65*smoothstep(-.12,.25,dot(p,L)/R))*exp(-max(0.,-dot(p,L)/R)*22.);
  S+=T*(sc*s+ms*mix(vec3(1.),s,.35))*(1.-st)/max(e,1e-7);T*=st;}
 gl_FragColor=vec4(S,dot(T,vec3(.3,.5,.2)));}`;
export const SKY = /* glsl */`
uniform sampler2D tSky;uniform float uAlt;uniform vec3 uSun;
vec4 sky(vec3 d){float r=Rg+uAlt,beta=PI-asin(clamp(Rg/r,0.,1.)),el=acos(clamp(d.y,-1.,1.)),v;if(el>beta)v=.5-.5*sqrt(clamp((el-beta)/(PI-beta),0.,1.));else v=.5+.5*sqrt(clamp((beta-el)/beta,0.,1.));
 float x=dot(normalize(d.xz+1e-6),normalize(uSun.xz+1e-6)),az=acos(clamp(x,-1.,1.))/PI;return texture(tSky,vec2(az,v>.5?max(v,.5+.0039):min(v,.5-.0039)));}
`;

/* the whole backdrop: sky, Sun or Moon, stars, and below the horizon the clouds, the sea or the Earth */
export const backFrag = ATMO + TRANS + SKY + /* glsl */`
uniform mat4 uInv;uniform sampler2D tEarth,tDeck,tDeckH;uniform float uSoft,uSteps,uNight,uOrbit,uTime,uGain,uSunSize,uDeck,uDeckOn,uTop,uKm,uPix,uSide;uniform vec3 uSunCol,uSea;uniform vec2 uPos;uniform mat2 uRot;uniform mat3 uSpin;varying vec2 vUv;varying vec3 vDir;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.,s=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){a+=s*vn(p);p=m*p+3.1;s*=.52;}return a;}
float star(vec3 d){vec3 a=abs(d);vec2 p;float s;if(a.x>a.y&&a.x>a.z){p=d.yz/a.x;s=1.;}else if(a.y>a.z){p=d.xz/a.y;s=2.;}else{p=d.xy/a.z;s=3.;}p*=210.;vec2 i=floor(p),f=fract(p)-.5;float h=h2(i+s*71.);vec2 o=(vec2(h2(i+3.7*s),h2(i+9.2*s))-.5)*.6;float m=pow(h2(i+17.1*s),14.);return step(.972,h)*exp(-dot(f-o,f-o)*60.)*(.12+2.6*m);}
#ifndef DOME
vec2 uvAt(vec2 q){return uRot*(q+uPos)/uKm;}
/* the height of the cloud here in km; its own shape, several times smaller, makes it billow where the satellite saw no more */
float hC(vec2 q,float l){vec2 v=uvAt(q);float h=textureLod(tDeckH,v,l).r;if(h>.01){float e=textureLod(tDeckH,v*5.3+.37,l+1.5).r*.6+textureLod(tDeckH,v*17.7+.11,l+1.5).r*.4;h+=(e-.45)*.34*smoothstep(.0,.35,h);}return max(h,0.)*uTop;}
/* where the ray meets a shell h km above the sea; below 0 when it never does */
float shell(vec3 d,float h){float a=(1.-d.y*d.y)/(2.*Rg),c=uAlt-h,q=d.y*d.y-4.*a*c;if(d.y>0.||q<0.)return -1.;return 2.*c/(-d.y+sqrt(q));}
vec3 deck(vec3 d,vec4 s,inout bool some){
 float t0=shell(d,uTop),t1=shell(d,0.);bool sea=t1>0.;if(t0<0.)return vec3(0.);float A=(1.-d.y*d.y)/(2.*Rg);if(!sea)t1=min(-d.y/A-t0,t0+90.);
 /* clouds are not solid: the ray gathers them little by little, so their edges stay soft */
 float t=t1,cell=uKm/1728.,lod=max(0.,log2(t0*uPix/cell)+.2),op=0.;
 if(t0<150.){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),mn=(t1-t0)/(uSteps*1.7),x=t0+mn*j,T=1.,dep=0.,fall=-d.y+.55;
  for(int i=0;i<72;i++){if(float(i)>uSteps)break;float y=uAlt+d.y*x+A*x*x,over=hC(d.xz*x,lod)-y;if(over>-.02){float a=1.-exp(-clamp((over+.02)/(.10*uSoft),0.,1.)*mn*(over>0.?34.:10.)/uSoft);dep+=T*a*x;op+=T*a;T*=1.-a;if(T<.02)break;}x+=max(mn,-over*.9/fall);if(x>t1)break;}
  if(op>.004)t=dep/op;if(T<.02)op=1.;}
 if(op<.004&&!sea)return vec3(0.);some=true;
 vec2 q=d.xz*t,f=normalize(d.xz+1e-5);float sl=max(.02,-d.y-t/Rg),w=t*uPix;vec2 gx=uRot*vec2(-f.y,f.x)*w/uKm,gy=uRot*f*w/max(sl,.055)/uKm;
 float h=hC(q,lod)/uTop,e=max(cell*1.5*uSoft*uSoft,w*1.5);vec2 g=vec2(hC(q+vec2(e,0.),lod)-hC(q-vec2(e,0.),lod),hC(q+vec2(0.,e),lod)-hC(q-vec2(0.,e),lod))/(2.*e);vec3 n=normalize(vec3(-g.x,1.,-g.y)),r=vec3(0.,Rg,0.)+d*t;
 float cl=smoothstep(.03,.30,h);vec3 a=textureGrad(tDeck,uvAt(q),gx,gy).rgb*1.25;
 /* on the flank of a cloud the picture from above shows only its dark rim: borrow the colour a little further in */
 float flank=smoothstep(.35,1.6,length(g))*cl;if(flank>0.){vec3 b=textureGrad(tDeck,uvAt(q+normalize(g+1e-5)*(.16+.10*vn(q*9.))),gx*2.,gy*2.).rgb*1.25;a=mix(a,max(a,b*(.82+.25*vn(q*23.+t))),flank*.85);}
 /* closer than the satellite could see */
 float near=clamp(1.-w/(cell*.9),0.,1.);if(near>0.){float z=textureLod(tDeckH,uvAt(q)*11.3+.37,0.).r*.6+textureLod(tDeckH,uvAt(q)*37.1+.11,0.).r*.4;a*=1.+cl*near*(z-.55)*.30;}
 /* far away the same picture comes back, turned and larger, so that it does not repeat */
 if(t>55.){vec2 v=mat2(.8,.6,-.6,.8)*uvAt(q)*.61+.23;a=mix(a,textureGrad(tDeck,v,gx*.61,gy*.61).rgb*1.25,smoothstep(55.,130.,t));}
 float lum=dot(a,vec3(.3,.5,.2)),mu=dot(d,uSun),ns=max(0.,dot(n,uSun)),lit=mix(1.,mix(.55,1.35,smoothstep(.0,.8,ns)),cl*uSide);vec3 st=sunT(Rg+.8,max(uSun.y,.012))*uSunCol;
 float up=mix(max(uSun.y,.02),.42+.58*uSun.y,cl);vec3 amb=sky(vec3(0.,1.,0.)).rgb*20.*3.0+sky(normalize(vec3(uSun.x,.12,uSun.z))).rgb*20.*.9*cl;
 vec3 c=a/PI*(st*up*lit*mix(1.,smoothstep(.10,.75,lum)*1.25,cl*uSide)+amb*mix(.8,1.25,cl)*uSunCol/20.);c*=1.+cl*(1.1*pow(max(mu,0.),5.));
 /* the Sun on the water */
 if(cl<1.){vec3 hv=normalize(uSun-d);vec2 wv=(r.xz+uPos)*3.;vec3 nn=normalize(vec3((vn(wv*2.1)+vn(wv*6.3)-1.)*.07,1.,(vn(wv*2.9+9.)+vn(wv*7.7+3.)-1.)*.07));float sp=pow(max(0.,dot(nn,hv)),220.)*1.6+pow(max(0.,dot(nn,hv)),26.)*.10;c+=(1.-cl)*sp*st*.05*smoothstep(.35,.0,lum);}
 float h1=clamp(h*uTop/8.,0.,.3);c=c*mix(s.a,1.,h1)+s.rgb*uSunCol*(1.-h1);
 if(op>.004&&op<.98){vec3 g0;if(sea){vec2 q2=d.xz*t1;g0=min(textureGrad(tDeck,uvAt(q2),gx,gy).rgb*1.25,vec3(.35))/PI*(st*max(uSun.y,.02)+amb*.8*uSunCol/20.)*s.a+s.rgb*uSunCol;}else g0=s.rgb*uSunCol;c=mix(g0,c,op);}
 return c;}
#endif
void main(){
#ifdef DOME
 vec3 d=normalize(vDir);
#else
 vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz);
#endif
 float r=Rg+uAlt;vec3 o=vec3(0.,r,0.);vec4 s=sky(d);vec3 c=s.rgb*uSunCol;
 vec2 G=ray(o,d,Rg);bool land=G.x>0.&&G.x<1e8;float mu=dot(d,uSun);
 #ifndef DOME
 bool some=false;if(uDeckOn>.5&&d.y<.02){vec3 k=deck(d,s,some);if(some){c=k;land=true;}}
 if(!some)
 #endif
 if(land){vec3 p=o+d*G.x,n=normalize(p);float nl=max(0.,dot(n,uSun));vec3 st=sunT(Rg+.01,dot(n,uSun)),base;
  if(uOrbit>.5){/* GOES-16, the whole disc round the Bahamas: finest in the middle, coarser towards the edge */
    vec3 q=uSpin*n;float ang=acos(clamp(q.y,-1.,1.)),km=ang*6371.,rho=km/(km+650.)*1.265306;vec2 w=.5+.5*min(rho,.992)*normalize(vec2(q.x,q.z)+1e-7);
    #ifdef DOME
     base=textureLod(tEarth,w,5.).rgb*1.1;
    #else
     base=texture(tEarth,w).rgb*1.1;
    #endif
    float l=dot(base,vec3(.3,.5,.2)),cl=smoothstep(.16,.5,l);vec3 hf=normalize(uSun-d);float gl=(pow(max(0.,dot(n,hf)),90.)*.9+pow(max(0.,dot(n,hf)),700.)*2.)*(1.-smoothstep(.02,.14,l));
    c=base/PI*uSunCol*st*mix(.35+.65*nl,1.,cl*.35)*1.75+gl*st*uSunCol*.05;c=c*mix(s.a,1.,.25)+s.rgb*uSunCol*vec3(.42,.50,.66);}
  else{vec3 h=normalize(uSun-d);vec2 w=p.xz*2.+uTime*.01;float k=vn(w*3.)+vn(w*7.);vec3 nn=normalize(vec3((k-1.)*.05,1.,(vn(w*4.+9.)-.5)*.05));float sp=pow(max(0.,dot(nn,h)),260.)*7.+pow(max(0.,dot(nn,h)),30.)*.12;
    base=uSea/PI*(nl*st*uSunCol+.4*s.rgb*20.)+sp*st*uSunCol*.05;c=base*s.a+s.rgb*uSunCol;
    #ifdef DOME
     if(uDeck>0.){vec3 dk=(st*uSunCol*(.2+.8*nl)*.27+.12*uSunCol*sky(vec3(0.,1.,0.)).rgb*3.)*uDeck;c=mix(c,dk,.8*exp(-G.x/160.)*min(1.,uDeck*3.));}
    #endif
   }}
 else{float T=s.a;
  if(uNight>0.||uOrbit>.5){c+=star(d)*vec3(.9,.95,1.)*(uOrbit>.5?.5:.55)*T*T*uGain;}
  #ifndef DOME
  float ang=acos(clamp(mu,-1.,1.));float disc=smoothstep(uSunSize,uSunSize*.86,ang);vec3 tint=sunT(r,uSun.y);
  if(uNight>.5){/* the Moon, with its dark seas */vec3 u=normalize(cross(uSun,vec3(0.,1.,0.))),v=cross(u,uSun);vec2 q=vec2(dot(d,u),dot(d,v))/uSunSize;float m=.55+.45*smoothstep(.35,.62,fbm(q*2.2+3.3));c+=disc*tint*vec3(1.,.97,.9)*m*2.1;c+=tint*vec3(.7,.8,1.)*.035*exp(-ang*9.);}
  else{c+=disc*tint*uSunCol*(uOrbit>.5?60.:40.);c+=tint*uSunCol*(.10*exp(-ang*26.)+.02*exp(-ang*7.));}
  #endif
 }
 gl_FragColor=vec4(c*uGain,1.);
}`;
