import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, applyOp, migrate, Store } from '../src/server/store.js';
import { buildView, buildBoards } from '../src/server/view.js';
import { fitBoards, BOARD, GAP } from '../public/shared/fit.js';

const ctx = { hasPokemon: (id) => id < 1000, now: () => 1000 };
const run = (ops, s = initialState()) => ops.reduce((st, op) => applyOp(st, op, ctx), s);
const bans = { op: 'board.add', name: ' BANS ' };
const put = (id, mon, shadow, by) => ({ op: 'board.put', id, mon, shadow, by });
const bad = (op, s) => assert.throws(() => applyOp(s ?? run([bans]), op, ctx), { code: 'INVALID' });

test('a board has a header, holds Pokémon until removed, and can be switched off', () => {
  const s = run([bans, put(1, 184, false, ' mika '), put(1, 260, true), { op: 'board.update', id: 1, on: false, name: 'Banned' }]);
  assert.deepEqual(s.boards, [{ id: 1, name: 'Banned', on: false, entries: [{ id: 184, shadow: false, by: 'mika' }, { id: 260, shadow: true, by: '' }] }]);
  const kept = run([{ op: 'mode.set', mode: 'show6' }, { op: 'record.win' }, { op: 'record.endSet' }, { op: 'session.start' }, { op: 'session.end' }], s);
  assert.equal(kept.boards, s.boards);
  assert.deepEqual(run([{ op: 'board.drop', id: 1, mon: 184, shadow: false }], s).boards[0].entries.map((e) => e.id), [260]);
  assert.deepEqual(run([{ op: 'board.clear', id: 1 }], s).boards[0].entries, []);
  assert.deepEqual(run([{ op: 'board.remove', id: 1 }], s).boards, []);
});

test('Shadow counts as a different Pokémon; duplicates are refused, also when toggling', () => {
  const s = run([bans, put(1, 184, false, 'jo'), put(1, 184, true)]);
  bad(put(1, 184, false), s);
  bad({ op: 'board.shadow', id: 1, mon: 184, shadow: false }, s);
  const t = run([{ op: 'board.drop', id: 1, mon: 184, shadow: true }, { op: 'board.shadow', id: 1, mon: 184, shadow: false }], s);
  assert.deepEqual(t.boards[0].entries, [{ id: 184, shadow: true, by: 'jo' }]);
});

test('bad board input is refused', () => {
  for (const op of [{ op: 'board.add', name: '  ' }, { op: 'board.add' }, put(9, 184), put(1, 5000), put(1, 'x'), { op: 'board.update', id: 1, name: '' }, { op: 'board.update', id: 1, on: 'yes' }, { op: 'board.drop', id: 1, mon: 3 }, { op: 'board.remove', id: 2 }]) bad(op);
  bad(bans, run(Array(12).fill(bans)));
  bad(put(1, 500), run([bans, ...Array.from({ length: 100 }, (_, i) => put(1, i + 1))]));
});

test('undo restores a deleted board, and board ids are never reused', () => {
  const st = new Store({ state: run([bans, put(1, 184)]), ctx });
  st.apply({ op: 'board.remove', id: 1 }); st.apply({ op: 'undo' });
  assert.equal(st.state.boards[0].entries.length, 1);
  st.apply(bans); st.apply({ op: 'undo' }); st.apply(bans);
  assert.equal(st.state.boards[1].id, 3);
});

test('older and damaged state files load', () => {
  const { boards, nextBoardId, ...old } = initialState();
  assert.deepEqual(migrate(old).boards, []);
  const m = migrate({ boards: [{ id: 4, name: 'A', entries: [{ id: 1 }, { id: 1 }, { id: 'x' }, null] }, { id: 4, name: 'dup' }, { id: 5 }, null], nextBoardId: 2 });
  assert.deepEqual(m.boards, [{ id: 4, name: 'A', on: true, entries: [{ id: 1, shadow: false, by: '' }] }]);
  assert.equal(m.nextBoardId, 5);
  const s = run([bans, put(1, 184, true, 'jo')]);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))), s);
});

test('boards travel on their own topic, not in the state view', () => {
  const dex = new Map([[184, { d: 'Azumarill', t: ['water'] }]]);
  const s = run([bans, put(1, 184, false, 'mika')]);
  assert.equal('boards' in buildView(s, dex), false);
  assert.deepEqual(buildBoards(s, dex), { boards: [{ id: 1, name: 'BANS', on: true, entries: [{ id: 184, name: 'Azumarill', shadow: false, by: 'mika' }] }] });
});

test('fitBoards: everything fits the width; pages cover every row and never cut one', () => {
  for (const [w, h] of [[280, 180], [420, 400], [620, 1060], [1900, 180], [1900, 1060]])
    for (const counts of [[1], [3], [100], [3, 40], [1, 2, 3, 4, 5, 6], Array(12).fill(1), Array(12).fill(100)]) for (const by of [false, true]) {
      const f = fitBoards({ counts, w, h, by }), at = `${counts} in ${w}x${h}: ${JSON.stringify(f)}`;
      assert.ok(f.size >= 32, at);
      assert.ok(f.cols * f.boardW + (f.cols - 1) * GAP <= w && f.inner * f.tile.w + (f.inner - 1) * GAP + BOARD.pad <= f.boardW, at);
      assert.equal(f.pages[0].top, 0, at);
      assert.equal(f.pages.at(-1).top + f.pages.at(-1).h, f.height, at);
      f.pages.forEach((p, i) => { assert.ok(p.h <= h, at); if (i) assert.ok(p.top - (f.pages[i - 1].top + f.pages[i - 1].h) <= GAP, `gap: ${at}`); });
      assert.equal(f.pages.length > 1, f.height > h, at);
    }
});
