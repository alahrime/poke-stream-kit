// State -> render-ready view broadcast to overlays.
import { themeFor } from '../../public/shared/theme.js';
import { teamWeaknesses } from '../../public/shared/typechart.js';
import { teamHash } from './store.js';

const MAX_TRACKED = 1000;

export const enrich = (members, dex) => members.map((m) => {
  const p = dex.get(m.id);
  return { id: m.id, name: p?.d ?? `#${m.id}`, slug: p?.n ?? null, types: p?.t ?? [], shadow: m.shadow, sprite: `/sprite/${m.id}` };
});

const RANKS = [{ name: 'Ace', rating: 2000 }, { name: 'Veteran', rating: 2500 }, { name: 'Expert', rating: 2750 }, { name: 'Legend', rating: 3000 }];
// `ranks` from the settings file; [] turns titles off.
export const rankList = (list) => (Array.isArray(list) ? list : RANKS)
  .filter((r) => typeof r?.name === 'string' && r.name.trim() && Number.isFinite(r.rating))
  .map((r) => ({ name: r.name.trim().slice(0, 20), rating: r.rating })).sort((a, b) => a.rating - b.rating);

// `battles` and `boards` travel on their own topics (they can be large); `bench` is internal.
export function buildView({ battles, bench, boards, logStart, ...state }, dex, ranks = RANKS) {
  const view = enrich(state.team.members, dex);
  const { current, best } = state.elo;
  const { active, startElo } = state.session;
  return {
    ...state,
    elo: { ...state.elo, delta: active && current != null && startElo != null ? current - startElo : null, rank: (best != null && ranks.findLast((r) => best >= r.rating)) || null },
    team: { ...state.team, view },
    foesView: enrich(state.foes, dex),
    teamHash: teamHash(state.team.members),
    theme: themeFor(view),
    weaknesses: view.length >= 2 ? teamWeaknesses(view.map((v) => v.types)) : [],
  };
}

// What the tracker shows. n is the battle's number in the spreadsheet.
export function buildBattles({ battles, logStart }, dex) {
  const first = battles.findIndex((b) => b.id >= logStart);
  const from = first < 0 ? battles.length : Math.max(first, battles.length - MAX_TRACKED);
  return { battles: battles.slice(from).map(({ id, result, foes }, i) => ({
    id, n: from + i + 1, result, foes: foes.map((m) => ({ id: m.id, name: dex.get(m.id)?.d ?? `#${m.id}`, shadow: m.shadow })),
  })) };
}

export function buildBoards({ boards }, dex) {
  return { boards: boards.map((b) => ({ ...b, entries: b.entries.map((e) => ({ id: e.id, name: dex.get(e.id)?.d ?? `#${e.id}`, shadow: e.shadow, by: e.by })) })) };
}
