// Runs only the test suites that the changes on this branch can affect.
//   npm test                         suites for what changed since main (committed or not), and why each was picked
//   npm run test:only -- audio menus the suites named, whatever changed
//   npm run test:full                every suite: the gate before a deploy (CI runs it on main and on pull requests)
// Options: --base <ref> compares with another ref instead of the merge base with origin/main; --dry lists, runs nothing.
//
// Each suite is a file tests/<kind>.test.cjs. Files map to kinds by path (below). index.html is one file holding the
// whole game, so a change there is matched by where it is (the link-preview tags at the top, the styles, the markup,
// the script) and by words in the changed lines; a change that matches no word runs every game suite, to be safe.
// It is a fast check while working, not a guarantee: the full suite still runs before anything reaches the live site.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const KINDS = fs.readdirSync(path.join(ROOT, 'tests')).filter(f => f.endsWith('.test.cjs')).map(f => f.replace('.test.cjs', '')).sort();
const GAME = KINDS.filter(k => k !== 'meta'); // the suites that open the game in a browser

// words in a changed line of index.html that point at a suite (case-insensitive)
const WORDS = {
  audio: /audio|music|\bmus\b|mus\.|tone\(|\bvol\b|volume|sound|muted|sfx|track/i,
  powerups: /power|\bpw\b|blend|party|undo|reward|tray|meter|gift|nextPower/i,
  splash: /mega|splash|star|score|best|shock|gameOver|\bover\b|too full|danger|announce/i,
  play: /spawn|merge|fruit\(|ball|drop|GEO|SHAPE|shape|squash|physics|jar|\bT\[|tier|face\(|mood/i,
  layout: /layout|@media|safe-area|landscape|portrait|orientation|resize|\.top\b|\.bar\b|#top|#bar|hud|\bsb\b|grid/i,
  menus: /guide|pause|menu|store|shop|start|card|skin|style|\bpage\b|tiles|\.pgt|\.sw\b/i,
  replay: /clip|replay|gif|webp|record|camera|badge|save|download|share/i,
};
// where in index.html a line is: the head above the styles (link-preview tags), the styles, the markup, or the script
function sections(text) {
  const L = text.split('\n'), at = s => L.findIndex(l => l.startsWith(s)) + 1;
  const style = at('<style>'), script = at('<script>');
  return n => n < style ? 'head' : n < at('</style>') + 1 ? 'css' : n < script ? 'markup' : 'js';
}
// a file's path to the suites it affects, and why
function byPath(f) {
  const m = f.match(/^tests\/(.+)\.test\.cjs$/);
  if (m) return KINDS.includes(m[1]) ? [[m[1], 'its test file changed']] : [];
  if (f === 'tests/helpers.cjs' || f === 'tests/game-helpers.cjs') return GAME.map(k => [k, `${f} changed`]);
  if (f === 'tests/fake-downloads.cjs') return [['replay', f + ' changed']];
  if (/^music\//.test(f)) return [['audio', f], ['menus', f]];
  if (/^(styles|art)\//.test(f)) return [['play', f], ['menus', f]];
  if (/^(og\.png|favicon\.ico|icons\/|manifest\.webmanifest|\.nojekyll|tools\/|package\.json)/.test(f)) return [['meta', f]];
  if (/^(docs\/|.*\.md$|\.gitignore|\.github\/)/.test(f)) return [];
  return GAME.concat('meta').map(k => [k, `${f} changed (no rule for it, so everything)`]);
}
function byIndexHtml(base) {
  const diff = git(['diff', '-U0', base, '--', 'index.html']);
  if (!diff) return [];
  const was = sections(gitOr(['show', `${base}:index.html`], '')), now = sections(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  const out = [];
  let o = 0, n = 0;
  for (const line of diff.split('\n')) {
    const h = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if (h) { o = +h[1]; n = +h[2]; continue; }
    if (!/^[-+]/.test(line) || /^(---|\+\+\+) /.test(line)) continue;
    const where = line[0] === '-' ? was(o++) : now(n++), text = line.slice(1);
    if (where === 'head') { out.push(['meta', 'index.html: the tags at the top']); continue; }
    const hit = Object.keys(WORDS).filter(k => KINDS.includes(k) && WORDS[k].test(text));
    if (hit.length) for (const k of hit) out.push([k, `index.html ${where}: “${text.trim().slice(0, 60)}…”`]);
    else for (const k of GAME) out.push([k, `index.html ${where}: a change no suite claims, so every game suite`]);
  }
  return out;
}
function git(args) { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim(); }
function gitOr(args, d) { try { return git(args); } catch (e) { return d; } }

const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : null; };
const dry = argv.includes('--dry') && !!argv.splice(argv.indexOf('--dry'), 1);
const only = argv.includes('--only') && !!argv.splice(argv.indexOf('--only'), 1);
let base = opt('--base');
let picked = new Map(); // kind -> reasons

if (only || argv.includes('--all')) {
  const want = argv.includes('--all') ? KINDS : argv;
  const bad = want.filter(k => !KINDS.includes(k));
  if (bad.length || !want.length) { console.error(`Name one or more suites: ${KINDS.join(', ')}${bad.length ? ` (not ${bad.join(', ')})` : ''}`); process.exit(2); }
  for (const k of want) picked.set(k, ['asked for']);
} else {
  if (!base) {
    gitOr(['fetch', '-q', 'origin', 'main'], null);
    base = gitOr(['merge-base', 'HEAD', 'origin/main'], null) || gitOr(['rev-parse', 'HEAD'], null);
  }
  const files = new Set([
    ...git(['diff', '--name-only', base]).split('\n'),
    ...git(['ls-files', '--others', '--exclude-standard']).split('\n'),
  ].filter(Boolean));
  for (const f of files) for (const [k, why] of f === 'index.html' ? byIndexHtml(base) : byPath(f)) {
    if (!picked.has(k)) picked.set(k, []);
    if (picked.get(k).length < 3 && !picked.get(k).includes(why)) picked.get(k).push(why);
  }
  console.log(`Changes since ${base.slice(0, 7)}: ${files.size ? [...files].join(', ') : 'none'}`);
  if (!picked.has('meta')) picked.set('meta', ['always: it takes a second']);
}

const run = KINDS.filter(k => picked.has(k));
for (const k of run) console.log(`  ${k.padEnd(9)} ${picked.get(k).join('; ')}`);
const skipped = KINDS.filter(k => !picked.has(k));
if (skipped.length) console.log(`  skipped:  ${skipped.join(', ')}  (npm run test:full runs everything)`);
if (dry) process.exit(0);
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...run.map(k => `tests/${k}.test.cjs`)], { cwd: ROOT, stdio: 'inherit' });
process.exit(r.status == null ? 1 : r.status);
