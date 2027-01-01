/* "See in 3D". The page stops being a picture and becomes a window: the camera finds your eyes, and the world behind
   the glass is drawn from where they are. Your hands can hold the machine, turn it, pull it closer, and push the page on.
   Without a camera the mouse moves your head instead. */
import { Head, Gestures } from './hands.js';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = t => { t = cl(t); return t * t * (3 - 2 * t); }, root = document.documentElement;
const TURN = { press: 1100, hold: 350, open: 2900 };

export function createWindow({ calm, onGesture, onState }) {
  const el = (t, id, html = '') => { const e = document.createElement(t); e.id = id; e.innerHTML = html; document.body.append(e); return e; };
  const bar = el('aside', 'glass', '<p role="status" aria-live="polite"></p><button type="button">Cancel</button>'), say = bar.firstChild, leaveB = bar.lastChild, pad = el('canvas', 'hand'); pad.setAttribute('aria-hidden', 'true'); bar.hidden = true;
  let on = false, mode = '', worker = null, video = null, stream = null, head = null, gest = null, began = 0, ending = 0, eye = [0, 0, 0], vel = [0, 0, 0], mouse = [0, 0, 0], busy = false, aspect = 4 / 3, hands = [], known = 0, token = 0, lesson = 0, moved = 0, lost = 0, cam = 0, handReady = false;
  /* how high the glass is in centimetres. A browser does not say, but screens of a kind are alike. */
  const tall = () => innerHeight * (Math.min(screen.width, screen.height) < 600 ? .0165 : .0222);

  const touch = matchMedia('(pointer:coarse)').matches; let tilted = false;
  const LESSONS = { camera: [['Move your head. The screen is a window now.', () => moved > 1.1], ['Pinch the air with thumb and finger, and turn the machine.', () => did.turn > .8], ['Pinch with both hands and pull them apart to bring it closer.', () => did.zoom > .3], ['Swipe up with an open hand to go on.', () => did.swipe > 0]], mouse: touch ? [['No camera, so tilt the phone to look around.', () => !tilted || moved > 2], ['Drag to turn the machine.', () => did.turn > .5]] : [['No camera, so your mouse moves your head. Move it about.', () => moved > 2.5], ['Drag to turn the machine, and hold Ctrl while you scroll to bring it closer.', () => did.turn > .5 || did.zoom > .2]] };
  let did = { turn: 0, zoom: 0, swipe: 0 }, told = 0, since = 0;
  const tell = (s, now = performance.now()) => { if (say.textContent !== s) { say.textContent = s; since = now; } bar.classList.toggle('quiet', !s); };

  async function enter() {
    if (on || token < 0) return; const my = ++token; onState('asking'); bar.hidden = false; leaveB.hidden = false; tell('Please allow the camera. It only looks for your eyes and hands, and the picture never leaves this device.');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera here');
      worker = new Worker(new URL('./track.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' }); const ready = new Promise((ok, no) => { worker.onmessage = ({ data }) => { if (data.fail) no(new Error(data.fail)); else if (data.ready === 'face') ok(); else if (data.ready === 'hand') handReady = true; else if (data.load && !on) { if (stream) tell(`Getting ready, ${Math.round(data.load * 200)}%`); } else if ('t' in data) seen(data); }; worker.onerror = e => no(new Error(e.message || 'the tracker did not start')); }); ready.catch(() => { });
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } } }); if (my !== token) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; s.getVideoTracks()[0].addEventListener('ended', leave); video = document.createElement('video'); Object.assign(video, { srcObject: s, muted: true, playsInline: true }); await video.play(); tell('Getting ready'); await ready; if (my !== token) return; mode = 'camera'; look();
    } catch (e) { if (my !== token) return; console.warn(e); drop(); mode = 'mouse'; if (touch) try { await DeviceOrientationEvent.requestPermission?.(); } catch { } if (my !== token) return; }
    head = new Head(tall()); gest = new Gestures(); did = { turn: 0, zoom: 0, swipe: 0 }; lesson = told = moved = 0; eye = [0, 0, 0]; vel = [0, 0, 0]; leaveB.hidden = true; on = true; ending = 0; began = performance.now(); tell(''); onState('on', mode);
  }
  function drop() { cancelAnimationFrame(cam); stream?.getTracks().forEach(t => t.stop()); worker?.terminate(); stream = worker = video = null; busy = handReady = false; hands = []; }
  function leave() { token++; drop(); if (on && !ending) { ending = performance.now(); onState('leaving'); tell(''); } else if (!on) { bar.hidden = true; onState('off'); } }
  leaveB.addEventListener('click', leave); addEventListener('keydown', e => { if (e.key === 'Escape' && (on || !bar.hidden)) leave(); }); addEventListener('pagehide', drop);

  /* one small picture at a time goes to the worker; while it is thinking, newer ones are skipped */
  let lastFrame = -1; function look() {
    const next = () => { if (!video) return; video.requestVideoFrameCallback ? video.requestVideoFrameCallback(take) : cam = requestAnimationFrame(take); };
    const take = async () => { const v = video; if (!v) return; next(); if (busy || document.hidden || !v.videoWidth || (!v.requestVideoFrameCallback && v.currentTime === lastFrame)) return; lastFrame = v.currentTime; busy = true; const t = performance.now(); try { const w = Math.min(480, v.videoWidth), img = await createImageBitmap(v, { resizeWidth: w, resizeHeight: Math.round(w * v.videoHeight / v.videoWidth), resizeQuality: 'low' }).catch(() => createImageBitmap(v)); /* some browsers cannot shrink it on the way */ if (worker) worker.postMessage({ img, t }, [img]); else img.close(); } catch { busy = false; } }; next();
  }
  function seen(r) { busy = false; if (!on) return; aspect = r.aspect; if ('face' in r) { const ok = head.see(r.face, aspect, r.t); if (ok) known = r.t; } if (r.hands) { const g = gest.see(r.hands, aspect, r.t); hands = g.hands; if (g.grab) { did.turn += Math.abs(g.yaw) + Math.abs(g.pitch) + Math.abs(g.roll); did.zoom += Math.abs(Math.log(g.zoom)); } if (g.flick || g.side) did.swipe++; if (performance.now() - began > openAt() && !ending) onGesture(g); } }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') mouse = [(e.clientX / innerWidth - .5) * 1.5, (.5 - e.clientY / innerHeight) * .9, 0]; }, { passive: true });
  addEventListener('deviceorientation', e => { if (e.gamma === null) return; tilted = true; if (mode === 'mouse') mouse = [cl(e.gamma / 32, -1, 1) * .8, cl((e.beta - 42) / 32, -1, 1) * -.5, 0]; });
  const openAt = () => calm.matches ? 300 : TURN.press + TURN.hold + TURN.open * .8;

  /* ── the hand you see: five fingertips of light on the inside of the glass ── */
  const g = pad.getContext('2d'); let glow = 0;
  const spot = (x, y, r, c, a) => { const z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, `rgba(${c},${a})`); z.addColorStop(.22, `rgba(${c},${a * .8})`); z.addColorStop(.3, `rgba(${c},${a * .22})`); z.addColorStop(1, `rgba(${c},0)`); g.fillStyle = z; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  function draw(now) {
    const r = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r); if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h; }
    const live = hands.filter(q => now - q.seen < 260 && q.lm); if (!live.length && !glow) return; glow = live.length; g.clearRect(0, 0, w, h);
    for (const q of live) { const at = i => [(.5 - (q.lm[i].x - .5) * 1.2) * w, (.5 + (q.lm[i].y - .5) * 1.2) * h], s = cl(q.size * h * .05, 9 * r, 20 * r), a = cl((now - q.born) / 400) * cl((260 - (now - q.seen)) / 120);
      if (q.pinch) { const [x0, y0] = at(4), [x1, y1] = at(8), x = (x0 + x1) / 2, y = (y0 + y1) / 2; spot(x, y, s * 3, '255,210,60', .95 * a); g.strokeStyle = `rgba(255,210,60,${.8 * a})`; g.lineWidth = 1.5 * r; g.beginPath(); g.arc(x, y, s * 1.5, 0, 7); g.stroke(); }
      else for (const i of [4, 8, 12, 16, 20]) spot(...at(i), s * 1.9, '255,255,255', (i === 4 || i === 8 ? .9 : .5) * a); }
  }

  /* ── every frame: what the renderer needs to know ── */
  const still = { on: false, eye: [0, 0, 0], tele: 1, print: 0, wave: 0, frame: 0, time: 1, text: 1 };
  function frame(dt, now) {
    if (!on) return still; const e = now - began, out = { on: true, eye, tele: 1, print: 0, wave: 0, frame: 1, time: 1, text: 1 };
    if (ending) { const k = ss((now - ending) / 900); for (let i = 0; i < 3; i++) eye[i] *= Math.exp(-dt * 6); out.frame = 1 - k; draw(now); if (k >= 1) { on = false; ending = 0; bar.hidden = true; g.clearRect(0, 0, pad.width, pad.height); eye = [0, 0, 0]; onState('off'); } return out; }
    const want = mode === 'camera' ? head.at(now) : mouse; let hand = 1, show = [0, 0, 0];
    if (calm.matches) out.frame = ss(e / 600);
    else { /* the picture is pressed flat onto paper, lies there for a moment, and then the glass opens */
      const a = e / TURN.press, b = (e - TURN.press - TURN.hold) / TURN.open;
      if (b < 1) {
        const flat = b < 0 ? ss(a) : 0, open = cl(b); out.print = b < 0 ? ss(a * 1.3) : 1; out.wave = open > 0 ? Math.max(.0001, 1 - Math.pow(1 - cl(b * 1.5), 2.2)) : 0; if (out.wave >= 1) { out.print = 0; out.wave = 0; }
        out.tele = b < 0 ? 1 + 11 * flat : 1 + 11 * Math.pow(1 - ss(b * 1.7), 3); out.frame = ss((b - .05) * 2.2); out.time = b < 0 ? 1 - ss(a * 1.6) : ss(b * 2); out.text = b < 0 ? 1 - ss(a * 2.2) : ss((b - .62) * 2.8);
        /* look left, look right: the first proof that there is something behind the glass */
        const s = Math.sin(cl(b * 1.06) * Math.PI), q = open * Math.PI * 2; show = [Math.sin(q) * .62 * s, Math.sin(q * 1.5) * .16 * s, -.34 * Math.sin(cl(b * 1.25) * Math.PI) * s]; hand = ss((b - .72) / .28);
      }
    }
    /* a spring between the pictures of the camera and the frames of the screen */
    for (let i = 0; i < 3; i++) { const to = want[i], w = mode === 'camera' ? 26 : 9; vel[i] += ((to - eye[i]) * w * w - 2 * w * vel[i]) * Math.min(dt, 1 / 45); eye[i] += vel[i] * Math.min(dt, 1 / 45); } out.eye = eye.map((v, i) => mix(show[i], v, hand));
    if (hand > .9) { moved += Math.hypot(vel[0], vel[1]) * dt; const L = LESSONS[mode], wait = mode === 'camera' && !handReady && lesson === 1; const gone = mode === 'camera' && now - Math.max(known, began) > 2500; if (gone) tell('I cannot see your face. A little more light helps.'); else if (wait) tell('Getting your hands ready'); else if (L[lesson]) { tell(L[lesson][0]); if (L[lesson][1]() && now - since > 1800) lesson++; else if (now - since > 16000) lesson++; } else tell(''); }
    draw(now); return out;
  }
  return { enter, leave, frame, get did() { return did; }, get on() { return on; }, get mode() { return mode; }, zoomed(k) { did.zoom += k; }, turned(k) { did.turn += k; }, /* for the tests */ seen: r => seen(r) };
}
