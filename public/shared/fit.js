// Fitting maths for responsive overlays. Pure, so every size can be tested without a browser.
export const GAP = 8;
export const MIN_SPRITE = 32;
const MAX_SPRITE = 112;

// One opponent team in the battle log: 3 sprites in a row, plus padding and the result edge.
export const TILE = { w: (s) => 3 * s + 16, h: (s) => s + 8 };

// Largest sprites that show all n teams; below MIN_SPRITE, hold there and scroll.
export function fitTeams({ n, w, h }) {
  let best = null;
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const wide = Math.floor(((w - GAP * (cols - 1)) / cols - 16) / 3);
    if (wide < MIN_SPRITE && cols > 1) break;
    const rows = Math.ceil(n / cols);
    const size = Math.min(MAX_SPRITE, wide, Math.floor((h - GAP * (rows - 1)) / rows - 8));
    if (size >= MIN_SPRITE && size >= (best?.size ?? 0)) best = { cols, rows, size, scroll: false, visibleRows: rows };
  }
  if (best) return best;
  const cols = Math.max(1, Math.floor((w + GAP) / (TILE.w(MIN_SPRITE) + GAP)));
  const size = MIN_SPRITE, rows = Math.ceil(n / cols), pitch = TILE.h(size) + GAP;
  const scroll = rows * pitch - GAP > h;
  return { cols, rows, size, scroll, visibleRows: scroll ? Math.max(1, Math.floor((h + GAP) / pitch)) : rows };
}

// One Pokémon with optional name and types. Heights are multiples of the sprite so text scales with it.
const LEVELS = [
  { level: 'full', w: 1.32, h: 1.46, min: 80 },
  { level: 'name', w: 1.32, h: 1.24, min: 56 },
  { level: 'bare', w: 1, h: 1, min: 0 },
];
export function monBox({ size, level }) {
  const l = LEVELS.find((x) => x.level === level);
  return { w: Math.floor(size * l.w), h: Math.floor(size * l.h) };
}

export function fitMons({ n, w, h, cols: only, max = 176 }) {
  for (const l of LEVELS) {
    let best = null;
    for (let cols = only ?? 1; cols <= (only ?? n); cols++) {
      if (!only && n % cols && n !== 5) continue; // no ragged rows, except five, which has no even split
      const rows = Math.ceil(n / cols);
      const size = Math.floor(Math.min(max, (w - GAP * (cols - 1)) / cols / l.w, (h - GAP * (rows - 1)) / rows / l.h));
      if (size >= (best?.size ?? 0)) best = { cols, rows, size, level: l.level };
    }
    if (best && (best.size >= l.min || l.level === 'bare')) return { ...best, size: Math.max(1, best.size) };
  }
  return { cols: 1, rows: n, size: 1, level: 'bare' };
}

// Boards: titled cards of Pokémon, all with one sprite size so rows line up across cards.
// Picks the largest sprites that show everything; past the smallest size, splits into pages of whole rows.
export const BOARD = { pad: 24, head: 34 }; // card padding (both sides) and header height
export function fitBoards({ counts, w, h, by = false }) {
  const plan = (cols, size, labels) => {
    const tile = { w: Math.floor(size * (labels ? 1.32 : 1)), h: Math.floor(size * (labels ? (by ? 1.48 : 1.28) : 1)) };
    const boardW = Math.floor((w - GAP * (cols - 1)) / cols);
    const inner = Math.floor((boardW - BOARD.pad + GAP) / (tile.w + GAP));
    if (inner < 1) return null;
    const pitch = tile.h + GAP, blocks = [];
    let y = 0;
    for (let i = 0; i < counts.length; i += cols) {
      const rows = Math.ceil(Math.max(...counts.slice(i, i + cols)) / inner), first = y;
      for (let r = 0; r < rows; r++) {
        const top = r ? first + BOARD.pad / 2 + BOARD.head + r * pitch : first; // the header stays with its first row
        const end = first + BOARD.pad / 2 + BOARD.head + r * pitch + tile.h + (r === rows - 1 ? BOARD.pad / 2 : 0);
        blocks.push({ top, end });
        y = end + GAP;
      }
    }
    return { cols, inner, size, labels, tile, boardW, height: y - GAP, blocks };
  };
  const done = ({ blocks, ...f }) => {
    const pages = [];
    for (const b of blocks) {
      const p = pages.at(-1);
      if (p && b.end - p.top <= h) p.h = b.end - p.top; else pages.push({ top: b.top, h: b.end - b.top });
    }
    return { ...f, pages };
  };
  for (const [labels, min] of [[true, 64], [false, MIN_SPRITE]]) {
    for (let size = MAX_SPRITE; size >= min; size--) for (let cols = 1; cols <= counts.length; cols++) {
      const f = plan(cols, size, labels);
      if (f && f.height <= h) return done(f);
    }
  }
  let best = null;
  for (let cols = 1; cols <= counts.length; cols++) { const f = plan(cols, MIN_SPRITE, false); if (f && f.height < (best?.height ?? Infinity)) best = f; }
  return done(best ?? plan(1, 1, false));
}

// Spreadsheet rows for OBS. The teams and result always show; ELO, league and date join when there is room.
const TABLE = { pad: 24, head: 26, row: 8, gap: 14, min: 40, max: 72 };
const COL = { result: 26, elo: 48, league: 62, date: 150 };
export function fitTable({ n, w, h }) {
  const room = h - TABLE.pad - TABLE.head;
  const fit = (size) => Math.max(1, Math.min(n, Math.floor(room / (size + TABLE.row))));
  const width = (size, cols) => TABLE.pad + 6 * size + COL.result + 2 * TABLE.gap + cols.reduce((sum, c) => sum + COL[c] + TABLE.gap, 0);
  const cols = []; // chosen from the width alone, so they stay put as battles are added
  for (const c of ['elo', 'league', 'date']) if (width(TABLE.min, [...cols, c]) <= w) cols.push(c); else break;
  const wide = Math.floor((w - width(0, cols)) / 6);
  let size = Math.min(TABLE.max, wide, Math.floor(room / fit(TABLE.min)) - TABLE.row);
  size = Math.max(24, size);
  const rows = fit(size);
  return { size, rows, cols, widths: { ...COL, team: 3 * size, foes: 3 * size }, width: width(size, cols), height: TABLE.pad + TABLE.head + rows * (size + TABLE.row) };
}
