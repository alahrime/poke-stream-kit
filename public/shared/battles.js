// Battle tracker. GO Battle League: every opponent faced, newest first. Show 6: both teams, 6 + 6.
// The grid shrinks to fit the OBS source; past the smallest sprite it scrolls (see fit.js).
import { fitTeams, fitMons, TILE, GAP } from './fit.js';
import { $, sprite, monTile, layoutMons, restart, px } from './mons.js';

const PAD = 10; // room for shadows around the edge of the source
const LABEL_H = 26;
const CARD_PAD = 24;
const ANIMATE_UP_TO = 30; // sprites; more than this uses still images to keep OBS smooth
const REST_MS = 5000;
const PX_PER_S = 30;
const FADE_MS = 500;

const sig = (mons) => mons.map((m) => `${m.id}${m.shadow ? 's' : ''}`).join('.');
const boxSize = () => ({ w: innerWidth - 2 * PAD, h: innerHeight - 2 * PAD });

// The opponent being entered now leads the list; battles without Pokémon are score-only and not drawn.
export function logRows(battles, draft) {
  const rows = battles.filter((b) => b.foes.length).reverse();
  return draft.length ? [{ id: 'now', result: '', foes: draft }, ...rows] : rows;
}

function drawLog(el, rows) {
  const { w, h } = boxSize();
  const f = fitTeams({ n: rows.length, w, h });
  const anim = rows.reduce((n, r) => n + r.foes.length, 0) <= ANIMATE_UP_TO;
  const listKey = `${anim}|${rows.map((r) => `${r.id}${r.result}:${sig(r.foes)}`).join(' ')}`;
  const changed = el._listKey !== listKey;
  const track = el._track;
  if (changed) {
    el._listKey = listKey;
    const old = el._tiles ?? new Map();
    el._tiles = new Map(rows.map((r) => {
      const key = `${anim}|${r.id}|${r.result}|${sig(r.foes)}`;
      if (old.has(key)) return [key, old.get(key)]; // keep tiles so their GIFs do not restart
      const tile = $('div', `foes ${r.result === 'W' ? 'win' : r.result === 'L' ? 'loss' : 'now'}`);
      tile.append(...r.foes.map((m) => sprite(m, { anim })));
      return [key, tile];
    }));
    track.replaceChildren(...el._tiles.values());
  }
  const layoutKey = JSON.stringify([f, w, h]);
  if (!changed && el._layoutKey === layoutKey) return; // score or ELO changed: leave the scroll alone
  el._layoutKey = layoutKey;
  track.style.setProperty('--s', px(f.size));
  track.style.gridTemplateColumns = `repeat(${f.cols}, ${TILE.w(f.size)}px)`;
  track.style.gridAutoRows = px(TILE.h(f.size));
  track.style.gap = px(GAP);
  const pitch = TILE.h(f.size) + GAP;
  el._log.style.height = px(f.visibleRows * pitch - GAP); // whole rows only, so nothing is cut at rest
  el._scroll?.cancel();
  el._scroll = null;
  if (!f.scroll) return;
  const dist = (f.rows - f.visibleRows) * pitch;
  const move = (dist / PX_PER_S) * 1000;
  const total = FADE_MS + REST_MS + move + REST_MS + FADE_MS;
  const at = (ms) => ms / total;
  const end = `translateY(${-dist}px)`;
  el._scroll = track.animate([
    { offset: 0, transform: 'translateY(0)', opacity: 0 },
    { offset: at(FADE_MS), transform: 'translateY(0)', opacity: 1 },
    { offset: at(FADE_MS + REST_MS), transform: 'translateY(0)', opacity: 1 },
    { offset: at(FADE_MS + REST_MS + move), transform: end, opacity: 1 },
    { offset: at(total - FADE_MS), transform: end, opacity: 1 },
    { offset: 1, transform: end, opacity: 0 },
  ], { duration: total, iterations: Infinity });
  el._scroll.currentTime = FADE_MS; // the first pass starts visible; only the loop fades
}

function drawMatch(el, mine, theirs) {
  const { w, h } = boxSize();
  const n = Math.max(mine.length, theirs.length);
  const side = { w: Math.floor((w - 12) / 2) - CARD_PAD, h: h - CARD_PAD - LABEL_H };
  const stack = { w: w - CARD_PAD, h: Math.floor((h - 12) / 2) - CARD_PAD - LABEL_H };
  const wide = fitMons({ n, ...side }).size >= fitMons({ n, ...stack }).size;
  el._match.classList.toggle('wide', wide);
  for (const [group, mons] of [[el._mine, mine], [el._theirs, theirs]]) {
    const grid = group.lastChild, key = sig(mons);
    if (grid.dataset.key !== key) {
      grid.dataset.key = key;
      grid.replaceChildren(...(mons.length ? mons.map(monTile) : [$('div', 'none', '—')]));
      restart(grid, 'pop');
    }
    layoutMons(grid, n, wide ? side : stack);
  }
}

export const battlesWidget = {
  mount(root) {
    const el = $('div', 'battles');
    el._log = $('div', 'log'); el._track = $('div', 'track'); el._log.append(el._track);
    el._match = $('div', 'match');
    const group = (label) => { const g = $('div', 'card group'); g.append($('div', 'label', label), $('div', 'mons')); return g; };
    el._mine = group('YOU'); el._theirs = group('OPPONENT');
    el._match.append(el._mine, el._theirs);
    el.append(el._log, el._match);
    el.hidden = true;
    root.append(el);
    return el;
  },
  update(el, { state, battles }) {
    if (!state || !battles) return;
    const show6 = state.mode === 'show6';
    const mine = state.team.view, theirs = state.foesView ?? [];
    const rows = show6 ? [] : logRows(battles.battles, theirs);
    el.hidden = show6 ? !mine.length && !theirs.length : !rows.length;
    el._match.hidden = !show6;
    el._log.hidden = show6;
    if (el.hidden) return;
    if (show6) drawMatch(el, mine, theirs); else drawLog(el, rows);
  },
};
