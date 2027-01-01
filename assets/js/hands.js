/* From points on a face and on a hand to what the person means. No camera and no page in here, only numbers, so that
   tools/gestures.mjs can test it. Across is counted to the right as the person sees it, and up is up. */
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), hyp = Math.hypot;

/* One Euro filter (Casiez, Roussel, Vogel 2012): calm when you are still, quick when you move */
export class Euro {
  constructor(min = 1, beta = .05, dcut = 1.6) { Object.assign(this, { min, beta, dcut, x: null, v: 0 }); }
  reset() { this.x = null; this.v = 0; }
  next(x, dt) {
    if (this.x === null || !(dt > 0)) { this.x ??= x; this.raw = x; return this.x; } const k = c => { const r = 2 * Math.PI * c * dt; return r / (r + 1); };
    this.v += ((x - this.raw) / dt - this.v) * k(this.dcut); this.raw = x; this.x += (x - this.x) * k(this.min + this.beta * Math.abs(this.v)); return this.x;
  }
}

/* Where the eyes are, in centimetres from the camera. The two irises of an adult are 6.3 cm apart, whoever it is, so the
   distance between them in the picture says how far away the face is. */
const IRIS = 6.3, LENS = .87; /* focal length of a usual webcam, in widths of its picture */
export function eyes(lm, aspect) {
  const a = lm[468] || lm[33], b = lm[473] || lm[263], wide = lm[468] ? 1 : 1.45, d = hyp(a.x - b.x, (a.y - b.y) / aspect, a.z - b.z) / wide; if (!(d > .004)) return null;
  const z = IRIS * LENS / d; return [(.5 - (a.x + b.x) / 2) * z / LENS, (.5 - (a.y + b.y) / 2) / aspect * z / LENS, z];
}

export class Head {
  constructor(glass) { this.glass = glass; this.f = [new Euro(1.3, .06), new Euro(1.3, .06), new Euro(.7, .035)]; this.home = null; this.seen = -1e9; this.first = []; this.eye = [0, 0, 0]; }
  /* a new picture: lm is null when there was no face in it */
  see(lm, aspect, t) {
    const p = lm && eyes(lm, aspect); if (!p) return false; const dt = (t - this.seen) / 1000; if (dt > .8) this.f.forEach(f => f.reset()); this.seen = t;
    const q = p.map((v, i) => this.f[i].next(v, dt));
    if (!this.home) { this.first.push(q); if (this.first.length >= 8) this.home = [0, 1, 2].map(i => this.first.map(r => r[i]).sort((a, b) => a - b)[4]); this.p = q; return true; }
    /* people sink into their chairs: the middle follows, but so slowly that nobody notices */
    const k = 1 - Math.exp(-Math.min(dt, .2) / 45); for (let i = 0; i < 3; i++) this.home[i] += (q[i] - this.home[i]) * k; this.p = q; return true;
  }
  /* now: in heights of the glass, a few milliseconds ahead, to make up for the time the camera needs */
  at(t) {
    if (!this.home || t - this.seen > 700) return [0, 0, 0]; const a = Math.min(.055, (t - this.seen) / 1000 + .03), soft = (v, m) => m * Math.tanh(v / m);
    const r = [0, 1, 2].map(i => (this.p[i] + cl(this.f[i].v, -120, 120) * a - this.home[i]) / this.glass); return [soft(r[0] * 1.35, 1.25), soft(r[1] * 1.25, .8), soft(r[2] * 1.0, 1.1)];
  }
}

/* ── one hand ── */
const d3 = (a, b, s) => hyp(a.x - b.x, (a.y - b.y) / s, (a.z - b.z)), d2 = (a, b, s) => hyp(a.x - b.x, (a.y - b.y) / s);
class Hand {
  constructor() { this.fx = new Euro(1.6, 1.6, 4); this.fy = new Euro(1.6, 1.6, 4); this.fs = new Euro(.9, .6); this.fr = new Euro(1, .5); this.pinch = false; this.soft = 0; this.seen = -1e9; this.born = 0; }
  see(lm, world, aspect, t, beat = 33) {
    const dt = (t - this.seen) / 1000; if (dt > Math.max(.35, beat * .0031)) { [this.fx, this.fy, this.fs, this.fr].forEach(f => f.reset()); this.pinch = false; this.soft = 0; this.born = t; this.turn = 0; this.raw = null; } this.seen = t;
    const palm = d2(lm[0], lm[9], aspect) + d2(lm[5], lm[17], aspect), w = world || lm, wa = world ? 1 : aspect, size = d3(w[0], w[9], wa) + d3(w[5], w[17], wa), gap = d3(w[4], w[8], wa) / size;
    this.soft = this.pinch ? (gap > .40 ? this.soft + 1 : 0) : (gap < .25 ? this.soft + 1 : 0); if (this.soft >= 2) { this.pinch = !this.pinch; this.soft = 0; }
    /* a finger is straight when its tip is clearly further from the wrist than its middle joint */
    this.fingers = [[8, 6], [12, 10], [16, 14], [20, 18]].filter(([a, b]) => d3(w[a], w[0], wa) > d3(w[b], w[0], wa) * 1.12).length; this.open = !this.pinch && this.fingers >= 3 && gap > .34;
    /* always the palm, never the fingertips: closing the fingers must not look like a movement */
    const m = k => [0, 5, 9, 13, 17].reduce((s, i) => s + lm[i][k], 0) / 5; this.x = this.fx.next(1 - m('x'), dt); this.y = this.fy.next(m('y'), dt); this.vx = this.fx.v; this.vy = this.fy.v; this.size = this.fs.next(palm, dt);
    let r = Math.atan2(-(lm[5].y - lm[17].y) / aspect, -(lm[5].x - lm[17].x)); if (this.raw !== null) { let e = r - this.raw; if (e > Math.PI) e -= 2 * Math.PI; if (e < -Math.PI) e += 2 * Math.PI; this.turn += e; } this.raw = r; this.roll = this.fr.next(this.turn, dt);
    this.lm = lm; return this;
  }
}

/* ── what both hands do: { grab, yaw, pitch, roll, zoom } while something is held, and swipes ── */
export class Gestures {
  constructor() { this.h = { Left: new Hand(), Right: new Hand() }; this.quiet = 0; this.back = 0; this.beat = 33; this.swipe = null; this.mode = ''; }
  see(list, aspect, t) {
    /* a slow computer sees fewer pictures, so everything that waits, waits in beats */
    if (this.t0) this.beat += (Math.min(400, t - this.t0) - this.beat) * .15; this.t0 = t; const B = this.beat;
    /* now and then the model takes a left hand for a right one: a hand that was just here stays the hand it was */
    if (list.length === 1) { const q = list[0], o = this.h[q.side === 'Left' ? 'Right' : 'Left']; if (t - o.seen < 250 && t - this.h[q.side].seen > 250 && hyp(1 - q.lm[9].x - o.x, q.lm[9].y - o.y) < .3) q.side = q.side === 'Left' ? 'Right' : 'Left'; }
    for (const { side, lm, world } of list) this.h[side].see(lm, world, aspect, t, B); const on = Object.values(this.h).filter(h => t - h.seen < Math.max(180, B * 1.6)), held = on.filter(h => h.pinch), out = { hands: on, grab: held.length, yaw: 0, pitch: 0, roll: 0, zoom: 1, drag: 0, flick: 0, side: 0 };
    const mode = held.length + ':' + held.map(h => h === this.h.Left ? 'L' : 'R').join('');
    if (mode !== this.mode) { this.mode = mode; this.last = null; if (held.length) this.swipe = null; this.quiet = t + 260; }
    if (held.length === 1) { const h = held[0], n = [h.x, h.y, h.roll, h.size], l = this.last || n; out.yaw = (n[0] - l[0]) * 5.2; out.pitch = (n[1] - l[1]) * 4.2; out.roll = (n[2] - l[2]) * 1.15; const z = l[3] / n[3]; out.zoom = Math.abs(h.fs.v) > .05 ? cl(Math.pow(z, 1.3), .9, 1.1) : 1; this.last = n; }
    else if (held.length === 2) { const [a, b] = held, dx = b.x - a.x, dy = (b.y - a.y) / aspect, n = [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(-dy, dx), hyp(dx, dy)], l = this.last || n; let r = n[2] - l[2]; if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; out.yaw = (n[0] - l[0]) * 3; out.pitch = (n[1] - l[1]) * 2.4; out.roll = r; out.zoom = cl(n[3] / Math.max(.02, l[3]), .8, 1.25); this.last = n; }
    else {
      /* an open hand that moves fast takes the page along. The way back of the same hand is not a swipe. */
      const h = on.filter(h => h.open && t - h.born > 160).sort((a, b) => Math.abs(b.vy) - Math.abs(a.vy))[0], s = this.swipe;
      if (s) {
        if (!h || t - s.hand.seen > Math.max(120, B * 1.5)) { out.flick = s.axis === 'y' ? s.dir * Math.max(1, s.top) : 0; out.side = s.axis === 'x' ? s.dir : 0; this.end(t, s); }
        else { const v = s.axis === 'y' ? -s.hand.vy : -s.hand.vx, p = s.axis === 'y' ? s.hand.y : s.hand.x; s.top = Math.max(s.top, v * s.dir); if (s.axis === 'y') out.drag = -(p - s.p); s.p = p; if (v * s.dir < Math.max(.28, s.top * .25)) { const far = Math.abs(p - s.from) > .10; if (far) { if (s.axis === 'y') out.flick = s.dir * s.top; else out.side = s.dir; } else out.flick = 0, out.cancel = true; this.end(t, s); } }
      } else if (h && t > this.quiet) {
        const vy = -h.vy, vx = -h.vx, up = Math.abs(vy) > .62 && Math.abs(vy) > 1.25 * Math.abs(vx), across = Math.abs(vx) > 1.0 && Math.abs(vx) > 1.8 * Math.abs(vy); if (up || across) { const axis = up ? 'y' : 'x', v = up ? vy : vx, dir = Math.sign(v); if (!(t < this.back && axis === this.axis && dir !== this.dir)) this.swipe = { hand: h, axis, dir, top: Math.abs(v), from: up ? h.y : h.x, p: up ? h.y : h.x }; }
      }
    }
    return out;
  }
  end(t, s) { this.swipe = null; this.quiet = t + 220; this.back = t + 950; this.axis = s.axis; this.dir = s.dir; }
}
