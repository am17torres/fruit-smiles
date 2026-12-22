// Builds what Claude's experiments page (docs/experiments.md) needs, in a folder of files ready to upload in one go.
//
//   node tools/experiment.mjs <id>                  an experiment: this branch's game, as main/<id>.html
//   node tools/experiment.mjs main --from <commit>  Main again, after a merge: what changed since <commit>
//
// An experiment holds only what its branch changed. Its page, main/<id>.html, sits beside Main's game in main/, so the
// music, pictures, fonts and every module it didn't change come from Main's copies; the modules it changed are in
// main/<id>/, and its import map sends both Main's modules and its own to the right copy (each module loads once).
// It compares the last commit (HEAD, so commit first) with --base (origin/main unless given). Options:
//   --base <ref>   what Main is (origin/main)
//   --out <dir>    where to write (a folder in the system's temp folder)
// It prints, and writes to <out>/files.json, the files to upload, each with the path it's served at.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2),
  opt = (k, d) => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d),
  id = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!/^[a-z][a-z0-9-]*$/.test(id || '')) {
  console.error('usage: node tools/experiment.mjs <id> | main --from <commit>   (id: lower case letters, digits, -)');
  process.exit(1);
}
const git = (...a) => execFileSync('git', a, { encoding: 'buffer', maxBuffer: 1 << 28 });
const base = opt('base', 'origin/main'),
  out = path.resolve(opt('out', path.join(os.tmpdir(), 'fruit-smiles-experiment', id)));
// the files the page serves of the game: its page, styles, modules, fonts, music, pictures
const SERVED = /^(index\.html|og\.png|(src|css|fonts|music|styles)\/.+)$/;
const blobs = ref =>
  new Map(
    git('ls-tree', '-r', ref)
      .toString()
      .trim()
      .split('\n')
      .map(l => l.split(/\s+/))
      .filter(([, , , p]) => SERVED.test(p))
      .map(([, , h, p]) => [p, h]),
  );
const changed = (from, to) => [...to].filter(([p, h]) => from.get(p) !== h).map(([p]) => p);
const files = [];
const put = (as, data) => {
  const f = path.join(out, as);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, data);
  files.push({ as, path: f });
};
fs.rmSync(out, { recursive: true, force: true });

if (id === 'main') {
  // Main after a merge: every file that changed since the commit its copy was made from, at the new main
  const from = opt('from');
  if (!from) throw new Error('main needs --from <commit>: the commit Main was made from ("main" in experiments.json on the page)');
  const to = blobs(base),
    gone = [...blobs(from).keys()].filter(p => !to.has(p));
  for (const p of changed(blobs(from), to)) put('main/' + p, git('show', `${base}:${p}`));
  if (gone.length) console.log('gone from main (add to remove):', gone.map(p => 'main/' + p).join(' '));
  console.log(`Main at ${git('rev-parse', '--short', base).toString().trim()}`);
} else {
  const now = blobs('HEAD'),
    diff = changed(blobs(base), now).filter(p => p !== 'index.html');
  const odd = diff.filter(p => !/^src\/.+\.js$|^css\/game\.css$/.test(p));
  if (odd.length) throw new Error(`only modules and css/game.css can differ from Main here; these differ too: ${odd}`);
  let page = git('show', 'HEAD:index.html').toString();
  for (const p of diff) {
    // the import map's values and the page's own links to a changed file point at the experiment's copy
    page = page.replaceAll(`"./${p}?v=`, `"./${id}/${p}?v=`).replaceAll(`"${p}?v=`, `"${id}/${p}?v=`);
    let data = git('show', `HEAD:${p}`);
    // the stylesheet's fonts are Main's, one folder further up
    if (p.endsWith('.css')) data = data.toString().replaceAll("url('../fonts/", "url('../../fonts/");
    put(`main/${id}/${p}`, data);
  }
  // a module of the experiment importing another (./<id>/src/...) gets the same copy as one of Main's would
  page = page.replace(/(<script type="importmap">)(.*?)(<\/script>)/s, (_, a, json, b) => {
    const map = JSON.parse(json);
    for (const [k, v] of Object.entries(map.imports)) map.imports[k.replace('./src/', `./${id}/src/`)] = v;
    return a + JSON.stringify(map) + b;
  });
  put(`main/${id}.html`, page);
  console.log(`${id}: ${diff.length} files differ from ${base}: ${diff.join(' ')}`);
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify(files, null, 1));
console.log(`to upload (${files.length}), listed in ${path.join(out, 'files.json')}:`);
for (const f of files) console.log(`  ${f.as}`);
