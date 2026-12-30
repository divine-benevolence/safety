/* The air, computed. Sunlight is followed through the atmosphere of the Earth, so the colour of the sky depends
   on two numbers only: how high you are and where the Sun stands. At 3 km it is blue, at 26 km nearly black,
   and from 408 km there is a thin bright line. After Hillaire 2020, with single scattering and a small
   constant for the light that scatters more than once. Kilometres everywhere. */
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
/* tileable noise for the clouds, written slice by slice into a small volume */
export const noiseFrag = /* glsl */`varying vec2 vUv;uniform float uZ;
vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
float worley(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i;float d=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),o=h3(mod(i+g,n));vec3 r=g+o-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
float gr(vec3 i,vec3 f,vec3 c,float n){vec3 g=h3(mod(i+c,n))*2.-1.;return dot(g,f-c);}
float perlin(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);vec2 e=vec2(0.,1.);
 return mix(mix(mix(gr(i,f,e.xxx,n),gr(i,f,e.yxx,n),u.x),mix(gr(i,f,e.xyx,n),gr(i,f,e.yyx,n),u.x),u.y),mix(mix(gr(i,f,e.xxy,n),gr(i,f,e.yxy,n),u.x),mix(gr(i,f,e.xyy,n),gr(i,f,e.yyy,n),u.x),u.y),u.z);}
void main(){vec3 p=vec3(vUv,uZ);float a=0.,s=.5;for(int i=0;i<4;i++){float n=4.*pow(2.,float(i));a+=s*perlin(p,n);s*=.5;}a=clamp(a*1.1+.5,0.,1.);
 float w=worley(p,4.)*.6+worley(p,8.)*.27+worley(p,16.)*.13,b=clamp((a-(1.-w)*-.0)*1.,0.,1.);float pw=clamp(mix(w,1.,0.)*.0+ (a+w-.55)/(1.-.0)*.95,0.,1.);
 float d1=worley(p,8.)*.55+worley(p,16.)*.3+worley(p,32.)*.15;gl_FragColor=vec4(pw,d1,a,w);}`;

/* clouds: half or a third of the size of the page, spread over several frames */
export const cloudFrag = /* glsl */`precision highp sampler3D;` + ATMO + TRANS + SKY + /* glsl */`
uniform sampler3D tNoise;uniform mat4 uInv;uniform vec3 uCamKm,uSunCol;uniform float uBase,uTop,uCover,uSeed,uSteps,uDark;
layout(location=1) out vec4 gDepth;varying vec2 vUv;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hgt(vec3 p){return p.y+dot(p.xz,p.xz)/12720.;}
float dn(vec3 p,float h,bool fine){float y=(h-uBase)/(uTop-uBase);if(y<0.||y>1.)return 0.;vec3 q=p+uCamKm;
 float cov=texture(tNoise,vec3(q.xz*.021,.37)).b*.62+texture(tNoise,vec3(q.xz*.0047+.3,.71)).b*.5;cov=clamp((cov-.56)*4.6+uCover,0.,1.);
 float top=mix(.35,1.,cov),prof=smoothstep(0.,.10,y)*smoothstep(top,top*.45,y);float b=texture(tNoise,q*vec3(.075,.11,.075)).r;
 float d=(b*1.18+.02)*prof-(1.-cov)*.62-.17;if(d<=0.)return 0.;if(fine){float e=texture(tNoise,q*vec3(.42,.5,.42)).g*.7+texture(tNoise,q*1.7).g*.3;d-=(1.-e)*.62*(1.-smoothstep(.02,.62,d));}return clamp(d*4.6,0.,1.);}
void main(){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz);float cam=uAlt;vec3 o=vec3(0.,cam,0.);o.xz=vec2(0.);
 /* walk only where the layer is */
 float t0=0.,t1=90.;float hz=-sqrt(cam/3180.);
 if(cam>uTop){if(d.y>hz*.6){gl_FragColor=vec4(0.,0.,0.,1.);gDepth=vec4(1e3);return;}float a=1./12720.,b=d.y,c=cam-uTop,q=b*b-4.*a*c*(1.-d.y*d.y);if(q<0.){gl_FragColor=vec4(0.,0.,0.,1.);gDepth=vec4(1e3);return;}t0=(2.*c)/(-b+sqrt(q));c=cam-uBase;q=b*b-4.*a*c*(1.-d.y*d.y);if(q>0.)t1=min(t1+t0,(2.*c)/(-b+sqrt(q)));else t1=t0+60.;}
 else if(cam>uBase){if(d.y>0.)t1=min(t1,(uTop-cam)/max(d.y,1e-3));else t1=min(t1,(cam-uBase)/max(-d.y,1e-3));}
 else{if(d.y<=.002){gl_FragColor=vec4(0.,0.,0.,1.);gDepth=vec4(1e3);return;}t0=(uBase-cam)/d.y;t1=min(t0+60.,(uTop-cam)/d.y);}
 if(t0>140.){gl_FragColor=vec4(0.,0.,0.,1.);gDepth=vec4(1e3);return;}
 float T=1.,dep=0.,wsum=0.;vec3 C=vec3(0.);float mu=dot(d,uSun);float g1=.62,g2=-.22;float ph=mix((1.-g2*g2)/pow(1.+g2*g2-2.*g2*mu,1.5),(1.-g1*g1)/pow(1.+g1*g1-2.*g1*mu,1.5),.55)*.0796*PI*1.15;
 vec3 up=sky(normalize(vec3(uSun.x*-.3,1.,uSun.z*-.3))).rgb,dnw=sky(normalize(vec3(-uSun.x,.06,-uSun.z)+vec3(1e-3))).rgb;
 vec3 sc=uSunCol*sunT(Rg+uTop,uSun.y);float n=uSteps,j=fract(ign(gl_FragCoord.xy)+uSeed),L=t1-t0,near=min(L,4.+cam*.6);
 for(float i=0.;i<n;i++){float k=(i+j)/n,k2=k*k,t=t0+mix(k*near,L*k2,smoothstep(.0,1.,k)),dt=(mix(near,L*2.*k,k)+.02)/n;vec3 p=o+d*t;p.y-=0.;float h=hgt(vec3(p.x,p.y,p.z));
  float den=dn(vec3(p.x,h,p.z)-vec3(0.,uCamKm.y,0.),h,t<45.);if(den>.002){float l=0.;float s=.09;for(int q=0;q<4;q++){vec3 pp=p+uSun*s;float hh=hgt(pp);l+=dn(vec3(pp.x,hh,pp.z)-vec3(0.,uCamKm.y,0.),hh,q<2)*s*1.05;s*=2.1;}
    float y=clamp((h-uBase)/(uTop-uBase),0.,1.),sig=den*9.;float b1=exp(-l*8.),b2=exp(-l*1.7)*.42,pow_=1.-exp(-den*7.-l*2.);
    vec3 S=sc*ph*(b1+b2)*mix(.62,1.,pow_)+mix(dnw*.5,up*1.15+dnw*.35,.35+.65*y)*mix(1.9,3.,y)*uDark;
    float a=1.-exp(-sig*dt);C+=T*a*S;dep+=T*a*t;wsum+=T*a;T*=1.-a;if(T<.015){T=0.;break;}}}
 float D=wsum>0.?dep/wsum:1e3;/* the air between here and there */
 if(wsum>0.){vec4 a=sky(normalize(vec3(d.x,min(d.y,hz*.5-.004),d.z)));float ap=1.-exp(-D/mix(38.,95.,clamp(cam/22.,0.,1.)));C=mix(C,a.rgb*20.*(1.-T),ap);}
 float fd=1.-smoothstep(70.,140.,t0);C*=fd;T=mix(1.,T,fd);
 gl_FragColor=vec4(C,T);gDepth=vec4(D);}`;
export const mixFrag = /* glsl */`uniform sampler2D tNow,tOld,tDepth;uniform mat4 uInv,uPrev;uniform vec3 uMove;uniform vec2 uPx;uniform float uKeep;varying vec2 vUv;
void main(){vec4 c=texture(tNow,vUv),lo=c,hi=c,av=c;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){if(x==0&&y==0)continue;vec4 q=texture(tNow,vUv+vec2(x,y)*uPx);lo=min(lo,q);hi=max(hi,q);av+=q;}av/=9.;
 vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz);float D=min(texture(tDepth,vUv).r,400.);vec4 p=uPrev*vec4(d*D+uMove,1.);vec2 uv=p.xy/p.w*.5+.5;float ok=(p.w>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.)?1.:0.;
 vec4 h=texture(tOld,uv);vec4 e=(hi-lo)*.35+.004;h=clamp(h,lo-e,hi+e);gl_FragColor=mix(mix(c,av,.55),h,uKeep*ok);}`;

/* the whole backdrop: sky, Sun or Moon, stars, sea or Earth, and the clouds on top */
export const backFrag = ATMO + TRANS + SKY + /* glsl */`
uniform mat4 uInv;uniform sampler2D tCloud,tEarth,tEarthWide;uniform float uClouds,uNight,uOrbit,uTime,uGain,uCirrus,uSunSize,uEnv,uDeck;uniform vec3 uSunCol,uSea;uniform mat3 uSpin;varying vec2 vUv;varying vec3 vDir;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.,s=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<7;i++){a+=s*vn(p);p=m*p+3.1;s*=.52;}return a;}
float star(vec3 d){vec3 a=abs(d);vec2 p;float s;if(a.x>a.y&&a.x>a.z){p=d.yz/a.x;s=1.;}else if(a.y>a.z){p=d.xz/a.y;s=2.;}else{p=d.xy/a.z;s=3.;}p*=210.;vec2 i=floor(p),f=fract(p)-.5;float h=h2(i+s*71.);vec2 o=(vec2(h2(i+3.7*s),h2(i+9.2*s))-.5)*.6;float m=pow(h2(i+17.1*s),14.);return step(.972,h)*exp(-dot(f-o,f-o)*60.)*(.12+2.6*m);}
void main(){
#ifdef DOME
 vec3 d=normalize(vDir);
#else
 vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz);
#endif
 float r=Rg+uAlt;vec3 o=vec3(0.,r,0.);vec4 s=sky(d);vec3 c=s.rgb*20.*mix(vec3(1.),uSunCol/20.,1.);
 vec2 G=ray(o,d,Rg);bool land=G.x>0.&&G.x<1e8;float mu=dot(d,uSun);
 if(land){vec3 p=o+d*G.x,n=normalize(p);float nl=max(0.,dot(n,uSun));vec3 st=sunT(Rg+.01,dot(n,uSun)),base;float cl=0.;
  if(uOrbit>.5){vec3 q=uSpin*n;float lat=asin(clamp(q.y,-1.,1.)),lon=atan(q.x,q.z);vec2 w=vec2(lon/(2.*PI)+.5,lat/PI+.5);base=pow(texture(tEarthWide,w).rgb,vec3(2.2));
    float sea=smoothstep(.02,.05,base.b-base.r*1.15);vec3 hf=normalize(uSun-d);float gl=pow(max(0.,dot(n,hf)),180.)*3.;
    vec2 g=vec2(degrees(lon),degrees(lat));vec2 wv=vec2(fbm(g*.8+4.),fbm(g*.8+9.))-.5;float k0=texture(tEarth,w+wv*.004).g,dt=fbm(g*2.6+wv*2.4)*.45+fbm(g*9.+wv*5.)*.33+fbm(g*37.)*.22;cl=smoothstep(.36,.66,k0*.62+(dt-.5)*1.25*smoothstep(.02,.35,k0)+.06);cl*=.96;
    base=pow(base,vec3(1.3))*2.6+sea*vec3(-.004,.002,.018);c=mix(base,vec3(.86),cl)/PI*uSunCol*st*nl*1.35+sea*(1.-cl)*gl*st*uSunCol*.09;c=c*s.a+s.rgb*uSunCol*vec3(.62,.66,.74);}
  else{float t=G.x;vec3 m=vec3(0.);vec3 h=normalize(uSun-d);vec2 w=p.xz*2.+uTime*.01;float k=vn(w*3.)+vn(w*7.);vec3 nn=normalize(vec3((k-1.)*.05,1.,(vn(w*4.+9.)-.5)*.05));float sp=pow(max(0.,dot(nn,h)),260.)*7.+pow(max(0.,dot(nn,h)),30.)*.12;
    base=uSea/PI*(nl*st*uSunCol+.4*s.rgb*20.)+sp*st*uSunCol*.05;c=base*s.a+s.rgb*uSunCol;
    #ifdef DOME
     if(uDeck>0.){vec3 dk=(st*uSunCol*(.2+.8*nl)*.27+.12*uSunCol*sky(vec3(0.,1.,0.)).rgb*3.)*uDeck;c=mix(c,dk,.8*exp(-t/160.)*min(1.,uDeck*3.));}
    #endif
   }}
 else{float T=s.a;/* thin high cloud */
  if(uCirrus>0.&&d.y>.0){vec2 q=d.xz/(d.y+.12)*1.4;float k=fbm(q*vec2(1.,3.2)+fbm(q*2.)*1.2+uTime*.002);k=smoothstep(.5,.95,k)*smoothstep(0.,.2,d.y)*uCirrus;c=mix(c,uSunCol*sunT(r,uSun.y)*.16+c*.6,k*.6);}
  if(uNight>0.||uOrbit>.5){c+=star(d)*vec3(.9,.95,1.)*(uOrbit>.5?.5:.55)*T*T*uGain;}
  #ifndef DOME
  float ang=acos(clamp(mu,-1.,1.));float disc=smoothstep(uSunSize,uSunSize*.86,ang);vec3 tint=sunT(r,uSun.y);
  if(uNight>.5){/* the Moon, with its dark seas */vec3 u=normalize(cross(uSun,vec3(0.,1.,0.))),v=cross(u,uSun);vec2 q=vec2(dot(d,u),dot(d,v))/uSunSize;float m=.55+.45*smoothstep(.35,.62,fbm(q*2.2+3.3));c+=disc*tint*vec3(1.,.97,.9)*m*2.1;c+=tint*vec3(.7,.8,1.)*.035*exp(-ang*9.);}
  else{c+=disc*tint*uSunCol*(uOrbit>.5?30.:12.);c+=tint*uSunCol*(.10*exp(-ang*26.)+.02*exp(-ang*7.));}
  #endif
 }
 #ifndef DOME
 if(uClouds>.5){vec2 px=.75/vec2(textureSize(tCloud,0));vec4 k=(texture(tCloud,vUv+px*vec2(.5,1.))+texture(tCloud,vUv+px*vec2(-1.,.5))+texture(tCloud,vUv+px*vec2(-.5,-1.))+texture(tCloud,vUv+px*vec2(1.,-.5)))*.25;c=c*k.a+k.rgb;}
 #endif
 gl_FragColor=vec4(c*uGain,1.);
 #ifndef DOME
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 float gn=h2(gl_FragCoord.xy+fract(uTime)*61.)-.5;gl_FragColor.rgb+=gn*.012;
 #endif
}`;
