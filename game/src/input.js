// input.js — keyboard (WASD/arrows, E valve, P pause, R restart, M mute)
// and mouse (click a visible floor cell to pathfind there; click a valve to
// walk up and turn it). Both routes drive the same rules in player.js.
import { DIRS, WIN_BTN, TITLE_BTN, layoutFor } from './config.js';
import { queuePathTo, adjacentValve, turnValve, restartChamber, startRun, say, exitOpen, passable } from './player.js';
import { initAudio } from './audio.js';

const KEY_DIRS = {
  ArrowRight: DIRS[0], KeyD: DIRS[0], ArrowLeft: DIRS[1], KeyA: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2], ArrowUp: DIRS[3], KeyW: DIRS[3],
};

export function attachInput(canvas, state) {
  const heldKeys = new Set();
  window.addEventListener('keydown', (e) => {
    initAudio();
    if (KEY_DIRS[e.code]) {
      e.preventDefault();
      heldKeys.add(e.code);
      if (state.screen === 'play') { state.held = KEY_DIRS[e.code]; state.player.path = []; }
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (state.screen === 'title' || state.screen === 'win') startRun(state);
      return;
    }
    if (state.screen !== 'play') return;
    if (e.code === 'KeyE') {
      const v = adjacentValve(state);
      if (v) turnValve(state, v);
      else say(state, 'No valve wheel beside you — stand next to a red wheel and press E.', 2);
    } else if (e.code === 'KeyP') {
      state.paused = !state.paused;
      say(state, state.paused ? 'Paused. Press P to resume.' : 'Resumed.', 1.4);
    } else if (e.code === 'KeyR') {
      restartChamber(state);
    } else if (e.code === 'KeyM') {
      state.muted = !state.muted;
      say(state, state.muted ? 'Sound muted.' : 'Sound on.', 1.2);
    }
  });
  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
    if (KEY_DIRS[e.code] && state.held === KEY_DIRS[e.code]) {
      const still = [...heldKeys].find((k) => KEY_DIRS[k]);
      state.held = still ? KEY_DIRS[still] : null;
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    initAudio();
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    if (state.screen === 'title') {
      if (mx >= TITLE_BTN.x && mx <= TITLE_BTN.x + TITLE_BTN.w &&
          my >= TITLE_BTN.y && my <= TITLE_BTN.y + TITLE_BTN.h) startRun(state);
      return;
    }
    if (state.screen === 'win') {
      if (mx >= WIN_BTN.x && mx <= WIN_BTN.x + WIN_BTN.w &&
          my >= WIN_BTN.y && my <= WIN_BTN.y + WIN_BTN.h) startRun(state);
      return;
    }
    if (state.screen !== 'play' || state.paused) return;
    const { cell, ox, oy } = layoutFor(state.ch);
    const cx = Math.floor((mx - ox) / cell);
    const cy = Math.floor((my - oy) / cell);
    if (cx < 0 || cy < 0 || cx >= state.ch.w || cy >= state.ch.h) return;
    state.held = null;
    // Clicking a valve: turn it if adjacent, else walk to its side first.
    const valve = state.ch.valves.find((v) => v.x === cx && v.y === cy);
    if (valve) {
      const p = state.player;
      if (Math.abs(valve.x - p.x) + Math.abs(valve.y - p.y) === 1) { turnValve(state, valve); return; }
      const sides = DIRS.map((d) => ({ x: valve.x + d.x, y: valve.y + d.y }))
        .filter((c) => passable(state, c.x, c.y));
      for (const side of sides) {
        if (queuePathTo(state, side.x, side.y)) { p.pendingValve = valve; return; }
      }
      say(state, 'No dry route to that valve right now.', 2);
      return;
    }
    if (cx === state.ch.exit.x && cy === state.ch.exit.y && !exitOpen(state)) {
      say(state, 'EXIT is chained — collect ' + state.ch.spec.keys + ' Pearl Keys first.', 2.2);
      return;
    }
    if (!queuePathTo(state, cx, cy)) {
      say(state, 'No dry route there — check the tide, gates and bridges.', 2.2);
    }
  });
}
