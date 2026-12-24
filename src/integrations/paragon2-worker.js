// Worker thread: runs paragon2's engine so a simulation never delays the server.
import { parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { species, isKnown, analyse } from './paragon2-engine.mjs';
import { makeMap } from './paragon2-map.js';

const THREATS = 5;
const map = makeMap(species, JSON.parse(readFileSync(new URL('../../public/shared/dex.json', import.meta.url), 'utf8')));

function answer({ teamHash, league, members }) {
  const team = members.map((m) => map.toId(m.slug) + (m.shadow ? '_shadow' : ''));
  if (team.length !== 3 || !team.every(isKnown)) return null;
  const r = analyse(team, league, THREATS);
  return {
    teamHash, league, winRate: r.winRate,
    matrix: { foes: r.foes.map((f) => ({ ...map.toMon(f.id), shadow: f.shadow })), ratings: team.map((_, i) => r.ratings.map((row) => row[i])) },
  };
}

parentPort.on('message', (req) => {
  try { parentPort.postMessage({ result: answer(req) }); } catch (e) { parentPort.postMessage({ error: e.message }); }
});
