import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyOp, migrate, Store } from '../src/server/store.js';
import { buildView, rankList } from '../src/server/view.js';

const ctx = { hasPokemon: () => true, now: () => 1000 };
const run = (ops, s = initialState()) => ops.reduce((st, op) => applyOp(st, op, ctx), s);
const set = (value) => ({ op: 'elo.set', value });
const rank = (s, ranks) => buildView(s, new Map(), ranks).elo.rank?.name ?? null;

test('titles start exactly at their rating', () => {
  for (const [v, name] of [[0, null], [1999, null], [2000, 'Ace'], [2499, 'Ace'], [2500, 'Veteran'], [2750, 'Expert'], [2999, 'Expert'], [3000, 'Legend'], [9999, 'Legend']]) assert.equal(rank(run([set(v)])), name, String(v));
  assert.equal(rank(initialState()), null);
});

test('the title is kept when the rating drops', () => {
  const s = run([set(2750), set(2710)]);
  assert.deepEqual([s.elo.current, s.elo.best, rank(s)], [2710, 2750, 'Expert']);
});

test('season best can be corrected, but not below the current rating', () => {
  const s = run([set(9000), set(2710), { op: 'elo.best', value: 2760 }]);
  assert.equal(rank(s), 'Expert');
  for (const value of [2709, 10000, 'x', null, undefined]) assert.throws(() => applyOp(s, { op: 'elo.best', value }, ctx), { code: 'INVALID' });
});

test('new season clears rating and title; undo brings them back; "today" restarts', () => {
  const st = new Store({ state: run([set(2750), { op: 'session.start' }]), ctx });
  st.apply({ op: 'season.new' });
  assert.deepEqual([st.state.elo.current, st.state.elo.best, rank(st.state)], [null, null, null]);
  st.apply({ op: 'undo' });
  assert.equal(rank(st.state), 'Expert');
  st.apply({ op: 'season.new' }); st.apply(set(2050)); st.apply(set(2075));
  const v = buildView(st.state, new Map());
  assert.deepEqual([v.elo.delta, v.elo.rank.name], [25, 'Ace']);
});

test('older or damaged state files get a sensible season best', () => {
  assert.equal(migrate({ elo: { current: 2600 } }).elo.best, 2600);
  assert.equal(migrate({ elo: { current: 2600, best: 2500 } }).elo.best, 2600);
  assert.equal(migrate({ elo: { current: 2600, best: 'x' } }).elo.best, 2600);
  assert.equal(migrate({ elo: { current: 2600, best: 2800 } }).elo.best, 2800);
  assert.equal(migrate({}).elo.best, null);
});

test('ranks come from the settings, in any order; bad rows are skipped; [] turns titles off', () => {
  const custom = rankList([{ name: 'Top', rating: 2600 }, { name: ' Mid ', rating: 1000 }, { name: '', rating: 5 }, { name: 'No' }, null]);
  assert.deepEqual(custom, [{ name: 'Mid', rating: 1000 }, { name: 'Top', rating: 2600 }]);
  assert.equal(rank(run([set(1500)]), custom), 'Mid');
  assert.equal(rank(run([set(3000)]), rankList([])), null);
  assert.equal(rankList(undefined).length, 4);
});
