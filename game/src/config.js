// config.js — chamber table, palettes (dawn to storm night), view layout.
export const VIEW = {
  w: 1280, h: 720,
  mazeX: 16, mazeY: 16, mazeW: 888, mazeH: 688,
  panelX: 920, panelW: 344,
};
export const WIN_BTN = { x: 290, y: 556, w: 340, h: 64 };
export const TITLE_BTN = { x: 300, y: 540, w: 320, h: 60 };

// Five chambers: bigger maze, more keys/crabs/valves, faster tide each time.
export const CHAMBERS = [
  { name: 'Dawn Shallows', w: 15, h: 11, keys: 2, crabs: 0, valves: 1, tidePeriod: 48, par: 70,
    pal: { bg0: '#0d4a5c', bg1: '#072e3d', wall: '#8a5f43', wallTop: '#a97a55', wallDark: '#5f3f2c',
           floor: '#f0dcab', floorAlt: '#e7cf97', low: '#bfe3d8', water: '#1b8aa5', deep: '#0f6d8c',
           accent: '#ff7a59', panel: '#0a3547', ink: '#fdf6e3' } },
  { name: 'Coral Galleries', w: 17, h: 13, keys: 2, crabs: 1, valves: 1, tidePeriod: 45, par: 95,
    pal: { bg0: '#0c4356', bg1: '#062635', wall: '#7d5546', wallTop: '#9c6f57', wallDark: '#54382e',
           floor: '#eed6a4', floorAlt: '#e2c78d', low: '#a9dccf', water: '#17809c', deep: '#0c6284',
           accent: '#ff7a59', panel: '#09303f', ink: '#fdf6e3' } },
  { name: 'The Sunken Vault', w: 21, h: 15, keys: 3, crabs: 2, valves: 2, tidePeriod: 42, par: 130,
    pal: { bg0: '#0a3a4e', bg1: '#051e2c', wall: '#6e4f4a', wallTop: '#8a655c', wallDark: '#46322f',
           floor: '#e9d09c', floorAlt: '#dbc086', low: '#97d2c6', water: '#12738f', deep: '#0a5578',
           accent: '#ff835f', panel: '#072a3a', ink: '#fdf6e3' } },
  { name: 'Dusk Floodgates', w: 23, h: 17, keys: 3, crabs: 2, valves: 2, tidePeriod: 38, par: 160,
    pal: { bg0: '#27304f', bg1: '#10182e', wall: '#5d4a56', wallTop: '#77606e', wallDark: '#3c2f3a',
           floor: '#dfc493', floorAlt: '#cdb07d', low: '#84b8bd', water: '#146a8c', deep: '#0b4c70',
           accent: '#ff8a5c', panel: '#141d33', ink: '#fdf3e0' } },
  { name: 'Storm Lighthouse', w: 27, h: 19, keys: 3, crabs: 3, valves: 3, tidePeriod: 34, par: 200,
    pal: { bg0: '#101a30', bg1: '#050b18', wall: '#3d4a5c', wallTop: '#52637a', wallDark: '#26313f',
           floor: '#cdbb92', floorAlt: '#bda87f', low: '#6f9fb4', water: '#11617f', deep: '#0a4562',
           accent: '#ffa05c', panel: '#0b1424', ink: '#fdf3e0' } },
];

export const DIRS = [
  { x: 1, y: 0, name: 'right' }, { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'down' }, { x: 0, y: -1, name: 'up' },
];

// Pixel layout of a chamber inside the maze area (centred, square cells).
export function layoutFor(ch) {
  const cell = Math.floor(Math.min(VIEW.mazeW / ch.w, VIEW.mazeH / ch.h));
  const ox = VIEW.mazeX + Math.floor((VIEW.mazeW - cell * ch.w) / 2);
  const oy = VIEW.mazeY + Math.floor((VIEW.mazeH - cell * ch.h) / 2);
  return { cell, ox, oy };
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
