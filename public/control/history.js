// Battle spreadsheet page: a filtered, live view of every logged battle.
import { op, toast } from '/control/api.js';
import { makeSearch, el } from '/control/picker.js';
import { searchDex } from '/shared/search.js';
import { sprite, reconcile } from '/shared/mons.js';
import { LEAGUE, shortDate, isThisYear } from '/shared/history.js';

const $ = (id) => document.getElementById(id);
const PAGE = 50, ANIMATED_ROWS = 10;
let limit = PAGE, mon = null, latest = 0;

const query = (extra = {}) => new URLSearchParams(Object.entries({ league: $('league').value, result: $('result').value, mon: mon?.i, ...extra }).filter(([, v]) => v)).toString();

async function load() {
  const turn = ++latest;
  $('download').href = `/api/history.csv?${query()}`;
  let data;
  try { data = await (await fetch(`/api/history?${query({ limit })}`)).json(); } catch { return toast('Could not load battles'); }
  if (turn === latest) draw(data); // ignore replies to older filters
}

function side(members, anim) {
  return el('td', {}, ...members.map((m) => {
    const img = sprite(m, { anim });
    img.title = img.alt = (m.shadow ? 'Shadow ' : '') + m.name;
    img.loading = 'lazy';
    return img;
  }));
}

function draw({ total, wins, losses, rows }) {
  const filtered = query() !== '';
  $('totals').textContent = total ? `${wins} won, ${losses} lost (${Math.round((wins / total) * 100)}% wins)` : filtered ? 'No battles match these filters.' : 'Battles appear here when you press Win or Loss.';
  reconcile($('rows'), rows.map((r, i) => ({ ...r, anim: i < ANIMATED_ROWS })), (r) => JSON.stringify(r), (r) => el('tr', {},
    el('td', { className: 'muted', textContent: r.n }),
    el('td', {}, shortDate(r.at, !isThisYear(r.at)), el('small', { className: 'meta muted', textContent: [LEAGUE[r.league], r.elo].filter(Boolean).join(' · ') })),
    el('td', { textContent: LEAGUE[r.league] ?? '' }),
    side(r.team, r.anim), side(r.foes, r.anim),
    el('td', {}, el('span', { className: `res${r.result === 'L' ? ' l' : ''}`, textContent: r.result === 'W' ? 'Win' : 'Loss' })),
    el('td', { textContent: r.elo ?? '' })));
  $('more').hidden = rows.length >= total;
  $('download').hidden = !total;
  $('deleteAll').hidden = !total || filtered;
}

const refilter = () => { limit = PAGE; load(); };
function setMon(p) { mon = p; $('monClear').hidden = !p; $('monClear').textContent = p ? `${p.d} ✕` : ''; refilter(); }
$('league').onchange = $('result').onchange = refilter;
$('monClear').onclick = () => setMon(null);
$('more').onclick = () => { limit += PAGE; load(); };
$('deleteAll').onclick = async () => {
  if (confirm('Delete every battle from the spreadsheet and the tracker? Undo in the control panel can bring them back.')) await op({ op: 'history.clear' });
};

const dex = await (await fetch('/shared/dex.json')).json();
makeSearch({ search: $('monSearch'), results: $('monResults'), find: (q) => searchDex(dex, q), pick: setMon });
const es = new EventSource('/events?role=control');
es.onopen = () => $('conn').classList.add('on');
es.onerror = () => $('conn').classList.remove('on');
es.addEventListener('history', load); // also fires on connect
