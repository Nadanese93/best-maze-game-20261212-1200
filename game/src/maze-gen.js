// maze-gen.js — procedural chamber generation: braided maze, low (floodable)
// corridors, Pearl Keys in dead ends, valves with gates+bridges, currents,
// air bubbles and patrolling crabs. Placement always keeps start->exit open.
import { CHAMBERS, DIRS } from './config.js';
import { mulberry32, shuffle } from './random.js';

export const idx = (ch, x, y) => y * ch.w + x;
export const inBounds = (ch, x, y) => x >= 0 && y >= 0 && x < ch.w && y < ch.h;
export const isWall = (ch, x, y) => !inBounds(ch, x, y) || ch.walls[idx(ch, x, y)] === 1;

export function neighbours(ch, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.x, ny = y + d.y;
    if (!isWall(ch, nx, ny)) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// BFS distances over floor cells; `blocked` is an optional Set of cell indexes.
export function bfsDist(ch, sx, sy, blocked) {
  const dist = new Int32Array(ch.w * ch.h).fill(-1);
  const q = [{ x: sx, y: sy }];
  dist[idx(ch, sx, sy)] = 0;
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    for (const n of neighbours(ch, c.x, c.y)) {
      const i = idx(ch, n.x, n.y);
      if (dist[i] !== -1 || (blocked && blocked.has(i))) continue;
      dist[i] = dist[idx(ch, c.x, c.y)] + 1;
      q.push(n);
    }
  }
  return dist;
}

function carveMaze(rng, w, h) {
  const walls = new Uint8Array(w * h).fill(1);
  const stack = [{ x: 1, y: 1 }];
  walls[1 * w + 1] = 0;
  while (stack.length) {
    const c = stack[stack.length - 1];
    const opts = [];
    for (const d of DIRS) {
      const nx = c.x + d.x * 2, ny = c.y + d.y * 2;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && walls[ny * w + nx] === 1) opts.push({ nx, ny, d });
    }
    if (!opts.length) { stack.pop(); continue; }
    const o = opts[Math.floor(rng() * opts.length)];
    walls[(c.y + o.d.y) * w + (c.x + o.d.x)] = 0;
    walls[o.ny * w + o.nx] = 0;
    stack.push({ x: o.nx, y: o.ny });
  }
  // Braid: knock through some walls so flooded corridors have alternate routes.
  const braid = Math.floor(w * h * 0.055);
  for (let n = 0; n < braid; n++) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (walls[y * w + x] !== 1) continue;
    const horiz = walls[y * w + x - 1] === 0 && walls[y * w + x + 1] === 0;
    const vert = walls[(y - 1) * w + x] === 0 && walls[(y + 1) * w + x] === 0;
    if (horiz !== vert) walls[y * w + x] = 0;
  }
  return walls;
}

export function generateChamber(chamberIdx, seed) {
  const spec = CHAMBERS[chamberIdx];
  const rng = mulberry32(seed * 100003 + chamberIdx * 7919 + 17);
  const ch = {
    spec, index: chamberIdx, w: spec.w, h: spec.h, seed,
    walls: carveMaze(rng, spec.w, spec.h),
    low: new Set(), keys: [], valves: [], currents: new Map(),
    bubbles: [], crabs: [], explored: new Uint8Array(spec.w * spec.h),
    start: { x: 1, y: 1 }, exit: { x: spec.w - 2, y: spec.h - 2 },
  };
  const dist = bfsDist(ch, ch.start.x, ch.start.y);
  // Exit = farthest reachable floor cell from the entrance.
  let best = -1;
  for (let y = 0; y < ch.h; y++) for (let x = 0; x < ch.w; x++) {
    const d = dist[idx(ch, x, y)];
    if (d > best) { best = d; ch.exit = { x, y }; }
  }
  const floors = [];
  for (let y = 0; y < ch.h; y++) for (let x = 0; x < ch.w; x++) {
    if (!isWall(ch, x, y)) floors.push({ x, y, d: dist[idx(ch, x, y)] });
  }
  ch.floorCount = floors.length;
  const special = new Set([idx(ch, ch.start.x, ch.start.y), idx(ch, ch.exit.x, ch.exit.y)]);

  // Pearl Keys hide in far dead ends, spread apart.
  const deadEnds = floors
    .filter((c) => neighbours(ch, c.x, c.y).length === 1 && !special.has(idx(ch, c.x, c.y)))
    .sort((a, b) => b.d - a.d);
  for (const c of deadEnds) {
    if (ch.keys.length >= spec.keys) break;
    if (ch.keys.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 6)) continue;
    ch.keys.push({ x: c.x, y: c.y, taken: false });
    special.add(idx(ch, c.x, c.y));
  }
  for (const c of shuffle(rng, floors.slice()).sort((a, b) => b.d - a.d)) {
    if (ch.keys.length >= spec.keys) break;
    if (special.has(idx(ch, c.x, c.y))) continue;
    ch.keys.push({ x: c.x, y: c.y, taken: false });
    special.add(idx(ch, c.x, c.y));
  }

  // Low corridors grow in patches; these flood first when the tide peaks.
  const lowTarget = Math.floor(floors.length * (0.15 + chamberIdx * 0.025));
  let guard = 0;
  while (ch.low.size < lowTarget && guard++ < 400) {
    let c = floors[Math.floor(rng() * floors.length)];
    const patch = 3 + Math.floor(rng() * 6);
    for (let s = 0; s < patch; s++) {
      const i = idx(ch, c.x, c.y);
      if (!special.has(i) && c.d > 3) ch.low.add(i);
      const ns = neighbours(ch, c.x, c.y);
      if (!ns.length) break;
      c = ns[Math.floor(rng() * ns.length)];
    }
  }

  // Valves: each wheel controls one floodgate (blocks when shut) and one
  // bridge over a low cell (raised when open). Both placements are checked so
  // the chamber stays solvable in either valve position.
  const blocked = new Set();
  const stillSolvable = (extra) => {
    const b = new Set([...blocked, ...extra]);
    const d = bfsDist(ch, ch.start.x, ch.start.y, b);
    return d[idx(ch, ch.exit.x, ch.exit.y)] >= 0 &&
      ch.keys.every((k) => d[idx(ch, k.x, k.y)] >= 0);
  };
  const valveSpots = shuffle(rng, floors.filter((c) =>
    !special.has(idx(ch, c.x, c.y)) && c.d > 4 && neighbours(ch, c.x, c.y).length >= 2));
  const lowCells = shuffle(rng, [...ch.low].map((i) => ({ x: i % ch.w, y: Math.floor(i / ch.w) })));
  for (const spot of valveSpots) {
    if (ch.valves.length >= spec.valves) break;
    const vi = idx(ch, spot.x, spot.y);
    if (blocked.has(vi) || ch.low.has(vi)) continue;
    // Gate candidate: a corridor cell whose closure still leaves a way round.
    const gateCands = shuffle(rng, floors.filter((c) => {
      const i = idx(ch, c.x, c.y);
      return !special.has(i) && !blocked.has(i) && i !== vi && c.d > 3 &&
        Math.abs(c.x - spot.x) + Math.abs(c.y - spot.y) >= 3;
    }));
    let gate = null;
    for (const g of gateCands.slice(0, 40)) {
      if (stillSolvable([vi, idx(ch, g.x, g.y)])) { gate = g; break; }
    }
    if (!gate) continue;
    const bridge = lowCells.find((c) => !ch.valves.some((v) => v.bridge.x === c.x && v.bridge.y === c.y));
    if (!bridge) break;
    ch.valves.push({ x: spot.x, y: spot.y, on: false, gate: { x: gate.x, y: gate.y }, bridge });
    blocked.add(vi); // the wheel itself is solid
    special.add(vi); special.add(idx(ch, gate.x, gate.y));
  }
  ch.valveCells = new Set(ch.valves.map((v) => idx(ch, v.x, v.y)));
  ch.gateOf = new Map(ch.valves.map((v) => [idx(ch, v.gate.x, v.gate.y), v]));
  ch.bridgeOf = new Map(ch.valves.map((v) => [idx(ch, v.bridge.x, v.bridge.y), v]));

  // Currents sweep straight corridors and shove the diver one cell onward.
  const straight = shuffle(rng, floors.filter((c) => {
    const ns = neighbours(ch, c.x, c.y);
    return !special.has(idx(ch, c.x, c.y)) && c.d > 5 && ns.length === 2 &&
      (ns[0].x === ns[1].x || ns[0].y === ns[1].y);
  }));
  for (const c of straight.slice(0, 2 + chamberIdx)) {
    const ns = neighbours(ch, c.x, c.y);
    const dir = rng() < 0.5 ? ns[0].dir : ns[1].dir;
    ch.currents.set(idx(ch, c.x, c.y), dir);
  }

  // Air bubbles bob beside low corridors.
  const bubbleSpots = shuffle(rng, floors.filter((c) =>
    !special.has(idx(ch, c.x, c.y)) && neighbours(ch, c.x, c.y).some((n) => ch.low.has(idx(ch, n.x, n.y)))));
  for (const c of bubbleSpots.slice(0, 3)) ch.bubbles.push({ x: c.x, y: c.y, taken: false });

  // Guard crabs patrol far corridors from chamber 2 onward.
  const crabSpots = shuffle(rng, floors.filter((c) =>
    !special.has(idx(ch, c.x, c.y)) && c.d > Math.floor(best * 0.45) && !ch.low.has(idx(ch, c.x, c.y))));
  for (const c of crabSpots.slice(0, spec.crabs)) {
    const ns = neighbours(ch, c.x, c.y);
    ch.crabs.push({ x: c.x, y: c.y, fx: c.x, fy: c.y, dir: ns[0].dir, speed: 1.15 + chamberIdx * 0.22 });
  }
  return ch;
}
