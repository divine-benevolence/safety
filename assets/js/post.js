/* What happens after the picture is drawn: light spills over a little, as it does in every real lens, then the film
   answers, and, when the page is a window, the frame of the window is cut around it. The frame is not an image. For
   every pixel a ray runs from your eye through the glass, and where it meets the wall behind, there is wall. */
import * as T from 'three';
import { FS } from './sky.js';

const DOWN = `varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(float x,float y){vec3 c=texture(t,vUv+vec2(x,y)*px).rgb;return first>.5?min(c,vec3(24.)):c;}
void main(){vec3 e=s(0.,0.),a=s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.),b=s(0.,2.)+s(-2.,0.)+s(2.,0.)+s(0.,-2.),c=s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.);vec3 o=e*.125+a*.03125+b*.0625+c*.125;
 if(first>.5){float l=max(o.r,max(o.g,o.b));o*=.18+.82*smoothstep(.8,2.4,l);}gl_FragColor=vec4(o,1.);}`;
const UP = `varying vec2 vUv;uniform sampler2D t,u;uniform vec2 px;vec3 s(float x,float y){return texture(t,vUv+vec2(x,y)*px).rgb;}
void main(){vec3 o=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.);gl_FragColor=vec4(texture(u,vUv).rgb+o/16.*.85,1.);}`;
const LAST = `varying vec2 vUv;uniform sampler2D t,b,far;uniform vec2 px,uRes;uniform sampler2D tZ;uniform vec3 uLens;uniform float uBloom,uTime,uVig,uFrame,uDeep,uPrint,uWave;uniform vec3 uEye;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
/* depth of field: uLens is near, where it is sharp, and how wide the lens is open */
float dist(vec2 u){float z=texture(tZ,u).r;return 2.*uLens.x*3000./(3000.+uLens.x-(2.*z-1.)*(3000.-uLens.x));}
float coc(vec2 u){float z=dist(u);return clamp(uLens.z*(1.-uLens.y/z),-1.,1.);}
vec3 soft(vec2 u,vec3 c){float k=abs(coc(u)),a=h2(gl_FragCoord.xy)*6.283;vec3 s=c;float w=1.;for(int i=1;i<30;i++){float f=float(i),r=sqrt(f/30.);vec2 o=vec2(cos(f*2.39996+a),sin(f*2.39996+a))*r*.017*vec2(uRes.y/uRes.x,1.);float q=abs(coc(u+o*max(k,.25)));float m=smoothstep(r*.9-.15,r*.9+.05,max(q,k*step(dist(u)-.3,dist(u+o*k))));s+=min(texture(t,u+o*max(k,.25)).rgb,vec3(12.))*m;w+=m;}return s/w;}
void main(){float asp=uRes.x/uRes.y;vec2 p=(vUv-.5)*vec2(asp,1.),H=vec2(asp,1.)*.5;vec2 uv=vUv;
 /* the wave that turns the print into a window: it runs out from the middle and bends what it passes */
 float rr=length(p),ring=rr-uWave*1.35,bend=uWave>0.&&uWave<1.?exp(-ring*ring*90.)*(1.-uWave):0.;uv+=normalize(p+1e-5)*bend*.045/vec2(asp,1.);
 float k=dot(p,p);vec2 ca=p/vec2(asp,1.)*k*.0016;vec3 c=vec3(texture(t,uv+ca).r,texture(t,uv).g,texture(t,uv-ca).b);
 if(uLens.z>0.)c=soft(uv,c);c+=texture(b,uv).rgb*uBloom;c*=1.-uVig*smoothstep(.15,1.1,k);c+=bend*vec3(.10,.13,.16);
 if(uFrame>.001){/* uEye: where the eye is, in heights of the window; z is how far before the glass */
  float R=.045,d0=uDeep*uFrame,z=0.,w=0.,hit=0.,last=box(p,H,R);const int N=14;
  if(last>0.)hit=1.;else for(int i=1;i<=N;i++){z=d0*float(i)/float(N);vec2 q=uEye.xy+(p-uEye.xy)*(uEye.z+z)/uEye.z;float s=box(q,H,R);if(s>0.){w=(float(i)-s/max(s-last,1e-5))/float(N);hit=1.;break;}last=s;}
  vec2 q=uEye.xy+(p-uEye.xy)*(uEye.z+w*d0)/uEye.z;
  if(hit>.5){vec2 e=.0015*vec2(1.,0.);vec2 n=-normalize(vec2(box(q+e.xy,H,R)-box(q-e.xy,H,R),box(q+e.yx,H,R)-box(q-e.yx,H,R))+1e-6);
   /* milled metal, lit by whatever is outside */
   vec3 out_=texture(far,clamp(vUv+n*vec2(.10,.14),.02,.98)).rgb,sky_=texture(far,vec2(.5,.9)).rgb;float seam=smoothstep(.70,.72,w),lip=smoothstep(.10,.0,w),br=.9+.2*vn(vec2(dot(q,vec2(n.y,-n.x))*900.,w*4.));
   vec3 m=vec3(.026,.029,.033)+out_*mix(.05,.24,w*w)*br+sky_*max(0.,n.y)*.10;m=mix(m,vec3(.006)+out_*.035,seam);m+=lip*(.05+.25*out_+sky_*.25*max(0.,n.y+.3))*.5;c=mix(c,m,uFrame);}
  else{/* the corner where wall meets glass is a little darker */float s=box(uEye.xy+(p-uEye.xy)*(uEye.z+d0)/uEye.z,H,R);c*=1.-.45*uFrame*exp(s*55.);}
 }
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 vec3 o=gl_FragColor.rgb;
 /* the same picture as a print on paper */
 float pr=uPrint*(uWave>0.?smoothstep(-.02,.02,ring):1.);if(pr>0.){float l=dot(o,vec3(.3,.55,.15));vec3 ink=mix(vec3(.10,.09,.10),vec3(.93,.90,.83),smoothstep(.0,1.,pow(l,.85)));ink=mix(ink,o*vec3(1.02,.98,.88)+.05,.42);ink*=.94+.10*vn(vUv*uRes/2.2)+.05*(vn(vUv*uRes/vec2(40.,1.4))-.5);o=mix(o,ink,pr);}
 o+=(h2(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.016;gl_FragColor=vec4(o,1.);}`;

export function createPost(R) {
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const mat = (f, u, o = {}) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o }), v = value => ({ value });
  const dU = { t: v(null), px: v(new T.Vector2()), first: v(0) }, uU = { t: v(null), u: v(null), px: v(new T.Vector2()) };
  const U = { t: v(null), b: v(null), far: v(null), px: v(new T.Vector2()), uRes: v(new T.Vector2(1, 1)), uBloom: v(.10), uTime: v(0), uVig: v(.16), uFrame: v(0), uDeep: v(.07), uPrint: v(0), uWave: v(0), uEye: v(new T.Vector3(0, 0, 1.74)), tZ: v(null), uLens: v(new T.Vector3(.05, 40, 0)) };
  const dM = mat(DOWN, dU), uM = mat(UP, uU), lM = mat(LAST, U, { toneMapped: true });
  let main = null, D = [], UPS = [], w = 1, h = 1, samples = 4;
  const rt = (a, b) => new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  const run = (m, t) => { quad.material = m; R.setRenderTarget(t); R.render(qs, qc); };
  function size(W, H, s = samples) { if (main && W === w && H === h && s === samples) return; w = W; h = H; samples = s; main?.dispose(); [...D, ...UPS].forEach(t => t.dispose()); main = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples, generateMipmaps: false, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) }); U.tZ.value = main.depthTexture; D = []; UPS = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); D.push(rt(a, b)); if (i < 5) UPS.push(rt(a, b)); } U.uRes.value.set(w, h); U.px.value.set(1 / w, 1 / h); }
  function finish() {
    let src = main.texture, a = w, b = h; D.forEach((t, i) => { dU.t.value = src; dU.px.value.set(1 / a, 1 / b); dU.first.value = i ? 0 : 1; run(dM, t); src = t.texture; a = t.width; b = t.height; });
    for (let i = 4; i >= 0; i--) { uU.t.value = src; uU.u.value = D[i].texture; uU.px.value.set(1 / a, 1 / b); run(uM, UPS[i]); src = UPS[i].texture; a = D[i].width; b = D[i].height; }
    U.t.value = main.texture; U.b.value = src; U.far.value = UPS[4].texture; run(lM, null);
  }
  return { U, size, finish, get target() { return main; } };
}
