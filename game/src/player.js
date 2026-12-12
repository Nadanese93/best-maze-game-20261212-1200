// player.js — run state and rules: smooth cell movement, tide flooding,
// valves/gates/bridges, currents, crabs, air, keys, exit, scoring.
import { CHAMBERS, DIRS } from './config.js';
import { generateChamber, idx, isWall, neighbours, bfsDist } from './maze-gen.js';

export const FLOOD_AT = 0.74;   // tide level where low corridors submerge
export const SHALLOW_AT = 0.42; // tide level where low corridors turn to shallows

export function createState(seed) {
  return {
    seed, screen: 'title', chamberIdx: 0, ch: null,
    player: { x: 1, y: 1, fx: 1, fy: 1, dir: DIRS[0], path: [], pendingValve: null, invuln: 0, currentCd: 0 },
    time: 0, chamberTime: 0, moves: 0, keysGot: 0, pearls: 0, air: 100,
    tideT: 0, animT: 0, paused: false, muted: false, held: null,
    message: '', msgT: 0, bannerT: 0, stars: [], lastStars: 0, shot: null,
    events: [], // sound cues drained by main.js each frame
  };
}

export function startRun(state) {
  state.time = 0; state.moves = 0; state.pearls = 0; state.stars = [];
  startChamber(state, 0);
  state.screen = 'play';
}

export function startChamber(state, chamberIdx) {
  state.chamberIdx = chamberIdx;
  state.ch = generateChamber(chamberIdx, state.seed);
  const p = state.player;
  p.x = state.ch.start.x; p.y = state.ch.start.y;
  p.fx = p.x; p.fy = p.y; p.path = []; p.pendingValve = null; p.invuln = 0;
  state.keysGot = 0; state.air = 100; state.chamberTime = 0;
  state.tideT = 0; state.held = null;
  reveal(state, p.x, p.y);
  say(state, 'Chamber ' + (chamberIdx + 1) + ' — ' + state.ch.spec.name +
    '. Find ' + state.ch.spec.keys + ' Pearl Keys!', 3.2);
}

export function say(state, text, secs) { state.message = text; state.msgT = secs || 2.4; }

export function reveal(state, cx, cy) {
  // The diver charts the nine cells around them, so the map fills
  // gradually corridor by corridor as you swim.
  const ch = state.ch;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (x >= 0 && y >= 0 && x < ch.w && y < ch.h) ch.explored[idx(ch, x, y)] = 1;
  }
}

export function mapPercent(state) {
  const ch = state.ch;
  let seen = 0;
  for (let i = 0; i < ch.walls.length; i++) if (ch.walls[i] === 0 && ch.explored[i]) seen++;
  return Math.round((seen / ch.floorCount) * 100);
}

// Tide level 0..1 on a cosine cycle; rising through the first half.
export function tideLevel(state) {
  const period = state.ch.spec.tidePeriod;
  const phase = (state.tideT % period) / period;
  return { level: 0.5 - 0.5 * Math.cos(phase * Math.PI * 2), rising: phase < 0.5, phase };
}

export function isFlooded(state, x, y) {
  const ch = state.ch;
  if (!ch.low.has(idx(ch, x, y))) return false;
  const bridge = ch.bridgeOf.get(idx(ch, x, y));
  if (bridge && bridge.on) return false; // raised bridge stays dry
  return tideLevel(state).level >= FLOOD_AT;
}

export function isShallow(state, x, y) {
  const ch = state.ch;
  if (!ch.low.has(idx(ch, x, y))) return false;
  const bridge = ch.bridgeOf.get(idx(ch, x, y));
  if (bridge && bridge.on) return false;
  const lv = tideLevel(state).level;
  return lv >= SHALLOW_AT && lv < FLOOD_AT;
}

export function exitOpen(state) { return state.keysGot >= state.ch.spec.keys; }

// Can the diver stand on this cell right now?
export function passable(state, x, y) {
  const ch = state.ch;
  if (isWall(ch, x, y)) return false;
  if (ch.valveCells.has(idx(ch, x, y))) return false;
  const gate = ch.gateOf.get(idx(ch, x, y));
  if (gate && gate.on) return false; // valve open = floodgate shut
  if (x === ch.exit.x && y === ch.exit.y && !exitOpen(state)) return false;
  if (isFlooded(state, x, y)) return false;
  return true;
}

// BFS path (list of cells after the start) honouring live passability.
export function findPath(state, tx, ty) {
  const ch = state.ch, p = state.player;
  if (!passable(state, tx, ty)) return null;
  const prev = new Map([[idx(ch, p.x, p.y), null]]);
  const q = [{ x: p.x, y: p.y }];
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    if (c.x === tx && c.y === ty) break;
    for (const n of neighbours(ch, c.x, c.y)) {
      const i = idx(ch, n.x, n.y);
      if (prev.has(i) || !passable(state, n.x, n.y)) continue;
      prev.set(i, c); q.push(n);
    }
  }
  if (!prev.has(idx(ch, tx, ty))) return null;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur && !(cur.x === p.x && cur.y === p.y)) { path.unshift(cur); cur = prev.get(idx(ch, cur.x, cur.y)); }
  return path;
}

export function queuePathTo(state, tx, ty) {
  const path = findPath(state, tx, ty);
  if (path) { state.player.path = path; return true; }
  return false;
}

export function adjacentValve(state) {
  const p = state.player;
  return state.ch.valves.find((v) => Math.abs(v.x - p.x) + Math.abs(v.y - p.y) === 1) || null;
}

export function turnValve(state, valve) {
  valve.on = !valve.on;
  state.events.push('valve');
  say(state, valve.on
    ? 'Valve turned: bridge raised, floodgate SHUT.'
    : 'Valve turned: floodgate open, bridge lowered.', 2.6);
  // Never strand the diver inside a cell the valve just closed off.
  if (!passable(state, state.player.x, state.player.y)) sweepToDry(state, 'The gate shoved you clear!');
}

function sweepToDry(state, why) {
  const ch = state.ch, p = state.player;
  const dist = bfsDist(ch, p.x, p.y);
  let bestCell = ch.start, bestD = Infinity;
  for (let y = 0; y < ch.h; y++) for (let x = 0; x < ch.w; x++) {
    const d = dist[idx(ch, x, y)];
    if (d >= 0 && d < bestD && passable(state, x, y) && !ch.low.has(idx(ch, x, y))) {
      bestD = d; bestCell = { x, y };
    }
  }
  p.x = bestCell.x; p.y = bestCell.y; p.fx = p.x; p.fy = p.y; p.path = [];
  state.time += 10; state.chamberTime += 10;
  reveal(state, p.x, p.y);
  say(state, why + ' +10s', 2.8);
  state.events.push('splash');
}

function hurt(state, why) {
  const p = state.player;
  p.x = state.ch.start.x; p.y = state.ch.start.y; p.fx = p.x; p.fy = p.y;
  p.path = []; p.invuln = 2;
  state.time += 10; state.chamberTime += 10;
  state.air = Math.max(40, state.air - 25);
  reveal(state, p.x, p.y);
  say(state, why + ' Back to the entrance. +10s', 3);
  state.events.push('hurt');
}

// Everything that happens when the diver enters a new cell.
export function enterCell(state, x, y) {
  const ch = state.ch, p = state.player;
  p.x = x; p.y = y;
  state.moves++;
  reveal(state, x, y);
  for (const k of ch.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true; state.keysGot++; state.pearls++;
      state.events.push('key');
      say(state, exitOpen(state)
        ? 'Last Pearl Key! The EXIT lighthouse is lit — go!'
        : 'Pearl Key ' + state.keysGot + '/' + ch.spec.keys + ' — the EXIT is still chained.', 2.8);
    }
  }
  for (const b of ch.bubbles) {
    if (!b.taken && b.x === x && b.y === y) {
      b.taken = true; state.air = Math.min(100, state.air + 45);
      state.events.push('bubble');
      say(state, 'Air bubble! AIR refilled.', 1.8);
    }
  }
  const current = ch.currents.get(idx(ch, x, y));
  if (current && p.currentCd <= 0 && passable(state, x + current.x, y + current.y)) {
    p.currentCd = 0.9;
    p.path = [{ x: x + current.x, y: y + current.y }];
    p.dir = current;
    state.events.push('current');
    say(state, 'The current sweeps you onward!', 1.6);
  }
  if (x === ch.exit.x && y === ch.exit.y && exitOpen(state)) chamberCleared(state);
}

function chamberCleared(state) {
  const par = state.ch.spec.par;
  state.lastStars = state.chamberTime <= par ? 3 : state.chamberTime <= par * 1.6 ? 2 : 1;
  state.stars.push(state.lastStars);
  state.events.push('clear');
  if (state.chamberIdx >= CHAMBERS.length - 1) {
    state.screen = 'win';
    state.events.push('win');
  } else {
    state.screen = 'clear';
    state.bannerT = 2.2;
  }
}

export function restartChamber(state) {
  state.time += 15;
  const keepPearls = state.pearls - state.keysGot;
  startChamber(state, state.chamberIdx);
  state.pearls = keepPearls;
  say(state, 'Chamber restarted. +15s penalty.', 2.6);
}

const SPEED = 5.6; // cells per second

export function update(state, dt) {
  state.animT += dt;
  if (state.msgT > 0) state.msgT -= dt;
  if (state.screen === 'clear') {
    state.bannerT -= dt;
    if (state.bannerT <= 0) { startChamber(state, state.chamberIdx + 1); state.screen = 'play'; }
    return;
  }
  if (state.screen !== 'play' || state.paused) return;
  state.time += dt; state.chamberTime += dt; state.tideT += dt;
  const p = state.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.currentCd > 0) p.currentCd -= dt;

  // Keyboard stepping: queue one cell at a time while a direction is held.
  if (!p.path.length && state.held) {
    const nx = p.x + state.held.x, ny = p.y + state.held.y;
    p.dir = state.held;
    if (passable(state, nx, ny)) p.path = [{ x: nx, y: ny }];
    else if (nx === state.ch.exit.x && ny === state.ch.exit.y) {
      say(state, 'EXIT is chained — collect ' + state.ch.spec.keys + ' Pearl Keys first.', 2);
      state.held = null;
    } else if (isFlooded(state, nx, ny)) {
      say(state, 'Too deep! Wait for the tide or raise a bridge (valve + E).', 2);
      state.held = null;
    }
  }

  // Smooth glide toward the next queued cell.
  if (p.path.length) {
    const target = p.path[0];
    if (!passable(state, target.x, target.y) && !(target.x === p.x && target.y === p.y)) {
      p.path = []; // route flooded or gated shut mid-walk: stop and replan
      say(state, 'Route blocked — the tide changed the maze!', 2.2);
    } else {
      const dx = target.x - p.fx, dy = target.y - p.fy;
      const dist = Math.hypot(dx, dy);
      const step = SPEED * dt;
      p.dir = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? DIRS[0] : DIRS[1]) : (dy > 0 ? DIRS[2] : DIRS[3]);
      if (dist <= step) {
        p.fx = target.x; p.fy = target.y; p.path.shift();
        enterCell(state, target.x, target.y);
        if (!p.path.length && p.pendingValve) {
          const v = p.pendingValve; p.pendingValve = null;
          if (Math.abs(v.x - p.x) + Math.abs(v.y - p.y) === 1) turnValve(state, v);
        }
      } else {
        p.fx += (dx / dist) * step; p.fy += (dy / dist) * step;
      }
    }
  }

  // Standing in a corridor as it submerges sweeps the diver to dry ground.
  if (isFlooded(state, p.x, p.y)) sweepToDry(state, 'The tide swept you to high ground!');

  // Air: drains wading the shallows, recovers on dry sand.
  if (isShallow(state, p.x, p.y)) {
    state.air -= 7 * dt;
    if (state.air <= 0) { state.air = 50; hurt(state, 'Out of air!'); }
  } else {
    state.air = Math.min(100, state.air + 11 * dt);
  }

  // Crabs patrol; at each cell centre they mostly press on, sometimes turn.
  for (const crab of state.ch.crabs) {
    const tx = crab.x + crab.dir.x, ty = crab.y + crab.dir.y;
    if (isWall(state.ch, tx, ty) || state.ch.valveCells.has(idx(state.ch, tx, ty))) {
      const opts = neighbours(state.ch, crab.x, crab.y)
        .filter((n) => !state.ch.valveCells.has(idx(state.ch, n.x, n.y)));
      if (opts.length) crab.dir = opts[Math.floor(Math.random() * opts.length)].dir;
    } else {
      crab.fx += crab.dir.x * crab.speed * dt;
      crab.fy += crab.dir.y * crab.speed * dt;
      if (Math.abs(crab.fx - tx) < 0.06 && Math.abs(crab.fy - ty) < 0.06) {
        crab.x = tx; crab.y = ty; crab.fx = tx; crab.fy = ty;
        const opts = neighbours(state.ch, crab.x, crab.y)
          .filter((n) => !state.ch.valveCells.has(idx(state.ch, n.x, n.y)));
        const back = opts.find((n) => n.dir.x === -crab.dir.x && n.dir.y === -crab.dir.y);
        const fwd = opts.filter((n) => n !== back);
        if (fwd.length && Math.random() < 0.75) {
          crab.dir = fwd[Math.floor(Math.random() * fwd.length)].dir;
        }
      }
    }
    if (p.invuln <= 0 && Math.hypot(crab.fx - p.fx, crab.fy - p.fy) < 0.45) {
      hurt(state, 'A guard crab pinched you!');
    }
  }
}
