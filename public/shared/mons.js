// Sprite tiles shared by the team viewer and the battle tracker.
import { TYPE_COLORS } from './theme.js';
import { fitMons, monBox, GAP } from './fit.js';

export const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const typeChip = (t) => { const c = $('span', 'type', t); c.style.background = TYPE_COLORS[t] ?? '#666'; return c; };
export const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
export const px = (n) => `${n}px`;

export function sprite(m, { anim = false } = {}) {
  const img = $('img', m.shadow ? 'shadow' : '');
  img.src = `/sprite/${m.id}${anim ? '?anim=1' : ''}`;
  img.alt = m.name;
  img.decoding = 'async';
  return img;
}

export function monTile(m) {
  const slot = $('div', 'mon');
  const types = $('div', 'types'); types.append(...(m.types ?? []).map(typeChip));
  slot.append(sprite(m, { anim: true }), $('div', 'name', m.name), types);
  return slot;
}

// Sizes a .mons grid to its box. Only styles change, so a resize never restarts an animation.
export function layoutMons(grid, n, box) {
  const f = fitMons({ n: Math.max(1, n), ...box });
  const b = monBox(f);
  grid.dataset.level = f.level;
  grid.style.setProperty('--s', px(f.size));
  grid.style.setProperty('--mon-h', px(b.h));
  grid.style.gridTemplateColumns = `repeat(${f.cols}, ${b.w}px)`;
  grid.style.gap = px(GAP);
  return f;
}
