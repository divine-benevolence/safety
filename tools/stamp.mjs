/* Browsers keep files for ten minutes, so after an update they could mix old scripts with new ones, and then buttons do
   nothing. Every script and the style therefore carry a stamp made from their contents, and a new version is a new address.
     node tools/stamp.mjs          writes the stamp into index.html: run it after changing anything in assets/js or assets/css
     node tools/stamp.mjs check    only says whether it is right; npm test does this */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), js = readdirSync(new URL('assets/js/', root)).filter(f => f.endsWith('.js')).sort(), all = [...js.map(f => 'assets/js/' + f), 'assets/css/app.css'];
const hash = createHash('sha256'); for (const f of all) hash.update(f).update(readFileSync(new URL(f, root))); const v = hash.digest('hex').slice(0, 10);
const page = new URL('index.html', root), old = readFileSync(page, 'utf8');
const now = old.replace(/(<script type="importmap">)(.*?)(<\/script>)/s, (_, a, m, z) => { const map = JSON.parse(m); for (const k of Object.keys(map.imports)) if (k.startsWith('./assets/js/')) delete map.imports[k]; for (const f of js) map.imports['./assets/js/' + f] = `./assets/js/${f}?v=${v}`; return a + JSON.stringify(map) + z; })
  .replace(/assets\/css\/app\.css(\?v=\w+)?"/, `assets/css/app.css?v=${v}"`).replace(/src="assets\/js\/app\.js(\?v=\w+)?"/, `src="assets/js/app.js?v=${v}"`);
if (process.argv[2] === 'check') { const ok = now === old; console.log(ok ? 'ok  ' : 'FAIL', 'the stamp in index.html fits the files', ok ? '' : '(run node tools/stamp.mjs)'); process.exitCode = ok ? 0 : 1; }
else { writeFileSync(page, now); console.log(v); }
