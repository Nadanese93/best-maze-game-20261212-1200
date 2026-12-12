// hud.js — right-hand panel (CHAMBER, TIME, MOVES, KEYS, TIDE gauge, AIR,
// MAP % and the filling minimap) plus title / chamber-clear / win overlays.
import { VIEW, TITLE_BTN, WIN_BTN, fmtTime } from './config.js';
import { idx, isWall } from './maze-gen.js';
import { tideLevel, mapPercent, exitOpen, FLOOD_AT } from './player.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx, text, x, y, size, color, align) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawMinimap(ctx, state, x, y, w) {
  const ch = state.ch, pal = ch.spec.pal;
  const cell = Math.min(w / ch.w, 204 / ch.h);
  const h = cell * ch.h;
  x += (w - cell * ch.w) / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, x - 4, y - 4, cell * ch.w + 8, h + 8, 8); ctx.fill();
  for (let cy = 0; cy < ch.h; cy++) for (let cx = 0; cx < ch.w; cx++) {
    const i = idx(ch, cx, cy);
    if (!ch.explored[i]) {
      // faint chart grid: the map only fills where you have walked
      ctx.fillStyle = 'rgba(143,216,232,0.07)';
      ctx.fillRect(x + cx * cell, y + cy * cell, cell - 0.5, cell - 0.5);
      continue;
    }
    let color;
    if (isWall(ch, cx, cy)) color = pal.wallDark;
    else if (ch.low.has(i)) color = '#1b8aa5';
    else color = pal.floor;
    ctx.fillStyle = color;
    ctx.fillRect(x + cx * cell, y + cy * cell, cell - 0.5, cell - 0.5);
  }
  // explored points of interest
  for (const k of ch.keys) {
    if (k.taken || !ch.explored[idx(ch, k.x, k.y)]) continue;
    ctx.fillStyle = '#c9a7ff';
    ctx.beginPath();
    ctx.arc(x + (k.x + 0.5) * cell, y + (k.y + 0.5) * cell, Math.max(3, cell * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const v of ch.valves) {
    if (!ch.explored[idx(ch, v.x, v.y)]) continue;
    ctx.fillStyle = '#e2483d';
    ctx.beginPath();
    ctx.arc(x + (v.x + 0.5) * cell, y + (v.y + 0.5) * cell, Math.max(3, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  if (ch.explored[idx(ch, ch.exit.x, ch.exit.y)]) {
    ctx.fillStyle = exitOpen(state) ? '#2ee66b' : '#ffb03c';
    const ex = x + (ch.exit.x + 0.5) * cell, ey = y + (ch.exit.y + 0.5) * cell;
    const r = Math.max(4.5, cell * 0.45);
    ctx.beginPath();
    ctx.moveTo(ex, ey - r); ctx.lineTo(ex + r, ey); ctx.lineTo(ex, ey + r); ctx.lineTo(ex - r, ey);
    ctx.closePath(); ctx.fill();
  }
  // the diver, always visible on their own map
  const px = x + (state.player.fx + 0.5) * cell;
  const py = y + (state.player.fy + 0.5) * cell;
  ctx.fillStyle = '#ff7a1a';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(4.5, cell * 0.42), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  return h;
}

export function drawPanel(ctx, state) {
  const pal = state.ch.spec.pal;
  const x = VIEW.panelX, w = VIEW.panelW;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, x - 4, 20, w + 8, VIEW.h - 32, 16); ctx.fill();
  ctx.fillStyle = pal.panel;
  rr(ctx, x, 16, w, VIEW.h - 32, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
  rr(ctx, x, 16, w, VIEW.h - 32, 16); ctx.stroke();
  const ix = x + 20, iw = w - 40;
  label(ctx, 'TIDEBOUND VAULT', ix, 40, 23, pal.accent);
  label(ctx, 'CHAMBER ' + (state.chamberIdx + 1) + '/5', ix, 70, 24, pal.ink);
  label(ctx, state.ch.spec.name, ix + iw, 70, 13.5, 'rgba(253,246,227,0.8)', 'right');

  // TIME and MOVES side by side, big enough to read on a shrunk sheet
  label(ctx, 'TIME', ix, 112, 20, '#8fd8e8');
  label(ctx, fmtTime(state.time), ix, 146, 42, '#ffffff');
  label(ctx, 'MOVES', ix + iw / 2 + 8, 112, 20, '#8fd8e8');
  label(ctx, String(state.moves), ix + iw / 2 + 8, 146, 42, '#ffffff');

  // Pearl Keys
  label(ctx, 'KEYS ' + state.keysGot + '/' + state.ch.spec.keys, ix, 190, 24, '#e6d4ff');
  for (let i = 0; i < state.ch.spec.keys; i++) {
    const cx = ix + 116 + i * 27;
    ctx.fillStyle = i < state.keysGot ? '#f6efff' : 'rgba(255,255,255,0.18)';
    ctx.strokeStyle = '#9b5de5'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, 190, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  label(ctx, exitOpen(state) ? 'EXIT OPEN!' : 'EXIT LOCKED', ix + iw, 190, 18,
    exitOpen(state) ? '#2ee66b' : '#ffb03c', 'right');

  // Tide gauge with the flood line marked
  const tide = tideLevel(state);
  label(ctx, tide.rising ? 'TIDE RISING ▲' : 'TIDE FALLING ▼', ix, 234, 21,
    tide.level >= FLOOD_AT ? '#ff9d5c' : '#8fd8e8');
  const gy = 250, gh = 18;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, ix, gy, iw, gh, 6); ctx.fill();
  const grad = ctx.createLinearGradient(ix, 0, ix + iw, 0);
  grad.addColorStop(0, '#2ec4a6'); grad.addColorStop(0.74, '#1b8aa5'); grad.addColorStop(1, '#e2483d');
  ctx.fillStyle = grad;
  if (tide.level > 0.01) { rr(ctx, ix, gy, Math.max(10, iw * tide.level), gh, 6); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ix + iw * FLOOD_AT - 1.5, gy - 4, 3, gh + 8);
  label(ctx, 'flood', ix + iw * FLOOD_AT, gy + gh + 12, 14, 'rgba(253,246,227,0.8)', 'center');

  // Air bar
  label(ctx, 'AIR', ix, 306, 20, '#8fd8e8');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, ix + 56, 296, iw - 56, 18, 6); ctx.fill();
  ctx.fillStyle = state.air > 35 ? '#2ec4a6' : '#e2483d';
  if (state.air > 1) { rr(ctx, ix + 56, 296, Math.max(10, (iw - 56) * state.air / 100), 18, 6); ctx.fill(); }

  // Filling map
  label(ctx, 'MAP ' + mapPercent(state) + '%', ix, 344, 30, '#ffffff');
  label(ctx, 'explored', ix + iw, 344, 16, 'rgba(253,246,227,0.7)', 'right');
  const mapH = drawMinimap(ctx, state, ix, 366, iw);
  const ly = 366 + mapH + 20;
  label(ctx, '● you   ◆ EXIT   ● pearl   ● valve', ix, ly, 15, 'rgba(253,246,227,0.85)');
  label(ctx, 'blue = low ground, floods at high tide', ix, ly + 21, 15, 'rgba(143,216,232,0.9)');

  // Controls footer, pinned above the panel's bottom edge
  const fy = VIEW.h - 52;
  label(ctx, 'WASD / arrows — swim · Click — pathfind', ix, fy, 14.5, 'rgba(253,246,227,0.8)');
  label(ctx, 'E valve · P pause · R restart · M mute', ix, fy + 22, 14.5, 'rgba(253,246,227,0.8)');
}

export function drawMessage(ctx, state) {
  if (state.msgT <= 0 || !state.message) return;
  ctx.font = '700 21px system-ui, sans-serif';
  const tw = ctx.measureText(state.message).width + 36;
  const x = VIEW.mazeX + (VIEW.mazeW - tw) / 2;
  const y = VIEW.h - 58;
  ctx.fillStyle = 'rgba(4,32,44,0.88)';
  rr(ctx, x, y, tw, 42, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(143,216,232,0.6)'; ctx.lineWidth = 2;
  rr(ctx, x, y, tw, 42, 10); ctx.stroke();
  label(ctx, state.message, VIEW.mazeX + VIEW.mazeW / 2, y + 22, 21, '#fdf6e3', 'center');
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(3,20,30,0.62)';
  ctx.fillRect(VIEW.mazeX, VIEW.mazeY, VIEW.mazeW, VIEW.mazeH);
}

function button(ctx, rect, text, accent) {
  ctx.fillStyle = accent;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.5;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 14); ctx.stroke();
  label(ctx, text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 28, '#ffffff', 'center');
}

export function drawTitle(ctx, state) {
  overlay(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  label(ctx, 'TIDEBOUND', cx, 168, 84, '#ffffff', 'center');
  label(ctx, 'VAULT', cx, 248, 84, '#ffb03c', 'center');
  label(ctx, 'Five flooded chambers. One rising tide. Every Pearl Key counts.', cx, 306, 23, '#cdeef7', 'center');
  const lines = [
    'Swim the maze, grab the Pearl Keys, unlock the EXIT lighthouse.',
    'Low blue corridors flood at high tide — plan your route,',
    'turn red valves to raise bridges and shut floodgates.',
    'Dodge guard crabs and currents. Your map fills as you explore.',
  ];
  lines.forEach((line, i) => label(ctx, line, cx, 356 + i * 34, 21, '#fdf6e3', 'center'));
  label(ctx, 'WASD / arrows or click to swim  ·  E valve  ·  P pause  ·  R restart', cx, 512, 18, '#8fd8e8', 'center');
  button(ctx, TITLE_BTN, '▶  DIVE IN', '#0c7a4d');
}

export function drawClear(ctx, state) {
  overlay(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  label(ctx, 'CHAMBER ' + (state.chamberIdx + 1) + ' CLEAR!', cx, 300, 56, '#ffffff', 'center');
  const stars = '★★★'.slice(0, state.lastStars) + '☆☆☆'.slice(0, 3 - state.lastStars);
  label(ctx, stars, cx, 368, 54, '#ffd23c', 'center');
  label(ctx, 'TIME ' + fmtTime(state.time) + '   ·   MOVES ' + state.moves +
    '   ·   MAP ' + mapPercent(state) + '%', cx, 430, 26, '#cdeef7', 'center');
  label(ctx, 'The tide is rising in the next chamber…', cx, 476, 21, '#fdf6e3', 'center');
}

export function drawWin(ctx, state) {
  overlay(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  const totalStars = state.stars.reduce((a, b) => a + b, 0);
  label(ctx, 'VAULT CLEARED!', cx, 150, 66, '#ffffff', 'center');
  label(ctx, 'You escaped the Storm Lighthouse before the tide took the vault.', cx, 204, 22, '#cdeef7', 'center');
  const rows = [
    ['TOTAL TIME', fmtTime(state.time)],
    ['TOTAL MOVES', String(state.moves)],
    ['PEARL KEYS', state.pearls + ' / 13'],
    ['STARS', totalStars + ' / 15'],
  ];
  rows.forEach((row, i) => {
    const y = 272 + i * 62;
    label(ctx, row[0], cx - 210, y, 24, '#8fd8e8');
    label(ctx, row[1], cx + 210, y, 34, '#ffffff', 'right');
  });
  label(ctx, 'Chambers: ' + state.stars.map((s, i) => (i + 1) + ':' + '★'.repeat(s)).join('   '),
    cx, 528, 20, '#ffd23c', 'center');
  button(ctx, WIN_BTN, '↻  PLAY AGAIN', '#0c7a4d');
}

export function drawPaused(ctx, state) {
  if (!state.paused || state.screen !== 'play') return;
  overlay(ctx);
  const cx = VIEW.mazeX + VIEW.mazeW / 2;
  label(ctx, 'PAUSED', cx, 330, 60, '#ffffff', 'center');
  label(ctx, 'Press P to resume — the tide waits for no one (except now).', cx, 392, 21, '#cdeef7', 'center');
}
