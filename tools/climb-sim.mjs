// How fast the climb goes (src/game/climb.js): plays games in Node with a simple bot, under each pace, and reports how
// long the games last and at which drop the smallest fruit dealt reached each mark. It is for tuning the paces' costs:
// change one, run this, and see where blueberries and strawberries go.
//   node tools/climb-sim.mjs                         every pace, 16 games each
//   node tools/climb-sim.mjs drops fruit --games 30  the paces named
//   node tools/climb-sim.mjs drops --cost 100,300    a pace with other costs, to try them before writing them in
//   node tools/climb-sim.mjs drops --apples 0.5      late apples at this weight (the game's -apples: APPLES)
// The bot drops each fruit where it lands on its twin if it can, else on the lowest part of the pile, and uses no
// power-ups, so its games are shorter than a person's (about 270 drops, about 4 minutes of play). Each game is
// seeded, so a run is repeatable; games run on every core at once (about 6 s each).
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const MARKS = [0.5, 1, 1.5, 2];

if (isMainThread) {
  const args = process.argv.slice(2),
    opt = k => {
      const i = args.indexOf('--' + k);
      return i < 0 ? null : args.splice(i, 2)[1];
    };
  const games = +(opt('games') || 16),
    cost = opt('cost')?.split(',').map(Number),
    apples = opt('apples'),
    { PACES } = await import('../src/game/climb.js'),
    paces = args.length ? args : Object.keys(PACES);
  const jobs = paces.flatMap(by => Array.from({ length: games }, (_, i) => ({ by, cost, apples, seed: i + 1 })));
  const results = [];
  await Promise.all(
    Array.from({ length: Math.min(os.availableParallelism(), jobs.length) }, async () => {
      for (let job; (job = jobs.shift()); ) {
        results.push(
          await new Promise((res, rej) => {
            const w = new Worker(new URL(import.meta.url), { workerData: job });
            w.once('message', res).once('error', rej);
          }),
        );
      }
    }),
  );
  const median = v => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : null);
  for (const by of paces) {
    const rs = results.filter(r => r.by === by);
    console.log(
      `${by}${cost ? ` (cost ${cost})` : ''}${apples != null ? ` (apples ${apples})` : ''}: ${rs.length} games, ` +
        `median ${median(rs.map(r => r.drops))} drops (${Math.min(...rs.map(r => r.drops))}-${Math.max(...rs.map(r => r.drops))}), ` +
        `score ${median(rs.map(r => r.score)).toLocaleString('en')}, floor at the end ${median(rs.map(r => r.floor)).toFixed(2)}, ` +
        `apples dropped ${median(rs.map(r => r.apples))} (most ${Math.max(...rs.map(r => r.apples))})`,
    );
    MARKS.forEach((m, i) => {
      const at = rs.map(r => r.at[i]).filter(d => d != null);
      console.log(`  floor ${m}: in ${at.length} of ${rs.length} games, at drop ${median(at) ?? '-'} (median)`);
    });
  }
} else {
  const { by, cost, apples, seed } = workerData;
  const { PACES } = await import('../src/game/climb.js');
  const { APPLE, rad } = await import('../src/content/fruits.js');
  const { JW } = await import('../src/physics/units.js');
  const { playing, withSeed } = await import('../tests/unit/support.mjs');
  const pace = { ...PACES[by], ...(cost && { cost }), ...(apples != null && { apples: +apples }) };
  // where the bot drops: on a twin it would land on, else low on the pile, never burying a smaller fruit if it can help it
  const aim = game => {
    const t = game.hand.held,
      r = rad(t < 0 ? 1 : t),
      bodies = game.physics.bodies;
    let best = JW / 2,
      bestS = -Infinity;
    for (let i = 0; i <= 16; i++) {
      const x = r + (i / 16) * (JW - 2 * r);
      let land = null,
        top = 1e9;
      for (const b of bodies)
        if (Math.abs(b.x - x) < b.r + r * 0.9 && b.y - b.r < top) {
          top = b.y - b.r;
          land = b;
        }
      let s = Math.min(top, 1e3) * 0.02 + Math.random() * 2;
      if (land && land.t === t) s += 50;
      else if (land && land.t === t + 1) s += 8;
      else if (land && land.t < t) s -= 6 * (t - land.t);
      if (s > bestS) [best, bestS] = [x, s];
    }
    return best;
  };
  const r = withSeed(seed, () => {
    const { game } = playing({ climb: pace });
    const at = MARKS.map(() => null);
    let drops = 0,
      apples = 0;
    while (!game.over && drops < 3000) {
      for (let i = 0; i < 400 && (game.hand.cool > 0 || game.danger.settling || game.magnet.hop); i++) game.step(1 / 60);
      if (game.over) break;
      game.hand.aimX = aim(game);
      if (game.hand.held === APPLE) apples++;
      game.drop();
      drops++;
      for (let i = 0; i < 50; i++) game.step(1 / 60); // a person waits for it to land, about a second
      MARKS.forEach((m, i) => {
        if (at[i] == null && game.climb.floor >= m) at[i] = drops;
      });
    }
    return { by, drops, score: game.scores.score, floor: game.climb.floor, at, apples };
  });
  parentPort.postMessage(r);
}
