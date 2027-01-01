// The player's controls: aiming and dropping on the jar (pointer or keys), the power-up tray, the menus' buttons, the
// pause menu's switches, the title's secret demo (five quick taps) and the clip buttons. wire() hooks them all up.

import { PW } from '../content/powerups.js';
import { $ } from '../core/dom.js';
import { store } from '../core/storage.js';
import { JW } from '../physics/units.js';

// a press on the jar: the fruit follows it and drops where it's let go, unless it's dragged back up above the jar
export class Aim {
  pressing = false; // a press on the jar is held
  pressArm = false; // the press has been inside the jar (above the top line again, letting go cancels the drop)
  cancelAim = false; // letting go now would cancel the drop
}

export class Controls {
  #canvas;
  #view;
  #aim;
  #game;
  #sound;
  #sfx;
  #hud;
  #pages;
  #guide;
  #storePage;
  #session;
  #replay;
  #titleTaps = 0; // quick taps on the title so far
  #titleT = 0; // when the last one was

  // canvas, view: where the jar is; aim: the press on it; game, sound, sfx, hud,
  // pages, guide, storePage, session, replay: what the controls work
  constructor({ canvas, view, aim, game, sound, sfx, hud, pages, guide, storePage, session, replay }) {
    this.#canvas = canvas;
    this.#view = view;
    this.#aim = aim;
    this.#game = game;
    this.#sound = sound;
    this.#sfx = sfx;
    this.#hud = hud;
    this.#pages = pages;
    this.#guide = guide;
    this.#storePage = storePage;
    this.#session = session;
    this.#replay = replay;
  }

  // hooks up every control (once, as the game starts)
  wire() {
    this.#wakeSound();
    this.#storage();
    this.#pointer();
    this.#keys();
    this.#tray();
    this.#menus();
    this.#outside();
    this.#gameButtons();
    this.#options();
    this.#title();
    this.#clips();
    return this;
  }

  // iOS only lets sound start inside a finished tap, so every tap, click or key gives it another chance
  #wakeSound() {
    const sound = this.#sound;
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown'])
      addEventListener(ev, () => sound.wake(), { capture: true, passive: true });
  }

  // another copy of the game saved a better record
  #storage() {
    const hud = this.#hud,
      records = this.#game.records;
    addEventListener('storage', e => {
      if (e.key !== 'fs_best' && e.key !== 'fs_record') return;
      if (records.reload()) hud.refresh();
    });
  }

  // aim with a press on the jar, drop where it lets go; drag it back above the top line to cancel
  #pointer() {
    const canvas = this.#canvas,
      view = this.#view,
      aim = this.#aim,
      game = this.#game,
      sound = this.#sound,
      sfx = this.#sfx,
      hand = this.#game.hand;
    canvas.addEventListener('pointerdown', e => {
      sound.wake();
      if (!game.playing || game.over || game.paused) return;
      const p = view.toWorld(e);
      if (game.tap(p.x, p.y)) return;
      if (game.blend || game.party) return;
      aim.pressing = true;
      aim.pressArm = p.y >= 0;
      aim.cancelAim = false;
      hand.aimX = p.x;
      canvas.setPointerCapture?.(e.pointerId);
    });
    // drag a press from inside the jar back up above the top line to cancel the drop
    canvas.addEventListener('pointermove', e => {
      if (!game.playing) return;
      const p = view.toWorld(e);
      if (aim.pressing) {
        if (p.y >= 0) aim.pressArm = true;
        aim.cancelAim = aim.pressArm && p.y < 0;
      }
      if (e.pointerType === 'mouse' || aim.pressing) hand.aimX = p.x;
    });
    canvas.addEventListener('pointerup', e => {
      if (!aim.pressing) return;
      const p = view.toWorld(e);
      aim.pressing = false;
      aim.cancelAim = false;
      if (aim.pressArm && p.y < 0) {
        sfx.cancel();
        return;
      }
      hand.aimX = p.x;
      game.drop();
    });
    canvas.addEventListener('pointercancel', () => {
      aim.pressing = false;
      aim.cancelAim = false;
    });
  }

  // the arrows aim, space or down drops; P or Escape pauses; Z undoes
  #keys() {
    const game = this.#game,
      pages = this.#pages,
      session = this.#session,
      replay = this.#replay,
      hand = this.#game.hand;
    addEventListener('keydown', e => {
      if (replay.open) {
        if (e.key === 'Escape') replay.closeDialog();
        return;
      }
      if (pages.page) {
        if (e.key === 'Escape') pages.close();
        return;
      }
      if (!game.playing || game.over) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        session.setPause(!game.paused);
        return;
      }
      if (game.paused) return;
      if (e.key === 'ArrowLeft') hand.aimX -= 18;
      else if (e.key === 'ArrowRight') hand.aimX += 18;
      else if (e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        game.drop();
      }
      hand.aimX = Math.max(0, Math.min(JW, hand.aimX));
    });
    addEventListener('keydown', e => {
      if ((e.key === 'z' || e.key === 'Z') && game.playing && !game.paused && !replay.open) {
        e.preventDefault();
        session.undo();
      }
    });
  }

  // the power-up tray: its buttons, and a mouse wheel scrolls it sideways
  #tray() {
    const game = this.#game,
      sound = this.#sound,
      hud = this.#hud,
      session = this.#session;
    for (const [k] of PW)
      $('p_' + k).onclick = () => {
        sound.wake();
        game.usePower(k);
      };
    $('pUndo').onclick = $('oUndo').onclick = () => session.undo();
    $('blendB').onclick = () => {
      sound.wake();
      game.startBlend();
    };
    $('partyB').onclick = () => {
      sound.wake();
      game.startParty();
    };
    const trayEl = $('tray');
    trayEl.addEventListener('scroll', () => hud.trayFit(), { passive: true });
    trayEl.addEventListener(
      'wheel',
      e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          trayEl.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      },
      { passive: false },
    );
  }

  // the menus' pages: open from the start card or the pause menu, and close
  #menus() {
    const sound = this.#sound,
      pages = this.#pages,
      guide = this.#guide,
      storePage = this.#storePage;
    for (const b of document.querySelectorAll('.pgt'))
      b.onclick = () => {
        sound.wake();
        const from = b.closest('.ov').id;
        ({ guide: f => guide.openFruit(f), powers: f => guide.openPowers(f), store: f => storePage.open(f) })[
          b.dataset.page
        ](from);
      };
    $('gClose').onclick = $('pClose').onclick = $('shopClose').onclick = () => pages.close();
  }

  // a tap outside a menu's card closes it, as its own button does: the pause menu, its pages and the instant replay (not
  // the start and game-over cards: there is no game behind them to go back to). The press must begin outside too, so
  // dragging the volume slider off the card doesn't close it.
  #outside() {
    const pages = this.#pages,
      session = this.#session,
      replay = this.#replay,
      closePage = () => pages.close();
    const close = {
      pause: () => session.setPause(false),
      guide: closePage,
      powers: closePage,
      store: closePage,
      clip: () => replay.closeDialog(),
    };
    for (const id in close) {
      const ov = $(id);
      let began = false;
      ov.addEventListener('pointerdown', e => {
        began = e.target === ov;
      });
      ov.addEventListener('click', e => {
        if (began && e.target === ov) close[id]();
      });
    }
  }

  // play again, pause and resume, and restart (which asks first)
  #gameButtons() {
    const game = this.#game,
      sound = this.#sound,
      session = this.#session;
    $('again').onclick = () => session.start();
    $('pauseB').onclick = () => {
      sound.wake();
      session.setPause(!game.paused);
    };
    $('resume').onclick = () => session.setPause(false);
    $('oRestart').onclick = () => session.askRestart(true);
    $('oRestartNo').onclick = () => {
      session.askRestart(false);
      $('oRestart').focus({ preventScroll: true });
    };
    $('oRestartYes').onclick = () => {
      session.askRestart(false);
      session.start();
    };
  }

  // the pause menu: the volume, the sound effects, full screen; a hidden page pauses the game and saves it (a phone may
  // never say more before it drops the page), and so does leaving it
  #options() {
    const sound = this.#sound,
      sfx = this.#sfx,
      session = this.#session;
    $('oVol').oninput = e => {
      sound.wake();
      sound.setVol(e.target.value);
      session.musicSync();
    };
    $('oVol').onchange = e => {
      sound.setVol(e.target.value);
      store.set('fs_vol', sound.vol);
      if (!sound.muted) sfx.tick();
    };
    $('oSfx').onclick = () => {
      sound.muted = !sound.muted;
      store.set('fs_mute', sound.muted);
      session.labelSwitches();
      sound.wake();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        session.setPause(true);
        session.leave();
      }
      session.musicSync();
    });
    addEventListener('pagehide', () => session.leave());
    session.labelSwitches();
    $('oFs').onclick = () => {
      const d = document,
        el = d.documentElement;
      try {
        if (d.fullscreenElement || d.webkitFullscreenElement) {
          (d.exitFullscreen || d.webkitExitFullscreen).call(d);
        } else {
          const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, {
            navigationUI: 'hide',
          });
          p && p.catch && p.catch(() => {});
        }
      } catch (e) {}
    };
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
      document.addEventListener(ev, () => session.labelSwitches());
  }

  // five quick taps on the title start the Blender demo; Play and the address start the demos by link
  #title() {
    const session = this.#session;
    $('title').addEventListener('click', () => {
      const n = performance.now();
      this.#titleTaps = n - this.#titleT < 700 ? this.#titleTaps + 1 : 1;
      this.#titleT = n;
      if (this.#titleTaps >= 5) {
        this.#titleTaps = 0;
        session.startDemo();
      }
    });
    session.playLabel();
    $('play').onclick = () => session.play();
    addEventListener('hashchange', () => session.hashChanged());
  }

  // the instant replay: open it, close it, save it
  #clips() {
    const sound = this.#sound,
      replay = this.#replay;
    $('clipB').onclick = () => {
      sound.wake();
      replay.openDialog('play');
    };
    $('oClip').onclick = () => replay.openDialog('over');
    $('clipBack').onclick = () => replay.closeDialog();
    $('clipGif').onclick = () => replay.save('gif');
    $('clipWebp').onclick = () => replay.save('webp');
  }
}
