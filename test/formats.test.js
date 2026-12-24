import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyOp, migrate, Store } from '../src/server/store.js';
import { buildView, buildBattles } from '../src/server/view.js';

const ctx = { hasPokemon: (id) => id < 1000, now: () => 1000 };
const run = (ops, s = initialState()) => ops.reduce((st, op) => applyOp(st, op, ctx), s);
const mons = (...ids) => ids.map((id) => ({ id, shadow: false }));
const six = mons(1, 2, 3, 4, 5, 6);

test('mode.set: each format keeps its own team and opponent', () => {
  let s = run([{ op: 'team.set', members: mons(184), name: 'GL' }, { op: 'foes.set', members: mons(7) }, { op: 'mode.set', mode: 'show6' }]);
  assert.equal(s.mode, 'show6');
  assert.deepEqual([s.team.members, s.foes], [[], []]);
  s = run([{ op: 'team.set', members: six }, { op: 'mode.set', mode: 'gbl' }], s);
  assert.deepEqual(s.team, { name: 'GL', members: mons(184) });
  assert.deepEqual(s.foes, mons(7));
  s = run([{ op: 'mode.set', mode: 'gbl' }], s); // same format: no swap
  assert.deepEqual(s.team.members, mons(184));
  s = run([{ op: 'mode.set', mode: 'show6' }], s);
  assert.deepEqual(s.team.members, six);
  assert.throws(() => run([{ op: 'mode.set', mode: 'x' }]), { code: 'INVALID' });
});

test('team and opponent size limits follow the format', () => {
  for (const op of ['team.set', 'foes.set']) {
    assert.throws(() => run([{ op, members: mons(1, 2, 3, 4) }]), { code: 'INVALID' });
    assert.throws(() => run([{ op: 'mode.set', mode: 'show6' }, { op, members: [...six, ...mons(7)] }]), { code: 'INVALID' });
    run([{ op: 'mode.set', mode: 'show6' }, { op, members: six }]);
  }
});

test('win/loss in GBL logs the opponent and clears the slots in one step', () => {
  const s = run([{ op: 'foes.set', members: mons(7, 8, 9) }, { op: 'record.win' }, { op: 'record.loss' }]);
  assert.deepEqual(s.battles, [
    { id: 1, result: 'W', foes: mons(7, 8, 9), at: 1000, team: [], league: 'great', elo: null },
    { id: 2, result: 'L', foes: [], at: 1000, team: [], league: 'great', elo: null },
  ]);
  assert.deepEqual(s.foes, []);
  assert.deepEqual([s.record.wins, s.record.losses], [1, 1]);
});

test('win in Show 6 changes only the score', () => {
  const s = run([{ op: 'mode.set', mode: 'show6' }, { op: 'foes.set', members: six }, { op: 'record.win' }]);
  assert.equal(s.battles.length, 0);
  assert.deepEqual(s.foes, six);
  assert.equal(s.record.wins, 1);
});

test('full set refuses a win and leaves log and opponent untouched', () => {
  const st = new Store({ state: run([{ op: 'record.set', wins: 5, losses: 0 }, { op: 'foes.set', members: mons(7) }]), ctx });
  assert.throws(() => st.apply({ op: 'record.win' }), { code: 'SET_FULL' });
  assert.deepEqual(st.state.foes, mons(7));
  assert.equal(st.state.battles.length, 0);
});

test('undo reverses score, log entry and cleared slots together', () => {
  const st = new Store({ state: run([{ op: 'foes.set', members: mons(7) }]), ctx });
  st.apply({ op: 'record.win' });
  st.apply({ op: 'undo' });
  assert.deepEqual([st.state.record.wins, st.state.battles.length], [0, 0]);
  assert.deepEqual(st.state.foes, mons(7));
});

test('corrections change the log only', () => {
  const base = run([{ op: 'record.win' }, { op: 'record.win' }]);
  const s = run([{ op: 'battle.update', id: 1, foes: mons(9), result: 'L' }], base);
  assert.deepEqual([s.battles[0].result, s.battles[0].foes, s.record.wins], ['L', mons(9), 2]);
  assert.deepEqual(base.battles[0].foes, [], 'previous state is not mutated');
  assert.deepEqual(run([{ op: 'battle.remove', id: 1 }], s).battles.map((b) => b.id), [2]);
  assert.equal(buildBattles(run([{ op: 'battles.clear' }], s), new Map()).battles.length, 0);
  for (const bad of [{ op: 'battle.update', id: 99, foes: [] }, { op: 'battle.remove', id: 99 }, { op: 'battle.update', id: 1, result: 'X' }, { op: 'battle.update', id: 1, foes: mons(1, 2, 3, 4) }]) {
    assert.throws(() => run([bad], s), { code: 'INVALID' });
  }
});

test('ids stay unique after clearing; ending a set or stream keeps the log', () => {
  const s = run([{ op: 'record.win' }, { op: 'battles.clear' }, { op: 'record.win' }, { op: 'record.endSet' }, { op: 'session.end' }]);
  assert.deepEqual(buildBattles(s, new Map()).battles.map((b) => b.id), [2]);
});

test('unrelated ops keep the battles array identity (no re-broadcast)', () => {
  const s = run([{ op: 'record.win' }]);
  assert.equal(run([{ op: 'elo.set', value: 2000 }], s).battles, s.battles);
});

test('tracker shows the newest 1000', () => {
  const s = migrate({ battles: Array.from({ length: 1200 }, (_, i) => ({ id: i + 1, result: 'W', foes: [], at: 1 })) });
  assert.equal(buildBattles(s, new Map()).battles.length, 1000);
  const n = run([{ op: 'record.win' }], s);
  const shown = buildBattles(n, new Map()).battles;
  assert.deepEqual([shown.length, shown[0].id, shown.at(-1).id], [1000, 202, 1201]);
});

test('migrate: old files become GBL; new fields round-trip; garbage dropped', () => {
  const old = migrate({ version: 1, team: { name: 'a', members: mons(184) } });
  assert.deepEqual([old.mode, old.team.members, old.battles, old.foes], ['gbl', mons(184), [], []]);
  const s = run([{ op: 'record.win' }, { op: 'mode.set', mode: 'show6' }, { op: 'team.set', members: six }, { op: 'foes.set', members: six }]);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))), s);
  const g = migrate({ mode: 'zzz', bench: 5, foes: 'x', battles: [null, { id: 1 }, { id: 2, result: 'W', foes: 'x' }], nextBattleId: 'x' });
  assert.deepEqual([g.mode, g.foes, g.nextBattleId], ['gbl', [], 3]);
  assert.deepEqual(g.battles.map((b) => [b.id, b.foes]), [[2, []]]);
});

test('views: state view omits the log; battles view is compact', () => {
  const dex = new Map([[7, { i: 7, n: 'squirtle', d: 'Squirtle', s: 7, t: ['water'] }]]);
  const s = run([{ op: 'foes.set', members: mons(7) }, { op: 'record.win' }, { op: 'foes.set', members: mons(7) }]);
  const v = buildView(s, dex);
  assert.equal(v.battles, undefined); assert.equal(v.bench, undefined);
  assert.equal(v.foesView[0].name, 'Squirtle');
  assert.deepEqual(buildBattles(s, dex), { battles: [{ id: 1, n: 1, result: 'W', foes: [{ id: 7, name: 'Squirtle', shadow: false }] }] });
});

test('undo never frees a battle id for reuse, so an open editor cannot point at a different battle', () => {
  const st = new Store({ state: initialState(), ctx });
  st.apply({ op: 'record.win' });
  const first = st.state.battles[0].id;
  st.apply({ op: 'undo' });
  st.apply({ op: 'record.loss' });
  assert.notEqual(st.state.battles[0].id, first);
});
