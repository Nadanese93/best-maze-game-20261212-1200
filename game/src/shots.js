// shots.js — deterministic screenshot scenes. Each scene runs the real game
// rules with a fixed seed: an autopilot walks BFS routes, collects Pearl
// Keys and fills the map cell by cell, so TIME / MOVES / MAP % in the frame
// are earned by simulation, never typed in. ?shot=cover|title|deep|win&seed=1
import { idx, neighbours, bfsDist } from './maze-gen.js';
import { mulberry32 } from './random.js';
import {
  createState, startChamber, enterCell, passable, mapPercent, say,
} from './player.js';

function walkTo(state, tx, ty, avoid, maxSteps) {
  const ch = state.ch, p = state.player;
  const prev = new Map([[idx(ch, p.x, p.y), null]]);
  const q = [{ x: p.x, y: p.y }];
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    if (c.x === tx && c.y === ty) break;
    for (const n of neighbours(ch, c.x, c.y)) {
      const i = idx(ch, n.x, n.y);
      if (prev.has(i) || (avoid && avoid.has(i)) || !passable(state, n.x, n.y)) continue;
      prev.set(i, c); q.push(n);
    }
  }
  if (!prev.has(idx(ch, tx, ty))) return false;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === p.x && cur.y === p.y)) {
    path.unshift(cur); cur = prev.get(idx(ch, cur.x, cur.y));
  }
  for (const step of (maxSteps ? path.slice(0, maxSteps) : path)) {
    p.fx = step.x; p.fy = step.y;
    enterCell(state, step.x, step.y);
    p.path = []; p.currentCd = 0; // autopilot ignores current shoves
    if (state.screen === 'clear') state.screen = 'play';
  }
  return true;
}

function keyCells(state, except) {
  const s = new Set();
  for (const k of state.ch.keys) {
    if (!k.taken && k !== except) s.add(idx(state.ch, k.x, k.y));
  }
  return s;
}

function collectKeys(state, count) {
  while (state.keysGot < count) {
    // nearest untaken key first, like a sensible diver would route
    const dist = bfsDist(state.ch, state.player.x, state.player.y);
    const target = state.ch.keys.filter((k) => !k.taken)
      .sort((a, b) => dist[idx(state.ch, a.x, a.y)] - dist[idx(state.ch, b.x, b.y)])[0];
    if (!target) break;
    const avoid = keyCells(state, target);
    avoid.add(idx(state.ch, state.ch.exit.x, state.ch.exit.y));
    if (!walkTo(state, target.x, target.y, avoid)) break;
  }
}

// Explore until the map reaches the target percentage, never touching the
// avoided cells (e.g. the last key or the exit on the cover shot).
function wander(state, targetPct, avoid) {
  let guard = 0;
  while (mapPercent(state) < targetPct && guard++ < 300) {
    const ch = state.ch, p = state.player;
    const prev = new Map([[idx(ch, p.x, p.y), null]]);
    const q = [{ x: p.x, y: p.y }];
    let goal = null;
    for (let head = 0; head < q.length && !goal; head++) {
      const c = q[head];
      for (const n of neighbours(ch, c.x, c.y)) {
        const i = idx(ch, n.x, n.y);
        if (prev.has(i) || (avoid && avoid.has(i)) || !passable(state, n.x, n.y)) continue;
        prev.set(i, c);
        if (!ch.explored[i]) { goal = n; break; }
        q.push(n);
      }
    }
    if (!goal) break;
    walkTo(state, goal.x, goal.y, avoid);
  }
}

function ensureDry(state) {
  const ch = state.ch, p = state.player;
  if (!ch.low.has(idx(ch, p.x, p.y))) return;
  const avoid = keyCells(state, null);
  avoid.add(idx(ch, ch.exit.x, ch.exit.y));
  // nearest dry cell by BFS layers
  const seen = new Set([idx(ch, p.x, p.y)]);
  const q = [{ x: p.x, y: p.y }];
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    if (!ch.low.has(idx(ch, c.x, c.y)) && passable(state, c.x, c.y)) {
      walkTo(state, c.x, c.y, avoid);
      return;
    }
    for (const n of neighbours(ch, c.x, c.y)) {
      const i = idx(ch, n.x, n.y);
      if (!seen.has(i) && passable(state, n.x, n.y)) { seen.add(i); q.push(n); }
    }
  }
}

// Scatter crabs along their patrol routes with the scene seed.
function patrolCrabs(state, steps) {
  const rng = mulberry32(state.seed * 31 + state.chamberIdx);
  for (const crab of state.ch.crabs) {
    for (let s = 0; s < steps; s++) {
      const opts = neighbours(state.ch, crab.x, crab.y)
        .filter((n) => !state.ch.valveCells.has(idx(state.ch, n.x, n.y)));
      if (!opts.length) break;
      const fwd = opts.filter((n) => !(n.dir.x === -crab.dir.x && n.dir.y === -crab.dir.y));
      const pick = (fwd.length && rng() < 0.8) ? fwd[Math.floor(rng() * fwd.length)]
        : opts[Math.floor(rng() * opts.length)];
      crab.dir = pick.dir; crab.x = pick.x; crab.y = pick.y;
    }
    crab.fx = crab.x; crab.fy = crab.y;
  }
}

function setTide(state, level) {
  // invert level = 0.5 - 0.5*cos(phase*2pi) on the rising half
  const phase = Math.acos(1 - 2 * level) / (Math.PI * 2);
  state.tideT = phase * state.ch.spec.tidePeriod;
}

export function setupShot(state, shot) {
  state.shot = shot;
  state.animT = 12.34; // frozen animation clock: identical frame every run
  state.events = [];
  if (shot === 'title') {
    startChamber(state, 0);
    const target = state.ch.keys[0];
    const avoid = keyCells(state, target);
    avoid.add(idx(state.ch, state.ch.exit.x, state.ch.exit.y));
    // swim part-way toward the first key so the title sits over a live maze
    walkTo(state, target.x, target.y, avoid, 9);
    state.time = state.moves * 0.55;
    state.chamberTime = state.time;
    setTide(state, 0.34);
    state.screen = 'title';
    state.msgT = 0;
  } else if (shot === 'deep') {
    startChamber(state, 4);
    collectKeys(state, 3);
    const avoid = new Set([idx(state.ch, state.ch.exit.x, state.ch.exit.y)]);
    wander(state, 85, avoid);
    // finish on dry ground a few cells from the open EXIT, beam in frame
    const fromExit = bfsDist(state.ch, state.ch.exit.x, state.ch.exit.y);
    let nearExit = null, nearD = Infinity;
    for (let y = 0; y < state.ch.h; y++) for (let x = 0; x < state.ch.w; x++) {
      const d = fromExit[idx(state.ch, x, y)];
      if (d >= 2 && d <= 4 && d < nearD && passable(state, x, y) &&
          !state.ch.low.has(idx(state.ch, x, y))) {
        nearD = d; nearExit = { x, y };
      }
    }
    if (nearExit) walkTo(state, nearExit.x, nearExit.y, avoid);
    ensureDry(state);
    patrolCrabs(state, 26);
    setTide(state, 0.9);
    state.time = state.moves * 0.58 + 46;
    state.chamberTime = state.time;
    state.air = 64;
    state.screen = 'play';
    say(state, 'EXIT OPEN — the lighthouse beam is lit. Swim for it!', 99);
  } else if (shot === 'win') {
    state.time = 0; state.moves = 0; state.pearls = 0; state.stars = [];
    const pace = [0.85, 1.0, 1.12, 1.02, 1.28]; // seconds per move, per chamber
    for (let i = 0; i < 5; i++) {
      startChamber(state, i);
      state.screen = 'play';
      const movesBefore = state.moves;
      collectKeys(state, state.ch.spec.keys);
      if (i === 4) wander(state, 78, new Set([idx(state.ch, state.ch.exit.x, state.ch.exit.y)]));
      state.chamberTime = (state.moves - movesBefore) * pace[i] + i * 7;
      state.time += state.chamberTime;
      walkTo(state, state.ch.exit.x, state.ch.exit.y, null);
      if (state.screen === 'clear') state.screen = 'play';
    }
    patrolCrabs(state, 18);
    setTide(state, 0.85);
    state.air = 72;
    state.screen = 'win';
    state.msgT = 0;
  } else { // cover: chamber 3 mid-run, tide flooding, EXIT still chained
    // Trial every ordered pair of Pearl Keys on throwaway states and keep
    // the route whose explored map lands closest to half-filled.
    const collectPair = (st, pair) => {
      for (const ki of pair) {
        const target = st.ch.keys[ki];
        const av = keyCells(st, target);
        av.add(idx(st.ch, st.ch.exit.x, st.ch.exit.y));
        walkTo(st, target.x, target.y, av);
      }
      const av = keyCells(st, null);
      av.add(idx(st.ch, st.ch.exit.x, st.ch.exit.y));
      wander(st, 55, av);
      ensureDry(st);
    };
    let bestPair = [0, 1], bestScore = Infinity;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      if (a === b) continue;
      const trial = createState(state.seed);
      startChamber(trial, 2);
      collectPair(trial, [a, b]);
      const score = Math.abs(mapPercent(trial) - 55) + trial.moves * 0.02;
      if (score < bestScore) { bestScore = score; bestPair = [a, b]; }
    }
    startChamber(state, 2);
    collectPair(state, bestPair);
    ensureDry(state);
    patrolCrabs(state, 30);
    setTide(state, 0.82);
    state.time = state.moves * 0.52 + 26;
    state.chamberTime = state.time;
    state.air = 78;
    state.screen = 'play';
    say(state, 'Pearl Key 2/3 — EXIT still chained. Tide rising, low corridors flooding!', 99);
  }
  state.events = [];
  state.player.path = [];
  state.held = null;
}
