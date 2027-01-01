/* The page: which height we are at, which machine, how far through its three screens, and what the camera does.
   The scroll position decides everything, so the whole flight also runs backwards. */
import * as T from 'three';
import { DOMAINS, PARTS, METRICS, PEACE, WARHEADS, num } from './data.js';
import { CREDITS } from './credits.js';
import { PLANS } from './plans.js';
import { createWorld } from './world.js';
import { load } from './hangar.js';
import { createWindow } from './window.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], root = document.documentElement;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = t => { t = cl(t); return t * t * (3 - 2 * t); };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width:820px)');
const names = new Intl.DisplayNames(['en'], { type: 'region' }); const land = c => ({ xk: 'Kosovo', tr: 'Türkiye', cg: 'Congo', cd: 'DR Congo', mm: 'Myanmar', cz: 'Czechia' }[c] || names.of(c.toUpperCase()));
const keep = { get: (k, d) => { try { return localStorage.getItem('safety-' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('safety-' + k, v); } catch { } } };
const plan = i => `assets/img/plan/${i.model || i.cart}.webp`, yr = i => i.yearIs || String(i.year);
const real = DOMAINS.filter(d => d.items.length), dom = id => DOMAINS.find(d => d.id === id);
const VIEWS = [['', 'Fly past'], ['tree', 'Family tree'], ['compare', 'Side by side'], ['who', 'Who has what']];
const height = m => m >= 0 ? num(m) : '−' + num(-m);

/* ── the order ── */
const ORDERS = { story: 'Evolution first', best: 'Best first', old: 'Oldest first', new: 'Newest first', kmh: 'Fastest first', km: 'Longest range first', kg: 'Heaviest load first', len: 'Largest first' };
const canSort = (d, k) => !(k in METRICS) || d.items.filter(i => i.m[k]).length > d.items.length * .5;
let order = keep.get('order', 'story'); if (!(order in ORDERS)) order = 'story';
function line(d) { /* the list of screens: machines, with a heading where the second part begins */
  const P = { ...PARTS, ...d.parts }, old = d.items.filter(i => i.part === 'past').sort((a, b) => a.year - b.year), now = d.items.filter(i => i.part === 'now').sort((a, b) => a.rank - b.rank), o = canSort(d, order) ? order : 'story';
  if (o === 'story') return [...old, { head: P.now, text: d.judged }, ...now];
  if (o === 'best') return [{ head: P.now, text: d.judged }, ...now, { head: 'How it got here', text: 'The same story, backwards: from the most recent to the first.' }, ...old.reverse()];
  const all = [...d.items]; if (o === 'old') return all.sort((a, b) => a.year - b.year); if (o === 'new') return all.sort((a, b) => b.year - a.year); return all.sort((a, b) => (b.m[o] || 0) - (a.m[o] || 0));
}

/* ── what one machine says ── */
const flags = (list, few) => `<ul class="flags${few ? ' few' : ''}">${list.map(c => `<li><a href="#who/${c}" title="${esc(land(c))}"><img src="assets/flags/${c}.svg" alt="${few ? '' : esc(land(c))}" loading="lazy" width="34" height="26">${few ? esc(land(c)) : ''}</a></li>`).join('')}</ul>`;
function credit(i) { const c = CREDITS[i.model]; const by = c ? `3D model by <a href="${esc(c[3])}">${esc(c[1])}</a> (${{ by: 'CC BY 4.0', cc0: 'public domain', 'by-sa': 'CC BY-SA 4.0' }[c[2]]}), adapted. ` : '3D model made for this site. '; return `<p class="src">${by}Figures checked against <a href="https://en.wikipedia.org/wiki/${encodeURI(i.wiki)}">Wikipedia</a>, December 2026.</p>`; }
function machine(d, i, n) { const now = i.part === 'now';
  return `<section class="item" id="${i.id}" data-n="${n}">${W ? '' : `<img class="still" src="${plan(i)}" alt="${esc(i.name)} from above" loading="lazy">`}<div class="beat"><p class="year">${esc(yr(i))}<span>${esc(i.dec ? i.dec + ', ' : '')}${esc(i.from)}</span></p><h2>${esc(i.name).split(' ').map(w => /-/.test(w) ? `<span class="nb">${w}</span>` : w).join(' ')}</h2><p class="line">${esc(i.line)}</p><p>${esc(i.text)}</p>${now && (i.best || d.id === 'fighters' || d.id === 'airliners') ? `<p class="soft small">${esc(i.best || `Number ${i.rank} of today’s best`)}</p>` : ''}</div>
  <div class="beat"><h3>In numbers</h3><dl>${i.spec.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></div>
  <div class="beat"><h3>${d.id === 'airliners' || i.part === 'past' && !i.own ? 'Who flew it, and who still does'.replace(/.*/, d.id === 'airliners' ? 'Who flies it' : 'Who had it') : i.own?.length === 1 ? 'Only one country has it' : 'Who has it'}</h3>${i.own ? flags(i.own, i.own.length < 9) : ''}${i.had ? `<p class="small" style="margin-bottom:8px">And before them</p>${flags(i.had)}` : ''}${i.who ? `<p>${esc(i.who)}</p>` : ''}<div class="left"><h3>What it left us</h3><p>${esc(i.left)}</p></div>${credit(i)}</div></section>`; }

/* ── the pages ── */
const main = $('#main'), years = $('#years'), veil = $('#veil'), shade = $('#shade'), altnum = $('#altnum'), loadP = $('#load');
let D = DOMAINS[0], view = '', seq = [], items = [], sections = [];
function nextLink(d) { const n = DOMAINS[DOMAINS.indexOf(d) + 1]; return n ? `<a class="go" href="#${n.id}">${n.alt < d.alt ? (n.alt < 0 ? 'Dive' : 'Down') + ' to ' + height(n.alt) + (Math.abs(n.alt) === 1 ? ' metre' : ' metres') : 'On'}: ${esc(n.name)}</a>` : `<a class="go" href="#orbit">Back up to 408,000 metres</a>`; }
const foot = () => `<footer class="foot"><span>© Karamjot Singh, 2026</span><a href="#sources">Sources and credits</a><a href="https://github.com/divine-benevolence/safety">Source code</a><a href="https://github.com/divine-benevolence/safety/issues/new">Correct a fact</a></footer>`;

function orbitPage() {
  const W = 900, H = 260, x = y => (y - 1945) / 81 * (W - 20) + 4, y = v => H - v / 70300 * (H - 30), p = WARHEADS.map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`);
  return `<section class="beat hero" data-orbit="0"><h1>Safety</h1><p class="line">What people built to feel safe, from a bronze sword to a Space Station. Each machine is shown at the height it can reach.</p></section>
  <section class="beat wide" data-orbit="1"><h2>Choose a height, or scroll down through all of them</h2><ul class="down">${real.map(d => `<li><a href="#${d.id}"><span>${height(d.alt)} m</span>${esc(d.name)}</a></li>`).join('')}</ul></section>
  <section class="beat wide" data-orbit="2"><h2>Did they keep the peace?</h2><p style="margin-top:18px;max-width:60ch">Nobody can prove it. The great powers have not fought each other directly since 1945, and many historians give fear of these weapons some of the credit. Others point to trade, to luck, and to the smaller wars that went on all the same. Most of the machines on this site have also killed people.</p><p style="max-width:60ch">What can be shown is that the people who had seen what the machines do sat down and wrote rules. That may be the best thing we have built.</p>
  <ul class="treaties">${PEACE.map(([a, b, c]) => `<li><b>${a}</b><h3>${esc(b)}</h3><p>${esc(c)}</p></li>`).join('')}</ul></section>
  <section class="beat wide" data-orbit="2"><h2>From 70,300 warheads to 12,187</h2><p style="margin-top:14px;max-width:60ch">The number of nuclear warheads in the world, about. It fell by more than four fifths after 1986 because rivals agreed to count each other’s missiles. Today the treaties behind that are gone and the number of usable warheads is rising again.</p>
  <svg class="chart" viewBox="0 0 ${W} ${H + 30}" role="img" aria-label="Nuclear warheads in the world: 304 in 1950, 38,164 in 1970, 70,300 in 1986, 31,500 in 2000 and 12,187 in 2026"><polygon points="${x(1945)},${H} ${p.join(' ')} ${x(2026)},${H}" fill="#ffd23c" fill-opacity=".3"/><polyline points="${p.join(' ')}" fill="none" stroke="#ffd23c" stroke-width="3"/><text x="${x(1986)}" y="${y(70300) - 10}" text-anchor="middle">1986: 70,300</text><text x="${x(2026)}" y="${y(12187) - 12}" text-anchor="end">2026: 12,187</text><text x="${x(1945)}" y="${H + 22}">1945</text><text x="${x(2026)}" y="${H + 22}" text-anchor="end">2026</text></svg>
  <p class="src">Source: Federation of American Scientists, <a href="https://fas.org/initiative/status-world-nuclear-forces/">Status of World Nuclear Forces</a>. Early years are estimates.</p></section>
  <section class="beat wide" data-orbit="0"><p class="year">2000<span>until today</span></p><h2>And this is the Space Station</h2><p style="margin-top:16px;max-width:56ch">Americans and Russians, Europeans, Japanese and Canadians built it together, in part with rockets that had been designed to carry warheads. Its pieces met for the first time in orbit, and they fitted. Somebody has been living here every day since 2 November 2000, through every quarrel on the ground.</p>${nextLink(DOMAINS[0])}<p class="src">3D model by <a href="${CREDITS['iss-p'][3]}">${esc(CREDITS['iss-p'][1])}</a> (CC BY 4.0), adapted.</p></section>${foot()}`;
}
function domainPage(d) { let n = 0;
  return `<section class="beat part" id="intro" data-intro><p class="year">${height(d.alt)} m<span>${esc(d.name)}</span></p><h2>${esc(d.title)}</h2><p style="margin-top:18px">${esc(d.intro)}</p><p class="soft small">${d.items.length} machines. Scroll to meet them, drag to turn them.</p></section>${seq.map(i => i.head ? `<section class="beat part" data-head><h2>${esc(i.head)}</h2><p style="margin-top:16px">${esc(i.text)}</p></section>` : machine(d, i, n++)).join('')}<section class="beat part" data-end><h2>${esc(d.id === 'submarines' ? 'That is the bottom' : 'Next')}</h2><p style="margin-top:14px">${d.id === 'submarines' ? 'From here every way leads up.' : 'Keep going, or look at these side by side.'}</p>${nextLink(d)}<p><a href="#compare/${d.id}">${esc(d.name)} side by side</a>, or <a href="#tree/${d.id}">as a family tree</a></p></section>${foot()}`; }

const tabs = (v, id) => `<div class="tabs">${real.map(d => `<button type="button" aria-pressed="${d.id === id}" data-go="${v}/${d.id}">${esc(d.short)}</button>`).join('')}</div>`;
function treePage(d) { /* time runs to the right; every kind of machine is one branch */
  const all = [...d.items, ...(d.more || []).map(([g, name, year, model]) => ({ group: g, name: (g === 'Airbus' ? 'Airbus ' : 'Boeing ') + name, year, model, extra: 1, m: {} }))].sort((a, b) => a.year - b.year), G = d.groups, colW = 116, x0 = 250, rowH = 196, W = x0 + all.length * colW + 60, H = G.length * rowH + 10, ry = g => 104 + G.indexOf(g) * rowH; let s = '', h = '';
  const mid = H / 2, first = {}; all.forEach((i, k) => { i._x = x0 + k * colW + 50; (first[i.group] ??= i); });
  G.forEach(g => { const y = ry(g), last = all.filter(i => i.group === g).at(-1); s += `<path d="M8 ${mid}C70 ${mid} 30 ${y} 96 ${y}L${last._x} ${y}"/>`; h += `<div class="g" style="left:98px;top:${y}px">${esc(g)}</div>`; });
  all.forEach(i => { h += `<${i.extra ? 'div' : `a href="#${d.id}/${i.id}"`} class="n" style="left:${i._x}px;top:${ry(i.group) - 104}px"><span class="pic"><img src="${plan(i)}" alt="" loading="lazy"></span><span class="y">${esc(yr(i))}</span><span>${esc(i.name)}</span></${i.extra ? 'div' : 'a'}>`; });
  return `<div class="sheet"><h2>Family tree: ${esc(d.name.toLowerCase())}</h2><p>Time runs to the right, and every branch is a kind. ${d.id === 'airliners' ? 'Two companies are left at the end of it. ' : ''}Choose one to fly beside it. The pictures here are not to scale.</p>${tabs('tree', d.id)}<div class="scroll" tabindex="0" role="region" aria-label="Family tree, scrolls sideways"><div class="tree" style="width:${W}px;height:${H + 40}px"><svg viewBox="0 0 ${W} ${H + 40}" width="${W}" height="${H + 40}" aria-hidden="true">${s}</svg>${h}</div></div></div>${foot()}`; }
let metric = 'len';
function comparePage(d) { const ks = Object.keys(METRICS).filter(k => k === 'year' || d.items.filter(i => i.m[k]).length > d.items.length * .5); if (!ks.includes(metric)) metric = ks.includes('len') ? 'len' : ks[1]; const val = i => metric === 'year' ? i.year : i.m[metric] || 0, L = [...d.items].sort((a, b) => metric === 'year' ? a.year - b.year : val(b) - val(a)), top = Math.max(...L.map(val)), big = Math.max(...d.items.map(i => Math.max(...(PLANS[i.model || i.cart] || [1, 1])))), W = Math.min(innerWidth - (narrow.matches ? 40 : 520), 620), f = METRICS[metric];
  return `<div class="sheet"><h2>${esc(d.name)}, side by side</h2><p>All pictures are to the same scale. Lengths come from the machines themselves. Sort them by what matters to you.</p>${tabs('compare', d.id)}<p style="margin-top:20px"><label>Sort by <select id="metric">${ks.map(k => `<option value="${k}"${k === metric ? ' selected' : ''}>${METRICS[k][0]}</option>`).join('')}</select></label></p><div style="margin-top:20px">${L.map(i => { const p = PLANS[i.model || i.cart] || [1, 1], w = p[1] / big * W, h = p[0] / big * W; return `<a class="row" href="#${d.id}/${i.id}"><b>${esc(i.name)}</b><span class="fig" style="min-height:${Math.max(22, h).toFixed(0)}px"><span style="display:block;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;position:relative;flex:none"><img src="${plan(i)}" alt="" loading="lazy" style="width:${h.toFixed(1)}px;height:${w.toFixed(1)}px;position:absolute;left:${((w - h) / 2).toFixed(1)}px;top:${((h - w) / 2).toFixed(1)}px;transform:rotate(90deg)"></span></span>${metric === 'year' ? '' : `<span class="bar" style="width:${(val(i) / top * 100).toFixed(1)}%"></span>`}<span class="val">${val(i) ? esc(metric === 'year' ? yr(i) : f[1](val(i))) : 'not known'}</span></a>`; }).join('')}</div></div>${foot()}`; }
function whoPage(c) { const count = {}; real.forEach(d => d.items.forEach(i => (i.own || []).forEach(k => count[k] = (count[k] || 0) + 1))); const L = Object.entries(count).sort((a, b) => b[1] - a[1] || land(a[0]).localeCompare(land(b[0]))); c = count[c] ? c : 'in'; const has = real.map(d => [d, d.items.filter(i => i.own?.includes(c))]).filter(q => q[1].length), all = has.reduce((s, q) => s + q[1].length, 0);
  return `<div class="sheet"><h2>What ${esc(land(c))} has</h2><p>${all} of the machines on this site, by December 2026. Airliners are left out, because airlines own them. Where hundreds of countries use something, such as a cartridge, only some are listed, so a missing flag does not prove anything.</p>${has.map(([d, l]) => `<h3 style="margin-top:30px">${esc(d.name)}</h3><div class="has">${l.map(i => `<a href="#${d.id}/${i.id}"><span class="pic"><img src="${plan(i)}" alt="" loading="lazy"></span>${esc(i.name)}</a>`).join('')}</div>`).join('')}<h3 style="margin-top:46px">Choose another country</h3><ul class="world-flags">${L.map(([k, n]) => `<li><a href="#who/${k}"${k === c ? ' aria-current="true"' : ''}><img src="assets/flags/${k}.svg" alt="" loading="lazy">${esc(land(k))}, ${n}</a></li>`).join('')}</ul></div>${foot()}`; }
function sourcesPage() { const L = Object.entries(CREDITS); const by = {}; L.forEach(([, c]) => (by[c[1]] ??= []).push(c));
  return `<div class="sheet"><h2>Sources and credits</h2><p>This site stands on work that other people gave away.</p><h3 style="margin-top:34px">The machines</h3><p class="small" style="max-width:66ch;margin-top:8px">Found through <a href="https://objaverse.allenai.org/">Objaverse</a>. For this site they were turned, brought to their true length, thinned out, and given new surfaces. Landing gear was raised where they fly high, and a few political symbols on wartime tails were painted over. The B-21, USS Holland, USS Nautilus, the Virginia class and all cartridges but one were modelled here from published sizes. CC BY means <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</a>.</p><ul class="cred">${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([n, l]) => `<li><b>${esc(n)}</b> (${{ by: 'CC BY', cc0: 'public domain', 'by-sa': 'CC BY-SA' }[l[0][2]]}): ${l.map(c => `<a href="${esc(c[3])}">${esc(c[0])}</a>`).join(', ')}</li>`).join('')}</ul>
  <h3 style="margin-top:34px">The places</h3><ul class="cred"><li><b>The clouds.</b> Photographs from space: the Great Bahama Bank by day (7 January 2023), the Norwegian Sea in the evening (26 January 2023) and the sea off Namibia by night (19 July 2023, lit here by the Moon). Contains modified Copernicus Sentinel data, from the open <a href="https://registry.opendata.aws/sentinel-2-l2a-cogs/">Sentinel-2 archive</a>. Their heights are estimated from the pictures.</li><li><b>The Earth.</b> The Bahamas, Florida and Cuba on 9 April 2024, 15:00 UTC, by the <a href="https://registry.opendata.aws/noaa-goes/">GOES-16</a> satellite of NOAA. It has no green sensor, so green is worked out from blue, red and near infrared.</li><li><b>The valley.</b> Contains modified Copernicus Sentinel data, 26 October 2022. Heights from the <a href="https://registry.opendata.aws/copernicus-dem/">Copernicus DEM</a>, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.</li><li><b>The sky.</b> Computed after Sébastien Hillaire, “A Scalable and Production Ready Sky and Atmosphere Rendering Technique”, 2020.</li><li><b>The table and its light.</b> Photographs from <a href="https://polyhaven.com/">Poly Haven</a> (CC0).</li></ul>
  <h3 style="margin-top:34px">The facts</h3><ul class="cred"><li><b>Numbers and owners.</b> The Wikipedia page named under each machine, read in December 2026. Makers’ figures are often rounded, and secret ones are estimates.</li><li><b>F-35.</b> <a href="https://www.f35.com/content/dam/lockheed-martin/aero/f35/documents/26-00130_001A%20F-35FastFacts_9_2026.pdf">Lockheed Martin fast facts</a>, September 2026.</li><li><b>B-21.</b> <a href="https://www.airandspaceforces.com/meink-air-force-plans-test-b-21-ellsworth/">Air &amp; Space Forces Magazine</a>, 2026.</li><li><b>Warheads.</b> <a href="https://fas.org/initiative/status-world-nuclear-forces/">Federation of American Scientists</a>, 2026.</li><li><b>New START.</b> <a href="https://www.armscontrol.org/act/2026-03/news/new-start-expires-us-urges-modernized-treaty">Arms Control Association</a>, March 2026.</li></ul>
  <h3 style="margin-top:34px">Letters and tools</h3><ul class="cred"><li><a href="https://b612-font.com/">B612</a>, the typeface Airbus had made for cockpit screens (OFL).</li><li><a href="https://threejs.org/">three.js</a> (MIT) and <a href="https://github.com/zeux/meshoptimizer">meshoptimizer</a> (MIT).</li><li><a href="https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker">MediaPipe</a> (Apache 2.0) finds your eyes and hands in 3D, on your own device.</li><li>Flags from <a href="https://github.com/lipis/flag-icons">flag-icons</a> (MIT).</li></ul></div>${foot()}`; }

/* ── the world, if this browser can draw it ── */
let W = null; try { W = createWorld($('#world'), { still: calm.matches }); } catch (e) { console.warn(e); root.classList.add('flat'); veil.style.opacity = 0; loadP.textContent = 'This browser cannot draw the 3D view, so you see each machine from above.'; }

/* ── going somewhere ── */
let wrote = ''; const note = h => { if (wrote === h) return; wrote = h; history.replaceState(null, '', h); }; /* the address follows the scrolling, but only when the machine changes */
function parse(h = location.hash) { const [a = '', b = ''] = decodeURIComponent(h.slice(1)).split('/'); if (a === 'sources') return ['sources', D, '']; if (['tree', 'compare'].includes(a)) return [a, dom(b)?.items.length ? dom(b) : D.items.length ? D : dom('fighters'), '']; if (a === 'who') return ['who', D, b]; return ['', dom(a) || DOMAINS[0], b]; }
let token = 0;
async function go(first, hash) {
  const [v, d, sub] = parse(hash), my = ++token, moved = d !== D || v !== view || first; 
  if (!moved && v === '') { jump(sub); return; }
  const swap = async () => { if (v) { G?.leave(); main.style.transform = main.style.opacity = ''; delete main.dataset.o; } view = v; D = d; document.body.dataset.view = v || 'fly'; root.classList.toggle('flat', !!v || !W); root.dataset.place = v ? (v === 'who' || v === 'sources' ? 'orbit' : place(d)) : place(d);
    seq = d.items.length ? line(d) : []; items = seq.filter(i => !i.head);
    main.innerHTML = v === 'tree' ? treePage(d) : v === 'compare' ? comparePage(d) : v === 'who' ? whoPage(sub) : v === 'sources' ? sourcesPage() : d.items.length ? domainPage(d) : orbitPage(); chrome(); measureAll(); scrollTo(0, 0); if (!v) jump(sub, true); };
  if (!first && !v && W) { fall(d.alt); veil.style.transition = 'opacity .5s'; veil.style.opacity = 1; await new Promise(r => setTimeout(r, calm.matches ? 0 : 520)); if (my !== token) return; }
  await swap(); if (v || !W) { veil.style.opacity = 0; altTo = alt = d.alt; return; }
  cur = null; clearSlot(); try { await W.ready(place(d)); } catch (e) { console.warn(e); } if (my !== token) return; settle(true); veil.style.transition = 'opacity 1.1s'; requestAnimationFrame(() => requestAnimationFrame(() => veil.style.opacity = 0)); if (first) main.focus({ preventScroll: true });
}
const place = d => ({ orbit: 'orbit', night: 'night', day: 'day', evening: 'evening', valley: 'valley', bench: 'bench', sea: 'sea' }[d.scene]);
function jump(id, quiet) { const e = id && document.getElementById(id); if (e) { scrollTo(0, e.offsetTop + innerHeight * .12); } else if (!quiet) scrollTo(0, 0); }
function chrome() {
  $('#views').innerHTML = VIEWS.map(([k, n]) => `<a href="#${k ? k + (k === 'who' ? '' : '/' + (D.items.length ? D.id : 'fighters')) : D.id}"${k === view ? ' aria-current="true"' : ''}>${n}</a>`).join('');
  $('#heights ul').innerHTML = DOMAINS.map(d => `<li><a href="#${view === 'tree' || view === 'compare' ? (d.items.length ? view + '/' + d.id : d.id) : d.id}"${d === D && (!view || view === 'tree' || view === 'compare') ? ' aria-current="true"' : ''}>${esc(d.short)}</a></li>`).join(''); const c = $('#heights [aria-current]'); if (c && narrow.matches) c.parentNode.parentNode.scrollLeft = c.offsetLeft - 120;
  $('#see3d').hidden = !!view || !W; const o = $('#order'); o.style.display = !view && D.items.length ? '' : 'none'; $('#sort').innerHTML = Object.entries(ORDERS).filter(([k]) => canSort(D, k)).map(([k, n]) => `<option value="${k}"${k === order ? ' selected' : ''}>${n}</option>`).join('');
  years.innerHTML = !view ? items.map(i => `<a href="#${D.id}/${i.id}" class="${i.part}" title="${esc(i.name)}" aria-label="${esc(i.name)}">${esc(yr(i))}</a>`).join('') : ''; document.title = (view ? VIEWS.find(q => q[0] === view)?.[1] || 'Sources' : D.name) + ' · Safety';
}
function measureAll() { sections = $$('.item,[data-head],[data-intro],[data-end],[data-orbit]', main).map(e => ({ e, top: e.offsetTop, h: e.offsetHeight, item: e.classList.contains('item') ? items[+e.dataset.n] : null, orbit: e.dataset.orbit })); }
addEventListener('hashchange', e => { const h = new URL(e.newURL).hash; wrote = h; go(false, h); }); $('#sort').addEventListener('change', e => { order = e.target.value; keep.set('order', order); const at = cur?.id; seq = line(D); items = seq.filter(i => !i.head); main.innerHTML = domainPage(D); chrome(); measureAll(); scrollTo(0, 0); if (order === 'story' || order === 'best') return; void at; });
main.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) location.hash = b.dataset.go; const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash) go(); });
main.addEventListener('change', e => { if (e.target.id === 'metric') { metric = e.target.value; const y = scrollY; main.innerHTML = comparePage(D); scrollTo(0, y); $('#metric').focus(); } });
years.addEventListener('click', e => { const a = e.target.closest('a'); if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); jump(a.hash.split('/')[1]); } });
addEventListener('keydown', e => { if (view || e.target.closest('select,input,button') || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!k || !items.length) return; e.preventDefault(); step(k); });
function step(k) { const i = items[cl(items.indexOf(cur) + k, 0, items.length - 1)], e = i && document.getElementById(i.id); if (!e) return; G?.on ? glide(e.offsetTop) : jump(i.id); }

/* ── the altimeter ── */
let alt = 408000, altTo = 408000; const setAlt = v => { altTo = v; if (calm.matches || view) alt = v; }; const fall = v => { altTo = v; };
function needle(dt) { if (Math.abs(alt - altTo) < .5) alt = altTo; else { /* fast through the empty heights, slow near the goal */ const s = v => Math.sign(v) * Math.log1p(Math.abs(v)), i = v => Math.sign(v) * Math.expm1(Math.abs(v)); alt = i(mix(s(alt), s(altTo), 1 - Math.exp(-dt * 3.6))); if (Math.abs(alt - altTo) < Math.max(1, Math.abs(altTo) * .002)) alt = altTo; } const t = height(Math.round(alt)); if (altnum.textContent !== t) { altnum.textContent = t; $('#altunit').textContent = Math.round(alt) < 0 ? 'metres, below the sea' : Math.abs(Math.round(alt)) === 1 ? 'metre' : 'metres'; } }

/* ── the machine on stage ── */
let cur = null, body = null, wanted = null, drag = [0, 0], dragTo = [0, 0], skyAlt = 12, skyKey = '', slotTok = 0;
function clearSlot() { if (body && W) W.rig.remove(body); body = null; }
async function show(i) { if (wanted === i) return; wanted = i; const my = ++slotTok; clearSlot(); if (!i) return; const slow = setTimeout(() => { if (my === slotTok) loadP.textContent = `Bringing up the ${i.name || 'Station'}`; }, 350);
  try { const m = await load(i, D.id); if (my !== slotTok) return; body = m; if (i.cart) m.rotation.y = .55; W.rig.add(m); born = performance.now(); } catch (e) { console.warn(e); if (my === slotTok) loadP.textContent = 'This model did not load. The text is complete without it.'; clearTimeout(slow); return; } clearTimeout(slow); loadP.textContent = '';
  const n = items.indexOf(i); for (const k of [1, -1]) if (items[n + k]) load(items[n + k], D.id).catch(() => { }); }
let born = 0;
const STATION = { id: 'iss', model: 'iss-p', name: 'Space Station', m: { len: 108.5 } };
function placeState(d, i) { /* the hour and the height for each machine */
  const n = i ? d.items.indexOf(i) / Math.max(1, d.items.length - 1) : 0, a = (i?.alt ?? d.alt) / 1000;
  switch (place(d)) {
    case 'orbit': return { kind: 'orbit', alt: 408, sunEl: 40, sunAz: 62 };
    case 'night': return { kind: 'night', alt: a, sunEl: 34, sunAz: 74 };
    case 'day': return { kind: 'day', alt: a, sunEl: 13 + 30 * Math.sin(Math.PI * cl(n * .92 + .02)), sunAz: 56 };
    case 'evening': return { kind: 'evening', alt: Math.max(a, 4.4), sunEl: 7.5 - n * 3, sunAz: -12 };
    case 'valley': return { kind: 'valley', alt: a, sunEl: 40, sunAz: 80 };
    case 'bench': return { kind: 'bench' };
    default: return { kind: 'sea', sea: Math.abs(i?.alt ?? 60), wreck: i?.id === 'u-85' };
  }
}
let st = null; function settle(hard) { const t = placeState(D, cur); if (!st || hard || st.kind !== t.kind) { st = { ...t }; W.set(st); return; } let ch = false; for (const k of ['alt', 'sunEl', 'sunAz', 'sea']) if (k in t && Math.abs(st[k] - t[k]) > .004 * Math.max(1, Math.abs(t[k]))) { st[k] = mix(st[k], t[k], .07); ch = true; } if (st.wreck !== t.wreck) { st.wreck = t.wreck; ch = true; } if (ch) W.set(st); }

/* camera: where it stands around the machine at each point of the three screens */
const KEY = { wing: [[0, 56, 19, 1.06, 0], [.18, 50, 17, .98, 0], [.5, 90, 62, 1.02, 0], [.80, 139, 30, .96, 0], [1, 150, 25, 1.1, 0]], air: [[0, 58, 7, 1.12, 0], [.18, 52, 5, 1.0, 0], [.5, 90, 1.5, 1.08, 0], [.80, 141, 21, 1.0, 0], [1, 150, 17, 1.16, 0]], bench: [[0, 84, 34, 1.34, 0], [.2, 80, 38, 1.3, 0], [.5, 90, 70, 1.24, 0], [.8, 66, 24, .5, -.62], [1, 72, 28, .6, -.5]], stand: [[0, 62, 11, 1.06, 0], [.2, 56, 13, 1, 0], [.5, 40, 5, 1.1, 0], [.8, 30, 34, .78, .1], [1, 34, 26, .9, 0]] };
function pose(set, p) { let i = 1; while (i < set.length - 1 && p > set[i][0]) i++; const a = set[i - 1], b = set[i], t = ss((p - a[0]) / (b[0] - a[0])); return a.map((v, k) => mix(v, b[k], t)); }

function scene(dt, now) {
  const g3 = G.frame(dt, now), mid = scrollY + innerHeight * .5, s = sections.find(q => mid >= q.top && mid < q.top + q.h) || sections.at(-1); if (!s) return; const isOrbit = place(D) === 'orbit', p = cl((scrollY + innerHeight * .5 - s.top) / s.h), bench = place(D) === 'bench';
  let target, enter = 1, leave = 0, q = p, rev = false;
  if (isOrbit) target = STATION; else if (s.item) { target = s.item; const e = innerHeight / s.h; enter = cl(p / (e * .42)); leave = cl((p - (1 - e * .3)) / (e * .3)); q = p; } else { const k = sections.indexOf(s); const nx = sections.slice(k).find(x => x.item)?.item, pv = sections.slice(0, k).reverse().find(x => x.item)?.item; target = 'intro' in s.e.dataset ? nx : 'end' in s.e.dataset ? pv : nx; q = 'end' in s.e.dataset ? 1 : 0; if ('head' in s.e.dataset) { enter = ss((p - .1) / .5); } }
  if (target !== cur) { cur = target; const n = items.indexOf(cur); $$('a', years).forEach((a, i) => i === n ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); show(cur); letGo(); if (!isOrbit && s.item) { note(`#${D.id}/${cur.id}`); } }
  if (!isOrbit && s.e.dataset.intro !== undefined && scrollY > 4) note('#' + D.id);
  setAlt(isOrbit ? 408000 : s.item || 'head' in s.e.dataset ? (cur.alt ?? D.alt) : D.alt); settle();
  shade.classList.toggle('deep', isOrbit && s.orbit === '2');
  if (!body) return { p: 0, s };
  const n = items.indexOf(cur); rev = !bench && !isOrbit && n % 2 === 1; const half = body.userData.half;
  /* fit: the machine fills its part of the window, whatever its shape */
  const mob = narrow.matches, aspect = innerWidth / innerHeight, fov = bench ? 30 : 32, room = mob ? .92 : cl(1 - (root.clientWidth > 1180 ? .33 : .37) * 1.02 - .09, .4, .62), tan = Math.tan(fov * Math.PI / 360);
  const key = isOrbit ? [0, 58 + 26 * scrollY / Math.max(1, root.scrollHeight), 24 - 8 * p, 1.0, 0] : pose(cur.cart || cur.model === 'minie' ? KEY.stand : bench ? KEY.bench : D.id === 'stealth' ? KEY.wing : KEY.air, rev ? 1 - q : q), [, az0, el0, k, along] = key;
  drag[0] += (dragTo[0] - drag[0]) * Math.min(1, dt * 9); drag[1] += (dragTo[1] - drag[1]) * Math.min(1, dt * 9);
  const lift = cur.id === 'turtle' ? 6 : 0, az = (az0 + drag[0]) * Math.PI / 180, el = cl(el0 + drag[1] + lift * 0, bench ? 4 : -70, 86) * Math.PI / 180;
  const c = Math.abs(Math.cos(az)), sn = Math.abs(Math.sin(az)), wide = half.x * sn + half.z * c, tall = half.y * Math.cos(el) + (half.x * c + half.z * sn) * Math.abs(Math.sin(el)), deep = half.x * c + half.z * sn;
  let dist = Math.max(wide / (tan * aspect * room), tall / (tan * (mob ? .40 : .60))) + deep * .55; dist *= k * (isOrbit ? .84 : D.id === 'submarines' || D.id === 'airliners' ? 1.09 : 1);
  zoom += (zoomTo - zoom) * Math.min(1, dt * 9); const full = dist; dist /= zoom; const near = ss((zoom - 1) / .8);
  clock += dt * g3.time; const t = clock, air = !bench && !isOrbit && place(D) !== 'sea', b = calm.matches ? 0 : 1; const e = 1 - Math.pow(1 - enter, 3), l = leave * leave; const fade = cl((now - born) / 900);
  let y0 = bench ? half.y : 0; if (cur.id === 'u-85') { y0 = 0; W.sand.position.y = -half.y + .82; }
  const stay = cur.id === 'u-85' || calm.matches; const dir = 1;
  body.position.set(bench || stay ? 0 : dir * (-(1 - e) * 70 + l * 95), y0 + (bench ? (stay ? 0 : ((1 - e) * 26 + l * 26)) : stay ? 0 : (air ? Math.sin(t * .7) * .10 : Math.sin(t * .4) * .06) * b - (1 - e) * 7 + l * 16), 0);
  if (!isOrbit) { const roll = stay || bench ? 0 : ((1 - e) * -.5 + l * -.95 + Math.sin(t * .53) * .018 * b), nose = stay || bench ? 0 : ((1 - e) * .12 + l * .22 + Math.sin(t * .41) * .008 * b) + (place(D) === 'valley' ? -.06 : .02); body.rotation.set(roll, cur.cart ? .55 : 0, nose); }
  veil.style.opacity = cur.id === 'u-85' && s.item && !veilBusy() ? Math.max(1 - enter * 1.2, leave) : veil.dataset.o === undefined ? veil.style.opacity : veil.style.opacity;
  for (const l of body.userData.lamps || []) { const f = l.userData.flash, c = (t + (f === 2 ? .55 : 0)) % 1.3; if (f) l.visible = !calm.matches && (c < .05 || (f === 1 && c > .13 && c < .18)); }
  for (const g of body.userData.spins) { const [ax, rpm] = g.userData.spin; if (!calm.matches) g.rotation[ax] += dt * g3.time * rpm / 60 * Math.PI * 2 * (Math.abs(rpm) > 700 ? .11 : .5); }
  const lx = along * half.x * (cur.id === 'rapier' || bench ? 1 : 1), ly = bench ? y0 * (cur.cart || cur.model === 'minie' ? 1 : .6) : 0; const pos = [Math.cos(az) * Math.cos(el) * dist + lx, Math.sin(el) * dist + ly, Math.sin(az) * Math.cos(el) * dist];
  const shift = (isOrbit ? (mob ? [0, -.16] : [.17, -.06]) : mob ? [0, -.21] : [-(root.clientWidth > 1180 ? .33 : .37) * .5 + .045, -.01]).map(v => v * (1 - near));
  const held = hold3d(dt, pos, [lx, ly, 0], ly, half, bench, g3);
  return { s, p, pose: { pos, look: [lx, ly, 0], shift, fov, eye: g3.eye, tele: air || isOrbit ? place(D) === 'valley' ? 1 : g3.tele : 1, glass: g3.on ? mix(.96, full / dist * .45 + .55, near) : 1 }, time: g3.time, half, q: s.item && held < .06 && near < .1 && g3.text > .9 ? q : -1, k: body.userData.k, bench, mob };
}
const veilBusy = () => false;

/* ── in 3D: the machine in your hands, and the page that follows them ── */
let clock = 0, zoom = 1, zoomTo = 1, gliding = null, pulled = null; const turn = new T.Quaternion(), turnTo = new T.Quaternion(), spin = new T.Vector3(), one = new T.Quaternion(), qa = new T.Quaternion(), ax = [new T.Vector3(), new T.Vector3(), new T.Vector3()]; let gripped = 0;
const twist = (x, y, z) => { for (const [a, v] of [[ax[0], x], [ax[1], y], [ax[2], z]]) turnTo.premultiply(qa.setFromAxisAngle(a, v)); };
const letGo = () => { turnTo.identity(); spin.set(0, 0, 0); zoomTo = 1; };
function hold3d(dt, pos, look, ly, half, bench, g3) {
  ax[2].set(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]).normalize(); ax[0].set(0, 1, 0).cross(ax[2]).normalize(); ax[1].copy(ax[2]).cross(ax[0]);
  if (!gripped && spin.lengthSq() > 1e-5) { twist(spin.x * dt, spin.y * dt, spin.z * dt); spin.multiplyScalar(Math.exp(-dt * 1.5)); } turn.slerp(turnTo, 1 - Math.exp(-dt * 16));
  const a = turn.angleTo(one), up = bench ? ss(a / .5) * Math.max(half.x, half.z) * .62 : 0, p = new T.Vector3(0, ly, 0); W.rig.quaternion.copy(turn); W.rig.position.copy(p).sub(p.clone().applyQuaternion(turn)); W.rig.position.y += up;
  const U = W.post.U; U.uFrame.value = g3.on ? g3.frame : 0; U.uPrint.value = g3.print; U.uWave.value = g3.wave;
  const o = (g3.text * (1 - ss((zoom - 1.12) / .5))).toFixed(2); if (main.dataset.o !== o) { main.dataset.o = o; for (const e of [main, shade, years]) e.style.opacity = o; $('#top').style.setProperty('--text', o); }
  main.style.transform = g3.on ? `translate3d(${(-g3.eye[0] * 20).toFixed(1)}px,${(g3.eye[1] * 14).toFixed(1)}px,0)` : ''; return a;
}
const stops = () => $$('.beat', main).flatMap(e => { const y = e.getBoundingClientRect().top + scrollY - main.getBoundingClientRect().top - scrollY, n = Math.max(1, Math.round(e.offsetHeight / innerHeight)); return Array.from({ length: n }, (_, k) => y + k * innerHeight); }).sort((a, b) => a - b);
function glide(to, v = 0) { gliding = { y: scrollY, v, to: cl(to, 0, root.scrollHeight - innerHeight) }; }
function glideStep(dt) { const g = gliding; if (!g) return; const w = 6.2; for (let i = 0; i < 2; i++) { g.v += ((g.to - g.y) * w * w - 2 * w * .96 * g.v) * dt / 2; g.y += g.v * dt / 2; } if (Math.abs(g.to - g.y) < .6 && Math.abs(g.v) < 12) { g.y = g.to; gliding = null; } scrollTo(0, g.y); }
for (const k of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(k, () => gliding = null, { passive: true, capture: true });
function page(dir, top = 1, from = scrollY) { /* one swipe, one screen; a hard one takes two. At the end it goes on to the next height. */
  const S = stops(), L = dir > 0 ? S.filter(s => s > from + innerHeight * .2) : S.filter(s => s < from - innerHeight * .2).reverse();
  if (L.length) return glide(L[Math.min(L.length - 1, top > 3.4 ? 1 : 0)], dir * Math.min(top, 3) * innerHeight * 1.1);
  const d = DOMAINS[DOMAINS.indexOf(D) + dir]; if (d) location.hash = d.id; else if (dir > 0) location.hash = 'orbit'; else glide(from);
}
const G = W ? createWindow({
  calm,
  onGesture(g) {
    gripped = g.grab; if (g.grab) { twist(g.pitch, g.yaw, g.roll); const r = 30; spin.lerp(new T.Vector3(cl(g.pitch * r, -5, 5), cl(g.yaw * r, -5, 5), cl(g.roll * r, -4, 4)), .3); zoomTo = cl(zoomTo * g.zoom, .7, 3.4); return; }
    if (g.drag) { pulled ??= scrollY; gliding = null; scrollBy(0, g.drag * innerHeight * 1.7); }
    if (g.flick) { page(Math.sign(g.flick), Math.abs(g.flick), pulled ?? undefined); pulled = null; } else if (g.cancel && pulled !== null) { glide(pulled); pulled = null; }
    if (g.side) { pulled = null; step(g.side); }
  },
  onState(s) { const b = $('#see3d'); root.classList.toggle('in3d', s === 'on'); b.disabled = s === 'asking'; b.setAttribute('aria-pressed', s === 'on'); b.textContent = s === 'on' ? 'Leave 3D' : s === 'asking' ? 'Waiting for the camera' : 'See in 3D'; if (s === 'leaving' || s === 'off') letGo(); gripped = 0; pulled = null; }
}) : null;
$('#see3d').addEventListener('click', () => G.on ? G.leave() : G.enter());
addEventListener('wheel', e => { if (!G?.on || !e.ctrlKey) return; e.preventDefault(); const k = Math.exp(-e.deltaY * .006); zoomTo = cl(zoomTo * k, .7, 3.4); G.zoomed(Math.abs(Math.log(k))); }, { passive: false });

/* ── the true size, drawn beside the machine on its second screen ── */
const svg = $('#measure'); const MAN = 'M0-1.78a.13.13 0 1 0 .001 0zM-.2-1.46h.4l.06.72h-.12l-.03-.4-.02 1.14h-.17v-.62h-.02v.62h-.17l-.02-1.14-.03.4h-.12z';
function measure(v) {
  const i = cur, on = v?.pose && v.q > .32 && v.q < .68 && i.m?.len && !v.mob, o = on ? ss((.18 - Math.abs(v.q - .5)) / .07) : 0; svg.style.opacity = o; if (!o) return;
  const w = innerWidth, h = innerHeight, P = (x, y, z) => { const q = W.project(new T.Vector3(x, y, z).add(body.position)); return [q[0] * w, q[1] * h]; }, H = v.half, stand = i.cart || i.model === 'minie'; let a, b, up = false, len = i.m.len, extra = '';
  if (stand) { up = true; const x = -H.x - 1.4; a = P(x, -H.y, 0); b = P(x, H.y, 0); if (Math.abs(a[0] - b[0]) > 30) b[0] = a[0]; } else if (v.bench) { a = P(-H.x, 0, H.z); b = P(H.x, 0, H.z); const y = Math.max(a[1], b[1]) + 60; a[1] = b[1] = y; } else if (D.id === 'stealth') { a = P(-H.x, 0, H.z); b = P(H.x, 0, H.z); const y = Math.max(a[1], b[1]) + 30, m = (P(-H.x, 0, 0)[0] + P(H.x, 0, 0)[0]) / 2, r = (P(H.x, 0, 0)[0] - P(-H.x, 0, 0)[0]) / 2; a = [m - r, y]; b = [m + r, y]; } else { a = P(-H.x, -H.y, 0); b = P(H.x, -H.y, 0); const y = Math.max(a[1], b[1]) + 34; a[1] = b[1] = y; }
  const label = stand ? (len * 1000).toFixed(0) + ' mm' : len < 2 ? Math.round(len * 100) + ' cm' : `${len} m`, g = ss((v.q - .33) / .1), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], pxm = Math.hypot(b[0] - a[0], b[1] - a[1]) / len;
  a = [mix(c[0], a[0], g), mix(c[1], a[1], g)]; b = [mix(c[0], b[0], g), mix(c[1], b[1], g)];
  if (!stand && !v.bench) { const s = pxm; extra = `<g class="man" transform="translate(${Math.min(a[0], b[0]) + 8 + 9 * Math.min(1, s / 20)} ${a[1] - 4}) scale(${s.toFixed(2)})"><path d="${MAN}"/></g>${s * 1.78 < 26 ? `<text class="s" x="${Math.min(a[0], b[0])}" y="${a[1] + 38}">the dot is a person</text>`.replace('the dot is', s * 1.78 < 7 ? 'the dot is' : 'the figure is') : ''}`; }
  svg.innerHTML = up ? `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line x1="${a[0] - 7}" y1="${a[1]}" x2="${a[0] + 7}" y2="${a[1]}"/><line x1="${b[0] - 7}" y1="${b[1]}" x2="${b[0] + 7}" y2="${b[1]}"/><text x="${a[0] - 14}" y="${c[1]}" text-anchor="end">${label}</text>` : `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line x1="${a[0]}" y1="${a[1] - 7}" x2="${a[0]}" y2="${a[1] + 7}"/><line x1="${b[0]}" y1="${b[1] - 7}" x2="${b[0]}" y2="${b[1] + 7}"/><text x="${c[0]}" y="${c[1] + 22}" text-anchor="middle">${label}</text>${extra}`;
}

/* ── turning it by hand ── */
{ const c = $('#world'); let on = null; const down = e => { on = [e.clientX, e.clientY, dragTo[0], dragTo[1]]; try { c.setPointerCapture(e.pointerId); } catch { } }; c.addEventListener('pointerdown', down); c.addEventListener('pointermove', e => { if (!on) return; if (G?.on) G.turned(.02); dragTo = [on[2] + (e.clientX - on[0]) * .35, cl(on[3] + (e.clientY - on[1]) * (e.pointerType === 'touch' ? 0 : .25), -80, 80)]; }); for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => on = null); let y0 = 0; addEventListener('scroll', () => { if (Math.abs(scrollY - y0) > innerHeight * .4) { y0 = scrollY; letGo(); const k = ((dragTo[0] % 360) + 540) % 360 - 180; drag[0] += k - dragTo[0]; dragTo = [0, 0]; } }, { passive: true }); }

/* ── every frame ── */
const Q = [{ dpr: 2, samples: 4, steps: 70 }, { dpr: 1.5, samples: 4, steps: 64 }, { dpr: 1.2, samples: 4, steps: 52 }, { dpr: 1, samples: 2, steps: 42 }, { dpr: .75, samples: 0, steps: 32 }]; let qi = matchMedia('(pointer:coarse)').matches ? 2 : 1, slow = 0, seen = 0;
const hold = new URLSearchParams(location.search); if (hold.has('q')) qi = +hold.get('q');
function fit() { if (!W) return; W.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, Q[qi].dpr)); W.setQuality(Q[qi]); measureAll(); }
addEventListener('resize', fit); new ResizeObserver(() => measureAll()).observe(main);
let last = 0; function tick(now) { requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; const dt = cl(raw, 0, .05); needle(dt); if (view || !W) return; glideStep(dt); if (document.hidden) return;
  const v = scene(dt, now); measure(v); W.frame(dt * (v?.time ?? 1), v?.pose || idle); 
  if (!hold.has('q') && raw < .5) { seen++; slow += raw > .030 ? 1 : 0; if (seen >= 50) { if (slow > 30 && qi < Q.length - 1) { qi++; fit(); } seen = slow = 0; } } }
const idle = { pos: [20, 4, 36], look: [0, 0, 0], shift: [-.12, 0], fov: 32 };
if (!W) $('#see3d').hidden = true; fit(); go(true); requestAnimationFrame(tick);
window.safety = { W, G, page, get zoom() { return zoom; }, get turn() { return turn; }, hold: { twist, zoom: v => zoomTo = v }, get cur() { return cur; }, get body() { return body; } };
