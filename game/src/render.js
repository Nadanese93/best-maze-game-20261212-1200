// render.js — draws the maze chamber: coral-rock walls, sand corridors,
// flooding low cells, bridges, floodgates, valves, currents, Pearl Keys,
// the EXIT lighthouse, guard crabs and the diver.
import { VIEW, layoutFor } from './config.js';
import { idx, isWall } from './maze-gen.js';
import { hash2 } from './random.js';
import { isFlooded, isShallow, exitOpen, tideLevel } from './player.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, state) {
  const pal = state.ch.spec.pal;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, pal.bg0);
  grad.addColorStop(1, pal.bg1);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // faint drifting foam rings in the surrounding sea
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const x = hash2(i, 3, state.seed) * VIEW.w;
    const y = hash2(i, 7, state.seed) * VIEW.h;
    const r = 14 + hash2(i, 11, state.seed) * 30 + Math.sin(state.animT * 0.7 + i) * 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawCell(ctx, state, x, y, px, py, cell) {
  const ch = state.ch, pal = ch.spec.pal;
  if (isWall(ch, x, y)) {
    ctx.fillStyle = pal.wall;
    ctx.fillRect(px, py, cell, cell);
    // sunlit top edge where the wall meets a corridor below
    if (!isWall(ch, x, y + 1)) {
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(px, py + cell - Math.max(3, cell * 0.16), cell, Math.max(3, cell * 0.16));
    }
    // soft top light only where a corridor runs above, so walls read as
    // solid rock masses instead of stacked planks
    if (!isWall(ch, x, y - 1)) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(px, py, cell, Math.max(2, cell * 0.1));
    }
    // coral-rock speckles and the odd crack, stable per cell
    for (let s = 0; s < 3; s++) {
      const hx = hash2(x * 3 + s, y, state.seed + ch.index);
      const hy = hash2(x, y * 3 + s, state.seed + ch.index);
      ctx.fillStyle = s === 0 ? 'rgba(255,138,102,0.45)' : 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.arc(px + 4 + hx * (cell - 8), py + 4 + hy * (cell - 8), 1.6 + hx * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hash2(x, y, state.seed + 41) > 0.72) {
      ctx.strokeStyle = 'rgba(0,0,0,0.17)';
      ctx.lineWidth = 1.6;
      const cx0 = px + cell * (0.25 + hash2(x, y, 3) * 0.4);
      ctx.beginPath();
      ctx.moveTo(cx0, py + 3);
      ctx.lineTo(cx0 + cell * 0.14, py + cell * 0.45);
      ctx.lineTo(cx0 - cell * 0.06, py + cell - 4);
      ctx.stroke();
    }
    return;
  }
  const low = ch.low.has(idx(ch, x, y));
  ctx.fillStyle = low ? pal.low : ((x + y) % 2 ? pal.floor : pal.floorAlt);
  ctx.fillRect(px, py, cell, cell);
  ctx.fillStyle = 'rgba(120,90,40,0.25)';
  for (let s = 0; s < 2; s++) {
    const hx = hash2(x + s * 9, y * 2, state.seed);
    const hy = hash2(x * 2, y + s * 9, state.seed);
    ctx.fillRect(px + 3 + hx * (cell - 6), py + 3 + hy * (cell - 6), 2, 2);
  }
  if (low) {
    // wavy "low ground" marking so flood risk reads before the water arrives
    ctx.strokeStyle = 'rgba(15,109,140,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const wx = px + 3 + (i / 4) * (cell - 6);
      const wy = py + cell - 6 + Math.sin(i * 1.7 + x) * 2;
      if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  if (isShallow(state, x, y) || isFlooded(state, x, y)) {
    const flooded = isFlooded(state, x, y);
    ctx.fillStyle = flooded ? pal.deep : pal.water;
    ctx.globalAlpha = flooded ? 0.92 : 0.5;
    ctx.fillRect(px, py, cell, cell);
    ctx.globalAlpha = 1;
    // drifting wavelets: two short offset strokes, never a closed arc
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    const drift = Math.sin(state.animT * 1.8 + x * 1.3 + y) * cell * 0.08;
    for (let wv = 0; wv < 2; wv++) {
      const wy = py + cell * (0.34 + wv * 0.32);
      const wx = px + cell * (0.22 + wv * 0.14) + drift;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + cell * 0.14, wy - 3, wx + cell * 0.28, wy);
      ctx.quadraticCurveTo(wx + cell * 0.42, wy + 3, wx + cell * 0.52, wy);
      ctx.stroke();
    }
    if (flooded && hash2(x, y, 9) > 0.55) {
      // a fish silhouette cruising the submerged corridor
      const fx = px + cell * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(state.animT * 1.3 + x * 2 + y)));
      const fy = py + cell * 0.55;
      ctx.fillStyle = 'rgba(4,40,58,0.75)';
      ctx.beginPath(); ctx.ellipse(fx, fy, cell * 0.16, cell * 0.07, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx - cell * 0.16, fy);
      ctx.lineTo(fx - cell * 0.26, fy - cell * 0.09);
      ctx.lineTo(fx - cell * 0.26, fy + cell * 0.09);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawBridgeAndGate(ctx, state, px, py, cell) {
  const ch = state.ch;
  for (const v of ch.valves) {
    const bx = px + v.bridge.x * cell, by = py + v.bridge.y * cell;
    if (v.on) {
      // raised plank bridge over the low cell
      ctx.fillStyle = '#9a6a42';
      ctx.fillRect(bx + 2, by + cell * 0.18, cell - 4, cell * 0.64);
      ctx.fillStyle = '#7c5330';
      for (let i = 1; i < 4; i++) ctx.fillRect(bx + (cell / 4) * i - 1, by + cell * 0.18, 2, cell * 0.64);
      ctx.strokeStyle = '#5f3f22'; ctx.lineWidth = 2;
      ctx.strokeRect(bx + 2, by + cell * 0.18, cell - 4, cell * 0.64);
    } else {
      ctx.fillStyle = '#6e4c2c';
      ctx.fillRect(bx + 3, by + 3, 5, 5);
      ctx.fillRect(bx + cell - 8, by + 3, 5, 5);
      ctx.fillRect(bx + 3, by + cell - 8, 5, 5);
      ctx.fillRect(bx + cell - 8, by + cell - 8, 5, 5);
    }
    const gx = px + v.gate.x * cell, gy = py + v.gate.y * cell;
    if (v.on) {
      // shut floodgate: iron bars with a warning stripe
      ctx.fillStyle = 'rgba(30,42,54,0.88)';
      ctx.fillRect(gx + 2, gy + 2, cell - 4, cell - 4);
      ctx.fillStyle = '#c8d6e0';
      for (let i = 0; i < 4; i++) ctx.fillRect(gx + 5 + i * ((cell - 10) / 3), gy + 3, 3, cell - 6);
      ctx.fillStyle = '#e2483d';
      ctx.fillRect(gx + 2, gy + cell / 2 - 3, cell - 4, 6);
    } else {
      ctx.fillStyle = '#41586b';
      ctx.fillRect(gx + 1, gy + 1, 5, cell - 2);
      ctx.fillRect(gx + cell - 6, gy + 1, 5, cell - 2);
      ctx.fillStyle = '#7fa3ba';
      ctx.fillRect(gx + 1, gy + 1, 5, 4);
      ctx.fillRect(gx + cell - 6, gy + 1, 5, 4);
    }
  }
}

function drawValve(ctx, state, v, px, py, cell) {
  const cx = px + v.x * cell + cell / 2, cy = py + v.y * cell + cell / 2;
  const r = cell * 0.36;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = v.on ? '#ff9d5c' : '#e2483d';
  ctx.lineWidth = Math.max(3, cell * 0.1);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const spin = v.on ? 0.6 : 0;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3 + state.animT * 0.15;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#fdf6e3';
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.1, 0, Math.PI * 2); ctx.fill();
}

function drawExit(ctx, state, px, py, cell) {
  const ch = state.ch, open = exitOpen(state);
  const cx = px + ch.exit.x * cell + cell / 2;
  const cy = py + ch.exit.y * cell + cell / 2;
  // glowing pad
  const pulse = 0.55 + 0.25 * Math.sin(state.animT * 3);
  ctx.fillStyle = open ? `rgba(80,255,170,${pulse})` : 'rgba(255,190,80,0.4)';
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.52, 0, Math.PI * 2); ctx.fill();
  if (open) {
    // rotating lighthouse beam
    const a = state.animT * 0.9 + 4.6;
    ctx.fillStyle = 'rgba(255,244,180,0.4)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - cell * 0.28);
    ctx.lineTo(cx + Math.cos(a) * cell * 4.6, cy - cell * 0.28 + Math.sin(a) * cell * 4.6 - cell * 0.85);
    ctx.lineTo(cx + Math.cos(a) * cell * 4.6, cy - cell * 0.28 + Math.sin(a) * cell * 4.6 + cell * 0.85);
    ctx.closePath(); ctx.fill();
  }
  // striped lighthouse tower
  const tw = cell * 0.42, th = cell * 0.78;
  const tx = cx - tw / 2, ty = cy - th / 2;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#f4ead2' : '#e2483d';
    ctx.fillRect(tx + (i * tw) / 12, ty + (i * th) / 4, tw - (i * tw) / 6, th / 4);
  }
  ctx.fillStyle = '#24313d';
  ctx.fillRect(tx - 2, ty - cell * 0.14, tw + 4, cell * 0.14);
  ctx.fillStyle = open ? '#ffe98a' : '#8fa5b3';
  ctx.beginPath(); ctx.arc(cx, ty - cell * 0.07, cell * 0.09, 0, Math.PI * 2); ctx.fill();
  if (!open) {
    // chain + padlock across the gate
    ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.42, cy - cell * 0.3);
    ctx.lineTo(cx + cell * 0.42, cy + cell * 0.34);
    ctx.moveTo(cx + cell * 0.42, cy - cell * 0.3);
    ctx.lineTo(cx - cell * 0.42, cy + cell * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#f2b63c';
    rr(ctx, cx - cell * 0.13, cy - cell * 0.05, cell * 0.26, cell * 0.26, 3); ctx.fill();
    ctx.strokeStyle = '#8a6414'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - cell * 0.05, cell * 0.09, Math.PI, 0); ctx.stroke();
  }
  // EXIT label pill, readable even when the sheet shrinks
  const label = open ? 'EXIT OPEN' : 'EXIT';
  ctx.font = `800 ${Math.max(15, cell * 0.42)}px system-ui, sans-serif`;
  const tw2 = ctx.measureText(label).width + 14;
  const lx = Math.min(Math.max(cx - tw2 / 2, px + 2), px + ch.w * cell - tw2 - 2);
  const ly = Math.max(py + 2, cy - cell * 1.05);
  ctx.fillStyle = open ? '#0c7a4d' : '#7a2d12';
  rr(ctx, lx, ly, tw2, Math.max(20, cell * 0.55), 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, lx + tw2 / 2, ly + Math.max(20, cell * 0.55) / 2 + 1);
}

function drawCrab(ctx, state, crab, px, py, cell) {
  const cx = px + crab.fx * cell + cell / 2;
  const cy = py + crab.fy * cell + cell / 2;
  const s = cell / 36;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 9 * s, 13 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b7372a'; ctx.lineWidth = 2.4 * s;
  const wig = Math.sin(state.animT * 10 + crab.x) * 2 * s;
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + side * 8 * s, cy + (i - 1) * 5 * s);
    ctx.lineTo(cx + side * 16 * s, cy + (i - 1) * 8 * s + wig * (i % 2 ? 1 : -1));
    ctx.stroke();
  }
  ctx.fillStyle = '#e2483d';
  ctx.beginPath(); ctx.ellipse(cx, cy, 12 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c93a2f';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * 14 * s, cy - 9 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0dcab';
    ctx.beginPath();
    ctx.moveTo(cx + side * 14 * s, cy - 9 * s);
    ctx.lineTo(cx + side * 19 * s, cy - 14 * s);
    ctx.lineTo(cx + side * 16 * s, cy - 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93a2f';
  }
  ctx.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(cx + side * 4.5 * s, cy - 6 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c2733';
    ctx.beginPath(); ctx.arc(cx + side * 4.5 * s, cy - 6 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
  }
}

function drawDiver(ctx, state, px, py, cell) {
  const p = state.player;
  if (p.invuln > 0 && Math.floor(state.animT * 10) % 2 === 0 && state.screen === 'play') return;
  const cx = px + p.fx * cell + cell / 2;
  const cy = py + p.fy * cell + cell / 2;
  const s = cell / 30;
  const bob = Math.sin(state.animT * 4) * 1.2 * s;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 12 * s, 11 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  // fins kicking behind, opposite the facing direction
  const fx = -p.dir.x, fy = -p.dir.y;
  ctx.fillStyle = '#ffd23c';
  for (const side of [-1, 1]) {
    const kick = Math.sin(state.animT * 9 + side) * 3 * s;
    ctx.beginPath();
    ctx.ellipse(cx + fx * 13 * s + fy * side * 5 * s + kick * fy,
      cy + fy * 13 * s + fx * side * 5 * s - kick * fx, 6 * s, 3 * s,
      Math.atan2(fy, fx), 0, Math.PI * 2);
    ctx.fill();
  }
  // air tank
  ctx.fillStyle = '#c8d6e0';
  ctx.beginPath();
  ctx.ellipse(cx + fx * 6 * s, cy + fy * 6 * s + bob, 5 * s, 8 * s,
    Math.atan2(p.dir.y, p.dir.x) + Math.PI / 2, 0, Math.PI * 2);
  ctx.fill();
  // orange suit body
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.arc(cx, cy + bob, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c2540a'; ctx.lineWidth = 2 * s; ctx.stroke();
  // helmet glass facing the travel direction
  const hx = cx + p.dir.x * 4 * s, hy = cy + bob + p.dir.y * 4 * s;
  ctx.fillStyle = '#bdeaff';
  ctx.beginPath(); ctx.arc(hx, hy, 7 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(hx, hy, 4.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a2f1d';
  ctx.beginPath(); ctx.arc(hx, hy - 2.4 * s, 4.4 * s, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath(); ctx.arc(hx - 2.6 * s, hy - 3 * s, 1.7 * s, 0, Math.PI * 2); ctx.fill();
  // rising bubbles
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4 * s;
  for (let i = 0; i < 3; i++) {
    const t = (state.animT * 0.5 + i / 3) % 1;
    ctx.beginPath();
    ctx.arc(cx + 9 * s + Math.sin(t * 9 + i) * 2 * s, cy - t * 22 * s, (1.6 + t * 2) * s, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawMaze(ctx, state) {
  const ch = state.ch;
  const { cell, ox, oy } = layoutFor(ch);
  // frame + drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, ox - 8, oy - 4, ch.w * cell + 16, ch.h * cell + 16, 14); ctx.fill();
  ctx.fillStyle = ch.spec.pal.wallDark;
  rr(ctx, ox - 8, oy - 8, ch.w * cell + 16, ch.h * cell + 16, 14); ctx.fill();
  ctx.save();
  rr(ctx, ox, oy, ch.w * cell, ch.h * cell, 8); ctx.clip();
  for (let y = 0; y < ch.h; y++) for (let x = 0; x < ch.w; x++) {
    drawCell(ctx, state, x, y, ox + x * cell, oy + y * cell, cell);
  }
  drawBridgeAndGate(ctx, state, ox, oy, cell);
  // currents: animated chevrons
  for (const [i, dir] of ch.currents) {
    const cx = ox + (i % ch.w) * cell + cell / 2;
    const cy = oy + Math.floor(i / ch.w) * cell + cell / 2;
    ctx.strokeStyle = 'rgba(10,90,130,0.85)';
    ctx.lineWidth = Math.max(2.5, cell * 0.09);
    for (let k = -1; k <= 1; k++) {
      const off = k * cell * 0.24 + ((state.animT * cell * 0.5) % (cell * 0.24));
      const bx = cx + dir.x * off, by = cy + dir.y * off;
      ctx.beginPath();
      ctx.moveTo(bx - dir.y * cell * 0.16 - dir.x * cell * 0.1, by - dir.x * cell * 0.16 - dir.y * cell * 0.1);
      ctx.lineTo(bx + dir.x * cell * 0.12, by + dir.y * cell * 0.12);
      ctx.lineTo(bx + dir.y * cell * 0.16 - dir.x * cell * 0.1, by + dir.x * cell * 0.16 - dir.y * cell * 0.1);
      ctx.stroke();
    }
  }
  // entrance flag
  const sx = ox + ch.start.x * cell + cell / 2, sy = oy + ch.start.y * cell + cell / 2;
  ctx.strokeStyle = '#5f3f22'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(sx - cell * 0.22, sy + cell * 0.3); ctx.lineTo(sx - cell * 0.22, sy - cell * 0.34); ctx.stroke();
  ctx.fillStyle = '#2ec4a6';
  ctx.beginPath();
  ctx.moveTo(sx - cell * 0.22, sy - cell * 0.34);
  ctx.lineTo(sx + cell * 0.18, sy - cell * 0.22);
  ctx.lineTo(sx - cell * 0.22, sy - cell * 0.1);
  ctx.closePath(); ctx.fill();
  // air bubbles
  for (const b of ch.bubbles) {
    if (b.taken) continue;
    const cx = ox + b.x * cell + cell / 2;
    const cy = oy + b.y * cell + cell / 2 + Math.sin(state.animT * 2.4 + b.x) * 2;
    ctx.strokeStyle = 'rgba(70,170,220,0.95)'; ctx.lineWidth = 2.2;
    ctx.fillStyle = 'rgba(190,235,255,0.5)';
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(cx - cell * 0.08, cy - cell * 0.09, cell * 0.06, 0, Math.PI * 2); ctx.fill();
  }
  // Pearl Keys: glowing violet-white pearls
  for (const k of ch.keys) {
    if (k.taken) continue;
    const cx = ox + k.x * cell + cell / 2;
    const cy = oy + k.y * cell + cell / 2 + Math.sin(state.animT * 3 + k.x * 2) * 2;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.55);
    glow.addColorStop(0, 'rgba(216,180,255,0.85)');
    glow.addColorStop(1, 'rgba(216,180,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6efff';
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9b5de5'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath(); ctx.arc(cx - cell * 0.07, cy - cell * 0.08, cell * 0.07, 0, Math.PI * 2); ctx.fill();
    // little key teeth under the pearl
    ctx.strokeStyle = '#9b5de5'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + cell * 0.2); ctx.lineTo(cx, cy + cell * 0.38);
    ctx.moveTo(cx, cy + cell * 0.32); ctx.lineTo(cx + cell * 0.12, cy + cell * 0.32);
    ctx.stroke();
  }
  for (const v of ch.valves) drawValve(ctx, state, v, ox, oy, cell);
  drawExit(ctx, state, ox, oy, cell);
  for (const crab of ch.crabs) drawCrab(ctx, state, crab, ox, oy, cell);
  drawDiver(ctx, state, ox, oy, cell);
  // flood warning tint pulse at high tide
  const tide = tideLevel(state);
  if (tide.level > 0.62 && tide.rising) {
    ctx.fillStyle = `rgba(20,110,160,${0.05 + 0.04 * Math.sin(state.animT * 5)})`;
    ctx.fillRect(ox, oy, ch.w * cell, ch.h * cell);
  }
  ctx.restore();
  return { cell, ox, oy };
}
