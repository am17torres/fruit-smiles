// A game on the page, from the start card to game over: starting one (or a demo, by link), taking up the one left
// unfinished when the page was last open, pausing it (and the pause menu's switches and restart question), the game-over card, Undo, and the music that goes with all of it.

import { T } from '../content/fruits.js';
import { $ } from '../core/dom.js';
import { STAR } from './hud.js';

export class Session {
  #game;
  #saved;
  #sound;
  #music;
  #skins;
  #replay;
  #layout;
  #hud;
  #aim;
  #pages;

  #fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); // full screen can be had
  #playTxt = $('play').textContent; // Play's words, when the address asks for no demo

  // game: the game played; saved: where it's kept when the page is left (game/saved-game.js); sound, music, skins: the music that goes with it; replay: the instant replay (its dialog
  // pauses the game; a new game starts a new clip); layout: laid out again as a game starts; hud: the scores, brought up
  // to date at game over; aim: the press on the jar (a pause lets go of it); pages: the menus' pages (none can be open
  // to pause; the Store plays music)
  constructor({ game, saved, sound, music, skins, replay, layout, hud, aim, pages }) {
    this.#game = game;
    this.#saved = saved;
    this.#sound = sound;
    this.#music = music;
    this.#skins = skins;
    this.#replay = replay;
    this.#layout = layout;
    this.#hud = hud;
    this.#aim = aim;
    this.#pages = pages;
  }

  // the game ends, or comes back from its end (an Undo on the game-over card)
  listen(events) {
    events
      .on('revived', () => {
        $('over').hidden = true;
        this.musicSync();
      })
      .on('gameOver', () => this.showGameOver());
    return this;
  }

  start() {
    const game = this.#game,
      sound = this.#sound,
      replay = this.#replay,
      layout = this.#layout;
    sound.wake();
    game.demo = false;
    game.newGame();
    replay.clear();
    game.playing = true;
    game.paused = false;
    $('start').hidden = true;
    $('over').hidden = true;
    $('pause').hidden = true;
    layout.fit();
    this.musicSync();
  }

  // the page opens: a game left unfinished is there again, as it was, in the pause menu (Resume, or Restart for a new
  // one). Not if the address asks for a demo.
  comeBack() {
    if (this.#demoLink() || !this.#saved.restore()) return;
    this.#game.playing = true;
    $('start').hidden = true;
    this.setPause(true);
  }

  // the page is being left, maybe for good: the game is kept for next time
  leave() {
    this.#saved.save();
  }

  setPause(p) {
    const game = this.#game,
      pages = this.#pages,
      replay = this.#replay,
      aim = this.#aim;
    if (pages.page || (p && (!game.playing || game.over || replay.open))) return;
    game.paused = p;
    aim.pressing = false;
    $('pause').hidden = !p;
    this.askRestart(false);
    if (p) {
      game.setMode('');
      this.labelSwitches();
    }
    this.musicSync();
  }

  // Restart asks first, so a stray tap can't throw a game away
  askRestart(on) {
    $('rsAsk').hidden = !on;
    $('oRestart').hidden = on;
    if (on) $('oRestartNo').focus({ preventScroll: true });
  }

  // the switches say what they're set to, in words and by their look (a crossed-out icon when off)
  labelSwitches() {
    const sound = this.#sound;
    const sw = (id, on, txt) => {
        const b = $(id);
        b.querySelector('span').textContent = txt;
        b.classList.toggle('off', !on);
        b.setAttribute('aria-pressed', on);
      },
      d = document,
      full = !!(d.fullscreenElement || d.webkitFullscreenElement);
    $('oVol').value = sound.vol;
    sw('oSfx', !sound.muted, 'Effects ' + (sound.muted ? 'off' : 'on'));
    const f = $('oFs');
    f.hidden = !this.#fsOK;
    f.setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen');
    f.title = f.getAttribute('aria-label');
    f.setAttribute('aria-pressed', full);
  }

  // the game is over: the final score, the best, and a moment later the game-over card
  showGameOver() {
    const replay = this.#replay,
      hud = this.#hud,
      clock = this.#game.clock,
      scores = this.#game.scores,
      records = this.#game.records,
      rewards = this.#game.rewards,
      undoHistory = this.#game.undoHistory;
    replay.overT = clock.time;
    hud.refresh();
    this.musicSync();
    $('fScore').textContent = scores.score.toLocaleString();
    $('fBest').textContent = records.score.toLocaleString();
    hud.starRow($('fBestS'), records.stars);
    const fs = $('fStars');
    fs.hidden = !scores.stars;
    fs.innerHTML = [0, 1, 2].map(i => (i < scores.stars ? STAR : STAR.replace('<svg', '<svg class="no"'))).join('');
    fs.setAttribute('aria-label', scores.stars + ' of 3 stars');
    $('fBig').textContent = scores.biggest >= 0 ? T[scores.biggest][0] : '–';
    $('fCombo').textContent = '×' + scores.topCombo;
    const ou = $('oUndo');
    ou.hidden = !(undoHistory.ready && rewards.pw.undo);
    ou.textContent = 'Undo last drop (' + rewards.pw.undo + ' left)';
    setTimeout(() => {
      if (!this.#game.over) return; // an Undo rescued it in the meantime
      $('over').hidden = false;
      hud.ladder($('lad2'));
    }, 900);
  }

  // ---------- music (see audio/music.js) ----------
  // It plays during a game, paused too (so the volume slider can be heard as it moves), and in the Store so a song can be
  // heard as it's picked; it fades out on game over, while a clip plays and while the page is hidden. The song is the one
  // picked in the Store.
  musicSync() {
    const game = this.#game,
      sound = this.#sound,
      music = this.#music,
      skins = this.#skins,
      pages = this.#pages,
      replay = this.#replay;
    const tr = skins.of('music'),
      want =
        sound.vol > 0 && !document.hidden && (pages.page === 'store' || (game.playing && !game.over && !replay.open));
    music.sync(want, tr.id);
  }

  // ---------- undo ----------
  // the Undo buttons (in the tray, and on the game-over card) and the Z key
  undo() {
    const game = this.#game,
      sound = this.#sound;
    sound.wake();
    game.undo();
  }

  // a demo: a new game, seeded with the Blender's demo jar, or `seed`'s
  startDemo(seed) {
    const game = this.#game;
    this.start();
    if (seed) seed();
    else game.demos.blender();
  }

  // a demo by link: the game's address ending #blender-demo, #mega-demo or #party-demo; [Play's words, the demo]
  #demoLink() {
    const game = this.#game;
    return {
      '#blender-demo': ['Play Blender demo', () => game.demos.blender()],
      '#mega-demo': ['Play Mega Splash demo', () => game.demos.mega()],
      '#party-demo': ['Play Fruit Party demo', () => game.demos.party()],
    }[location.hash];
  }

  // Play says which demo it starts, if the address asks for one
  playLabel() {
    $('play').textContent = this.#demoLink() ? this.#demoLink()[0] : this.#playTxt;
  }

  // Play: a new game, or the demo the address asks for
  play() {
    const d = this.#demoLink();
    if (d) this.startDemo(d[1]);
    else this.start();
  }

  // the address changed: Play says so, and a demo link seeds the game being played with its demo jar
  hashChanged() {
    const game = this.#game;
    this.playLabel();
    const d = this.#demoLink();
    if (d && game.playing && !game.over && !game.blend && !game.party) d[1]();
  }
}
