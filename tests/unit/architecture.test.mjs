// The shape of the code (see docs/architecture.md), checked so it stays that way: every import resolves, nothing
// imports the composition root, each layer imports only the layers below it, there are no import cycles, and the rules
// of play load without a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const walk = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const FILES = walk(SRC)
  .filter(f => f.endsWith('.js'))
  .map(f => path.relative(SRC, f).split(path.sep).join('/'))
  .sort();

// each module's imports, as paths under src/
const IMPORTS = new Map(
  FILES.map(f => {
    const text = fs.readFileSync(path.join(SRC, f), 'utf8');
    const specs = [...text.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/gm)].map(m => m[1]);
    for (const m of text.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(m[1]);
    return [f, specs.map(s => (s.startsWith('.') ? path.posix.join(path.posix.dirname(f), s) : '<package> ' + s))];
  }),
);

// the layers, lowest first: a module may import its own layer or one below it
const LAYERS = [
  ['content', 'core'],
  ['physics', 'game'],
  ['render', 'audio'],
  ['ui', 'replay'],
  ['testing'],
  ['main.js'],
];
const layerOf = f => LAYERS.findIndex(l => l.includes(f.split('/')[0]));

test('every module is in a layer, and every import is a module that exists', () => {
  for (const f of FILES) assert.ok(layerOf(f) >= 0, `${f} is in no layer (see LAYERS)`);
  for (const [f, deps] of IMPORTS)
    for (const d of deps) {
      assert.ok(
        !d.startsWith('<package> '),
        `${f} imports a package (${d.slice(10)}): the game loads no third-party code`,
      );
      assert.ok(FILES.includes(d), `${f} imports ${d}, which is not there`);
    }
});

test('nothing imports main.js: it is the composition root', () => {
  for (const [f, deps] of IMPORTS) assert.ok(!deps.includes('main.js'), `${f} imports main.js`);
});

test('each layer imports only its own layer and the ones below it', () => {
  const wrong = [];
  for (const [f, deps] of IMPORTS) for (const d of deps) if (layerOf(d) > layerOf(f)) wrong.push(`${f} -> ${d}`);
  assert.deepEqual(wrong, []);
});

test('the physics knows nothing of the game, and core knows nothing of anything', () => {
  for (const [f, deps] of IMPORTS) {
    if (f.startsWith('physics/')) assert.ok(!deps.some(d => d.startsWith('game/')), `${f}: ${deps}`);
    if (f.startsWith('core/'))
      assert.ok(
        deps.every(d => d.startsWith('core/')),
        `${f}: ${deps}`,
      );
  }
});

test('there are no import cycles', () => {
  const state = new Map(),
    stack = [];
  const visit = f => {
    if (state.get(f) === 'done') return;
    assert.notEqual(state.get(f), 'open', `a cycle: ${[...stack.slice(stack.indexOf(f)), f].join(' -> ')}`);
    state.set(f, 'open');
    stack.push(f);
    for (const d of IMPORTS.get(f) || []) visit(d);
    stack.pop();
    state.set(f, 'done');
  };
  for (const f of FILES) visit(f);
});

test('the rules of play load without a browser (no window, document or canvas as a module loads)', async () => {
  for (const f of FILES.filter(f => layerOf(f) <= 1)) await import(pathToFileURL(path.join(SRC, f)).href);
});
