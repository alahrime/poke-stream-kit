// Battle spreadsheet for OBS: the newest battles, both teams, as many whole rows as fit.
import { fitTable } from './fit.js';
import { $, sprite, px, reconcile } from './mons.js';

export const LEAGUE = { great: 'Great', ultra: 'Ultra', master: 'Master' };
export const shortDate = (at, year = false) => (at == null ? '' : new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(year && { year: 'numeric' }) }));
export const isThisYear = (at) => new Date(at).getFullYear() === new Date().getFullYear();
const TITLES = { date: 'Date', league: 'League', team: 'My team', foes: 'Opponent', result: '', elo: 'ELO' };
const ANIMATE_UP_TO = 60; // ten full rows

export const historyWidget = {
  mount(root) {
    const el = $('div', 'card history');
    el.append($('div', 'hrow head'), $('div', 'hrows'));
    el.hidden = true;
    root.append(el);
    return el;
  },
  update(el, { history }) {
    if (!history) return;
    el.hidden = !history.rows.length;
    if (el.hidden) return;
    const w = innerWidth - 20, h = innerHeight - 20;
    const key = JSON.stringify([history.rows, w, h]);
    if (el._key === key) return;
    el._key = key;
    const f = fitTable({ n: history.rows.length, w, h });
    const cols = ['date', 'league', 'team', 'foes', 'result', 'elo'].filter((c) => TITLES[c] === '' || c === 'team' || c === 'foes' || f.cols.includes(c));
    const rows = history.rows.slice(0, f.rows);
    const anim = rows.reduce((n, r) => n + r.team.length + r.foes.length, 0) <= ANIMATE_UP_TO;
    el.style.setProperty('--s', px(f.size));
    el.style.setProperty('--cols', cols.map((c) => px(f.widths[c])).join(' '));
    el.firstChild.replaceChildren(...cols.map((c) => $('span', '', TITLES[c])));
    const cell = { date: (r) => shortDate(r.at), league: (r) => LEAGUE[r.league] ?? '', elo: (r) => r.elo ?? '' };
    reconcile(el.lastChild, rows, (r) => JSON.stringify([anim, cols, r.id, r.result, r.team, r.foes]), (r) => {
      const row = $('div', `hrow ${r.result === 'W' ? 'win' : 'loss'}`);
      row.append(...cols.map((c) => {
        if (c === 'result') return $('span', 'res', r.result);
        if (c !== 'team' && c !== 'foes') return $('span', '', cell[c](r));
        const side = $('span', 'side'); side.append(...r[c].map((m) => sprite(m, { anim }))); return side;
      }));
      return row;
    });
  },
};
