// Overlay runtime: one SSE connection per page, widgets render slices of the view.
// Query params: ?demo=1 (sample data), ?theme=0 (ignore type theme).
import { TYPE_COLORS } from './theme.js';
import { $, typeChip, monTile, layoutMons, restart } from './mons.js';
import { battlesWidget } from './battles.js';
import { boardsWidget } from './boards.js';
import { historyWidget } from './history.js';

const bump = (el) => restart(el, 'bump');

const LEAGUE_LABEL = { great: 'GREAT', ultra: 'ULTRA', master: 'MASTER' };
// Battle rating 0-1000 (500 = even): red -> amber -> green.
const ratingChip = (r) => { const c = $('span', 'rating', String(r)); c.style.background = `hsl(${Math.round(r / 1000 * 120)} 70% 38%)`; return c; };
const monIcon = (m) => {
  if (!m.id && !m.sprite) return $('span', 'abbr', m.name.slice(0, 3));
  const img = $('img', `icon${m.shadow ? ' shadow' : ''}`); img.src = m.sprite ?? `/sprite/${m.id}`; img.alt = m.name; return img;
};

const widgets = {
  elo: {
    mount(root) {
      const card = $('div', 'card elo');
      const top = $('div', 'elo-top');
      top.append($('div', 'label', 'ELO'), $('div', 'rank'));
      card.append(top, $('div', 'big value', '—'), $('div', 'delta'));
      root.append(card);
      return card;
    },
    update(card, { state }) {
      if (!state) return;
      const v = card.querySelector('.value'), d = card.querySelector('.delta');
      const text = state.elo.current ?? '—';
      if (v.textContent !== String(text)) { v.textContent = text; bump(v); }
      const { rank } = state.elo, title = card.querySelector('.rank');
      title.textContent = rank ? `★ ${rank.name}` : '';
      const level = rank?.rating ?? -1;
      if (card._level !== undefined && level > card._level) restart(card, 'rank-up'); // not on page load, or on the way down
      card._level = level;
      const delta = state.elo.delta;
      d.textContent = delta == null ? '' : `${delta >= 0 ? '+' : ''}${delta} today`;
      d.className = `delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`;
    },
  },

  record: {
    mount(root) {
      const card = $('div', 'card record');
      card.append($('div', 'label', 'SET'), $('div', 'big score', '0 - 0'), $('div', 'pips'), $('div', 'sets'));
      root.append(card);
      return card;
    },
    update(card, { state }) {
      if (!state) return;
      const { wins, losses, history } = state.record;
      const s = card.querySelector('.score');
      const text = `${wins} - ${losses}`;
      if (s.textContent !== text) { s.textContent = text; bump(s); }
      const pips = card.querySelector('.pips');
      pips.replaceChildren(...Array.from({ length: 5 }, (_, i) => $('i', i < wins ? 'w' : i < wins + losses ? 'l' : '')));
      const since = state.session.active ? state.session.startedAt : 0;
      const sets = history.filter((h) => h.endedAt >= since);
      const won = sets.filter((h) => h.wins > h.losses).length;
      card.querySelector('.sets').textContent = sets.length ? `Sets ${won}-${sets.length - won}` : '';
    },
  },

  // Your own team only (3 or 6). Alone it fits the OBS source; in the scene it keeps the column width.
  team: {
    mount(root) {
      const card = $('div', 'card team');
      card.append($('div', 'mons'));
      card.hidden = true;
      root.append(card);
      return card;
    },
    update(card, { state }) {
      if (!state) return;
      const mons = state.team.view, grid = card.firstChild;
      const key = `${state.mode}|${state.teamHash}`;
      card.hidden = !mons.length;
      if (!mons.length) { card.dataset.key = key; return grid.replaceChildren(); }
      if (card.dataset.key !== key) {
        card.dataset.key = key;
        grid.replaceChildren(...mons.map(monTile));
        restart(grid, 'pop');
      }
      const inScene = document.body.classList.contains('scene');
      layoutMons(grid, mons.length, inScene
        ? { w: 396, h: 9999, cols: Math.min(3, mons.length), max: 94 }
        : { w: innerWidth - 44, h: innerHeight - 44 }); // 10px page + 12px card padding on each side
    },
  },

  battles: battlesWidget,

  boards: boardsWidget,

  history: historyWidget,

  analysis: {
    mount(root) {
      const card = $('div', 'card analysis');
      card.append($('div', 'label', 'TEAM WEAK TO'), $('div', 'chips'), $('div', 'sim'), $('div', 'threats'), $('table', 'matrix'), $('div', 'notes'));
      root.append(card);
      return card;
    },
    update(card, { state, analysis }) {
      if (!state) return;
      const league = state.league ?? 'great';
      const ext = analysis && analysis.teamHash === state.teamHash && (analysis.league ?? league) === league ? analysis : null;
      const list = ext?.weaknesses ?? state.weaknesses;
      card.hidden = !state.team.view.length;
      card.querySelector('.label').textContent = `${LEAGUE_LABEL[league] ?? league.toUpperCase()} · TEAM WEAK TO`;
      card.querySelector('.chips').replaceChildren(...(list.length ? list.map((w) => typeChip(w.type)) : [$('span', 'muted', 'No shared weaknesses')]));
      card.querySelector('.sim').textContent = ext?.winRate != null ? `Sim win rate ${Math.round(ext.winRate * 100)}%` : '';
      const mx = ext?.matrix;
      const threats = mx ? [] : ext?.threats ?? []; // the table names the same Pokémon
      card.querySelector('.threats').replaceChildren(...(threats.length || mx ? [$('div', 'label', mx ? 'TOP THREATS · 1 SHIELD EACH' : 'TOP THREATS')] : []), ...threats.slice(0, 5).map((t) => {
        const row = $('div', 'threat');
        row.append(monIcon(t), $('span', 'name', (t.shadow ? 'Shadow ' : '') + t.name));
        if (t.beatShare != null) row.append($('span', 'stat', `beats ${Math.round(t.beatShare * 100)}%`));
        else if (t.rating != null) row.append(ratingChip(t.rating));
        return row;
      }));
      const table = card.querySelector('.matrix');
      table.hidden = !mx;
      if (mx) {
        const head = $('tr');
        head.append($('th'), ...state.team.view.map((me) => { const th = $('th'); th.append(monIcon(me)); return th; }));
        table.replaceChildren(head, ...mx.foes.slice(0, 5).map((f, j) => {
          const tr = $('tr'), th = $('th', 'foe');
          th.append(monIcon(f), $('span', 'name', (f.shadow ? 'Shadow ' : '') + f.name));
          tr.append(th, ...mx.ratings.map((row) => { const td = $('td'); td.append(ratingChip(row[j][1])); return td; }));
          return tr;
        }));
      } else table.replaceChildren();
      card.querySelector('.notes').textContent = ext?.notes ?? '';
    },
  },

  spotify: {
    mount(root) {
      const card = $('div', 'card spotify');
      const art = $('img', 'art'); art.alt = '';
      const meta = $('div', 'meta');
      meta.append($('div', 'title'), $('div', 'artist'), $('div', 'bar'));
      meta.querySelector('.bar').append($('i'));
      card.append(art, meta);
      card.hidden = true;
      root.append(card);
      // Progress bar: animate only while playing and visible (OBS sources stay loaded for hours).
      const bar = card.querySelector('.bar i');
      const pctOf = (sp) => Math.min(100, ((sp.track.progressMs + (sp.status === 'playing' ? Date.now() - sp.at : 0)) / sp.track.durationMs) * 100);
      const tick = () => {
        const sp = card._sp;
        if (!sp?.track || card.hidden) { card._raf = null; return; }
        bar.style.width = `${pctOf(sp).toFixed(1)}%`;
        card._raf = sp.status === 'playing' ? requestAnimationFrame(tick) : null;
      };
      card._kick = () => { if (!card._raf) card._raf = requestAnimationFrame(tick); };
      return card;
    },
    update(card, { spotify }) {
      if (!spotify) return;
      card._sp = spotify;
      const show = (spotify.status === 'playing' || spotify.status === 'paused') && spotify.track;
      card.hidden = !show;
      if (!show) return;
      card._kick();
      card.classList.toggle('paused', spotify.status === 'paused');
      const t = spotify.track;
      if (card.querySelector('.title').textContent !== t.title) bump(card);
      card.querySelector('.title').textContent = t.title;
      card.querySelector('.artist').textContent = t.artists;
      const art = card.querySelector('.art');
      if (t.art && art.src !== t.art) art.src = t.art;
      art.hidden = !t.art;
    },
  },

  background: {
    mount(root) { const bg = $('div', 'bg'); bg.append($('i', 'b1'), $('i', 'b2')); root.append(bg); return bg; },
    update() {},
  },
};

const DEMO = {
  state: {
    elo: { current: 2614, delta: 37, rank: { name: 'Veteran', rating: 2500 } },
    session: { active: true, startedAt: 0 },
    record: { wins: 3, losses: 1, history: [{ wins: 4, losses: 1, endedAt: 1 }, { wins: 2, losses: 3, endedAt: 2 }] },
    teamHash: 'demo',
    team: { view: [
      { id: 10180, name: 'Galarian Stunfisk', types: ['ground', 'steel'], shadow: false, sprite: '/sprite/10180' },
      { id: 184, name: 'Azumarill', types: ['water', 'fairy'], shadow: false, sprite: '/sprite/184' },
      { id: 308, name: 'Medicham', types: ['fighting', 'psychic'], shadow: true, sprite: '/sprite/308' },
    ] },
    theme: { vars: { '--accent': TYPE_COLORS.water, '--accent-2': TYPE_COLORS.steel } },
    weaknesses: [{ type: 'ground' }],
    league: 'great',
    mode: 'gbl',
    foesView: [],
  },
  spotify: { status: 'playing', at: Date.now(), track: { title: 'Victory Road (Lo-fi)', artists: 'Stream Beats', progressMs: 42000, durationMs: 180000, art: null } },
  battles: { battles: [] },
  analysis: {
    teamHash: 'demo', league: 'great', source: 'paragon2', notes: 'Lead Stunfisk; save Medicham for Azumarill.', winRate: 0.58,
    weaknesses: [{ type: 'fighting', severity: 2 }, { type: 'ground', severity: 1 }],
    threats: [
      { name: 'Lickitung', id: 108, shadow: false, beatShare: 0.47 },
      { name: 'Swampert', id: 260, shadow: true, beatShare: 0.41 },
      { name: 'Registeel', id: 379, shadow: false, beatShare: 0.33 },
    ],
    matrix: {
      foes: [{ name: 'Lickitung', id: 108, shadow: false }, { name: 'Swampert', id: 260, shadow: true }, { name: 'Registeel', id: 379, shadow: false }, { name: 'Bastiodon', id: 411, shadow: false }],
      ratings: [
        [[402, 455, 520], [318, 362, 430], [612, 655, 701], [702, 744, 760]],
        [[486, 512, 540], [356, 402, 470], [441, 478, 530], [598, 611, 640]],
        [[655, 700, 732], [544, 590, 612], [612, 640, 690], [720, 760, 802]],
      ],
    },
  },
};

// ?demo=100 fills the battle log with 100 teams; ?demo=1&format=show6 shows a 6 + 6 match.
const DEMO_POOL = [[10180, 'Galarian Stunfisk', 'ground steel'], [184, 'Azumarill', 'water fairy'], [308, 'Medicham', 'fighting psychic'], [108, 'Lickitung', 'normal'], [260, 'Swampert', 'water ground'], [379, 'Registeel', 'steel'], [411, 'Bastiodon', 'rock steel'], [227, 'Skarmory', 'steel flying'], [195, 'Quagsire', 'water ground'], [3, 'Venusaur', 'grass poison'], [130, 'Gyarados', 'water flying'], [94, 'Gengar', 'ghost poison']];
function demoData(count, format) {
  const mon = (i) => { const [id, name, types] = DEMO_POOL[i % DEMO_POOL.length]; return { id, name, types: types.split(' '), shadow: i % 5 === 4 }; };
  const three = (i) => [mon(i), mon(i * 5 + 1), mon(i * 7 + 2)];
  const d = { ...DEMO, state: { ...DEMO.state }, battles: { battles: Array.from({ length: Math.min(count, 1000) }, (_, i) => ({ id: i + 1, result: i % 3 ? 'W' : 'L', foes: three(i) })) } };
  const entry = (i) => ({ ...(count > 6 ? { id: i + 1, name: `Pokémon ${i + 1}`, shadow: false } : mon(i)), by: ['mika', '', 'jo'][i % 3] });
  const fill = (from) => Array.from({ length: count > 1 ? Math.min(count, 100) : 3 }, (_, i) => entry(from + i));
  d.boards = { boards: [{ id: 1, name: 'BANS', on: true, entries: fill(0) }, { id: 2, name: 'Viewer picks', on: true, entries: fill(5) }] };
  const now = Date.now();
  d.history = { rows: Array.from({ length: count > 1 ? Math.min(count, 40) : 8 }, (_, i) => ({ id: i, at: now - i * 300000, league: 'great', result: i % 3 ? 'W' : 'L', elo: 2614, team: three(0), foes: three(i + 1) })) };
  if (format === 'show6') {
    const six = (from) => Array.from({ length: 6 }, (_, i) => mon(from + i));
    d.analysis = null; // paragon2 covers teams of 3 only
    Object.assign(d.state, { mode: 'show6', team: { view: six(0) }, foesView: six(6) });
  }
  return d;
}

// Live updates over one connection shared by all overlays (live.js), or our own if that is unavailable.
// Reconnects by itself; the last frame stays on screen meanwhile.
function subscribe(topics, onData) {
  const direct = () => {
    const es = new EventSource('/events');
    for (const t of topics) es.addEventListener(t, (e) => onData(t, e.data));
  };
  if (!globalThis.SharedWorker) return direct();
  try {
    const worker = new SharedWorker('/shared/live.js?v=3');
    worker.onerror = direct;
    worker.port.onmessage = (e) => onData(...e.data);
    addEventListener('pagehide', () => worker.port.postMessage('bye'));
  } catch { direct(); }
}

export function boot(names) {
  const params = new URLSearchParams(location.search);
  const root = document.getElementById('root');
  const mounted = names.map((n) => [widgets[n], widgets[n].mount(root)]);
  const data = { state: null, battles: null, boards: null, history: null, spotify: null, analysis: null };
  const render = () => {
    if (data.state?.theme && params.get('theme') !== '0') {
      for (const [k, v] of Object.entries(data.state.theme.vars)) document.documentElement.style.setProperty(k, v);
    }
    for (const [w, el] of mounted) w.update(el, data);
  };
  addEventListener('resize', render);
  const demo = parseInt(params.get('demo'), 10);
  if (demo > 0) { Object.assign(data, demoData(demo, params.get('format'))); return render(); }
  subscribe(Object.keys(data), (topic, json) => { data[topic] = JSON.parse(json); render(); });
}
