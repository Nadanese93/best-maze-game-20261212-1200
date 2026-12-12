// main.js — boot, fixed canvas, game loop, sound-event draining, shot mode.
import { VIEW } from './config.js';
import { createState, startChamber, update, tideLevel, say } from './player.js';
import { drawBackground, drawMaze } from './render.js';
import { drawPanel, drawMessage, drawTitle, drawClear, drawWin, drawPaused } from './hud.js';
import { attachInput } from './input.js';
import { setupShot } from './shots.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 100000) + 1;

const state = createState(seed);
startChamber(state, 0);
state.screen = 'title';
state.msgT = 0;

function draw() {
  drawBackground(ctx, state);
  drawMaze(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'clear') drawClear(ctx, state);
  else if (state.screen === 'win') drawWin(ctx, state);
  else drawMessage(ctx, state);
  drawPaused(ctx, state);
}

if (shot) {
  // Deterministic screenshot scene: simulate, render one frozen frame.
  setupShot(state, shot);
  draw();
} else {
  attachInput(canvas, state);
  // Never let the tide drown a run just because the tab lost focus.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'play' && !state.paused) {
      state.paused = true;
      say(state, 'Paused — press P to resume.', 99);
    }
  });
  draw();
  let last = performance.now();
  let lastMoves = state.moves;
  let tideWarned = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(state, dt);
    for (const ev of state.events) sfx(ev, state.muted);
    state.events = [];
    if (state.moves !== lastMoves) {
      lastMoves = state.moves;
      if (state.screen === 'play') sfx('step', state.muted);
    }
    const tide = tideLevel(state);
    if (state.screen === 'play' && tide.rising && tide.level > 0.62 && !tideWarned) {
      tideWarned = true;
      sfx('tide', state.muted);
      say(state, 'Tide rising — low blue corridors flood soon!', 2.6);
    }
    if (tide.level < 0.4) tideWarned = false;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
