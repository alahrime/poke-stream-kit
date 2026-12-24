import { searchDex } from '/shared/search.js';
import { makePicker, makeSearch, el } from '/control/picker.js';

const $ = (id) => document.getElementById(id);

let state = null;
let dex = [];
let dexById = new Map();

// ---- API ----
const tokenKey = 'psk-token';
const getToken = () => { try { return localStorage.getItem(tokenKey) ?? ''; } catch { return ''; } };
async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-control-token': getToken() },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 401) {
    const t = prompt('Control token (from data/config.local.json):');
    if (t) { try { localStorage.setItem(tokenKey, t); } catch {} return api(path, body); }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { toast(json.error ?? `Error ${res.status}`); throw new Error(json.error); }
  return json;
}
// One at a time, in order: on a slow connection Win must not overtake the Pokémon picked just before it.
let queue = Promise.resolve();
const op = (o) => (queue = queue.then(() => api('/api/op', o)).catch(() => null)); // null = refused (already shown as a toast)

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---- Render ----
function render() {
  if (!state) return;
  const { record, elo, session } = state;
  $('score').textContent = `${record.wins} - ${record.losses}`;
  const full = record.wins + record.losses >= 5;
  $('win').disabled = $('loss').disabled = full;
  $('endSet').classList.toggle('primary', full);
  $('history').replaceChildren(...record.history.slice(-6).reverse().map((h) =>
    el('li', { className: h.wins > h.losses ? 'w' : 'l', textContent: `${h.wins} - ${h.losses}` })));

  $('eloNow').textContent = elo.current ?? '—';
  $('eloBest').textContent = elo.best == null ? 'Your rank title appears once you enter a rating.' : `Season best ${elo.best}: ${elo.rank ? `${elo.rank.name} title` : 'no title yet'}`;
  $('bestEdit').hidden = $('seasonNew').hidden = elo.best == null;
  $('eloDelta').textContent = elo.delta == null ? '' : `${elo.delta >= 0 ? '+' : ''}${elo.delta} this stream`;
  $('eloDelta').className = `delta ${elo.delta > 0 ? 'up' : elo.delta < 0 ? 'down' : ''}`;
  $('session').textContent = session.active ? 'End stream' : 'Start stream';
  $('session').classList.toggle('live', session.active);

  if (document.activeElement !== $('league')) $('league').value = state.league ?? 'great';
  if (presetMode !== state.mode) renderPresets();
  renderTeams();
}

// ---- Your team, opponent, battle log ----
const SIZE = { gbl: 3, show6: 6 };
const plain = (members) => members.map(({ id, shadow }) => ({ id, shadow }));
const known = (members) => members.map((m) => { const p = dexById.get(m.id); return { ...m, name: p?.d ?? `#${m.id}`, types: p?.t ?? [] }; });
const setTeam = (members, name = '') => op({ op: 'team.set', members, name });

let battles = [], editing = null, logLimit = 20; // editing: id of the battle open in the opponent panel
const editedBattle = () => battles.find((b) => b.id === editing);
const numberOf = (b) => battles.indexOf(b) + 1; // position in the log; ids skip after an undo

const picker = (ids, get, set) => makePicker({
  slots: $(ids[0]), search: $(ids[1]), results: $(ids[2]), size: () => SIZE[state.mode], get, set,
  find: (q) => searchDex(dex, q),
});
const teamPicker = picker(['slots', 'search', 'results'], () => state.team.view, (m) => setTeam(m));
const foePicker = picker(['foeSlots', 'foeSearch', 'foeResults'],
  () => (editing == null ? state.foesView : known(editedBattle()?.foes ?? [])),
  (m) => op(editing == null ? { op: 'foes.set', members: m } : { op: 'battle.update', id: editing, foes: m }));

function edit(id) {
  editing = id;
  foePicker.reset();
  renderTeams(); renderLog();
  if (id != null) $('p-foes').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renderTeams() {
  if (!state) return;
  const show6 = state.mode === 'show6';
  if (editing != null && (show6 || !editedBattle())) { editing = null; foePicker.reset(); } // removed, undone or format changed
  for (const b of [$('modeGbl'), $('modeShow6')]) { const on = b.dataset.mode === state.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  teamPicker.render(); foePicker.render();
  const b = editedBattle();
  $('foesTitle').textContent = b ? `Editing battle ${numberOf(b)}` : 'Opponent';
  $('foesHint').textContent = b ? 'Changes here update the log only, not the score.'
    : show6 ? 'Stays on screen until you press New match.' : 'Add who you face, then press Win or Loss to log the battle.';
  $('p-foes').classList.toggle('editing', !!b);
  $('editRow').hidden = !b;
  $('matchRow').hidden = !show6;
  $('p-log').hidden = show6;
  if (b) $('editResult').textContent = b.result === 'W' ? 'Win: change to Loss' : 'Loss: change to Win';
}

function renderLog() {
  const newest = battles.slice(-logLimit).reverse();
  $('logCount').textContent = battles.length ? `${battles.length} battle${battles.length === 1 ? '' : 's'}` : '';
  $('log').replaceChildren(...(newest.length ? newest.map((b) => {
    const row = el('li', { className: `${b.result === 'W' ? 'w' : 'l'}${b.id === editing ? ' selected' : ''}` });
    const names = b.foes.map((m) => (m.shadow ? 'Shadow ' : '') + m.name).join(', ');
    const btn = el('button', { className: 'ghost', title: names, ariaLabel: `Edit battle ${numberOf(b)}, ${b.result === 'W' ? 'win' : 'loss'}${names ? ` against ${names}` : ''}` },
      el('b', { textContent: b.result }), el('span', { className: 'num', textContent: numberOf(b) }),
      ...(b.foes.length ? b.foes.map((m) => el('img', { src: `/sprite/${m.id}`, alt: '', width: 36, height: 36, className: m.shadow ? 'shadow' : '' })) : [el('span', { className: 'muted', textContent: 'Add Pokémon' })]));
    btn.onclick = () => edit(b.id === editing ? null : b.id);
    row.append(btn);
    return row;
  }) : [el('li', { className: 'muted', textContent: 'Battles appear here when you press Win or Loss.' })]));
  $('logMore').hidden = battles.length <= logLimit;
  $('logClear').hidden = !battles.length;
}

for (const id of ['modeGbl', 'modeShow6']) $(id).onclick = (e) => op({ op: 'mode.set', mode: e.currentTarget.dataset.mode });
$('newMatch').onclick = () => op({ op: 'foes.set', members: [] });
$('editDone').onclick = () => edit(null);
$('editResult').onclick = () => { const b = editedBattle(); if (b) op({ op: 'battle.update', id: b.id, result: b.result === 'W' ? 'L' : 'W' }); };
$('editRemove').onclick = () => op({ op: 'battle.remove', id: editing });
$('logMore').onclick = () => { logLimit += 100; renderLog(); };
$('logClear').onclick = () => { if (confirm(`Clear all ${battles.length} logged battles?`)) op({ op: 'battles.clear' }); };

// ---- Boards ----
let boards = null, boardId = null, newBoardId = null;
const board = () => boards?.find((b) => b.id === boardId);
function renderBoards() {
  if (boards.some((b) => b.id === newBoardId)) { boardId = newBoardId; newBoardId = null; }
  if (!board()) {
    if (boardId != null) { boardSearch.clear(); $('boardBy').value = ''; toast('That board was deleted'); } // never move a half-typed pick to another board
    boardId = boards.at(-1)?.id ?? null;
  }
  const b = board();
  $('boardTabs').replaceChildren(...boards.map((x) => {
    const tab = el('button', { className: `mini${x === b ? ' on' : ''}`, textContent: x.on ? x.name : `${x.name} (off)` });
    tab.setAttribute('aria-pressed', x === b);
    tab.onclick = () => { boardId = x.id; renderBoards(); };
    return tab;
  }));
  $('boardEdit').hidden = !b;
  if (!b) return;
  $('boardOn').textContent = b.on ? 'Showing: turn off' : 'Hidden: turn on';
  $('boardOn').classList.toggle('primary', b.on);
  $('boardClear').hidden = !b.entries.length;
  $('boardEntries').replaceChildren(...(b.entries.length ? b.entries.map((e) => {
    const ref = { id: b.id, mon: e.id, shadow: e.shadow };
    const shadow = el('button', { className: `mini${e.shadow ? ' on' : ''}`, textContent: 'Shadow', title: 'Toggle shadow' });
    shadow.onclick = () => op({ op: 'board.shadow', ...ref });
    const rm = el('button', { className: 'mini ghost', textContent: '✕', title: 'Remove', ariaLabel: `Remove ${e.name}` });
    rm.onclick = () => op({ op: 'board.drop', ...ref });
    return el('li', {}, el('img', { src: `/sprite/${e.id}`, alt: '', width: 36, height: 36 }),
      el('span', { className: 'who' }, el('b', { textContent: e.name }), el('small', { className: 'muted', textContent: e.by ? `by ${e.by}` : '' })), shadow, rm);
  }) : [el('li', { className: 'muted', textContent: 'Empty, so nothing shows in OBS yet.' })]));
}
const boardSearch = makeSearch({
  search: $('boardSearch'), results: $('boardResults'), find: (q) => searchDex(dex, q),
  async pick(p) {
    const by = $('boardBy').value;
    if (await op({ op: 'board.put', id: boardId, mon: p.i, by }) && $('boardBy').value === by) $('boardBy').value = '';
  },
});
$('boardForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('boardName').value.trim();
  if (!name) return toast('Give the board a name');
  const view = await op({ op: 'board.add', name });
  if (!view) return;
  $('boardName').value = '';
  newBoardId = view.nextBoardId - 1; // select it, whether or not it has arrived yet
  renderBoards();
};
$('boardOn').onclick = () => op({ op: 'board.update', id: boardId, on: !board().on });
$('boardRename').onclick = () => { const name = prompt('Board header:', board().name)?.trim(); if (name) op({ op: 'board.update', id: boardId, name }); };
$('boardCopy').onclick = () => copyUrl(`${overlayUrl('boards')}?id=${boardId}`);
$('boardClear').onclick = () => { if (confirm(`Remove every Pokémon from "${board().name}"?`)) op({ op: 'board.clear', id: boardId }); };
$('boardDelete').onclick = () => { if (confirm(`Delete the board "${board().name}"?`)) op({ op: 'board.remove', id: boardId }); };

// ---- Presets ----
let presets = [], allPresets = [], presetMode = null;
async function loadPresets(data) {
  allPresets = (data ?? await (await fetch('/api/teams')).json()).teams;
  renderPresets();
}
function renderPresets() {
  if (!state) return;
  presetMode = state.mode;
  presets = allPresets.filter((t) => (t.mode ?? 'gbl') === presetMode); // teams saved before formats are GBL
  const sel = $('presetSelect'), cur = sel.value;
  sel.replaceChildren(el('option', { value: '', textContent: 'Saved teams…' }),
    ...presets.map((t) => el('option', { value: t.name, textContent: `${t.name} — ${t.members.map((m) => dexById.get(m.id)?.d ?? m.id).join(', ')}` })));
  sel.value = presets.some((t) => t.name === cur) ? cur : '';
}
$('presetLoad').onclick = () => { const t = presets.find((x) => x.name === $('presetSelect').value); if (t) setTeam(t.members, t.name); };
$('presetSelect').onchange = () => $('presetLoad').click();
$('presetDelete').onclick = async () => {
  const name = $('presetSelect').value;
  if (name && confirm(`Delete saved team "${name}"?`)) loadPresets(await api('/api/teams/delete', { name, mode: state.mode }));
};
$('presetForm').onsubmit = async (e) => {
  e.preventDefault();
  const members = plain(state.team.view);
  if (!members.length) return toast('Pick some Pokémon first');
  const name = $('presetName').value.trim();
  await loadPresets(await api('/api/teams/save', { name, mode: state.mode, members }));
  $('presetSelect').value = name; $('presetName').value = ''; toast(`Saved "${name}"`);
};

// ---- Buttons & keys ----
// Pointer clicks (detail > 0) drop focus so a stray Space/Enter can't record a second result;
// keyboard activation (Tab + Enter, detail 0) keeps focus for accessibility.
const tap = (id, body) => { $(id).onclick = (e) => { if (e.detail > 0) e.currentTarget.blur(); op(body); }; };
for (const id of ['win', 'loss']) $(id).addEventListener('click', () => { if (editing != null) edit(null); }); // back to the live opponent
tap('win', { op: 'record.win' });
tap('loss', { op: 'record.loss' });
tap('endSet', { op: 'record.endSet' });
tap('undo', { op: 'undo' });
$('session').onclick = () => {
  if (state.session.active) { if (confirm('End stream session? (resets "today" ELO delta)')) op({ op: 'session.end' }); }
  else op({ op: 'session.start' });
};
$('league').onchange = (e) => op({ op: 'league.set', league: e.target.value });
$('bestEdit').onclick = () => {
  const v = prompt('Highest rating this season (sets your rank title):', state.elo.best)?.trim();
  if (v) op({ op: 'elo.best', value: Number(v) });
};
$('seasonNew').onclick = () => { if (confirm('Start a new season? This clears your rating and rank title.')) op({ op: 'season.new' }); };
$('eloForm').onsubmit = (e) => { e.preventDefault(); op({ op: 'elo.set', value: Number($('eloInput').value) }).then(() => { $('eloInput').value = ''; }); };
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); return $('undo').click(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'w') $('win').click(); else if (k === 'l') $('loss').click(); else if (k === 'e') $('endSet').click();
});

// ---- Spotify ----
const SPOTIFY_TEXT = {
  disabled: 'Not configured — add spotify.clientId to data/config.local.json (see docs/SETUP.md).',
  unauthed: 'Not connected. Click Connect (must be done on the streaming PC).',
  idle: 'Connected — nothing playing.', playing: 'Playing', paused: 'Paused', error: 'Connection problem — retrying…',
};
function renderSpotify(sp) {
  const s = SPOTIFY_TEXT[sp.status] ?? sp.status;
  $('spotifyStatus').textContent = sp.track ? `${s}: ${sp.track.title} — ${sp.track.artists}` : s;
  $('spotifyLogin').hidden = !['unauthed'].includes(sp.status);
  $('spotifyLogout').hidden = ['unauthed', 'disabled'].includes(sp.status);
}
$('spotifyLogout').onclick = () => api('/api/spotify/logout');

// ---- OBS sources ----
const overlayUrl = (name) => `${location.origin.replace('localhost', '127.0.0.1')}/overlay/${name}`;
const copyUrl = (url) => (navigator.clipboard ? navigator.clipboard.writeText(url).then(() => toast('Copied'), () => toast(url)) : toast(url));
const SOURCES = [['scene', 1920, 1080, 'All widgets, top-right'], ['background', 1920, 1080, 'Type-themed backdrop'], ['elo', 360, 140], ['record', 300, 160], ['team', 440, 200, 'Your 3 or 6; use 440×340 for Show 6'], ['battles', 640, 1080, 'Opponents, or both teams in Show 6'], ['boards', 640, 480, 'Bans, picks or any board you make'], ['analysis', 440, 420], ['spotify', 480, 110]];
$('sources').replaceChildren(...SOURCES.map(([n, w, h, note]) => {
  const copy = el('button', { className: 'mini', textContent: 'Copy' });
  copy.onclick = () => copyUrl(overlayUrl(n));
  return el('tr', {}, el('td', {}, el('a', { href: `/overlay/${n}?demo=${n === 'battles' ? 100 : 1}`, target: '_blank', textContent: n })), el('td', { textContent: `${w}×${h}` }), el('td', { className: 'muted', textContent: note ?? '' }), el('td', {}, copy));
}));

// ---- Boot ----
dex = await (await fetch('/shared/dex.json')).json();
dexById = new Map(dex.map((p) => [p.i, p]));
loadPresets();
const es = new EventSource('/events?role=control');
es.onopen = () => $('conn').classList.add('on');
es.onerror = () => $('conn').classList.remove('on');
es.addEventListener('state', (e) => { state = JSON.parse(e.data); render(); });
es.addEventListener('battles', (e) => { battles = JSON.parse(e.data).battles; renderTeams(); renderLog(); });
es.addEventListener('boards', (e) => { const first = !boards; boards = JSON.parse(e.data).boards; if (first && boards.length) $('boardName').value = ''; renderBoards(); });
es.addEventListener('spotify', (e) => renderSpotify(JSON.parse(e.data)));
