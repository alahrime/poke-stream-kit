// Pokémon picker: a row of slots plus a search box. Used for your team and for the opponent.
import { TYPE_COLORS } from '/shared/theme.js';

export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// get() -> [{ id, name, types, shadow }]; set(members) saves [{ id, shadow }]; size() -> slot count.
export function makePicker({ slots, search, results, size, get, set, find }) {
  let selected = null; // a slot the user clicked; otherwise the next pick goes in the first empty slot
  let pending = null; // our last change until the server has it, so quick picks build on each other
  let drawn = null;
  const plain = () => pending ?? get().map(({ id, shadow }) => ({ id, shadow }));
  const target = (members) => Math.min(selected ?? members.length, members.length, size() - 1);
  async function save(members) {
    pending = members;
    await set(members);
    if (pending === members) pending = null;
  }

  function render() {
    const members = get(), n = size();
    const focus = target(members);
    const key = JSON.stringify([members.map((m) => [m.id, m.shadow]), n, focus]);
    if (key === drawn) return;
    drawn = key;
    slots.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const m = members[i];
      const slot = el('div', { className: `slot${i === focus ? ' selected' : ''}${m?.shadow ? ' shadow' : ''}`, tabIndex: 0 });
      slot.onclick = () => { selected = i; render(); search.focus(); };
      slot.onkeydown = (e) => { if (e.target === slot && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); slot.click(); } };
      if (!m) { slot.append(el('div', { className: 'empty', textContent: `Slot ${i + 1}` })); return slot; }
      const shadow = el('button', { className: `mini${m.shadow ? ' on' : ''}`, textContent: 'Shadow', title: 'Toggle shadow' });
      shadow.onclick = (e) => { e.stopPropagation(); save(plain().map((x, j) => (j === i ? { ...x, shadow: !x.shadow } : x))); };
      const rm = el('button', { className: 'mini ghost', textContent: '✕', title: 'Remove', ariaLabel: `Remove ${m.name}` });
      rm.onclick = (e) => { e.stopPropagation(); selected = null; save(plain().filter((_, j) => j !== i)); };
      slot.append(
        el('img', { src: `/sprite/${m.id}`, alt: '', width: 64, height: 64 }),
        el('div', { className: 'name', textContent: m.name, title: m.name }),
        el('div', { className: 'types' }, ...m.types.map((t) => el('span', { className: 'type', textContent: t, style: `background:${TYPE_COLORS[t]}` }))),
        el('div', { className: 'row tight' }, shadow, rm));
      return slot;
    }));
  }

  const box = makeSearch({ search, results, find, pick(p) {
    const members = [...plain()];
    members[target(members)] = { id: p.i, shadow: false };
    selected = null;
    save(members);
  } });

  return { render, reset() { selected = null; pending = null; drawn = null; box.clear(); } };
}

// Search box with a result list; pick(p) gets the chosen dex entry.
export function makeSearch({ search, results, find, pick }) {
  let active = 0, hits = [];
  const close = () => { hits = []; results.replaceChildren(); };
  const clear = () => { search.value = ''; close(); };
  const choose = (p) => { clear(); pick(p); };
  search.addEventListener('input', () => {
    hits = find(search.value); active = 0;
    results.replaceChildren(...hits.map((p, i) => {
      const li = el('li', { role: 'option', className: i === active ? 'active' : '' },
        el('img', { src: `/sprite/${p.i}`, alt: '', width: 32, height: 32, loading: 'lazy' }),
        el('span', { textContent: p.d }), el('small', { textContent: p.t.join(' / ') }));
      li.onmousedown = (e) => { e.preventDefault(); choose(p); };
      return li;
    }));
  });
  search.addEventListener('keydown', (e) => {
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      [...results.children].forEach((li, i) => li.classList.toggle('active', i === active));
    } else if (e.key === 'Enter') { e.preventDefault(); choose(hits[active]); }
    else if (e.key === 'Escape') close();
  });
  search.addEventListener('blur', () => setTimeout(close, 150));

  return { clear };
}
