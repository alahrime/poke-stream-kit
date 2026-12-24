import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server/app.js';
import { Sprites } from '../src/server/sprites.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'psk-trk-'));
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20), Buffer.from('IEND'), Buffer.alloc(4)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(20), Buffer.from([0x3b])]);
const reply = (status, body) => ({ ok: status === 200, status, arrayBuffer: async () => body });

async function withApp(cfg, fn) {
  const dir = tmp(); mkdirSync(join(dir, 'config')); mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'config', 'teams.json'), JSON.stringify({ teams: [{ name: 'Old', members: [{ id: 184, shadow: false }] }] }));
  const sent = [];
  const app = await createApp({ configDir: join(dir, 'config'), dataDir: join(dir, 'data'), overrides: { port: 0, ...cfg }, fetchImpl: async (u, o) => { sent.push([u, o]); throw new Error('offline'); } });
  app.cfg.port = app.server.address().port;
  const base = `http://127.0.0.1:${app.cfg.port}`;
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  try { await fn({ app, base, post, sent }); } finally { await app.close(); }
}

test('battles topic is published on connect and only when the log changes', () => withApp({}, async ({ app, post }) => {
  assert.deepEqual(app.bus.last.get('battles'), { battles: [] });
  const topics = []; const pub = app.bus.publish.bind(app.bus);
  app.bus.publish = (t, d) => { if (t !== 'spotify') topics.push(t); pub(t, d); };
  await post('/api/op', { op: 'elo.set', value: 2000 });
  assert.deepEqual(topics, ['state']);
  await post('/api/op', { op: 'foes.set', members: [{ id: 184 }] });
  await post('/api/op', { op: 'record.win' });
  assert.deepEqual(topics, ['state', 'state', 'battles', 'history', 'state']);
  assert.equal(app.bus.last.get('battles').battles[0].foes[0].name, 'Azumarill');
  await post('/api/op', { op: 'undo' });
  assert.deepEqual(app.bus.last.get('battles'), { battles: [] });
}));

test('saved teams belong to a format; old ones are GBL', () => withApp({}, async ({ post }) => {
  const six = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
  assert.equal((await post('/api/teams/save', { name: 'Old', members: six })).status, 400);
  assert.equal((await post('/api/teams/save', { name: 'Old', mode: 'nope', members: six })).status, 400);
  const saved = await post('/api/teams/save', { name: 'Old', mode: 'show6', members: six });
  assert.equal(saved.body.teams.length, 2, 'same name in the other format is kept');
  const left = await post('/api/teams/delete', { name: 'Old', mode: 'show6' });
  assert.deepEqual(left.body.teams.map((t) => [t.name, t.mode ?? 'gbl']), [['Old', 'gbl']]);
}));

test('paragon2 is asked in GBL only, and again after switching back', () => withApp({ paragon2: { url: 'http://p2.test/team', timeoutMs: 50 } }, async ({ post, sent }) => {
  const asks = () => sent.filter(([u]) => u === 'http://p2.test/team').length;
  await post('/api/op', { op: 'team.set', members: [{ id: 184 }] });
  assert.equal(asks(), 1);
  await post('/api/op', { op: 'mode.set', mode: 'show6' });
  await post('/api/op', { op: 'team.set', members: [{ id: 184 }] });
  assert.equal(asks(), 1);
  await post('/api/op', { op: 'mode.set', mode: 'gbl' });
  assert.equal(asks(), 2);
}));

const mk = (fetchImpl) => new Sprites({ dataDir: tmp(), dex: new Map(), cfg: {}, fetchImpl });

test('animated sprite is fetched once, then served from disk', async () => {
  let n = 0;
  const s = mk(async (u) => { n++; assert.match(u, /other\/showdown\/184\.gif$/); return reply(200, GIF); });
  assert.equal((await s.getAnimated(184)).type, 'image/gif');
  assert.deepEqual((await s.getAnimated(184)).body, GIF);
  assert.equal(n, 1);
});

test('no animated version: still image instead, without asking again', async () => {
  const urls = [];
  const s = mk(async (u) => { urls.push(u); return u.endsWith('.gif') ? reply(404) : reply(200, PNG); });
  const r = await s.getAnimated(992);
  assert.equal(r.type, 'image/png'); assert.ok(!r.temp);
  await s.getAnimated(992);
  assert.equal(urls.filter((u) => u.endsWith('.gif')).length, 1);
});

test('network trouble or a cut-off GIF gives a temporary fallback the browser must not cache', async () => {
  for (const gif of [async () => { throw new Error('offline'); }, async () => reply(200, GIF.subarray(0, 12))]) {
    const s = mk(async (u) => (u.endsWith('.gif') ? gif() : reply(200, PNG)));
    const r = await s.getAnimated(184);
    assert.equal(r.type, 'image/png'); assert.equal(r.temp, true);
  }
});
