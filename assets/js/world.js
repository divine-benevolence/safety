/* The world behind the text. One renderer, six places:
     orbit   408 km up, the real Earth below          night   above the clouds, by the light of the Moon
     day, evening   between the clouds                valley  the Parvati valley, from satellite pictures and measured heights
     bench   a table by a window                      sea     under water
   W.set(state) says where we are, W.frame(dt) draws it. The machine always sits at the origin. */
import * as T from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { FS, transFrag, skyFrag, noiseFrag, cloudFrag, mixFrag, backFrag } from './sky.js';
import { sea } from './hangar.js';

/* film: AgX, then a little more contrast and colour, the way a print is graded */
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) { color = AgXToneMapping( color ); float l = dot( color, vec3( .2126, .7152, .0722 ) ); color = max( mix( vec3( l ), color, 1.2 ), 0. ); return clamp( pow( color, vec3( 1.22 ) ) * 1.2, 0., 1. ); }`);
const V3 = T.Vector3, rad = Math.PI / 180, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const HF = { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false };

export function createWorld(canvas, { still = false } = {}) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputColorSpace = T.SRGBColorSpace; R.info.autoReset = true;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .4, 90000), rig = new T.Group(); scene.add(rig);
  const slotA = new T.Group(); rig.add(slotA);
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 90 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 3; scene.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xffffff, 0); scene.add(fill, fill.target);
  const pm = new T.PMREMGenerator(R); let env = null;

  /* ── small passes ── */
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const pass = (frag, u, o = {}) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const run = (m, rt, slice) => { quad.material = m; R.setRenderTarget(rt, slice); R.render(qs, qc); };
  const old = [R.toneMapping]; const raw = f => { const t = R.toneMapping; R.toneMapping = T.NoToneMapping; f(); R.toneMapping = t; R.setRenderTarget(null); };
  const trans = new T.WebGLRenderTarget(256, 64, HF), skyRT = new T.WebGLRenderTarget(160, 256, HF);
  raw(() => run(pass(transFrag, {}), trans));
  const noise = new T.WebGL3DRenderTarget(96, 96, 96, { depthBuffer: false }); Object.assign(noise.texture, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: T.UnsignedByteType });
  let noiseMade = false; const makeNoise = () => { if (noiseMade) return; noiseMade = true; const m = pass(noiseFrag, { uZ: { value: 0 } }); raw(() => { for (let i = 0; i < 96; i++) { m.uniforms.uZ.value = (i + .5) / 96; run(m, noise, i); } }); };

  const U = { tTrans: { value: trans.texture }, tSky: { value: skyRT.texture }, uAlt: { value: 3 }, uSun: { value: new V3(0, 1, 0) }, uSunCol: { value: new V3(20, 20, 20) }, uInv: { value: new T.Matrix4() } };
  const skyM = pass(skyFrag, { tTrans: U.tTrans, uAlt: U.uAlt, uSunY: { value: 1 } });
  const cloudU = { ...U, tNoise: { value: noise.texture }, uCamKm: { value: new V3() }, uBase: { value: 1 }, uTop: { value: 3 }, uCover: { value: .5 }, uSeed: { value: 0 }, uSteps: { value: 54 }, uDark: { value: 20 } };
  const cloudM = pass(cloudFrag, cloudU);
  const mixU = { tNow: { value: null }, tOld: { value: null }, tDepth: { value: null }, uInv: U.uInv, uPrev: { value: new T.Matrix4() }, uMove: { value: new V3() }, uPx: { value: new T.Vector2() }, uKeep: { value: .9 } };
  const mixM = pass(mixFrag, mixU);
  const white = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); white.needsUpdate = true;
  const backU = { ...U, tCloud: { value: null }, tEarth: { value: white }, tEarthWide: { value: white }, uClouds: { value: 0 }, uNight: { value: 0 }, uOrbit: { value: 0 }, uTime: { value: 0 }, uGain: { value: .1 }, uCirrus: { value: 0 }, uSunSize: { value: .0085 }, uEnv: { value: 0 }, uDeck: { value: 0 }, uSea: { value: new V3(.008, .024, .04) }, uSpin: { value: new T.Matrix3() } };
  const backM = pass(backFrag, backU, { toneMapped: true }); const back = new T.Mesh(new T.PlaneGeometry(2, 2), backM); back.frustumCulled = false; back.renderOrder = -10; scene.add(back);
  const domeM = new T.ShaderMaterial({ defines: { DOME: 1 }, uniforms: backU, side: T.BackSide, depthWrite: false, toneMapped: false, fragmentShader: backFrag, vertexShader: 'varying vec2 vUv;varying vec3 vDir;void main(){vUv=uv;vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}' });
  const domeS = new T.Scene(); domeS.add(new T.Mesh(new T.SphereGeometry(50, 64, 32), domeM));

  let cloudRT = null, hist = [], depthTex = null, flip = 0, W = 1, H = 1, scale = .5, fresh = true;
  function sizeClouds() { const w = Math.max(64, Math.round(W * scale)), h = Math.max(64, Math.round(H * scale)); cloudRT?.dispose(); hist.forEach(t => t.dispose()); cloudRT = new T.WebGLRenderTarget(w, h, { ...HF, count: 2 }); hist = [0, 1].map(() => new T.WebGLRenderTarget(w, h, HF)); mixU.uPx.value.set(1 / w, 1 / h); fresh = true; }

  /* ── the valley ── */
  let valley = null, valleyP = null; const PATH = [[88, 356], [170, 352], [262, 374], [340, 412], [420, 442], [512, 458], [600, 512], [690, 560], [765, 580], [812, 640], [845, 720]];
  function loadValley() { return valleyP ??= (async () => {
    const [col, hi] = await Promise.all([new T.TextureLoader().loadAsync('assets/tex/valley.webp'), createImageBitmap(await (await fetch('assets/tex/valley-height.png')).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })]);
    const N = hi.width, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(hi, 0, 0); const d = x.getImageData(0, 0, N, N).data, h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 10 + 1000;
    const S = 36000, n = 640, g = new T.PlaneGeometry(S, S, n, n); g.rotateX(-Math.PI / 2); const p = g.attributes.position; const at = (u, v) => { u = cl(u, 0, .9999) * (N - 1); v = cl(v, 0, .9999) * (N - 1); const i = u | 0, j = v | 0, a = u - i, b = v - j; return (h[j * N + i] * (1 - a) + h[j * N + i + 1] * a) * (1 - b) + (h[(j + 1) * N + i] * (1 - a) + h[(j + 1) * N + i + 1] * a) * b; };
    for (let i = 0; i < p.count; i++) p.setY(i, at(p.getX(i) / S + .5, p.getZ(i) / S + .5)); g.computeVertexNormals();
    col.colorSpace = T.SRGBColorSpace; col.anisotropy = 16;
    const hd = new T.DataTexture(h, N, N, T.RedFormat, T.FloatType); hd.needsUpdate = true; const ht = hd;
    const m = new T.ShaderMaterial({ uniforms: { ...U, uGain: backU.uGain, tCol: { value: col }, tH: { value: ht }, uPos: { value: new V3() } }, vertexShader: 'varying vec2 vUv;varying vec3 vN,vW;void main(){vUv=vec2(position.x,position.z)/36000.+.5;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `#define PI 3.14159265
      const float Rg=6360.,Rt=6460.;` + `uniform sampler2D tTrans;uniform sampler2D tSky;uniform float uAlt,uGain;uniform vec3 uSun,uSunCol,uPos;uniform sampler2D tCol,tH;varying vec2 vUv;varying vec3 vN,vW;
      vec3 sunT(float r,float mu){float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(r*r-Rg*Rg,0.)),d=r*mu,D=max(0.,-d+sqrt(max(0.,d*d-r*r+Rt*Rt))),a=Rt-r,b=rho+H;return texture(tTrans,clamp(vec2((D-a)/(b-a),rho/H),.002,.998)).rgb;}
      vec4 sky(vec3 d){float r=Rg+uAlt,beta=PI-asin(clamp(Rg/r,0.,1.)),el=acos(clamp(d.y,-1.,1.)),v;if(el>beta)v=.5-.5*sqrt(clamp((el-beta)/(PI-beta),0.,1.));else v=.5+.5*sqrt(clamp((beta-el)/beta,0.,1.));float az=acos(clamp(dot(normalize(d.xz+1e-6),normalize(uSun.xz+1e-6)),-1.,1.))/PI;return texture(tSky,vec2(az,v>.5?max(v,.504):min(v,.496)));}
      float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 n=normalize(vN),v=vW-cameraPosition;float D=length(v),near=1.-smoothstep(1500.,9000.,D);vec2 m=vUv*36000.;vec2 mu=abs(mod(vUv+1.,2.)-1.);vec3 a=texture(tCol,vec2(mu.x,1.-mu.y)).rgb;
       float f=vn(m*.021)*.34+vn(m*.057)*.26+vn(m*.16)*.22+vn(m*.43)*.18;f=clamp((f-.5)*1.7+.5,0.,1.);float l=dot(a,vec3(.3,.5,.2));float snow=smoothstep(.35,.6,l);vec3 q=vec3(vn(m*.05+7.)-.5,0.,vn(m*.05+19.)-.5);n=normalize(n+q*(.55-.25*snow)*near+vec3(vn(m*.012)-.5,0.,vn(m*.012+5.)-.5)*.25*near);
       a*=mix(1.,mix(.35+1.3*f,.84+.32*f,snow),.35+.65*near);
       /* a ray towards the Sun over the measured heights: real shadows of real mountains */
       float sh=1.;vec3 p=vec3(m.x,0.,m.y);p.y=texture(tH,mu).r+14.;for(int i=1;i<20;i++){float t=pow(float(i)/20.,1.6)*9000.;vec3 s=p+uSun*t;float hh=texture(tH,abs(mod(s.xz/36000.+1.,2.)-1.)).r;sh=min(sh,smoothstep(-60.,60.,s.y-hh));}
       float nl=max(0.,dot(n,uSun));vec3 st=sunT(Rg+3.5,uSun.y);vec3 up=sky(vec3(0.,1.,0.)).rgb*uSunCol;vec3 c=a*(st*uSunCol*nl*sh/PI*1.25+up*(.55+.45*n.y)*1.05+a*.02*uSunCol);
       vec3 d=v/D;vec4 s=sky(normalize(vec3(d.x,max(d.y,-.02)*.5+.012,d.z)));float hz=1.-exp(-D/(24000.+9000.*max(0.,uAlt-3.)));float low=exp(-max(0.,vW.y+uPos.y-2600.)/900.);hz=clamp(hz*(1.+.35*low),0.,1.);c=mix(c,s.rgb*uSunCol*vec3(.93,.97,1.05),hz);
       gl_FragColor=vec4(c*uGain,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }` });
    const mesh = new T.Group(); mesh.visible = false; scene.add(mesh); const mir = u => Math.abs(((u + 1) % 2 + 2) % 2 - 1);
    const g2 = new T.PlaneGeometry(S * 3.4, S * 3.4, 360, 360); g2.rotateX(-Math.PI / 2); { const p = g2.attributes.position, ix = g2.index.array, keep = []; for (let i = 0; i < p.count; i++) p.setY(i, at(mir(p.getX(i) / S + .5), mir(p.getZ(i) / S + .5))); g2.computeVertexNormals(); const inn = i => Math.abs(p.getX(i)) < S * .497 && Math.abs(p.getZ(i)) < S * .497; for (let i = 0; i < ix.length; i += 3) if (!(inn(ix[i]) && inn(ix[i + 1]) && inn(ix[i + 2]))) keep.push(ix[i], ix[i + 1], ix[i + 2]); g2.setIndex(keep); }
    for (const q of [g, g2]) { const o = new T.Mesh(q, m); o.frustumCulled = false; if (q === g2) o.position.y = -25; mesh.add(o); }
    const curve = new T.CatmullRomCurve3(PATH.map(([a, b]) => new V3((a / 900 - .5) * S, 0, (b / 900 - .5) * S))); const len = curve.getLength();
    valley = { mesh, m, at: (x, z) => at(x / S + .5, z / S + .5), curve, len, s: 0 }; return valley; })(); }

  /* ── the bench ── */
  const bench = new T.Group(); bench.visible = false; scene.add(bench); let studioEnv = null, benchP = null;
  function loadBench() { return benchP ??= (async () => { const e = await new EXRLoader().loadAsync('assets/tex/lobby.exr');
    /* a slab of honed slate: split layers, a few pale veins, a little dust */
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: 0, envMapIntensity: .3 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vS;float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float a=0.,s=.5;for(int i=0;i<6;i++){a+=s*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+2.;s*=.5;}return a;}
        float slab(vec2 p){vec2 w=vec2(fb(p*.11),fb(p*.11+7.))*3.;float l=fb(p*.16+w);return l*.9+floor(fb(p*.09+w*.5)*9.)*.045+fb(p*2.4)*.10+fb(p*11.)*.035;}`)
        .replace('#include <color_fragment>', `float sl=slab(vS);vec2 w=vec2(fb(vS*.13+3.),fb(vS*.13+11.));float ve=pow(1.-abs(fb(vS*.08+w*2.4)*2.-1.),26.);diffuseColor.rgb=mix(vec3(.0035,.0055,.0085),vec3(.012,.0165,.024),smoothstep(.35,.95,sl))+vec3(.020,.025,.032)*ve*.5;diffuseColor.rgb*=.8+.4*vn(vS*38.);float pool=exp(-dot(vS,vS)/520.);diffuseColor.rgb*=.12+.88*pool;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(1.,.50+.34*fb(vS*.7+5.)+.1*vn(vS*30.),pool),.2,1.);')
        .replace('#include <normal_fragment_maps>', `{float e=.03;vec2 g=vec2(slab(vS+vec2(e,0.))-sl,slab(vS+vec2(0.,e))-sl)/e;normal=normalize(normal-(viewMatrix*vec4(g.x,0.,-g.y,0.)).xyz*.085);}`); };
    const top = new T.Mesh(new T.PlaneGeometry(260, 260), m); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; bench.add(top); e.mapping = T.EquirectangularReflectionMapping; studioEnv = pm.fromEquirectangular(e).texture; bench.userData.top = top; })(); }

  /* ── the sea: water as a backdrop, drifting specks, a sandy bottom ── */
  const seaU = { uInv: U.uInv, uDepth: { value: 10 }, uTime: backU.uTime, uWater: { value: new T.Color() }, uLight: { value: 1 } };
  const SEA = `vec3 water(vec3 d,float dep){float up=d.y*.5+.5;float l=exp(-dep*.0075);vec3 deep=mix(vec3(.0008,.0042,.0095),vec3(.002,.018,.030),l),mid=mix(vec3(.0016,.012,.026),vec3(.012,.080,.108),l),top=mix(vec3(.006,.040,.080),vec3(.20,.56,.60),l*l);return up<.5?mix(deep,mid,smoothstep(.12,.5,up)):mix(mid,top,pow((up-.5)*2.,1.5));}`;
  const seaM = pass(`varying vec2 vUv;uniform mat4 uInv;uniform float uDepth,uTime;${SEA}
    float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    void main(){vec4 f=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz);vec3 c=water(d,uDepth);float sh=exp(-uDepth*.018);
    /* light falling in shafts from a moving surface */vec3 s=normalize(vec3(.35,1.,.2));vec3 r=d-s*dot(d,s);float a=atan(dot(r,normalize(cross(s,vec3(0.,0.,1.)))),dot(r,normalize(cross(s,vec3(1.,0.,0.)))));float g=pow(vn(vec2(a*7.,uTime*.11)),2.)*.7+pow(vn(vec2(a*19.+4.,uTime*.17)),3.)*.6;c+=vec3(.16,.52,.55)*g*mix(.18,1.,sh)*smoothstep(-.3,.8,dot(d,s));
    if(d.y>.02){vec2 q=d.xz/d.y*uDepth*.12;float k=0.;for(int i=0;i<3;i++){k+=pow(1.-abs(vn(q*(1.+float(i)*.9)+uTime*.35*vec2(1.,.6)*(i==1?-1.:1.))*2.-1.),5.);}float w=smoothstep(.5,.78,d.y);c+=(vec3(.30,.55,.55)*w+vec3(.1,.24,.25))*k*exp(-uDepth*.075)*smoothstep(.02,.4,d.y);}
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(h2(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.014;}`, seaU, { toneMapped: true });
  const SN = 1500, sp = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i++) sp[i] = Math.random(); const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
  const snowM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: backU.uTime, uAmt: { value: 1 }, uPx: { value: 1 } }, vertexShader: 'uniform float uTime,uPx;varying float vA;void main(){vec3 p=position;float s=fract(p.x*91.7);p=fract(p+vec3(-uTime*.012*(.6+s*.5),-uTime*.004,uTime*.003*s)+vec3(cameraPosition)*.0)*vec3(90.,60.,90.)-vec3(45.,30.,45.);vec4 v=viewMatrix*vec4(p,1.);float d=-v.z;vA=smoothstep(2.,7.,d)*smoothstep(60.,12.,d);gl_PointSize=uPx*(.5+s*1.1)*(46./max(d,2.));gl_Position=projectionMatrix*v;}', fragmentShader: 'uniform float uAmt;varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.42,.62,.62),smoothstep(1.,.0,r)*vA*.34*uAmt);}' });
  const snow = new T.Points(sg, snowM); snow.frustumCulled = false; snow.visible = false; scene.add(snow);
  const sandM = new T.ShaderMaterial({ uniforms: { uDepth: seaU.uDepth, uTime: backU.uTime, uL: { value: 1 } }, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec3 vW;uniform float uDepth,uTime,uL;${SEA}
    float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float a=0.,s=.5;for(int i=0;i<5;i++){a+=s*vn(p);p=p*2.1+3.;s*=.5;}return a;}
    float H(vec2 p){return fb(p*.16)*1.4+.06*sin(p.x*5.+fb(p*.7)*7.)*fb(p*.3)+fb(p*3.)*.05;}
    void main(){vec2 p=vW.xz;float e=.05;vec3 n=normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),2.*e*1.6,H(p-vec2(0.,e))-H(p+vec2(0.,e))));vec3 L=normalize(vec3(.35,1.,.2));float k=0.;for(int i=0;i<2;i++)k+=pow(1.-abs(vn(p*(.35+float(i)*.3)+uTime*.22*(i==0?1.:-1.))*2.-1.),6.);
    vec3 a=mix(vec3(.16,.15,.115),vec3(.32,.31,.25),fb(p*1.3))*(.8+.4*fb(p*9.));vec3 lt=vec3(.17,.40,.40)*(pow(max(0.,dot(n,L)),2.)*1.1+k*.3+.05)+vec3(.9,.95,.85)*.55*exp(-dot(vW.xz,vW.xz)/190.)*max(0.,dot(n,normalize(vec3(-.4,.6,.7))));vec3 v=vW-cameraPosition;float D=length(v);vec3 c=a*lt*uL*1.5;c=mix(water(normalize(vec3(v.x,v.y*.12,v.z)),uDepth),c,exp(-D*.012));gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const sand = new T.Mesh(new T.PlaneGeometry(600, 600), sandM); sand.rotation.x = -Math.PI / 2; sand.visible = false; scene.add(sand);

  /* ── where we are ── */
  const S = { kind: '', alt: 12, sunEl: 30, sunAz: 40, sea: 10, wreck: false, heading: 0 }; let envKey = '', drift = 0, cloudSet = {};
  const LOOK = { day: { gain: .19, sun: 1, deck: 1, cir: .55 }, evening: { gain: .36, sun: 1, deck: 1, cir: .7 }, night: { gain: .15, sun: 1, deck: .9, cir: .2 }, valley: { gain: .185, sun: 1, deck: 0, cir: .8 }, orbit: { gain: .13, sun: 1, deck: 0, cir: 0 } };
  const earthTex = {}; function loadEarth() { return earthTex.p ??= Promise.all(['earth', 'earth-clouds'].map(n => new T.TextureLoader().loadAsync(`assets/tex/${n}.webp`))).then(([a, b]) => { for (const t of [a, b]) { t.wrapS = T.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = false; t.minFilter = T.LinearFilter; } backU.tEarthWide.value = a; backU.tEarth.value = b; }); }

  async function ready(kind) { if (kind === 'valley') await loadValley(); if (kind === 'bench') await loadBench(); if (kind === 'orbit') await loadEarth(); if (kind === 'day' || kind === 'night' || kind === 'evening') makeNoise(); }

  function light() { /* everything that follows from height and Sun */
    const air = !['sea', 'bench'].includes(S.kind), k = LOOK[S.kind]; back.visible = air; back.material = backM; bench.visible = S.kind === 'bench'; snow.visible = sand.visible = false; if (valley) valley.mesh.visible = S.kind === 'valley'; scene.fog = null; scene.background = null; sea.uCaustic.value = 0; fill.intensity = 0; sun.shadow.radius = 3;
    if (air) {
      const e = S.sunEl * rad, a = S.sunAz * rad; U.uSun.value.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); U.uAlt.value = Math.max(.003, S.alt); skyM.uniforms.uSunY.value = Math.sin(e);
      const night = S.kind === 'night'; night ? U.uSunCol.value.set(9.5, 11.6, 16.5).multiplyScalar(.62) : U.uSunCol.value.set(20, 20, 20); backU.uNight.value = night ? 1 : 0; backU.uOrbit.value = S.kind === 'orbit' ? 1 : 0; backU.uGain.value = k.gain * (S.gain || 1); backU.uCirrus.value = k.cir * cl(1.4 - S.alt / 14); backU.uDeck.value = k.deck * .9; backU.uSunSize.value = night ? .014 : .0062;
      cloudU.uDark.value = night ? 6.6 : 20;
      raw(() => run(skyM, skyRT));
      const key = [S.kind, S.alt.toFixed(1), S.sunEl.toFixed(0), S.sunAz.toFixed(0)].join(); if (key !== envKey) { envKey = key; const t = R.toneMapping; R.toneMapping = T.NoToneMapping; const n = pm.fromScene(domeS, 0, .1, 100); R.toneMapping = t; env?.dispose(); env = n; }
      scene.environment = env.texture; scene.environmentIntensity = S.kind === 'orbit' ? 1.2 : night ? 2.6 : 1;
      /* the same Sun for the machine, reddened by the air it came through */
      const m = Math.sin(e), h = Math.max(S.alt, .1), am = 1 / Math.max(.045, m + .15 * Math.pow(Math.max(.5, 93.9 - (90 - S.sunEl)), -1.25)); const q = [5.802, 13.558, 33.1].map((b, i) => Math.exp(-(b * 1e-3 * 8 * Math.exp(-h / 8) + 4.44e-3 * 1.2 * Math.exp(-h / 1.2) + [.65, 1.881, .085][i] * 1e-3 * 15 * (h > 40 ? 0 : 1)) * Math.min(am, 38)));
      const base = U.uSunCol.value; sun.color.setRGB(q[0] * base.x / 20, q[1] * base.y / 20, q[2] * base.z / 20); sun.intensity = backU.uGain.value * 20 * (night ? 3.4 : 1.25); sun.position.copy(U.uSun.value).multiplyScalar(40);
      const top = S.kind === 'night' ? 2.6 : 2.7; /* clouds sit below the machine, further down the higher it flies */
      const gap = S.kind === 'evening' ? .55 + S.alt * .06 : S.kind === 'night' ? .5 + S.alt * .07 : -1.15 + Math.pow(S.alt / 3.6, 1.05) * .62; cloudU.uTop.value = Math.max(1.6, S.alt - gap); cloudU.uBase.value = cloudU.uTop.value - mix(2.7, 2.0, ss(8, 20, S.alt)) * (S.kind === 'day' ? 1.15 : .85); cloudU.uCover.value = S.cover ?? (S.kind === 'day' ? .86 : S.kind === 'evening' ? .66 : .68);
    } else if (S.kind === 'bench') {
      scene.environment = studioEnv; scene.environmentIntensity = 1.0; scene.background = new T.Color(0x07080a); scene.fog = new T.Fog(0x07080a, 40, 120); sun.color.setRGB(1, .95, .88); sun.intensity = 5; sun.position.set(-16, 24, -20); sun.shadow.radius = 7; fill.color.setRGB(.55, .7, 1); fill.intensity = .5; fill.position.set(20, 14, 22); backU.uGain.value = 1;
    } else {
      const d = S.sea, l = Math.exp(-d * .0075); back.visible = true; back.material = seaM; seaU.uDepth.value = d; snow.visible = true; sand.visible = S.wreck; const w = new T.Color().setRGB(mix(.0016, .010, l), mix(.011, .085, l), mix(.024, .115, l)); scene.fog = new T.FogExp2(w, S.wreck ? .0085 : .009);
      sun.color.setRGB(.42, .85, .92); sun.intensity = mix(.7, 4.2, l) * (S.wreck ? 1.5 : 1); sun.position.set(14, 40, 8); fill.color.setRGB(.8, .95, 1); fill.intensity = mix(6.4, 1.6, l) * (S.wreck ? 2.2 : 1); fill.position.set(-14, 6, 26); sea.uCaustic.value = .55 * Math.exp(-d * .02); scene.environment = seaEnv(); scene.environmentIntensity = mix(1.15, 1.3, l); sandM.uniforms.uL.value = 1;
    }
  }
  let seaE = null; const seaEnv = () => { if (seaE) return seaE.texture; const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float u=normalize(p).y;gl_FragColor=vec4(mix(vec3(.004,.03,.045),vec3(.10,.42,.5),smoothstep(-.3,1.,u)),1.);}' }))); const t = R.toneMapping; R.toneMapping = T.NoToneMapping; seaE = pm.fromScene(s, .03); R.toneMapping = t; return seaE.texture; };

  function set(o) { const k = S.kind; Object.assign(S, o); if (k !== S.kind) fresh = true; light(); }
  function resize(w, h, dpr) { W = Math.round(w * dpr); H = Math.round(h * dpr); R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; snowM.uniforms.uPx.value = dpr; sizeClouds(); }

  const pv = new T.Matrix4(), rot = new T.Matrix4(), lastPos = new V3(), prevCam = new V3(), UP = new V3(0, 1, 0); let frameNo = 0;
  function frame(dt, view) {
    /* view: {pos, look, up, shift:[x,y]} in the machine's own frame, 20 units long */
    frameNo++; const t = backU.uTime.value += still ? 0 : dt; sea.uSeaT.value = t; let head = 0;
    if (S.kind === 'valley' && valley) { valley.s = (valley.s + (still ? 0 : dt * 62) / valley.len) % 1; const u = .5 - .5 * Math.cos(valley.s * Math.PI * 2), uu = .03 + .62 * valley.s; const p = valley.curve.getPointAt(uu), q = valley.curve.getTangentAt(uu); head = Math.atan2(-q.z, q.x); const y = Math.max(S.alt * 1000, valley.at(p.x, p.z) + 1250); valley.mesh.position.set(-p.x, -y, -p.z); valley.m.uniforms.uPos.value.set(0, y, 0); }
    if (scene.fog) { const far = Math.hypot(view.pos[0] - view.look[0], view.pos[1] - view.look[1], view.pos[2] - view.look[2]); if (S.kind === 'bench') { scene.fog.near = far * .95 + 4; scene.fog.far = far * 2.7 + 10; } else scene.fog.density = (S.wreck ? .0085 : .0075) * Math.min(1.1, 42 / far); }
    rig.rotation.y = head;
    const a = new V3(...view.pos).applyAxisAngle(UP, head), b = new V3(...view.look).applyAxisAngle(UP, head); cam.position.copy(a); cam.up.set(0, 1, 0); cam.lookAt(b); if (view.roll) cam.rotateZ(view.roll);
    cam.fov = view.fov || 34; cam.near = S.kind === 'bench' ? .05 : .4; cam.far = S.kind === 'valley' ? 90000 : 2000; cam.setViewOffset(W, H, -(view.shift?.[0] || 0) * W, -(view.shift?.[1] || 0) * H, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    rot.extractRotation(cam.matrixWorld); U.uInv.value.copy(rot).multiply(cam.projectionMatrixInverse);
    const cloudy = S.kind === 'day' || S.kind === 'night' || S.kind === 'evening'; backU.uClouds.value = cloudy ? 1 : 0;
    if (S.kind === 'orbit') { const q = new T.Euler(-(27 + t * .02) * rad, 0, 0), m = new T.Matrix4().makeRotationY((82 + t * .06) * rad).multiply(new T.Matrix4().makeRotationX(-(90 - 24) * rad * -1)); backU.uSpin.value.setFromMatrix4(m); }
    if (cloudy) { drift += still ? 0 : dt * .2; const pos = cloudU.uCamKm.value; const nx = S.kind === 'night' ? 31 : S.kind === 'evening' ? 77 : 12; pos.set(nx + drift + (S.dx || 0) + a.x * .012, 0, 5 + a.z * .012);
      cloudU.uSeed.value = still ? (frameNo * .618034) % 1 : (frameNo * .618034) % 1; mixU.uMove.value.subVectors(pos, lastPos).multiplyScalar(1); if (fresh || mixU.uMove.value.length() > 5) { mixU.uKeep.value = 0; fresh = false; } else mixU.uKeep.value = .9; lastPos.copy(pos);
      raw(() => { R.setRenderTarget(cloudRT); quad.material = cloudM; R.render(qs, qc); mixU.tNow.value = cloudRT.textures[0]; mixU.tDepth.value = cloudRT.textures[1]; mixU.tOld.value = hist[flip].texture; run(mixM, hist[1 - flip]); }); flip = 1 - flip; backU.tCloud.value = hist[flip].texture; mixU.uPrev.value.copy(cam.projectionMatrix).multiply(new T.Matrix4().copy(rot).invert()); }
    R.setRenderTarget(null); R.render(scene, cam);
  }
  const project = (v) => { const p = v.clone().applyAxisAngle(UP, rig.rotation.y).project(cam); return [(p.x * .5 + .5), (-p.y * .5 + .5), p.z]; };
  return { R, scene, cam, rig: slotA, set, frame, resize, ready, project, S, sand, bench, get scale() { return scale; }, setQuality(q) { scale = q.scale; cloudU.uSteps.value = q.steps; sizeClouds(); } };
}
