// Stamps index.html with a fingerprint of every file of code the page loads, so that after an update a browser never
// runs new code with old (or old with new).
//   npm run stamp              rewrites the stamps in index.html (run it after changing anything in src/ or css/)
//   node tools/stamp.cjs --check   says whether they're up to date, and exits 1 if not (the meta test runs this)
//
// Why: GitHub Pages lets browsers keep each file for 10 minutes, and a reload asks again only for the page itself. The
// game is many files (src/**, css/), so a reload just after an update could pair the new index.html with old modules
// still in the cache: a mix of two versions, which can break the game. With a stamp each file's address changes
// whenever its contents do (src/ui/hud.js?v=3f2a9c1b), so the new page asks for exactly the new files.
//
// What it writes, between the stamp comments in <head>:
//   - an import map: each module's plain address, as the modules import each other, to its stamped address. Browsers
//     without import maps (Safari before 16.4) ignore it and load the plain addresses, as before.
//   - a modulepreload link for each module, so the browser fetches them all at once instead of one level of imports
//     at a time.
//   - the stylesheet, stamped.
// and stamps the module script that starts the game (src/main.js) at the end of <body>.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BEGIN = '<!-- stamp: made by tools/stamp.cjs (npm run stamp); do not edit by hand -->';
const END = '<!-- /stamp -->';

const walk = d =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const rel = f => path.relative(ROOT, f).split(path.sep).join('/');
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 10);

// the page as it should be: html with its stamps brought up to date
function stamp(html) {
  const mods = walk(path.join(ROOT, 'src'))
    .map(rel)
    .filter(f => f.endsWith('.js'))
    .sort();
  const css = walk(path.join(ROOT, 'css'))
    .map(rel)
    .filter(f => f.endsWith('.css'))
    .sort();
  const v = f => `${f}?v=${hash(f)}`;
  const map = { imports: Object.fromEntries(mods.map(f => ['./' + f, './' + v(f)])) };
  const block = [
    BEGIN,
    `<script type="importmap">${JSON.stringify(map)}</script>`,
    ...mods.map(f => `<link rel="modulepreload" href="${v(f)}">`),
    ...css.map(f => `<link rel="stylesheet" href="${v(f)}">`),
    END,
  ].join('\n');
  let out = html;
  const a = out.indexOf(BEGIN),
    b = out.indexOf(END);
  if (a >= 0 && b > a) out = out.slice(0, a) + block + out.slice(b + END.length);
  else {
    // the first time: the block takes the place of the stylesheet links
    const links = [...out.matchAll(/^<link rel="stylesheet" href="css\/[^"]+">\n/gm)];
    if (!links.length) throw new Error('index.html: no stamp block and no stylesheet link to put one in place of');
    for (const m of links.slice(1).reverse()) out = out.slice(0, m.index) + out.slice(m.index + m[0].length);
    out = out.replace(links[0][0], block + '\n');
  }
  const main = /<script type="module" src="src\/main\.js(\?v=[0-9a-f]+)?"><\/script>/;
  if (!main.test(out)) throw new Error('index.html: no <script type="module" src="src/main.js">');
  return out.replace(main, `<script type="module" src="${v('src/main.js')}"></script>`);
}

module.exports = { stamp };

if (require.main === module) {
  const file = path.join(ROOT, 'index.html'),
    html = fs.readFileSync(file, 'utf8'),
    want = stamp(html);
  if (process.argv.includes('--check')) {
    if (want !== html) {
      console.error('index.html: the stamps are out of date. Run: npm run stamp');
      process.exit(1);
    }
    console.log('index.html: stamps up to date');
  } else if (want !== html) {
    fs.writeFileSync(file, want);
    console.log('index.html: stamped');
  } else console.log('index.html: already up to date');
}
