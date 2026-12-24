import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { species, isKnown } from '../src/integrations/paragon2-engine.mjs';
import { makeMap } from '../src/integrations/paragon2-map.js';
import { LocalEngine } from '../src/integrations/paragon2-local.js';
import { Paragon2 } from '../src/integrations/paragon2.js';

const dex = JSON.parse(readFileSync(new URL('../public/shared/dex.json', import.meta.url)));
const map = makeMap(species, dex);
const bySlug = new Map(dex.map((p) => [p.n, p]));
const mon = (slug, shadow = false) => ({ id: bySlug.get(slug).i, name: bySlug.get(slug).d, slug, types: [], shadow });
const TEAM = [mon('stunfisk-galar'), mon('azumarill'), mon('medicham')];
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)); } };

test('names match: same species both ways, and every alias exists', () => {
  const dexNo = new Map(species.map((s) => [s.id, s.dex]));
  for (const p of dex) { const id = map.toId(p.n); if (id) assert.equal(dexNo.get(id), p.s, `${p.n} -> ${id}`); }
  for (const s of species) assert.ok(bySlug.has(map.toMon(s.id).slug), s.id);
  for (const [slug, id] of [['mimikyu-disguised', 'mimikyu'], ['jellicent-male', 'jellicent'], ['zacian-crowned', 'zacian_crowned_sword'], ['stunfisk-galar', 'stunfisk_galarian'], ['ho-oh', 'ho_oh'], ['minior-red-meteor', 'minior_core'], ['minior-blue', 'minior_core'], ['aegislash-blade', 'aegislash_shield'], ['morpeko-hangry', 'morpeko_full_belly']]) assert.equal(map.toId(slug), id);
  assert.equal(map.toId('koraidon'), null);
  assert.deepEqual([map.toMon('corsola_galarian').name, map.toMon('mimikyu').name], ['Galarian Corsola', 'Mimikyu']);
  assert.ok(isKnown('swampert_shadow') && !isKnown('medicham_nope'));
});

test('a real team gets a win rate and five threats the overlay accepts', async () => {
  const engine = new LocalEngine(), sent = [];
  const p = new Paragon2({ cfg: {}, engine, publish: (a) => sent.push(a), resolveSlug: (s) => bySlug.get(s)?.i ?? null });
  try {
    for (const league of ['great', 'ultra', 'master']) {
      await p.onTeamChange('t', TEAM, league);
      const a = sent.at(-1);
      assert.ok(a.winRate >= (league === 'great' ? 0.2 : 0) && a.winRate <= 1, `${league} ${a.winRate}`); // a Great League team does badly elsewhere
      assert.deepEqual([a.league, a.matrix.foes.length, a.matrix.ratings.length], [league, 5, 3]);
      assert.ok(a.matrix.foes.every((f) => f.id && f.name));
    }
  } finally { await engine.close(); }
});

test('no analysis for a partial team or an unknown Pokémon', async () => {
  const engine = new LocalEngine();
  try {
    assert.equal(await engine.ask({ teamHash: 'a', league: 'great', members: TEAM.slice(0, 2) }), null);
    assert.equal(await engine.ask({ teamHash: 'b', league: 'great', members: [...TEAM.slice(0, 2), mon('koraidon')] }), null);
  } finally { await engine.close(); }
});

test('quick changes: only the newest team is published', async () => {
  const engine = new LocalEngine(), sent = [];
  const p = new Paragon2({ cfg: {}, engine, publish: (a) => a && sent.push(a.teamHash) });
  try {
    await Promise.all(['a', 'b', 'c', 'd'].map((h) => p.onTeamChange(h, TEAM, 'great')));
    assert.deepEqual(sent, ['d']);
  } finally { await engine.close(); }
});

test('a crashing or hanging engine gives up quietly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'psk-eng-'));
  const file = (name, code) => { writeFileSync(join(dir, name), code); return pathToFileURL(join(dir, name)); };
  const crash = new LocalEngine({ file: file('crash.mjs', 'throw new Error("boom")') });
  for (let i = 0; i < 4; i++) assert.equal(await crash.ask({}), null);
  assert.equal(crash.worker, null);
  const hang = new LocalEngine({ file: file('hang.mjs', 'import { parentPort } from "node:worker_threads"; parentPort.on("message", () => {})'), patienceMs: 100 });
  const keep = setTimeout(() => {}, 5000);
  assert.equal(await hang.ask({}), null);
  clearTimeout(keep);
  await hang.close();
});

test('one crash is retried, so the team still gets its analysis', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'psk-eng-')), flag = join(dir, 'crashed');
  writeFileSync(join(dir, 'once.mjs'), `import { parentPort } from 'node:worker_threads'; import { existsSync, writeFileSync } from 'node:fs';
    parentPort.on('message', () => { if (!existsSync(${JSON.stringify(flag)})) { writeFileSync(${JSON.stringify(flag)}, ''); throw new Error('boom'); } parentPort.postMessage({ result: 'ok' }); });`);
  const e = new LocalEngine({ file: pathToFileURL(join(dir, 'once.mjs')) });
  try { assert.equal(await e.ask({}), 'ok'); } finally { await e.close(); }
});

test('results pushed by the streamer\'s own tool win over the built-in ones', async () => {
  const sent = [], engine = { ask: async () => { p.accept({ teamHash: 't', winRate: 0.9 }); return { teamHash: 't', winRate: 0.5, notes: 'built in' }; } };
  const p = new Paragon2({ cfg: {}, engine, publish: (a) => sent.push(a) });
  await p.onTeamChange('t', TEAM, 'great');
  assert.deepEqual([sent.at(-1).winRate, sent.at(-1).notes], [0.9, 'built in']);
});
