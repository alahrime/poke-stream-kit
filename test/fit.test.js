import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitTeams, fitMons, TILE, GAP, MIN_SPRITE, monBox } from '../public/shared/fit.js';

const BOXES = [[300, 200], [440, 420], [640, 1080], [1920, 200], [1920, 1080], [120, 300]];

test('fitTeams: grid stays inside the box, or says it must scroll', () => {
  for (const [w, h] of BOXES) for (const n of [1, 2, 3, 10, 25, 100, 250, 1000]) {
    const f = fitTeams({ n, w, h }), at = `${n} in ${w}x${h}: ${JSON.stringify(f)}`;
    assert.ok(f.cols >= 1 && f.size >= MIN_SPRITE && f.cols * f.rows >= n, at);
    assert.ok(f.cols * TILE.w(f.size) + (f.cols - 1) * GAP <= w, `too wide: ${at}`);
    const tall = f.rows * TILE.h(f.size) + (f.rows - 1) * GAP;
    assert.equal(f.scroll, tall > h, `scroll flag: ${at}`);
    if (f.scroll) assert.ok(f.visibleRows >= 1 && f.visibleRows * TILE.h(f.size) + (f.visibleRows - 1) * GAP <= h, at);
  }
});

test('fitTeams: sprites shrink as teams are added, and 100 teams fit a full-screen source', () => {
  const size = (n) => fitTeams({ n, w: 1920, h: 1080 }).size;
  for (const [a, b] of [[1, 25], [25, 100], [100, 250]]) assert.ok(size(a) >= size(b));
  assert.equal(fitTeams({ n: 100, w: 1920, h: 1080 }).scroll, false);
  assert.ok(size(100) >= 48);
});

test('fitMons: tiles fit, and labels appear only when there is room', () => {
  for (const [w, h] of [[396, 156], [250, 150], [600, 1000], [1880, 150], [1880, 1000], [90, 250]]) for (let n = 1; n <= 6; n++) {
    const f = fitMons({ n, w, h }), b = monBox(f), at = `${n} in ${w}x${h}: ${JSON.stringify(f)}`;
    assert.ok(f.cols * f.rows >= n, at);
    assert.ok(f.cols * b.w + (f.cols - 1) * GAP <= w && f.rows * b.h + (f.rows - 1) * GAP <= h, at);
  }
  assert.equal(fitMons({ n: 3, w: 396, h: 156 }).level, 'full'); // default 440x200 team source
  assert.equal(fitMons({ n: 6, w: 200, h: 130 }).level, 'bare');
});

test('fitMons: six Pokémon use even rows; layout follows the shape of the box', () => {
  const cols = (w, h) => fitMons({ n: 6, w, h }).cols;
  assert.equal(cols(1880, 150), 6);
  assert.equal(cols(500, 340), 3);
  assert.equal(cols(340, 600), 2);
  assert.equal(cols(130, 1000), 1);
  assert.equal(fitMons({ n: 6, w: 396, h: 9999, cols: 3 }).rows, 2);
});
