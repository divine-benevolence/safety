/* Tests assets/js/hands.js with made-up hands and faces, and with the jitter a real camera has: node tools/gestures.mjs */
import { Head, Gestures } from '../assets/js/hands.js';
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5, ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) process.exitCode = 1; }, A = 4 / 3, ss = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/* 21 points of a hand with its palm at (x, y), in the camera's picture, which is the mirror of what the person sees */
function hand(x, y, { pinch = false, roll = 0, s = .11, side = 'Right', noise = .0016 } = {}) {
  const P = [[0, 1], [-.45, .75], [-.75, .4], [-.95, .1], [-1.15, -.15], [-.4, -.15], [-.48, -.75], [-.5, -1.1], [-.52, -1.4], [-.1, -.25], [-.1, -.95], [-.1, -1.3], [-.1, -1.6], [.18, -.18], [.22, -.8], [.24, -1.1], [.26, -1.4], [.45, 0], [.55, -.45], [.6, -.7], [.64, -.95]].map(p => [...p]);
  if (pinch) { P[4] = [-.62, -.62]; P[3] = [-.75, -.25]; P[8] = [-.56, -.66]; P[7] = [-.62, -.85]; P[6] = [-.6, -.7]; } const c = Math.cos(roll), d = Math.sin(roll), k = side === 'Left' ? -1 : 1;
  const lm = P.map(([a, b]) => { a *= k; const u = a * c - b * d, v = a * d + b * c; return { x: 1 - x + u * s + rnd() * noise, y: y + v * s * A + rnd() * noise, z: 0 }; }); return { side, lm, world: lm.map(p => ({ x: p.x * .8, y: p.y * .8 / A, z: 0 })) };
}
function play(seconds, fn, hz = 30, g = new Gestures(), t0 = 1000) { const sum = { yaw: 0, pitch: 0, roll: 0, zoom: 1, drag: 0, flicks: [], sides: [], grab: 0 }; for (let t = 0; t < seconds; t += 1 / hz) { const o = g.see(fn(t), A, t0 + t * 1000); sum.yaw += o.yaw; sum.pitch += o.pitch; sum.roll += o.roll; sum.zoom *= o.zoom; sum.drag += o.drag; if (o.flick) sum.flicks.push(+o.flick.toFixed(1)); if (o.side) sum.sides.push(o.side); sum.grab = Math.max(sum.grab, o.grab); } return sum; }

let r = play(2, () => [hand(.5, .5)]); ok('a still hand does nothing', !r.flicks.length && !r.sides.length && !r.grab && Math.abs(r.yaw) < .01);
r = play(3, t => [hand(.5, .75 - .5 * ss((t - .6) / .3) + .5 * ss((t - 1.3) / .45))]); ok('swipe up, and the hand comes back: one page on', r.flicks.length === 1 && r.flicks[0] > 0, r.flicks.join());
r = play(3, t => [hand(.5, .3 + .5 * ss((t - .6) / .3))]); ok('swipe down: one page back', r.flicks.length === 1 && r.flicks[0] < 0, r.flicks.join());
r = play(7, t => [hand(.5, .78 - .5 * ss((t % 1.7 - .5) / .28) + .5 * ss((t % 1.7 - 1.0) / .4))]); ok('four swipes in a row are four pages', r.flicks.length === 4 && r.flicks.every(f => f > 0), r.flicks.join());
r = play(4, t => [hand(.5, .75 - .45 * ss((t - .5) / 3))]); ok('a slow hand is no swipe', !r.flicks.length, r.flicks.join());
r = play(2.2, t => [hand(.25 + .5 * ss((t - .6) / .28), .5)]); ok('swipe across to the right: the machine before', r.sides.join() === '-1' && !r.flicks.length, r.sides.join());
r = play(3, t => [hand(.35 + .3 * ss((t - .8) / 1.2), .5, { pinch: t > .4 })]); ok('pinch and move right turns it right, and does not scroll', r.grab === 1 && r.yaw > 1.1 && r.yaw < 2 && !r.flicks.length && !r.sides.length, r.yaw.toFixed(2));
r = play(3, t => [hand(.5, .5, { pinch: t > .4, roll: .8 * ss((t - .9) / 1) })]); ok('turning the wrist rolls it', Math.abs(r.roll) > .6, r.roll.toFixed(2));
r = play(3, t => { const d = .12 + .2 * ss((t - .9) / 1.2), p = t > .4; return [hand(.5 - d, .5, { pinch: p, side: 'Left' }), hand(.5 + d, .5, { pinch: p })]; }); ok('two hands pulled apart bring it closer', r.grab === 2 && r.zoom > 1.9, r.zoom.toFixed(2));
r = play(3, t => [hand(.5, .5, { pinch: t > .5 && t < 2 })]); ok('taking hold and letting go moves nothing', Math.abs(r.yaw) < .12 && Math.abs(r.pitch) < .12 && Math.abs(Math.log(r.zoom)) < .1 && !r.flicks.length, [r.yaw, r.pitch, r.zoom].map(v => v.toFixed(3)).join());

for (const hz of [60, 15, 10]) { const up = play(7, t => [hand(.5, .78 - .5 * ss((t % 1.7 - .5) / .32) + .5 * ss((t % 1.7 - 1.0) / .45))], hz), rest = play(4, () => [hand(.5, .5)], hz); ok(`the same four swipes at ${hz} pictures a second`, up.flicks.length === 4 && up.flicks.every(f => f > 0) && !rest.flicks.length, up.flicks.join()); }

const face = (x, y, z) => { const L = .87, k = 6.3 * L / z / 2, u = .5 - x * L / z, v = .5 - y * A * L / z, n = .0009; return { 468: { x: u - k + rnd() * n, y: v + rnd() * n, z: 0 }, 473: { x: u + k + rnd() * n, y: v + rnd() * n, z: 0 } }; };
function look(fn, s = 4) { const h = new Head(20), out = []; for (let t = 0; t < s; t += 1 / 30) { h.see(face(...fn(t)), A, 1000 + t * 1000); out.push(h.at(1000 + t * 1000 + 8)); } return out; }
let o = look(() => [3, -8, 60]); const wob = [0, 1, 2].map(i => Math.max(...o.slice(40).map(e => e[i])) - Math.min(...o.slice(40).map(e => e[i]))); ok('a still head gives a still picture', wob[0] < .02 && wob[1] < .02 && wob[2] < .09, wob.map(v => v.toFixed(4)).join());
o = look(t => [3 + 10 * ss((t - 1) / .5), -8, 60]).at(-1); ok('ten centimetres to the right', o[0] > .5 && o[0] < .8 && Math.abs(o[1]) < .05, o.map(v => v.toFixed(2)).join());
o = look(t => [0, 0, 60 - 18 * ss((t - 1) / .6)]).at(-1); ok('leaning in', o[2] < -.55, o.map(v => v.toFixed(2)).join());
o = look(t => [0, 7 * ss((t - 1) / .6), 60]).at(-1); ok('sitting up', o[1] > .3, o.map(v => v.toFixed(2)).join());
