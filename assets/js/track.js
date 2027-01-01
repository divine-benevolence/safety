/* A worker of its own, so that looking at the camera never holds up the drawing. It gets small pictures, answers with
   points, and throws the pictures away. Nothing is stored and nothing is sent anywhere. */
import { FilesetResolver, FaceLandmarker, HandLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
const dir = new URL('../vendor/mediapipe/', import.meta.url).href; let face = null, hand = null, n = 0, slow = 0;
async function get(name, from, to) { const r = await fetch(dir + name); if (!r.ok) throw new Error(name + ' ' + r.status); const all = +r.headers.get('content-length') || 0, parts = []; let have = 0; for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); have += value.length; if (all) postMessage({ load: from + (to - from) * Math.min(1, have / all) }); } const out = new Uint8Array(have); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
async function start() {
  const set = { wasmLoaderPath: dir + 'vision_wasm_module_internal.js', wasmBinaryPath: dir + 'vision_wasm_module_internal.wasm' }, model = get('face_landmarker.task', 0, .4), files = await FilesetResolver.forVisionTasks(dir.slice(0, -1), true).catch(() => set);
  face = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: await model, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: .5, minTrackingConfidence: .5 }); postMessage({ ready: 'face', load: .5 });
  /* the loader gives its factory away once for every address, so the second model asks under a second address */
  hand = await HandLandmarker.createFromOptions({ ...files, wasmLoaderPath: files.wasmLoaderPath + '?hand' }, { baseOptions: { modelAssetBuffer: await get('hand_landmarker.task', .5, .95), delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .5 }); postMessage({ ready: 'hand', load: 1 });
}
start().catch(e => postMessage({ fail: String(e?.message || e) }));
let lastT = 0;
onmessage = ({ data: { img, t } }) => {
  const t0 = performance.now(), ms = lastT = Math.max(lastT + 1, t), out = { t, aspect: img.width / img.height };
  try {
    if (face) { const r = face.detectForVideo(img, ms).faceLandmarks[0]; out.face = r ? r.length > 473 ? { 468: r[468], 473: r[473] } : { 33: r[33], 263: r[263] } : null; }
    /* when the computer is slow, the hands get every second picture; the head always comes first */
    if (hand && !(slow > 30 && n++ % 2)) { const r = hand.detectForVideo(img, ms); out.hands = r.landmarks.map((lm, i) => ({ lm, world: r.worldLandmarks[i], side: (r.handedness[i] || r.handednesses?.[i])?.[0]?.categoryName || 'Right' })); if (out.hands.length === 2 && out.hands[0].side === out.hands[1].side) { const [a, b] = out.hands; a.side = a.lm[0].x < b.lm[0].x ? 'Left' : 'Right'; b.side = a.side === 'Left' ? 'Right' : 'Left'; } }
  } catch (e) { out.error = String(e?.message || e); }
  img.close(); slow += (performance.now() - t0 - slow) * .1; out.ms = slow; postMessage(out);
};
