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
  return t;
}

// Keeps existing elements so their GIFs do not restart when something else changes.
function reconcile(parent, items, keyOf, make) {
  const old = parent._kids ?? new Map();
  parent._kids = new Map(items.map((it) => { const k = keyOf(it); return [k, old.get(k) ?? make(it)]; }));
  const kids = [...parent._kids.values()];
  if (kids.length !== parent.children.length || kids.some((k, i) => k !== parent.children[i])) parent.replaceChildren(...kids);
  return kids;
}

function showPage(el, pages, i) {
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
    clearInterval(el._timer);
    if (!shown.length) { el._track.replaceChildren(); el._track._kids = null; return; }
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
    let page = 0;
    showPage(el, f.pages, 0);
    if (f.pages.length > 1) el._timer = setInterval(() => showPage(el, f.pages, page = (page + 1) % f.pages.length), PAGE_MS);
  },
};
