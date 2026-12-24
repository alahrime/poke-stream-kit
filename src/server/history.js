// The battle spreadsheet: every logged battle, filtered, as rows or CSV.
import { enrich } from './view.js';

const LEAGUE = { great: 'Great', ultra: 'Ultra', master: 'Master' };
const PICTURES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/';

// Newest first. n is the battle's position in the whole list.
function select({ battles }, { league, result, mon } = {}) {
  const out = [];
  for (let i = battles.length - 1; i >= 0; i--) {
    const b = battles[i];
    if (league && b.league !== league) continue;
    if (result && b.result !== result) continue;
    if (mon && ![...b.team, ...b.foes].some((m) => m.id === mon)) continue;
    out.push({ ...b, n: i + 1 });
  }
  return out;
}

const slim = (members, dex) => enrich(members, dex).map(({ id, name, shadow }) => ({ id, name, shadow }));
// Forms the picture source doesn't have; the species picture stands in, as in the overlays.
const NO_PICTURE = /^(pikachu-(rock-star|belle|pop-star|phd|libre|cosplay)|(koraidon|miraidon)-.+)$/;
const pictureId = (id, dex) => { const p = dex.get(id); return p && NO_PICTURE.test(p.n) ? p.s : id; };

export function queryHistory(state, dex, { limit = 50, ...filter } = {}) {
  const all = select(state, filter);
  const wins = all.filter((b) => b.result === 'W').length;
  return { total: all.length, wins, losses: all.length - wins, rows: all.slice(0, limit).map((b) => ({ ...b, team: slim(b.team, dex), foes: slim(b.foes, dex) })) };
}

export function historyFilter(params) {
  const mon = Number(params.get('mon')), limit = Number(params.get('limit'));
  return {
    league: params.get('league') || undefined, result: params.get('result') || undefined,
    mon: Number.isInteger(mon) && mon > 0 ? mon : undefined,
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 10000) : 50,
  };
}

const quote = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const plain = (v) => quote(String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&")); // never read as a formula
const three = (list, fn) => [0, 1, 2].map((i) => (list[i] ? fn(list[i]) : quote('')));
const when = (at) => { if (at == null) return ''; const d = new Date(at), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function historyCsv(state, dex, filter) {
  const label = (m) => plain((m.shadow ? 'Shadow ' : '') + m.name);
  const picture = (m) => quote(`=IMAGE("${PICTURES}${pictureId(m.id, dex)}.png")`);
  const sides = (a, b) => [1, 2, 3].map((i) => `${a} ${i}`).concat([1, 2, 3].map((i) => `${b} ${i}`));
  const head = ['#', 'Date', 'League', 'Result', 'ELO', ...sides('My team', 'Opponent'), ...sides('My picture', 'Opponent picture')].map(quote);
  const lines = select(state, filter).map((b) => {
    const team = slim(b.team, dex), foes = slim(b.foes, dex);
    return [plain(b.n), plain(when(b.at)), plain(LEAGUE[b.league]), plain(b.result === 'W' ? 'Win' : 'Loss'), plain(b.elo), ...three(team, label), ...three(foes, label), ...three(team, picture), ...three(foes, picture)].join(',');
  });
  return `\uFEFF${[head.join(','), ...lines].join('\r\n')}\r\n`;
}
