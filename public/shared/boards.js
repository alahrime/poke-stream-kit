// Boards: a header (e.g. BANS) over Pokémon that stay until the streamer removes them.
// /overlay/boards shows every board that is switched on; ?id=2 shows only that one.
import { fitBoards, GAP } from './fit.js';
import { $, sprite, px } from './mons.js';

const EDGE = 10;
const ANIMATE_UP_TO = 30;
const PAGE_MS = 6000;

function tile(e, anim) {
  const t = $('div', 'mon pop');
  t.append(sprite(e, { anim }), $('div', 'name', e.name), $('div', 'by', e.by && `by ${e.by}`));
  t.onanimationend = () => t.classList.remove('pop');
  return t;
}

// Keeps existing elements so their GIFs do not restart when something else changes.
function reconcile(parent, items, keyOf, make) {
  const old = parent._kids ?? new Map();
  parent._kids = new Map(items.map((it) => { const k = keyOf(it); return [k, old.get(k) ?? make(it)]; }));
  const kids = [...parent._kids.values()], keep = new Set(kids);
  for (const c of [...parent.children]) if (!keep.has(c)) c.remove();
  kids.forEach((k, i) => { if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] ?? null); }); // others are not touched
  return kids;
}

function showPage(el, i) {
  const pages = el._pages;
  el._page = i;
  el.style.height = px(pages[i].h); // whole rows only
  el._track.style.transform = `translateY(${-pages[i].top}px)`;
}

export const boardsWidget = {
  mount(root) {
    const el = $('div', 'boards');
    el._track = $('div', 'board-track');
    el.append(el._track);
    el.hidden = true;
    root.append(el);
    return el;
  },
  update(el, { boards }) {
    if (!boards) return;
    const only = new URLSearchParams(location.search).get('id');
    const shown = boards.boards.filter((b) => b.on && b.entries.length && (only == null || String(b.id) === only));
    el.hidden = !shown.length;
    const w = innerWidth - 2 * EDGE, h = innerHeight - 2 * EDGE;
    const key = JSON.stringify([shown, w, h]);
    if (el._key === key) return; // score or ELO changed: leave the page alone
    el._key = key;
    if (!shown.length) { clearInterval(el._timer); el._timer = null; el._page = 0; el._track.replaceChildren(); el._track._kids = null; return; }
    const f = fitBoards({ counts: shown.map((b) => b.entries.length), w, h, by: shown.some((b) => b.entries.some((e) => e.by)) });
    const anim = shown.reduce((n, b) => n + b.entries.length, 0) <= ANIMATE_UP_TO;
    const cards = reconcile(el._track, shown, (b) => b.id, () => { const c = $('div', 'card board'); c.append($('div', 'board-name'), $('div', 'board-mons')); return c; });
    shown.forEach((b, i) => {
      const [head, grid] = cards[i].children;
      cards[i].style.maxWidth = px(f.boardW);
      head.textContent = b.name;
      reconcile(grid, b.entries, (e) => `${anim}|${e.id}|${e.shadow}|${e.by}`, (e) => tile(e, anim));
      grid.style.gridTemplateColumns = `repeat(${Math.min(f.inner, b.entries.length)}, ${f.tile.w}px)`;
    });
    const t = el._track;
    t.dataset.labels = f.labels;
    t.style.setProperty('--s', px(f.size));
    t.style.setProperty('--mon-h', px(f.tile.h));
    t.style.setProperty('--gap', px(GAP));
    t.style.gridTemplateColumns = `repeat(${f.cols}, auto)`;
    el._pages = f.pages;
    showPage(el, Math.min(el._page ?? 0, f.pages.length - 1)); // an edit keeps the page and the rhythm
    if (f.pages.length > 1) el._timer ??= setInterval(() => showPage(el, (el._page + 1) % el._pages.length), PAGE_MS);
    else { clearInterval(el._timer); el._timer = null; }
  },
};
