import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyOp, migrate, Store } from '../src/server/store.js';
import { buildBattles } from '../src/server/view.js';
import { queryHistory, historyCsv } from '../src/server/history.js';
import { fitTable } from '../public/shared/fit.js';

const ctx = { hasPokemon: (id) => id < 1000, now: () => Date.UTC(2026, 11, 24, 12) };
const run = (ops, s = initialState()) => ops.reduce((st, op) => applyOp(st, op, ctx), s);
const m = (...ids) => ids.map((id) => ({ id, shadow: id === 260 }));
const dex = new Map([[184, { d: 'Azumarill', t: [] }], [260, { d: 'Swampert', t: [] }], [94, { d: 'Gengar', t: [] }]]);
const team = { op: 'team.set', members: m(184) }, foe = { op: 'foes.set', members: m(260, 94) }, win = { op: 'record.win' }, loss = { op: 'record.loss' };
const sample = () => run([win, { op: 'elo.set', value: 2614 }, team, foe, win, { op: 'league.set', league: 'ultra' }, loss]);

test('each battle records my team, league and rating as they were', () => {
  const [a, b, c] = run([{ op: 'elo.set', value: 2700 }, { op: 'team.set', members: m(94) }], sample()).battles;
  assert.deepEqual([a.team, a.league, a.elo], [[], 'great', null]);
  assert.deepEqual([b.team, b.foes, b.league, b.elo], [m(184), m(260, 94), 'great', 2614]);
  assert.deepEqual([c.league, c.result, c.foes], ['ultra', 'L', []]);
});

test('Clear log empties the tracker and keeps the spreadsheet; undo restores the tracker', () => {
  const st = new Store({ state: sample(), ctx });
  st.apply({ op: 'battles.clear' });
  assert.equal(buildBattles(st.state, dex).battles.length, 0);
  assert.equal(queryHistory(st.state, dex).total, 3);
  st.apply(win);
  assert.deepEqual(buildBattles(st.state, dex).battles.map((b) => b.n), [4]);
  st.apply({ op: 'undo' }); st.apply({ op: 'undo' });
  assert.equal(buildBattles(st.state, dex).battles.length, 3);
  st.apply({ op: 'history.clear' });
  assert.equal(queryHistory(st.state, dex).total, 0);
  st.apply({ op: 'undo' });
  assert.equal(queryHistory(st.state, dex).total, 3);
});

test('corrections and removals show in the spreadsheet', () => {
  const s = run([{ op: 'battle.update', id: 3, foes: m(94), result: 'W' }, { op: 'battle.remove', id: 1 }], sample());
  const q = queryHistory(s, dex);
  assert.deepEqual([q.total, q.wins, q.losses, q.rows[0].foes[0].name, q.rows[0].n], [2, 2, 0, 'Gengar', 2]);
  assert.deepEqual(q.rows[1].team[0].name, 'Azumarill'); // fields the correction did not touch are kept
});

test('older saves load with blanks, and a cleared tracker stays cleared after a restart', () => {
  const old = migrate({ battles: [{ id: 5, result: 'W', foes: m(94), at: 1 }], nextBattleId: 6 });
  assert.deepEqual(old.battles[0], { id: 5, result: 'W', foes: m(94), at: 1, team: [], league: null, elo: null });
  assert.equal(buildBattles(old, dex).battles.length, 1);
  const s = run([{ op: 'battles.clear' }], sample());
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))), s);
  assert.equal(buildBattles(migrate({ ...s, logStart: 'x' }), dex).battles.length, 3);
});

test('keeps the newest 10,000; the tracker message carries at most 1,000', () => {
  const battles = Array.from({ length: 10005 }, (_, i) => ({ id: i + 1, result: 'W', foes: [], at: i }));
  const s = run([win], migrate({ battles }));
  assert.equal(s.battles.length, 10000);
  assert.equal(s.battles.at(-1).id, 10006);
  assert.equal(buildBattles(s, dex).battles.length, 1000);
});

test('filters combine, count wins and losses, and page newest first', () => {
  const s = sample(), q = (f) => queryHistory(s, dex, f);
  assert.deepEqual(q({}).rows.map((r) => r.n), [3, 2, 1]);
  assert.deepEqual(q({ limit: 1 }).rows.map((r) => r.n), [3]);
  assert.deepEqual([q({ limit: 1 }).total, q({ limit: 1 }).wins, q({ limit: 1 }).losses], [3, 2, 1]);
  assert.deepEqual(q({ league: 'ultra' }).rows.map((r) => r.n), [3]);
  assert.deepEqual(q({ result: 'W', mon: 184 }).rows.map((r) => r.n), [2]);
  assert.deepEqual(q({ mon: 94 }).rows.map((r) => r.n), [2]);
  assert.equal(q({ mon: 94, result: 'L' }).total, 0);
});

test('CSV: one line per battle, names quoted, only picture cells are formulas', () => {
  const evil = new Map([...dex, [94, { d: '=HYPERLINK("x")', t: [] }]]);
  const csv = historyCsv(sample(), evil), lines = csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.equal(lines.length, 4);
  assert.match(lines[2], /"Azumarill","","","Shadow Swampert","'=HYPERLINK\(""x""\)",""/);
  assert.match(lines[2], /"=IMAGE\(""https:\/\/raw\.githubusercontent\.com\/[^"]+\/184\.png""\)"/);
  const width = (l) => l.match(/"(?:[^"]|"")*"/g).length;
  assert.ok(lines.every((l) => width(l) === width(lines[0])));
  assert.equal(historyCsv(sample(), dex, { result: 'L' }).trimEnd().split('\r\n').length, 2);
});

test('fitTable: rows and columns stay inside the source', () => {
  for (const [w, h] of [[300, 200], [440, 420], [640, 1080], [960, 540], [1920, 200], [1920, 1080]]) for (const n of [1, 3, 10, 40]) {
    const f = fitTable({ n, w, h }), at = `${n} in ${w}x${h}: ${JSON.stringify(f)}`;
    assert.ok(f.rows >= 1 && f.rows <= n && f.size >= 24, at);
    assert.ok(f.width <= w && f.height <= h, at);
  }
  assert.deepEqual(fitTable({ n: 10, w: 960, h: 540 }).cols, ['elo', 'league', 'date']);
  assert.deepEqual(fitTable({ n: 3, w: 300, h: 200 }).cols, []);
});

test('fitTable: columns depend on the width only, so none appear or vanish as battles are added', () => {
  for (const [w, h] of [[420, 400], [620, 1060], [940, 520], [1900, 180]]) {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => fitTable({ n: i + 1, w, h }).cols.join()));
    assert.equal(seen.size, 1, `${w}x${h}: ${[...seen].join(' | ')}`);
  }
  assert.deepEqual(fitTable({ n: 1, w: 620, h: 1060 }).cols, ['elo', 'league', 'date']);
});

test('CSV uses the species picture for forms that have none of their own', () => {
  const forms = new Map([[184, { d: 'Azumarill', s: 184, t: [] }], [500, { d: 'Pikachu Rock Star', n: 'pikachu-rock-star', s: 25, t: [] }], [501, { d: 'Koraidon', n: 'koraidon-limited-build', s: 1007, t: [] }]]);
  const s = run([{ op: 'foes.set', members: m(184, 500, 501) }, win]);
  const csv = historyCsv(s, forms);
  for (const id of [184, 25, 1007]) assert.ok(csv.includes(`/home/${id}.png`), String(id));
  assert.ok(!csv.includes('/home/500.png') && !csv.includes('/home/501.png'));
});
