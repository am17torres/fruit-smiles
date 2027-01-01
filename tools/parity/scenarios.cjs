// The sessions the parity probe plays, on the old game and the new one alike. Each is an async function of a driver
// (see parity.cjs: run, press, click, tapFruit, eval, mark, waitReal). Between them they cover dropping and merging,
// combos and rewards, every power-up, Undo, the Blender, Fruit Party, a Mega splash, an overflowing jar and game over,
// the drawn-in-code style, the menus and the Store, a phone on its side, and the instant replay with its GIF and WebP.
// Add a session here when a feature is added; keep each one quick (seconds), as the probe runs after every step.

// the aim moves this many steps (18 jar units each) before each drop: a fixed, uneven pattern
const AIM = [0, 4, -7, 9, -3, -6, 8, 2, -9, 5, 1, -4, 7, -8, 3, 6, -2, -5, 9, -1];

async function drops(p, n, { wait = 36, every = 12 } = {}) {
  for (let i = 0; i < n; i++) {
    const k = AIM[i % AIM.length];
    for (let j = 0; j < Math.abs(k); j++) await p.press(k < 0 ? 'ArrowLeft' : 'ArrowRight');
    await p.press(' ');
    await p.run(wait, every);
  }
}

module.exports = {
  // ordinary play: drops, merges, combos, the reward meter and the rewards it gives
  async play(p) {
    await p.click('#play');
    await p.run(20, 10);
    await drops(p, 70);
  },

  // the drawn-in-code fruit: ovals and two-lobed fruit, a different contact path
  async classic(p) {
    await p.click('#play');
    await p.run(20, 10);
    await drops(p, 45);
  },

  // every power-up, Undo by key and by button, rewards arriving, pause
  async powers(p) {
    await p.click('#play');
    await p.run(20, 10);
    await drops(p, 10, { wait: 40 });
    await p.eval(() => { for (const k of ['pop', 'grow', 'swap', 'magnet', 'shake', 'wild', 'undo']) window.__fs.give(k, 2); });
    await p.mark('given');
    await p.click('#p_shake'); await p.run(60, 6);
    await p.click('#p_magnet'); await p.run(200, 10);
    await p.click('#p_swap'); await p.run(20, 5);
    await p.click('#p_wild'); await p.run(10, 5);
    await p.click('#p_wild'); await p.run(10, 5); // taken back before it drops
    await p.click('#p_wild'); await p.run(10, 5);
    await p.press(' '); await p.run(120, 10);
    await p.click('#p_pop'); await p.run(5, 5); await p.tapFruit(0); await p.run(40, 8);
    await p.click('#p_grow'); await p.run(5, 5); await p.tapFruit(1); await p.run(40, 8);
    await p.press(' '); await p.run(30, 10);
    await p.press('z'); await p.run(30, 10);
    await p.press(' '); await p.run(30, 10);
    await p.click('#pUndo'); await p.run(30, 10);
    await p.eval(() => window.__fs.setScore(6000)); await p.run(90, 5); // several rewards at once, flying into the tray
    await p.click('#pauseB'); await p.run(10, 5);
    await p.click('#resume'); await p.run(30, 10);
    await drops(p, 10, { wait: 30 });
  },

  // the Blender demo: a packed jar, whirled into a smoothie (it has no pineapple or bigger to keep)
  async blender(p) {
    await p.click('#play');
    await p.run(10, 5);
    await p.eval(() => window.__fs.seedDemo());
    await p.run(30, 10);
    await p.click('#blendB');
    await p.run(480, 8);
    await drops(p, 6);
  },

  // the Fruit Party demo: every matching pair hops together
  async party(p) {
    await p.click('#play');
    await p.run(10, 5);
    await p.eval(() => window.__fs.seedParty());
    await p.run(30, 10);
    await p.click('#partyB');
    await p.run(900, 10);
    await drops(p, 6);
  },

  // the Mega splash demo: drop the watermelon, two pumpkins burst, the shockwave, a star, a Fruit Party won
  async mega(p) {
    await p.click('#play');
    await p.run(10, 5);
    await p.eval(() => window.__fs.seedMega());
    await p.run(30, 10);
    await p.press(' ');
    await p.run(600, 6);
    await p.click('#partyB');
    await p.run(400, 10);
  },

  // a jar filled past the line: the last drop, the judgement, game over, Undo from the card, Play again
  async overflow(p) {
    await p.click('#play');
    await p.run(10, 5);
    await p.eval(() => { window.__fs.noMerge = true; });
    let rescued = false;
    for (let i = 0; i < 150 && !(await p.eval(() => window.__fs.s.over)); i++) {
      // the first time the jar is too full: pop the three highest fruit, then make the one last drop, which fits
      if (!rescued && (await p.eval(() => window.__fs.s.last === 1))) {
        rescued = true;
        await p.eval(() => window.__fs.give('pop', 3));
        for (let k = 0; k < 3; k++) { await p.click('#p_pop'); await p.tapHighest(); await p.run(10, 5); }
        await p.press(' ');
        await p.run(400, 10);
        continue;
      }
      for (let j = 0; j < (i % 5) * 2; j++) await p.press(i % 2 ? 'ArrowLeft' : 'ArrowRight');
      await p.press(' ');
      await p.run(32, 8);
    }
    await p.mark('rescued ' + rescued);
    await p.mark('over? ' + (await p.eval(() => window.__fs.s.over)));
    await p.run(90, 10);
    if (await p.eval(() => !document.getElementById('over').hidden && !document.getElementById('oUndo').hidden)) { await p.click('#oUndo'); await p.run(60, 10); }
    await p.eval(() => { window.__fs.noMerge = false; window.__fs.gameOver(); });
    await p.run(90, 10);
    await p.click('#again');
    await p.run(30, 10);
    await drops(p, 5);
  },

  // the menus: the fruit guide, the power-ups page and the Store from the start card, picks in every Store section,
  // the pause menu's volume, effects and restart
  async menus(p) {
    await p.waitReal(() => document.querySelectorAll('#fList .sk').length > 0 || window.__fs.STYLES && Object.values(window.__fs.STYLES).every(s => !s.img || s.ready));
    await p.click('#sGuide'); await p.run(10, 5); await p.click('#gClose'); await p.run(5, 5);
    await p.click('#sPow'); await p.run(10, 5); await p.click('#pClose'); await p.run(5, 5);
    await p.click('#sStore'); await p.run(10, 5);
    await p.waitReal(() => document.querySelectorAll('#fList .sk').length > 0);
    await p.run(2, 1);
    await p.click('#fList [data-id=pixel]'); await p.run(10, 5);
    await p.click('[data-kind=jar][data-id=candy]'); await p.run(10, 5);
    await p.click('[data-kind=scene][data-id=night]'); await p.run(10, 5);
    await p.click('[data-kind=music][data-id=citrus-cascade]'); await p.run(10, 5);
    await p.click('#shopClose'); await p.run(10, 5);
    await p.click('#play'); await p.run(20, 10);
    await drops(p, 8);
    await p.click('#pauseB'); await p.run(10, 5);
    await p.eval(() => { const v = document.getElementById('oVol'); v.value = 35; v.dispatchEvent(new Event('input')); v.dispatchEvent(new Event('change')); });
    await p.click('#oSfx'); await p.run(5, 5);
    await p.click('#oGuide'); await p.run(10, 5); await p.click('#gClose');
    await p.click('#oPow'); await p.run(10, 5); await p.click('#pClose');
    await p.click('#oStore'); await p.run(10, 5);
    await p.click('#fList [data-id=watercolor]'); await p.run(10, 5);
    await p.click('[data-kind=jar][data-id=rainbow]'); await p.click('[data-kind=scene][data-id=snow]');
    await p.click('#shopClose'); await p.run(10, 5);
    await p.click('#oRestart'); await p.run(5, 5);
    await p.click('#oRestartNo'); await p.run(5, 5);
    await p.click('#oRestart'); await p.click('#oRestartYes'); await p.run(20, 5);
    await drops(p, 6);
  },

  // a phone on its side: the jar takes the full height between two panels
  async sideways(p) {
    await p.click('#play');
    await p.run(20, 10);
    await drops(p, 20);
    await p.eval(() => window.__fs.give('shake', 1));
    await p.run(10, 5);
  },

  // the instant replay: recorded frames, the replay card, a GIF and a WebP made from them
  async replay(p) {
    await p.click('#play');
    await p.run(20, 10);
    await p.eval(() => window.__fs.give('magnet', 1));
    await drops(p, 6);
    await p.click('#p_magnet');
    await drops(p, 6);
    await p.click('#clipB'); await p.run(30, 10);
    await p.press0('#clipGif');
    await p.waitReal(() => window.__fs.clip.made === 1 && !window.__fs.clip.busy);
    await p.mark('gif', { file: true });
    await p.press0('#clipWebp');
    await p.waitReal(() => window.__fs.clip.made === 2 && !window.__fs.clip.busy);
    await p.mark('webp', { file: true });
    await p.click('#clipBack'); await p.run(30, 10);
    await drops(p, 4);
  },
};

// the page each session opens: style (?style=), viewport, pixel density and seed
module.exports.SETUP = {
  play: { seed: 1 },
  classic: { seed: 2, style: 'classic' },
  powers: { seed: 3 },
  blender: { seed: 4 },
  party: { seed: 5 },
  mega: { seed: 6, dpr: 2 },
  overflow: { seed: 7 },
  menus: { seed: 8 },
  sideways: { seed: 9, viewport: { width: 844, height: 390 } },
  replay: { seed: 10 },
};
