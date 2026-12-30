/* Loads the machines and gives them their paint. Every file is already nose forward (+x), in metres, centred,
   with the shade of its own corners baked into the alpha of the vertex colours (tools/prep.html does that).
   Parts called spin0_y_300 turn around that axis at that many turns a minute. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeCartridge } from './cartridges.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map(), KEEP = 5;

/* how each kind of thing takes the light */
const FINISH = {
  airliners: { rough: .24, metal: 0, env: 1 }, fighters: { rough: .46, metal: .05, env: 1 }, stealth: { rough: .62, metal: 0, env: 1 }, helicopters: { rough: .55, metal: 0, env: 1 },
  submarines: { rough: .72, metal: .05, env: 1 }, swords: { rough: .34, metal: .82, env: 1 }, cartridges: { rough: .5, metal: .2, env: 1 }, orbit: { rough: .5, metal: .15, env: 1 }
};
const OWN = { /* a few need a word of their own */
  'me262-m': { blot: 1 }, 'g-b21': { rough: .6, tint: [.62, .65, .69], panels: 4.2 }, 'g-virginia': { panels: 3.2, rough: .8 }, 'g-nautilus': { panels: 4, rough: .7 }, 'g-holland': { panels: .9, rough: .6, metal: .3 },
  j20: { panels: 1.1 }, 'su57-a': { panels: 1.1 }, ka52: { panels: .8 }, 'v22-h': { panels: 1.2 }, 'iss-p': { iss: 1, rough: .38 }, turtle: { planks: 1, rough: .75, metal: 0 }, wright: { rough: .85, metal: 0 }, 'e3-h': { rough: .8, metal: 0 }, i4: { rough: .65, metal: .1 },
  'sr71-m': { rough: .5 }, 'khanda-r': { metal: .7, rough: .42 }, 'arming-o': { metal: .55, rough: .55 }, tachi: { metal: .7, rough: .3 }, minie: { metal: .25, rough: .7 }, u85: { silt: 1, rough: .95, metal: 0 }, 'b747-m': { white: 1 }, 'a380-p': {}, f13: { rough: .4, metal: .35 }, 'dc3-m': { rough: .32, metal: .1 }
};
const NOISE = /* glsl */`
float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

export const sea = { uSeaT: { value: 0 }, uCaustic: { value: 0 }, uFloor: { value: 0 } };

export function dress(m, kind, name, size, local) {
  const o = { ...FINISH[kind], ...(OWN[name] || {}) }, glass = m.name === 'glass';
  if (glass) {
    const g = new T.MeshStandardMaterial({ color: kind === 'orbit' ? 0x182030 : 0x0b1216, roughness: .07, metalness: .0, transparent: true, opacity: kind === 'helicopters' ? .78 : .86, side: T.DoubleSide, depthWrite: true });
    g.envMapIntensity = 1.5; return g;
  }
  const w = m.clone(); w.side = T.DoubleSide; w.vertexColors = true; w.transparent = false; w.envMapIntensity = o.env;
  if (!m.roughnessMap) w.roughness = o.rough; if (!m.metalnessMap) w.metalness = o.metal;
  if (m.metalness > .5 && m.name === 'paint') { w.metalness = m.metalness; w.roughness = m.roughness; }
  if (w.map) { w.map.anisotropy = 8; }
  w.onBeforeCompile = s => {
    Object.assign(s.uniforms, sea); s.uniforms.uLocal = { value: local };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uLocal;varying vec3 vObj,vWp;varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=(uLocal*vec4(position,1.)).xyz;vON=normalize(mat3(uLocal)*normal);').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj,vWp;varying vec3 vON;uniform float uSeaT,uCaustic;float gAO=1.;' + NOISE)
      .replace('#include <color_fragment>', /* glsl */`
        gAO=vColor.a;diffuseColor.rgb*=vColor.rgb;
        ${o.white ? 'if(max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))<.02)diffuseColor.rgb=vec3(.82);' : ''}
        ${o.silt ? 'float lum=dot(diffuseColor.rgb,vec3(.3,.5,.2));diffuseColor.rgb=mix(vec3(.16,.15,.115),vec3(.34,.33,.27),smoothstep(.05,.6,lum))*(.75+.5*nn(vObj*.9));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.13,.07),.55*smoothstep(.55,.8,nn(vObj*.35+4.)));' : ''}
        ${o.blot ? /* the swastika on the tail is painted over with the camouflage around it */ 'if(abs(vObj.x+4.42)<.47&&abs(vObj.y-.76)<.45&&abs(vObj.z)<.4)diffuseColor.rgb=mix(vec3(.105,.125,.05),vec3(.055,.035,.04),smoothstep(.47,.53,nn(vObj*1.7+2.)));' : ''}
        ${o.tint ? `diffuseColor.rgb*=vec3(${o.tint.join(',')});` : ''}
        float wear=nn(vObj*${(9 / size).toFixed(3)})*.6+nn(vObj*${(34 / size).toFixed(3)})*.4;diffuseColor.rgb*=.9+.2*wear;
        ${o.panels && m.name !== 'tex' ? `{vec3 q=vObj/${o.panels.toFixed(2)};vec3 an=abs(vON);q+=vec3(0.,.31,.17);float row=floor(an.y>.6?q.z:q.y);vec2 g=an.y>.6?vec2(q.x+row*.37,q.z):vec2(q.x+row*.37,q.y);vec2 f=abs(fract(g)-.5),fw=fwidth(g)*1.1+.004;float ln=max(smoothstep(.5-fw.x,.5,f.x)*step(fw.x,.35),smoothstep(.5-fw.y,.5,f.y)*step(fw.y,.35));float pid=hh(vec3(floor(g),1.));diffuseColor.rgb*=(1.-.17*ln)*(.97+.06*pid);}` : ''}
        ${o.iss ? `float wing=step(27.,abs(vObj.z))*step(2.2,abs(vObj.x));{vec2 g=vObj.xz*vec2(1.1,2.2);vec2 f=abs(fract(g)-.5);float ln=max(smoothstep(.44,.5,f.x),smoothstep(.42,.5,f.y));vec3 blue=mix(vec3(.018,.026,.075),vec3(.20,.21,.23),ln*.55),gold=mix(vec3(.42,.21,.07),vec3(.2,.1,.05),ln);diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.05,1.03,1.),vON.y*(gl_FrontFacing?1.:-1.)>0.?blue:gold,wing);}` : ''}
        ${o.planks ? `{float a=atan(vObj.z,vObj.x)*7.;float ln=smoothstep(.44,.5,abs(fract(a)-.5));diffuseColor.rgb=mix(vec3(.21,.125,.065),vec3(.33,.21,.12),nn(vec3(floor(a)*3.,vObj.y*3.,0.))*.6+.4*nn(vec3(a*6.,vObj.y*1.4,2.)))*(1.-.6*ln);float hoop=smoothstep(.05,.04,abs(vObj.y+.02))+smoothstep(.05,.04,abs(vObj.y-.55))+smoothstep(.05,.04,abs(vObj.y+.6));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.05,.045),clamp(hoop,0.,1.));}` : ''}
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.82+.42*wear),.04,1.);')
      .replace('#include <aomap_fragment>', /* glsl */`{float a=gAO;reflectedLight.indirectDiffuse*=a;reflectedLight.indirectSpecular*=a*a;reflectedLight.directDiffuse*=mix(.55,1.,a);reflectedLight.directSpecular*=mix(.3,1.,a);
        if(uCaustic>0.){vec2 c=vWp.xz*.22+vWp.y*.09;float k=0.;for(int i=0;i<2;i++){float n1=nn(vec3(c*(1.+float(i)*.8),uSeaT*.55+float(i)*4.));k+=pow(1.-abs(n1*2.-1.),7.);}float up=clamp(normalize((vec4(normal,0.)*viewMatrix).xyz).y,0.,1.);reflectedLight.directDiffuse+=diffuseColor.rgb*k*up*uCaustic*vec3(.5,.9,1.);}}`);
  };
  w.customProgramCacheKey = () => kind + name + m.name + size;
  return w;
}

/* blades that turn faster than the eye: a few fading copies over the angle one frame covers */
function blur(node, axis, rpm) {
  const g = new T.Group(); g.position.copy(node.position); const quick = Math.abs(rpm) > 700, n = quick ? 26 : 12, arc = quick ? 2.0944 : Math.min(.42, Math.abs(rpm) / 60 * 2 * Math.PI / 60);
  const fade = new Map(), op = quick ? .075 : .15;
  const faded = src => { if (fade.has(src)) return fade.get(src); const m = src.clone(), comp = src.onBeforeCompile, key = src.customProgramCacheKey(); m.transparent = true; m.depthWrite = false; m.onBeforeCompile = s => { comp(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a=${op};\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => key + 'blur' + op; fade.set(src, m); return m; };
  for (let i = 0; i < n; i++) { const c = node.clone(true); c.position.set(0, 0, 0); c.traverse(o => { if (o.isMesh) { o.material = faded(o.material); o.castShadow = i === 0; } }); c.rotation[axis] = arc * i / n; g.add(c); }
  g.userData.spin = [axis, rpm]; return g;
}

export async function load(item, kind) {
  const key = item.id; if (cache.has(key)) { const e = cache.get(key); cache.delete(key); cache.set(key, e); return e; }
  const p = (async () => {
    if (item.cart) { const g = await makeCartridge(item.cart); return finish(g, item, kind); }
    const { scene } = await loader.loadAsync(`assets/models/${item.model}.glb`); return finish(scene, item, kind, true);
  })(); cache.set(key, p); p.catch(() => cache.delete(key));
  if (cache.size > KEEP) { const [k, old] = cache.entries().next().value; cache.delete(k); old.then(o => { if (o.parent) return; o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }); }).catch(() => {}); }
  return p;
}
function finish(g, item, kind, paint) {
  g.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(g), size = box.getSize(new T.Vector3()), L = Math.max(size.x, size.y, size.z);
  if (paint) g.traverse(o => { if (o.isMesh) { o.material = dress(o.material, kind, item.model, L, o.matrixWorld.clone()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  const spins = []; g.traverse(o => { const m = /^spin\d+_([xyz])_(-?\d+)/.exec(o.name); if (m) spins.push([o, m[1], +m[2]]); });
  const root = new T.Group(); root.add(g); root.userData = { size, L, spins: [] };
  if (kind !== 'orbit') for (const [o, a, r] of spins) { const b = blur(o, a, r); o.parent.add(b); o.parent.remove(o); root.userData.spins.push(b); }
  /* every machine is brought to the same size on the page; the lines beside it give the true one */
  const s = 20 / L; g.scale.multiplyScalar(s); const c = box.getCenter(new T.Vector3()); g.position.sub(c.multiplyScalar(s)); root.userData.k = s; root.userData.half = size.clone().multiplyScalar(s / 2);
  return root;
}
